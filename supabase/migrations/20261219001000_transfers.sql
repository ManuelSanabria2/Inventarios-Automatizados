-- Registro privado. Los movimientos siguen siendo la única fuente de saldos.
create table public.transfer_requests (
  org_id uuid not null references public.organizations,
  request_id uuid not null,
  payload jsonb not null,
  result jsonb,
  primary key (org_id,request_id)
);
alter table public.transfer_requests enable row level security;
revoke all on public.transfer_requests from public,anon,authenticated;

-- Se conserva el orden de los bloqueos por organización y material de 1.2.
create or replace function public._write_inventory(
  op text, items jsonb, technician uuid, installation uuid,
  target uuid, note text, ref text
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog as $$
declare
  org uuid := public.current_org_id();
  actor uuid := auth.uid();
  main_id uuid;
  tech_id uuid;
  src uuid;
  dst uuid;
  item record;
  qty numeric(14,3);
  available numeric;
  material_code text;
  pair_id uuid;
  n integer := 0;
  request jsonb;
  receipt jsonb;
  active boolean;
  material_unit text;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'READ_COMMITTED_REQUIRED';
  end if;
  if jsonb_typeof(items) is distinct from 'array' or items = '[]'::jsonb then
    raise exception 'INVALID_ITEMS';
  end if;

  -- Reservar la clave antes de validar saldos. ON CONFLICT espera el desenlace
  -- de un envío concurrente. Si falla esta transacción se libera la clave.
  if op in ('transfer_out','return_out') and ref is not null then
    if exists (select 1 from jsonb_array_elements(items) v
      group by (v->>'material_id')::uuid having count(*) > 1) then
      raise exception 'DUPLICATE_MATERIAL';
    end if;
    select jsonb_build_object('operation',op,'technician',technician,
      'installation',installation,'reason',note,
      'items',jsonb_agg(v order by v->>'material_id')) into request
    from jsonb_array_elements(items) v;
    insert into public.transfer_requests(org_id,request_id,payload)
      values(org,ref::uuid,request) on conflict do nothing;
    if not found then
      select result into receipt from public.transfer_requests
        where org_id=org and request_id=ref::uuid and payload=request;
      if receipt is null then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
      return receipt || '{"replayed":true}'::jsonb;
    end if;
  end if;

  if op = 'adjustment' then
    if coalesce(note, '') !~ '[^[:space:]]' then raise exception 'REASON_REQUIRED'; end if;
    select id into src from public.warehouses where org_id = org and id = target for share;
    if not found then raise exception 'INVALID_WAREHOUSE'; end if;
  else
    select id into main_id from public.warehouses where org_id = org and kind = 'main' for share;
    if not found then raise exception 'INVALID_WAREHOUSE'; end if;
    src := main_id;
    if op in ('transfer_out','return_out') then
      select w.id,t.is_active into tech_id,active from public.warehouses w
      join public.technicians t on t.id = w.technician_id and t.org_id = w.org_id
      where w.org_id = org and t.id = technician and w.kind = 'technician' for share;
      if not found then raise exception 'INVALID_TECHNICIAN'; end if;
      if installation is not null then
        perform 1 from public.installations where org_id=org and id=installation and status='open' for share;
        if not found then raise exception 'INVALID_INSTALLATION'; end if;
      end if;
      if op = 'transfer_out' then
        if not active and not exists(select from public.stock_balances
            where org_id=org and warehouse_id=tech_id and balance<>0) then
          raise exception 'INVALID_TECHNICIAN';
        end if;
        dst := tech_id;
      else
        src := tech_id;
        dst := main_id;
      end if;
    elsif op <> 'stock_in' then
      raise exception 'INVALID_OPERATION';
    end if;
  end if;

  -- Orden común para lotes. Las líneas repetidas ven los débitos anteriores.
  for item in
    select (v->>'material_id')::uuid as mid, v->'quantity' as amount
    from jsonb_array_elements(items) as a(v) order by 1
  loop
    if jsonb_typeof(item.amount) is distinct from 'number' then raise exception 'INVALID_QUANTITY'; end if;
    if dst is not null and item.amount::numeric <> round(item.amount::numeric,3) then
      raise exception 'INVALID_QUANTITY';
    end if;
    qty := item.amount::numeric;
    if qty = 0 or (op <> 'adjustment' and qty < 0) then raise exception 'INVALID_QUANTITY'; end if;
    if dst is not null then qty := -qty; end if;

    perform pg_advisory_xact_lock(hashtextextended(org::text || ':' || item.mid::text, 0));
    select code, unit into material_code, material_unit from public.materials
    where org_id = org and id = item.mid and is_active for share;
    if not found then raise exception 'INVALID_MATERIAL'; end if;

    -- Consulta separada del bloqueo para obtener un snapshot actualizado.
    if qty < 0 or op = 'adjustment' then
      select balance into available from public.stock_balances
      where org_id = org and warehouse_id = src and material_id = item.mid;
      if coalesce(available, 0) + qty < 0 then
        raise exception 'INSUFFICIENT_STOCK: %', material_code
          using detail=jsonb_build_object('id', item.mid,'code',material_code,
            'available',coalesce(available,0),'unit',material_unit)::text;
      end if;
    end if;

    pair_id := case when dst is not null then gen_random_uuid() end;
    insert into public.inventory_movements
      (org_id, warehouse_id, material_id, quantity, movement_type, transfer_group_id,
       installation_id, reference, reason, created_by)
    values (org, src, item.mid, qty, op, pair_id, installation, ref, note, actor);
    if dst is not null then
      insert into public.inventory_movements
        (org_id, warehouse_id, material_id, quantity, movement_type, transfer_group_id,
         installation_id, reference, reason, created_by)
      values (org, dst, item.mid, -qty,
        case op when 'transfer_out' then 'transfer_in' else 'return_in' end,
        pair_id, installation, ref, note, actor);
    end if;
    n := n + 1;
  end loop;
  receipt := jsonb_build_object('operation', op, 'items', n,
    'movements', case when dst is null then n else 2*n end,
    'warehouse_id', src, 'destination_id', dst);
  if request is not null then
    receipt := receipt || jsonb_build_object('reference',ref,'replayed',false);
    update public.transfer_requests set result=receipt where org_id=org and request_id=ref::uuid;
  end if;
  return receipt;
end;
$$;


revoke all on function public._write_inventory(text,jsonb,uuid,uuid,uuid,text,text)
from public,anon,authenticated;

-- Mantener el orden de los parámetros originales para las llamadas de 1.2.
-- Las acciones de la interfaz siempre suministran un UUID de operación.
drop function public.assign_material(uuid,uuid,jsonb,text);
drop function public.return_material(uuid,jsonb,text);

create function public.assign_material(p_technician_id uuid, p_installation_id uuid default null,
  p_items jsonb default null, p_reason text default null, p_reference uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog as $$
  select public._write_inventory('transfer_out',p_items,p_technician_id,p_installation_id,null,p_reason,p_reference::text);
$$;
create function public.return_material(p_technician_id uuid,p_items jsonb,p_reason text default null,
  p_reference uuid default null,p_installation_id uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog as $$
  select public._write_inventory('return_out',p_items,p_technician_id,p_installation_id,null,p_reason,p_reference::text);
$$;

-- Sin técnico se consulta la principal. Las bodegas de técnicos incluyen
-- los negativos y los materiales históricos para la página de consulta.
create function public.transfer_stock(p_technician_id uuid default null)
returns table(id uuid, code text, name text, unit text, is_active boolean, balance numeric)
language sql stable security invoker set search_path=pg_catalog as $$
  select m.id,m.code,m.name,m.unit,m.is_active,coalesce(s.balance,0)
  from public.warehouses w join public.materials m on m.org_id=w.org_id
  left join public.stock_balances s on s.org_id=w.org_id
    and s.warehouse_id=w.id and s.material_id=m.id
  where w.org_id=(select public.current_org_id()) and
    ((p_technician_id is null and w.kind='main' and m.is_active)
      or (w.technician_id=p_technician_id and s.balance<>0))
  order by m.code;
$$;
revoke all on function public.assign_material(uuid,uuid,jsonb,text,uuid),
 public.return_material(uuid,jsonb,text,uuid,uuid), public.transfer_stock(uuid) from public,anon;
grant execute on function public.assign_material(uuid,uuid,jsonb,text,uuid),
 public.return_material(uuid,jsonb,text,uuid,uuid), public.transfer_stock(uuid) to authenticated;
