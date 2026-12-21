alter table public.warehouses add unique (org_id, id);
alter table public.installations add unique (org_id, id);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id),
  warehouse_id uuid not null,
  material_id uuid not null,
  quantity numeric(14,3) not null check (quantity <> 0 and quantity <> 'NaN'),
  movement_type text not null check (movement_type in (
    'stock_in','transfer_out','transfer_in','return_out','return_in',
    'consumption','consumption_reversal','adjustment'
  )),
  transfer_group_id uuid,
  installation_id uuid,
  sheet_id uuid, -- 1.3: agregar FK (org_id, sheet_id) al crear sheets.
  reference text,
  reason text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (org_id, warehouse_id) references public.warehouses(org_id, id),
  foreign key (org_id, material_id) references public.materials(org_id, id),
  foreign key (org_id, installation_id) references public.installations(org_id, id),
  check ((transfer_group_id is not null) =
    (movement_type in ('transfer_out','transfer_in','return_out','return_in'))),
  check (movement_type = 'adjustment' or
    (quantity > 0) = (movement_type in ('stock_in','transfer_in','return_in','consumption_reversal')))
);

create index movements_balance on public.inventory_movements(org_id, warehouse_id, material_id);
create index movements_sheet on public.inventory_movements(org_id, sheet_id);
create index movements_transfer on public.inventory_movements(transfer_group_id);

revoke insert, update, delete, truncate, trigger on public.inventory_movements from public, anon, authenticated;

create function public.reject_movement_change() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'IMMUTABLE_MOVEMENT';
end;
$$;

create trigger immutable_movements before update or delete on public.inventory_movements
for each statement execute function public.reject_movement_change();

create view public.stock_balances with (security_invoker = true) as
select org_id, warehouse_id, material_id, sum(quantity) as balance
from public.inventory_movements
group by org_id, warehouse_id, material_id;

-- Solo las cuatro RPC pueden invocar esta implementación con sus privilegios.
create function public._write_inventory(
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
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'READ_COMMITTED_REQUIRED';
  end if;
  if jsonb_typeof(items) is distinct from 'array' or items = '[]'::jsonb then
    raise exception 'INVALID_ITEMS';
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
      select w.id into tech_id from public.warehouses w
      join public.technicians t on t.id = w.technician_id and t.org_id = w.org_id
      where w.org_id = org and t.id = technician and w.kind = 'technician' for share;
      if not found then raise exception 'INVALID_TECHNICIAN'; end if;
      if op = 'transfer_out' then
        perform 1 from public.installations where org_id = org and id = installation for share;
        if not found then raise exception 'INVALID_INSTALLATION'; end if;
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
    qty := item.amount::numeric;
    if qty = 0 or (op <> 'adjustment' and qty < 0) then raise exception 'INVALID_QUANTITY'; end if;
    if dst is not null then qty := -qty; end if;

    perform pg_advisory_xact_lock(hashtextextended(org::text || ':' || item.mid::text, 0));
    select code into material_code from public.materials
    where org_id = org and id = item.mid and is_active for share;
    if not found then raise exception 'INVALID_MATERIAL'; end if;

    -- Consulta separada del bloqueo para obtener un snapshot actualizado.
    if qty < 0 or op = 'adjustment' then
      select balance into available from public.stock_balances
      where org_id = org and warehouse_id = src and material_id = item.mid;
      if coalesce(available, 0) + qty < 0 then
        raise exception 'INSUFFICIENT_STOCK: %', material_code;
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
         installation_id, reason, created_by)
      values (org, dst, item.mid, -qty,
        case op when 'transfer_out' then 'transfer_in' else 'return_in' end,
        pair_id, installation, note, actor);
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('operation', op, 'items', n,
    'movements', case when dst is null then n else 2*n end,
    'warehouse_id', src, 'destination_id', dst);
end;
$$;

revoke all on function public._write_inventory(text,jsonb,uuid,uuid,uuid,text,text)
from public, anon, authenticated, service_role;

create function public.post_stock_in(p_items jsonb, p_reference text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public._write_inventory('stock_in', p_items, null, null, null, null, p_reference);
$$;
revoke all on function public.post_stock_in(p_items jsonb, p_reference text) from public, anon;
grant execute on function public.post_stock_in(p_items jsonb, p_reference text) to authenticated;

create function public.assign_material(p_technician_id uuid, p_installation_id uuid, p_items jsonb, p_reason text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public._write_inventory('transfer_out', p_items, p_technician_id, p_installation_id, null, p_reason, null);
$$;
revoke all on function public.assign_material(p_technician_id uuid, p_installation_id uuid, p_items jsonb, p_reason text) from public, anon;
grant execute on function public.assign_material(p_technician_id uuid, p_installation_id uuid, p_items jsonb, p_reason text) to authenticated;

create function public.return_material(p_technician_id uuid, p_items jsonb, p_reason text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public._write_inventory('return_out', p_items, p_technician_id, null, null, p_reason, null);
$$;
revoke all on function public.return_material(p_technician_id uuid, p_items jsonb, p_reason text) from public, anon;
grant execute on function public.return_material(p_technician_id uuid, p_items jsonb, p_reason text) to authenticated;

create function public.adjust_stock(p_warehouse_id uuid, p_material_id uuid, p_delta numeric, p_reason text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public._write_inventory('adjustment',
    jsonb_build_array(jsonb_build_object('material_id', p_material_id, 'quantity', p_delta)),
    null, null, p_warehouse_id, p_reason, null);
$$;
revoke all on function public.adjust_stock(p_warehouse_id uuid, p_material_id uuid, p_delta numeric, p_reason text) from public, anon;
grant execute on function public.adjust_stock(p_warehouse_id uuid, p_material_id uuid, p_delta numeric, p_reason text) to authenticated;
