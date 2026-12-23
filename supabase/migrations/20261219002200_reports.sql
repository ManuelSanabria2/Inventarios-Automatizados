-- Un único resultado por consulta para que el Excel, las páginas y el conteo
-- correspondan a la misma lectura del libro, también por encima de 1.000 filas.
create function public.report_data(
  p_kind text, p_filter uuid default null, p_from date default null, p_to date default null
) returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  first_at timestamptz := p_from::timestamp at time zone 'America/Bogota';
  until_at timestamptz := (p_to+1)::timestamp at time zone 'America/Bogota';
  items jsonb;
  included bigint;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_from>p_to then raise exception 'INVALID_DATE_RANGE'; end if;

  if p_kind in ('installation','technician','material') then
    -- Una hoja anulada queda fuera incluso si la reversión se registró
    -- después del intervalo. Cada hoja puede tener varios materiales.
    with used as materialized (
      select v.sheet_id,v.material_id,-v.quantity as amount,
        case when p_kind<>'installation' then v.warehouse_id end as warehouse_id,
        case when p_kind<>'technician' then v.installation_id end as installation_id
      from public.inventory_movements v
      join public.sheets s on s.id=v.sheet_id and s.org_id=v.org_id
      where v.org_id=org and v.movement_type='consumption' and s.status='confirmed'
        and (first_at is null or v.created_at>=first_at)
        and (until_at is null or v.created_at<until_at)
        and (p_filter is null or p_filter=case p_kind
          when 'installation' then v.installation_id
          when 'technician' then s.technician_id
          when 'material' then v.material_id end)
    ), grouped as (
      select material_id,warehouse_id,installation_id,sum(amount) as consumed
      from used group by material_id,warehouse_id,installation_id
    )
    select (select count(distinct sheet_id) from used),
      jsonb_agg(jsonb_build_object(
        'code',m.code,'material',m.name,'unit',m.unit,'consumed',g.consumed,
        'installation',coalesce(i.code||' · '||i.name,'Sin instalación'),
        'technician',t.full_name,'balance',coalesce(b.balance,0)
      ) order by i.code,t.full_name,m.code,g.warehouse_id)
    into included,items
    from grouped g join public.materials m on m.org_id=org and m.id=g.material_id
    left join public.installations i on i.org_id=org and i.id=g.installation_id
    left join public.warehouses w on w.org_id=org and w.id=g.warehouse_id
    left join public.technicians t on t.org_id=org and t.id=w.technician_id
    left join public.stock_balances b on p_kind='technician' and b.org_id=org
      and b.warehouse_id=g.warehouse_id and b.material_id=g.material_id;

  elsif p_kind='inventory' then
    -- Deshacer únicamente los cambios posteriores al cierre solicitado.
    -- Sin fecha se muestra el saldo de la vista, incluidos saldos negativos.
    with later as (
      select warehouse_id,material_id,sum(quantity) as delta
      from public.inventory_movements where org_id=org and until_at is not null and created_at>=until_at
      group by warehouse_id,material_id
    ), balances as materialized (
      select b.warehouse_id,b.material_id,b.balance-coalesce(l.delta,0) as balance
      from public.stock_balances b left join later l using(warehouse_id,material_id)
      where b.org_id=org
    )
    select jsonb_agg(jsonb_build_object(
      'warehouse',w.name,'code',m.code,'material',m.name,'unit',m.unit,'balance',coalesce(b.balance,0)
    ) order by w.kind,w.name,w.id,m.code)
    into items
    from public.warehouses w join public.materials m on m.org_id=w.org_id
    left join public.technicians t on t.org_id=w.org_id and t.id=w.technician_id
    left join balances b on b.warehouse_id=w.id and b.material_id=m.id
    where w.org_id=org and (p_filter is null or w.id=p_filter)
      and (until_at is null or (m.created_at<until_at and (w.kind='main' or t.created_at<until_at)));

  elsif p_kind='sheets' then
    with entries as (
      select o.id,o.original_filename as filename,o.status,o.technician_name as technician,
        coalesce(o.installation_code||' · '||o.installation_name,'Sin instalación') as installation,
        coalesce(o.sheet_date,(o.created_at at time zone 'America/Bogota')::date) as day,
        coalesce(o.alert_count,0) as alerts,coalesce(p.full_name,s.confirmed_by::text) as confirmed_by
      from public.sheet_overview o
      join public.sheets s on s.org_id=o.org_id and s.id=o.id
      left join public.profiles p on p.org_id=o.org_id and p.id=s.confirmed_by
      where o.org_id=org
    )
    select jsonb_agg(e order by e.day desc,e.id desc) into items
    from entries e where (p_from is null or e.day>=p_from) and (p_to is null or e.day<=p_to);
  else
    raise exception 'INVALID_REPORT';
  end if;
  return jsonb_build_object('rows',coalesce(items,'[]'::jsonb),'sheet_count',included);
end;
$$;

revoke all on function public.report_data(text,uuid,date,date) from public,anon;
grant execute on function public.report_data(text,uuid,date,date) to authenticated;
