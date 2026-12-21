create table public.sheets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  technician_id uuid not null,
  installation_id uuid,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null check (file_size >= 0),
  file_hash text not null,
  status text not null default 'uploaded' check (status in
    ('uploaded','processing','ready_for_review','confirmed','voided','discarded','failed')),
  extraction_model text,
  extraction_started_at timestamptz,
  extraction_finished_at timestamptz,
  extraction_error text,
  header_extracted jsonb,
  quality_notes jsonb,
  validation_snapshot jsonb,
  sheet_date date,
  notes text,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  confirmed_by uuid references auth.users,
  confirmed_at timestamptz,
  voided_by uuid references auth.users,
  voided_at timestamptz,
  void_reason text,
  unique(org_id,id),
  foreign key(org_id,technician_id) references public.technicians(org_id,id),
  foreign key(org_id,installation_id) references public.installations(org_id,id)
);

create index sheets_status on public.sheets(org_id,status);
create index sheets_hash on public.sheets(org_id,file_hash);
create index sheets_tech on public.sheets(org_id,technician_id,created_at);

alter table public.inventory_movements add foreign key(org_id,sheet_id)
  references public.sheets(org_id,id);

create table public.sheet_lines (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null,
  org_id uuid not null references public.organizations,
  line_no integer not null,
  page integer not null default 1,
  raw_text text not null,
  raw_quantity_text text not null default '',
  raw_unit text,
  model_confidence numeric,
  legibility text,
  quantity numeric(14,3),
  unit text,
  material_id uuid,
  match_score numeric,
  match_method text,
  candidates jsonb not null default '[]',
  status text not null default 'unmatched' check (status in ('ok','needs_review','unmatched','removed')),
  flags text[] not null default '{}',
  user_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(sheet_id,line_no),
  foreign key(org_id,sheet_id) references public.sheets(org_id,id),
  foreign key(org_id,material_id) references public.materials(org_id,id)
);

create trigger lines_updated before update on public.sheet_lines
for each row execute function public.set_updated_at();

create table public.material_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  name text not null,
  trigger_material_id uuid,
  trigger_category text check (trigger_category ~ '[^[:space:]]'),
  required_material_id uuid not null,
  mode text not null check (mode in ('min_fixed','per_trigger_unit')),
  value numeric(14,3) not null check (value > 0 and value <> 'NaN'),
  severity text not null check (severity in ('warning','error')),
  is_active boolean not null default true,
  check (num_nonnulls(trigger_material_id,trigger_category)=1),
  foreign key(org_id,trigger_material_id) references public.materials(org_id,id),
  foreign key(org_id,required_material_id) references public.materials(org_id,id)
);

insert into storage.buckets(id,name,public) values ('sheet-files','sheet-files',false)
on conflict(id) do update set public=false;

-- El propietario de las RPC es el único que puede cerrar o anular hojas.
create function public.guard_sheet() returns trigger language plpgsql
set search_path=pg_catalog as $$
begin
  if tg_op <> 'INSERT' and old.status in ('confirmed','voided') then
    if tg_op='DELETE' or old.status='voided' or new.status <> 'voided' then
      raise exception 'SHEET_LOCKED';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if new.status in ('confirmed','voided') and current_user <> pg_get_userbyid(
    (select relowner from pg_class where oid=tg_relid)
  ) then raise exception 'SHEET_LOCKED'; end if;
  return new;
end;
$$;

create trigger guard_sheet before insert or update or delete on public.sheets
for each row execute function public.guard_sheet();

create function public.guard_sheet_line() returns trigger language plpgsql
set search_path=pg_catalog as $$
declare parent uuid;
begin
  if tg_op='UPDATE' and new.sheet_id <> old.sheet_id then raise exception 'INVALID_LINE'; end if;
  parent := case when tg_op='DELETE' then old.sheet_id else new.sheet_id end;
  perform 1 from public.sheets where id=parent and status not in ('confirmed','voided') for update;
  if not found then raise exception 'SHEET_LOCKED'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;

create trigger guard_sheet_line before insert or update or delete on public.sheet_lines
for each row execute function public.guard_sheet_line();

revoke truncate,trigger on public.sheets,public.sheet_lines from public,anon,authenticated;

create function public.match_materials(p_text text,p_limit int default 3)
returns table(material_id uuid,code text,name text,unit text,score real,matched_on text)
language sql stable security definer set search_path=pg_catalog as $$
  with params as (
    select public.current_org_id() org, public.normalize_text(p_text) q
  ), hits as (
    select m.id, extensions.similarity(m.normalized_name,q) s,'name' via
    from public.materials m join params on m.org_id=org
    where m.is_active and q <> '' and m.normalized_name operator(extensions.%) q
    union all
    select a.material_id,extensions.similarity(a.normalized_alias,q),'alias'
    from public.material_aliases a join params on a.org_id=org
    where q <> '' and a.normalized_alias operator(extensions.%) q
  ), best as (
    select distinct on (id) * from hits order by id,s desc,via desc
  )
  select m.id,m.code,m.name,m.unit,b.s,b.via
  from best b join public.materials m on m.id=b.id
  where m.is_active order by b.s desc,m.code limit greatest(0,coalesce(p_limit,3));
$$;

create function public.confirm_sheet(p_sheet_id uuid,p_lines jsonb,p_force_negative boolean,p_validation_snapshot jsonb)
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
    select coalesce(sum(quantity),0) into available from public.inventory_movements
      where org_id=org and warehouse_id=wh and material_id=r.material_id;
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

create function public.void_sheet(p_sheet_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  org uuid := public.current_org_id();
  mid uuid;
  n int;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if coalesce(p_reason,'') !~ '[^[:space:]]' then raise exception 'REASON_REQUIRED'; end if;
  perform 1 from public.sheets where org_id=org and id=p_sheet_id and status='confirmed' for update;
  if not found then raise exception 'SHEET_NOT_VOIDABLE'; end if;
  for mid in select distinct material_id from public.inventory_movements
    where org_id=org and sheet_id=p_sheet_id and movement_type='consumption' order by material_id
  loop
    perform pg_advisory_xact_lock(hashtextextended(org::text || ':' || mid::text,0));
  end loop;
  insert into public.inventory_movements(org_id,warehouse_id,material_id,quantity,movement_type,sheet_id,installation_id,created_by,reason)
  select org,warehouse_id,material_id,-quantity,'consumption_reversal',sheet_id,installation_id,auth.uid(),p_reason
  from public.inventory_movements where org_id=org and sheet_id=p_sheet_id and movement_type='consumption';
  get diagnostics n = row_count;
  if n=0 then raise exception 'SHEET_NOT_VOIDABLE'; end if;
  update public.sheets set status='voided',voided_by=auth.uid(),voided_at=clock_timestamp(),void_reason=p_reason
  where id=p_sheet_id;
  return jsonb_build_object('sheet_id',p_sheet_id,'movements',n);
end;
$$;

revoke all on function public.match_materials(text,int), public.confirm_sheet(uuid,jsonb,boolean,jsonb),
  public.void_sheet(uuid,text) from public,anon;
grant execute on function public.match_materials(text,int), public.confirm_sheet(uuid,jsonb,boolean,jsonb),
  public.void_sheet(uuid,text) to authenticated;
