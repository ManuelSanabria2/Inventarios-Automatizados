-- El conteo y la lista paginada usan la misma definición, incluso para
-- materiales que nunca han tenido movimientos (saldo principal cero).
create function public.low_stock_catalog(p_search text default '')
returns table (
  id uuid, code text, name text, unit text, category text, is_active boolean,
  min_stock numeric, max_reasonable_qty numeric, main_balance numeric
) language sql stable security invoker set search_path=pg_catalog as $$
  select c.* from public.search_catalog(p_search) c
  where c.min_stock is not null and c.main_balance <= c.min_stock;
$$;

create function public.dashboard_summary() returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$
  with company as (
    select id,name from public.organizations where id=(select public.current_org_id())
  ), totals as (
    select count(*) filter(where status='ready_for_review') as review,
           count(*) filter(where status='failed') as failed
    from public.sheets where org_id=(select id from company)
      and status in ('ready_for_review','failed')
  ), consumption as (
    -- La fecha de registro determina la ventana. Una anulación elimina
    -- el consumo original del ranking, incluso en el límite de la ventana.
    select v.material_id, -sum(v.quantity) as quantity
    from public.inventory_movements v
    join public.sheets s on s.org_id=v.org_id and s.id=v.sheet_id
    where v.org_id=(select id from company) and v.movement_type='consumption'
      and v.created_at between now()-interval '30 days' and now()
      and s.status='confirmed'
    group by v.material_id
  ), popular as (
    select m.id,m.code,m.name,m.unit,c.quantity
    from consumption c join public.materials m on m.id=c.material_id
    where m.org_id=(select id from company)
    order by c.quantity desc,m.code limit 5
  ), recent as (
    select id,created_at,movement_type,quantity,unit,material_name,warehouse_name,sheet_id
    from public.movement_history where org_id=(select id from company)
    order by created_at desc,id desc limit 10
  )
  select jsonb_build_object(
    'organization',company.name,
    'has_catalog',exists(select from public.materials where org_id=company.id),
    'review',totals.review,'failed',totals.failed,
    'low',(select count(*) from public.low_stock_catalog()),
    'negative',(select count(*) from public.technician_overview
                where org_id=company.id and has_negative),
    'popular',coalesce((select jsonb_agg(p order by p.quantity desc,p.code) from popular p),'[]'),
    'recent',coalesce((select jsonb_agg(r order by r.created_at desc,r.id desc) from recent r),'[]')
  ) from company cross join totals;
$$;

revoke all on function public.low_stock_catalog(text), public.dashboard_summary() from public, anon;
grant execute on function public.low_stock_catalog(text), public.dashboard_summary() to authenticated;
