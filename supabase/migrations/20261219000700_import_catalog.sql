-- La vista previa solo necesita saber cuáles de los códigos ya existen,
-- incluidos los inactivos. El resultado no determina el tipo de escritura.
create function public.catalog_existing_codes(p_codes text[]) returns text[]
language sql stable security invoker set search_path = pg_catalog as $$
  select array(select code from public.materials
    where org_id = (select public.current_org_id()) and code = any(p_codes));
$$;

create function public.import_catalog(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = pg_catalog as $$
declare
  org uuid := public.current_org_id();
  item record;
  material uuid;
  created integer := 0;
  updated integer := 0;
  rejected jsonb := '[]';
  conflicts integer := 0;
  alias_text text;
  alias_owner_id uuid;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'INVALID_BATCH'; end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'INVALID_BATCH'; end if;

  -- Bloquear siempre en el mismo orden. Contar el resultado real de la
  -- inserción evita depender de una consulta previa y de columnas internas.
  for item in
    select r.*, count(*) over (partition by code) as occurrences
    from jsonb_to_recordset(p_rows) as r(
      "rowNumber" integer, code text, name text, unit text, category text,
      "minStock" numeric, aliases text[]
    ) order by code
  loop
    if item.occurrences > 1 or coalesce(item.code,'') !~ '[^[:space:]]'
      or coalesce(public.normalize_text(item.name),'') = ''
      or coalesce(item.unit,'') !~ '[^[:space:]]'
      or item."minStock" < 0 or item."minStock" >= 1e11
      or exists(select from unnest(item.aliases) a where coalesce(public.normalize_text(a),'') = '')
    then
      rejected := rejected || to_jsonb(item."rowNumber");
      continue;
    end if;

    insert into public.materials(org_id,code,name,unit,category,min_stock)
    values(org,item.code,item.name,item.unit,item.category,item."minStock")
    on conflict(org_id,code) do nothing returning id into material;
    if found then
      created := created + 1;
    else
      update public.materials m
        set name=item.name, unit=item.unit, category=coalesce(item.category,m.category),
            min_stock=coalesce(item."minStock",m.min_stock)
      where m.org_id=org and m.code=item.code returning m.id into strict material;
      updated := updated + 1;
    end if;

    foreach alias_text in array coalesce(item.aliases, array[]::text[]) loop
      insert into public.material_aliases(org_id,material_id,alias,source)
      values(org,material,alias_text,'import')
      on conflict(org_id,normalized_alias) do nothing;
      if not found then
        select material_id into alias_owner_id from public.material_aliases
          where org_id=org and normalized_alias=public.normalize_text(alias_text);
        if alias_owner_id <> material then conflicts := conflicts + 1; end if;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('created',created,'updated',updated,
    'rejected',rejected,'aliasConflicts',conflicts);
end;
$$;

revoke all on function public.catalog_existing_codes(text[]), public.import_catalog(jsonb) from public, anon;
grant execute on function public.catalog_existing_codes(text[]), public.import_catalog(jsonb) to authenticated;
