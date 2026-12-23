-- Los triggers se ejecutan al cambiar filas. No necesitan ser RPC públicas.
revoke execute on function public.set_updated_at(), public.normalize_material_name(),
  public.normalize_material_alias(), public.initialize_organization(),
  public.create_technician_warehouse(), public.guard_sheet(), public.guard_sheet_line(),
  public.reject_movement_change() from public, anon, authenticated;
revoke execute on function public.normalize_text(text),public.immutable_unaccent(text) from public,anon;
grant execute on function public.normalize_text(text),public.immutable_unaccent(text) to authenticated;

-- La cámara convierte las imágenes y miniaturas a JPEG antes del envío.
update storage.buckets set public=false,
  file_size_limit=least(coalesce(file_size_limit,15728640),15728640),
  allowed_mime_types=array['image/jpeg','application/pdf']
where id='sheet-files';

-- Una fila por usuario y ventana. El cliente no puede borrar ni reiniciar la cuota.
create table inventory_private.import_limits (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check(scope in ('action','write')),
  requests timestamptz[] not null,
  primary key(user_id,scope)
);
alter table inventory_private.import_limits enable row level security;
revoke all on inventory_private.import_limits from public,anon,authenticated;

create function public.take_import_slot(p_scope text) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare
  actor uuid:=auth.uid();
  org uuid:=public.current_org_id();
  recent timestamptz[];
  stamp timestamptz;
  capacity integer:=case p_scope when 'action' then 60 when 'write' then 30 end;
begin
  if actor is null or org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if capacity is null then raise exception 'INVALID_SCOPE'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':import:'||p_scope,0));
  stamp:=clock_timestamp();
  select array_agg(t) into recent from inventory_private.import_limits l,
    unnest(l.requests) t where l.user_id=actor and l.scope=p_scope and t>stamp-interval '1 minute';
  if cardinality(recent)>=capacity then return false; end if;
  insert into inventory_private.import_limits(org_id,user_id,scope,requests)
    values(org,actor,p_scope,array_append(recent,stamp))
    on conflict(user_id,scope) do update set requests=excluded.requests,org_id=excluded.org_id;
  return true;
end;
$$;
revoke all on function public.take_import_slot(text) from public,anon;
grant execute on function public.take_import_slot(text) to authenticated;

-- La cuota de escritura también se aplica al invocar directamente las RPC.
create or replace function public.import_catalog(p_rows jsonb) returns jsonb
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
  if not public.take_import_slot('write') then raise exception 'RATE_LIMIT'; end if;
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

create or replace function public.import_stock_batch(
  p_import_id uuid, p_reference text, p_file_hash text, p_plan_hash text,
  p_batch integer, p_total integer, p_items jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  receipt public.stock_imports%rowtype;
  items jsonb;
  outcome text;
  ref text := btrim(p_reference);
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.take_import_slot('write') then raise exception 'RATE_LIMIT'; end if;
  if coalesce(ref,'') !~ '[^[:space:]]' then raise exception 'REFERENCE_REQUIRED'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'INVALID_BATCH'; end if;
  if jsonb_array_length(p_items) not between 1 and 500
    or p_batch is null or p_total is null or p_batch not between 1 and p_total
    or p_total not between 1 and 5000 then raise exception 'INVALID_BATCH'; end if;

  if p_batch=1 then
    insert into public.stock_imports(org_id,import_id,reference,file_hash,plan_hash,total_batches)
    values(org,p_import_id,ref,p_file_hash,p_plan_hash,p_total)
    on conflict(org_id,file_hash,reference) do nothing;
  end if;

  -- La restricción única serializa las altas simultáneas. Este bloqueo
  -- serializa los reintentos y las continuaciones de la misma remisión.
  select * into receipt from public.stock_imports
  where org_id=org and file_hash=p_file_hash and reference=ref for update;
  if not found then raise exception 'OUT_OF_ORDER'; end if;
  if receipt.completed_batches=receipt.total_batches then
    outcome := 'duplicate';
  elsif receipt.plan_hash is distinct from p_plan_hash or receipt.total_batches<>p_total then
    outcome := 'changed';
  elsif p_batch<=receipt.completed_batches then
    outcome := 'previous';
  elsif p_batch<>receipt.completed_batches+1 then
    raise exception 'OUT_OF_ORDER';
  else
    -- Comprobar de nuevo código, identificador, unidad y estado bajo bloqueo.
    -- post_stock_in valida las cantidades y toma los bloqueos del libro.
    select jsonb_agg(jsonb_build_object('material_id',checked.id,'quantity',checked.quantity))
    into items from (
      select m.id,x.quantity
      from jsonb_to_recordset(p_items) x(material_id uuid,code text,unit text,quantity numeric)
      join public.materials m on m.org_id=org and m.id=x.material_id
        and m.code=x.code and m.unit=x.unit and m.is_active
      order by m.id for share of m
    ) checked;
    if coalesce(jsonb_array_length(items),0)<>jsonb_array_length(p_items) then
      raise exception 'INVALID_MATERIAL';
    end if;
    if (select count(distinct item->>'material_id') from jsonb_array_elements(items) item)
        <> jsonb_array_length(items) then raise exception 'DUPLICATE_CODE'; end if;

    perform public.post_stock_in(items, format('%s [import:%s] [lote:%s/%s]',
      ref,receipt.import_id,p_batch,p_total));

    update public.stock_imports set completed_batches=p_batch,
      applied_rows=applied_rows+jsonb_array_length(items)
    where org_id=org and import_id=receipt.import_id returning * into receipt;
    outcome := 'applied';
  end if;
  return jsonb_build_object('outcome',outcome,'importId',receipt.import_id,
    'completed',receipt.completed_batches,'total',receipt.total_batches,'appliedRows',receipt.applied_rows);
end;
$$;
