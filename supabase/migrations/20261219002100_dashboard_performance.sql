-- Acotar el trabajo incluso antes del primer ANALYZE tras un ingreso masivo.
-- También se beneficia la lista de la bodega principal. Se conserva el
-- contrato de search_catalog y la misma búsqueda de la migración 6.
create or replace function public.search_catalog(
  p_search text default '', p_category text default '', p_active boolean default null
)
returns table (
  id uuid, code text, name text, unit text, category text, is_active boolean,
  min_stock numeric, max_reasonable_qty numeric, main_balance numeric
) language sql stable security invoker set search_path=pg_catalog as $$
  with params as materialized (
    select public.current_org_id() org, btrim(p_search) raw, public.normalize_text(p_search) q
  ), balances as materialized (
    select material_id,balance from public.stock_balances
    where org_id=(select org from params) and warehouse_id=(
      select id from public.warehouses where org_id=(select org from params) and kind='main'
    )
  )
  select m.id,m.code,m.name,m.unit,m.category,m.is_active,m.min_stock,
         m.max_reasonable_qty,coalesce(b.balance,0)
  from params p join public.materials m on m.org_id=p.org
  left join balances b on b.material_id=m.id
  where (p_active is null or m.is_active=p_active)
    and (p_category='' or m.category=p_category)
    and (p.raw='' or strpos(lower(m.code),lower(p.raw))>0
      or (p.q<>'' and m.normalized_name like '%'||p.q||'%'))
  order by m.code;
$$;

create or replace function public.dashboard_summary() returns jsonb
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
  ), latest as materialized (
    select id,created_at,movement_type,quantity,material_id,warehouse_id,sheet_id,org_id
    from public.inventory_movements where org_id=(select id from company)
    order by created_at desc,id desc limit 10
  ), recent as (
    select v.id,v.created_at,v.movement_type,v.quantity,m.unit,
           m.name as material_name,w.name as warehouse_name,v.sheet_id
    from latest v
    join public.materials m on m.id=v.material_id and m.org_id=v.org_id
    join public.warehouses w on w.id=v.warehouse_id and w.org_id=v.org_id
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
