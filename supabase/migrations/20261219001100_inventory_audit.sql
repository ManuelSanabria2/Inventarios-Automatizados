create index movements_history on public.inventory_movements(org_id,created_at desc,id desc);
create index movements_by_material on public.inventory_movements(org_id,material_id,created_at desc);
create index movements_by_installation on public.inventory_movements(org_id,installation_id,warehouse_id)
  where installation_id is not null;

-- Una fila por movimiento. En el lado principal de un traslado, tomar
-- el técnico de la contrapartida sin cambiar la bodega que se muestra.
create view public.movement_history with (security_invoker=true) as
select v.*, w.name as warehouse_name, m.code as material_code, m.name as material_name,
  m.unit, t.id as technician_id, t.full_name as technician_name,
  i.code as installation_code, i.name as installation_name, p.full_name as author_name,
  (v.created_at at time zone 'America/Bogota')::date as local_date
from public.inventory_movements v
join public.materials m on m.org_id=v.org_id and m.id=v.material_id
join public.warehouses w on w.org_id=v.org_id and w.id=v.warehouse_id
left join public.profiles p on p.org_id=v.org_id and p.id=v.created_by
left join public.installations i on i.org_id=v.org_id and i.id=v.installation_id
left join lateral (
  select tw.technician_id
  from public.inventory_movements pair
  join public.warehouses tw on tw.org_id=pair.org_id and tw.id=pair.warehouse_id
  where w.kind='main' and pair.org_id=v.org_id and pair.transfer_group_id=v.transfer_group_id
    and tw.kind='technician'
  limit 1
) peer on true
left join public.technicians t on t.org_id=v.org_id and t.id=coalesce(w.technician_id,peer.technician_id);

-- Actividad por obra, no saldos. Solo se cuenta el lado del técnico.
-- Las anulaciones compensan el consumo y las devoluciones se muestran aparte.
create view public.installation_activity with (security_invoker=true) as
select v.org_id,w.technician_id,i.id as installation_id,i.code as installation_code,
  i.name as installation_name,m.id as material_id,m.code as material_code,
  m.name as material_name,m.unit,
  sum(case when v.movement_type='transfer_in' then v.quantity else 0 end) as assigned,
  sum(case when v.movement_type='return_out' then -v.quantity else 0 end) as returned,
  sum(case when v.movement_type in ('consumption','consumption_reversal') then -v.quantity else 0 end) as consumed
from public.inventory_movements v
join public.warehouses w on w.org_id=v.org_id and w.id=v.warehouse_id and w.kind='technician'
join public.installations i on i.org_id=v.org_id and i.id=v.installation_id
join public.materials m on m.org_id=v.org_id and m.id=v.material_id
where v.movement_type in ('transfer_in','return_out','consumption','consumption_reversal')
group by v.org_id,w.technician_id,i.id,m.id;

revoke all on public.movement_history,public.installation_activity from public,anon,authenticated;
grant select on public.movement_history,public.installation_activity to authenticated;

create function public.adjustment_preview(p_warehouse_id uuid,p_material_id uuid,p_delta numeric)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  current_qty numeric;
  warehouse text;
  mat record;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select name into warehouse from public.warehouses where org_id=org and id=p_warehouse_id;
  if not found then raise exception 'INVALID_WAREHOUSE'; end if;
  select name,code,unit into mat from public.materials where org_id=org and id=p_material_id and is_active;
  if not found then raise exception 'INVALID_MATERIAL'; end if;
  if p_delta is null or p_delta=0 or abs(p_delta)>=1e11 or round(p_delta,3)<>p_delta then
    raise exception 'INVALID_QUANTITY';
  end if;
  select coalesce((select balance from public.stock_balances where org_id=org
    and warehouse_id=p_warehouse_id and material_id=p_material_id),0) into current_qty;
  return jsonb_build_object('warehouse',warehouse,'name',mat.name,'code',mat.code,'unit',mat.unit,
    'before',current_qty,'after',current_qty+p_delta);
end;
$$;

