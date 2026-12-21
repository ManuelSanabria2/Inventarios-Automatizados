-- Parámetros separados para que comas, paréntesis y comodines en códigos
-- o categorías se interpreten como texto y no como filtros de PostgREST.
create function public.search_catalog(
  p_search text default '', p_category text default '', p_active boolean default null
) returns table (
  id uuid, code text, name text, unit text, category text, is_active boolean,
  min_stock numeric, max_reasonable_qty numeric, main_balance numeric
) language sql stable security invoker set search_path = pg_catalog as $$
  with params as (
    select public.current_org_id() org, btrim(p_search) raw, public.normalize_text(p_search) q
  )
  select m.id, m.code, m.name, m.unit, m.category, m.is_active, m.min_stock,
         m.max_reasonable_qty, coalesce(s.balance, 0)
  from params p
  join public.materials m on m.org_id = p.org
  left join public.warehouses w on w.org_id = m.org_id and w.kind = 'main'
  left join public.stock_balances s on s.org_id = m.org_id
    and s.material_id = m.id and s.warehouse_id = w.id
  where (p_active is null or m.is_active = p_active)
    and (p_category = '' or m.category = p_category)
    and (p.raw = '' or strpos(lower(m.code), lower(p.raw)) > 0
         or (p.q <> '' and m.normalized_name like '%' || p.q || '%'))
  order by m.code;
$$;

create function public.material_categories() returns text[]
language sql stable security invoker set search_path = pg_catalog as $$
  select array(select distinct category from public.materials
    where org_id = (select public.current_org_id()) and btrim(category) <> ''
    order by category);
$$;

create function public.material_balances(p_material_id uuid)
returns table(warehouse_id uuid, warehouse_name text, kind text, balance numeric)
language sql stable security invoker set search_path = pg_catalog as $$
  select w.id, w.name, w.kind, coalesce(s.balance, 0)
  from public.materials m join public.warehouses w on w.org_id = m.org_id
  left join public.stock_balances s on s.org_id = m.org_id
    and s.material_id = m.id and s.warehouse_id = w.id
  where m.org_id = (select public.current_org_id()) and m.id = p_material_id
  order by w.kind, w.name, w.id;
$$;

revoke all on function public.search_catalog(text,text,boolean),
  public.material_categories(), public.material_balances(uuid) from public, anon;
grant execute on function public.search_catalog(text,text,boolean),
  public.material_categories(), public.material_balances(uuid) to authenticated;

-- Incluye inactivos, que también reservan sus alias.
create function public.alias_owner(p_alias text)
returns table(material_id uuid, code text, name text)
language sql stable security invoker set search_path = pg_catalog as $$
  select m.id, m.code, m.name
  from public.material_aliases a join public.materials m
    on m.org_id = a.org_id and m.id = a.material_id
  where a.org_id = (select public.current_org_id())
    and a.normalized_alias = public.normalize_text(p_alias);
$$;
revoke all on function public.alias_owner(text) from public, anon;
grant execute on function public.alias_owner(text) to authenticated;

-- Permite omitir estos campos en los tipos de inserción de Supabase.
-- Los triggers BEFORE siempre los calculan antes de evaluar los CHECK.
alter table public.materials alter column normalized_name set default '';
alter table public.material_aliases alter column normalized_alias set default '';
