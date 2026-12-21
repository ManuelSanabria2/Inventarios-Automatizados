-- La subida y la solicitud de lectura son dos pasos recuperables.
-- Solo el procesador de extracción puede indicar que la lectura comenzó.
alter table public.sheets add column processing_requested_at timestamptz;
create index sheets_recent on public.sheets(org_id,created_at desc,id desc);
create index sheets_processing_requests on public.sheets(created_by,processing_requested_at)
  where processing_requested_at is not null;

create function public.register_uploaded_sheet(
  p_id uuid, p_technician uuid, p_filename text, p_mime text, p_size bigint,
  p_hash text, p_allow_duplicate boolean, p_installation uuid default null, p_date date default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  object_path text;
  existing public.sheets%rowtype;
  other_id uuid;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_size is null or p_size<=0
     or p_mime is null or p_mime not in ('image/jpeg','application/pdf')
     or coalesce(p_filename,'') !~ '[^[:space:]]' then raise exception 'INVALID_FILE'; end if;
  object_path:=org::text||'/'||p_id::text||'/original.'||
    case when p_mime='application/pdf' then 'pdf' else 'jpg' end;

  -- Dos pestañas con el mismo archivo no pueden omitir el aviso por una carrera.
  perform pg_advisory_xact_lock(hashtextextended(org::text||':sheet:'||p_hash,0));
  select * into existing from public.sheets where org_id=org and id=p_id;
  if found then
    if existing.file_hash<>p_hash or existing.storage_path<>object_path
      or existing.file_size<>p_size or existing.technician_id<>p_technician
      or existing.installation_id is distinct from p_installation
      or existing.sheet_date is distinct from p_date or existing.created_by<>auth.uid()
      then raise exception 'SHEET_ID_CONFLICT'; end if;
    return jsonb_build_object('id',p_id,'duplicate',false);
  end if;
  if not exists(select from storage.objects where bucket_id='sheet-files' and name=object_path) then
    raise exception 'MISSING_OBJECT';
  end if;
  if not exists(select from public.technician_overview where org_id=org and id=p_technician
    and (is_active or item_count>0)) then raise exception 'INVALID_TECHNICIAN'; end if;
  if p_installation is not null and not exists(select from public.installations
     where org_id=org and id=p_installation and status='open') then raise exception 'INVALID_INSTALLATION'; end if;
  if p_allow_duplicate is not true then
    select id into other_id from public.sheets where org_id=org and file_hash=p_hash
      order by created_at,id limit 1;
    if found then return jsonb_build_object('id',other_id,'duplicate',true); end if;
  end if;
  insert into public.sheets(id,org_id,technician_id,installation_id,sheet_date,storage_path,
    original_filename,mime_type,file_size,file_hash,status,created_by)
  values(p_id,org,p_technician,p_installation,p_date,object_path,p_filename,p_mime,p_size,p_hash,'uploaded',auth.uid());
  return jsonb_build_object('id',p_id,'duplicate',false);
end;
$$;

create function public.request_sheet_processing(p_id uuid) returns text
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  actor uuid:=auth.uid();
  item public.sheets%rowtype;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':processing',0));
  select * into item from public.sheets where org_id=org and id=p_id and created_by=actor for update;
  if not found then raise exception 'SHEET_NOT_FOUND'; end if;
  if item.status<>'uploaded' then return item.status; end if;
  if item.processing_requested_at is null then
    if (select count(*) from public.sheets where created_by=actor
      and processing_requested_at>now()-interval '1 minute')>=60 then raise exception 'RATE_LIMIT'; end if;
    update public.sheets set processing_requested_at=clock_timestamp() where id=p_id and org_id=org;
  end if;
  return 'queued';
end;
$$;

create view public.sheet_overview with (security_invoker=true) as
select s.id,s.org_id,s.original_filename,s.storage_path,s.mime_type,s.status,s.sheet_date,
  s.created_at,s.processing_requested_at,s.extraction_started_at,s.extraction_error,
  t.full_name as technician_name,i.name as installation_name,i.code as installation_code,
  case when jsonb_typeof(s.validation_snapshot->'alerts')='array' then jsonb_array_length(s.validation_snapshot->'alerts')
       when jsonb_typeof(s.validation_snapshot)='array' then jsonb_array_length(s.validation_snapshot)
       else (select sum(cardinality(l.flags))::integer from public.sheet_lines l
             where l.org_id=s.org_id and l.sheet_id=s.id and l.status<>'removed') end as alert_count
from public.sheets s
join public.technicians t on t.id=s.technician_id and t.org_id=s.org_id
left join public.installations i on i.id=s.installation_id and i.org_id=s.org_id;
revoke all on public.sheet_overview from public,anon,authenticated;
grant select on public.sheet_overview to authenticated;
revoke all on function public.register_uploaded_sheet(uuid,uuid,text,text,bigint,text,boolean,uuid,date),
  public.request_sheet_processing(uuid) from public,anon;
grant execute on function public.register_uploaded_sheet(uuid,uuid,text,text,bigint,text,boolean,uuid,date),
  public.request_sheet_processing(uuid) to authenticated;