-- Las llamadas originales de cuatro argumentos conservan la validación del libro.
-- La interfaz envía además el saldo que el contratista acaba de revisar.
drop function public.adjust_stock(uuid,uuid,numeric,text);
create function public.adjust_stock(p_warehouse_id uuid,p_material_id uuid,p_delta numeric,
  p_reason text,p_expected_balance numeric default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  summary jsonb;
  result jsonb;
  note text := regexp_replace(p_reason,'^[[:space:]]+|[[:space:]]+$','','g');
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  perform 1 from public.warehouses where org_id=org and id=p_warehouse_id for share;
  if not found then raise exception 'INVALID_WAREHOUSE'; end if;
  if char_length(coalesce(note,''))<5 then raise exception 'REASON_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(org::text || ':' || p_material_id::text,0));
  perform 1 from public.materials where org_id=org and id=p_material_id and is_active for share;
  if not found then raise exception 'INVALID_MATERIAL'; end if;
  summary := public.adjustment_preview(p_warehouse_id,p_material_id,p_delta);
  if p_expected_balance is not null and (summary->>'before')::numeric<>p_expected_balance then
    raise exception 'BALANCE_CHANGED' using detail=summary::text;
  end if;
  result := public._write_inventory('adjustment',
    jsonb_build_array(jsonb_build_object('material_id',p_material_id,'quantity',p_delta)),
    null,null,p_warehouse_id,note,null);
  return result || summary;
end;
$$;
revoke all on function public.adjustment_preview(uuid,uuid,numeric),
  public.adjust_stock(uuid,uuid,numeric,text,numeric) from public,anon;
grant execute on function public.adjustment_preview(uuid,uuid,numeric),
  public.adjust_stock(uuid,uuid,numeric,text,numeric) to authenticated;

-- Mismo flujo de confirmación de 1.3, leyendo la disponibilidad de stock_balances.
create or replace function public.confirm_sheet(p_sheet_id uuid,p_lines jsonb,p_force_negative boolean,p_validation_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  sh public.sheets%rowtype;
  wh uuid;
  r record;
  available numeric;
  shortages jsonb := '[]';
  snapshot jsonb := coalesce(p_validation_snapshot,'{}');
  n int;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if current_setting('transaction_isolation') <> 'read committed' then raise exception 'READ_COMMITTED_REQUIRED'; end if;
  select * into sh from public.sheets where org_id=org and id=p_sheet_id for update;
  if sh.status='confirmed' then raise exception 'SHEET_ALREADY_CONFIRMED'; end if;
  if sh.status is distinct from 'ready_for_review' then raise exception 'SHEET_NOT_CONFIRMABLE'; end if;
  select id into wh from public.warehouses where org_id=org and technician_id=sh.technician_id for share;
  if not found then raise exception 'INVALID_WAREHOUSE'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or p_lines='[]' then raise exception 'INVALID_LINES'; end if;

  select count(*) into n from public.sheet_lines where sheet_id=sh.id and status <> 'removed';
  if n <> jsonb_array_length(p_lines) then raise exception 'INVALID_LINES'; end if;
  -- El recuento actualizado detecta identificadores duplicados o ajenos.
  update public.sheet_lines l set
    user_edited=l.user_edited or (l.material_id,l.quantity,l.unit) is distinct from (x.material_id,x.quantity,x.unit),
    material_id=x.material_id,quantity=x.quantity,unit=x.unit,status='ok'
  from jsonb_to_recordset(p_lines) x(line_id uuid,material_id uuid,quantity numeric(14,3),unit text)
  where l.sheet_id=sh.id and l.id=x.line_id and l.status <> 'removed'
    and x.material_id is not null and x.quantity > 0 and x.quantity <> 'NaN';
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_lines) then raise exception 'INVALID_LINES'; end if;

  for r in select material_id,sum(quantity) qty from public.sheet_lines
    where sheet_id=sh.id and status='ok' group by material_id order by material_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(org::text || ':' || r.material_id::text,0));
    perform 1 from public.materials where org_id=org and id=r.material_id and is_active for share;
    if not found then raise exception 'INVALID_MATERIAL'; end if;
    select coalesce((select balance from public.stock_balances
      where org_id=org and warehouse_id=wh and material_id=r.material_id),0) into available;
    if r.qty > available then
      shortages := shortages || jsonb_build_object('material_id',r.material_id,'required',r.qty,'available',available);
    end if;
  end loop;
  if shortages <> '[]' then
    if p_force_negative is not true then
      raise exception 'INSUFFICIENT_TECHNICIAN_STOCK' using detail=shortages::text;
    end if;
    if jsonb_typeof(snapshot)<>'object' then snapshot:=jsonb_build_object('original',snapshot); end if;
    snapshot:=snapshot || jsonb_build_object('EXCEEDS_TECHNICIAN_STOCK',shortages);
  end if;

  insert into public.inventory_movements(org_id,warehouse_id,material_id,quantity,movement_type,sheet_id,installation_id,created_by)
  select org,wh,material_id,-sum(quantity),'consumption',sh.id,sh.installation_id,auth.uid()
  from public.sheet_lines where sheet_id=sh.id and status='ok' group by material_id;
  get diagnostics n = row_count;

  insert into public.material_aliases(org_id,material_id,alias,source)
  select org,material_id,learned_text,'learned'
  from jsonb_to_recordset(p_lines) x(material_id uuid,learned_text text)
  where public.normalize_text(learned_text) <> ''
  order by public.normalize_text(learned_text),material_id
  on conflict(org_id,normalized_alias) do nothing;

  update public.sheets set status='confirmed',confirmed_by=auth.uid(),confirmed_at=clock_timestamp(),
    validation_snapshot=snapshot where id=sh.id;
  return jsonb_build_object('sheet_id',sh.id,'movements',n,'shortages',shortages);
end;
$$;
