-- Registro de avance, sin saldos. El UUID original se conserva al volver
-- a seleccionar el archivo, aunque otro navegador proponga un UUID distinto.
create table public.stock_imports (
  org_id uuid not null references public.organizations,
  import_id uuid not null,
  reference text not null check (reference ~ '[^[:space:]]' and length(reference) <= 200),
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  plan_hash text not null check (plan_hash ~ '^[0-9a-f]{64}$'),
  total_batches integer not null check (total_batches between 1 and 5000),
  completed_batches integer not null default 0 check (completed_batches between 0 and total_batches),
  applied_rows integer not null default 0 check (applied_rows between 0 and 5000),
  created_at timestamptz not null default now(),
  primary key (org_id, import_id),
  unique (org_id, file_hash, reference)
);
alter table public.stock_imports enable row level security;
revoke all on public.stock_imports from public, anon, authenticated;
grant select on public.stock_imports to authenticated;
create policy stock_imports_read on public.stock_imports for select to authenticated
  using (org_id = (select public.current_org_id()));

create function public.stock_import_materials(p_codes text[])
returns table(id uuid, code text, name text, unit text, is_active boolean)
language sql stable security invoker set search_path=pg_catalog as $$
  select m.id,m.code,m.name,m.unit,m.is_active
  from public.materials m where m.org_id=(select public.current_org_id()) and m.code=any(p_codes);
$$;

create function public.import_stock_batch(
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
revoke all on function public.stock_import_materials(text[]),
  public.import_stock_batch(uuid,text,text,text,integer,integer,jsonb) from public, anon;
grant execute on function public.stock_import_materials(text[]),
  public.import_stock_batch(uuid,text,text,text,integer,integer,jsonb) to authenticated;
