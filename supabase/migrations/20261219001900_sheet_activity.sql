-- El cliente solo observa ids pendientes y transiciones de las hojas que ya vio.
create function public.sheet_activity(p_watched uuid[]) returns jsonb
language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object(
    'count',count(*) filter(where status='ready_for_review'),
    'pending',coalesce(jsonb_agg(id order by id) filter(where status='processing'),'[]'),
    'stuck',coalesce(jsonb_agg(id order by id) filter(where status='processing'
      and coalesce(extraction_started_at,created_at)<now()-interval '5 minutes'),'[]'),
    'ready',coalesce(jsonb_agg(id order by id) filter(where id=any(p_watched) and status='ready_for_review'),'[]'),
    'failed',coalesce(jsonb_agg(id order by id) filter(where id=any(p_watched) and status='failed'),'[]')
  ) from public.sheets where org_id=public.current_org_id()
    and (status in ('processing','ready_for_review') or id=any(p_watched));
$$;

-- El reemplazo conserva el encabezado y deja una referencia para reintentos
-- si la transacción terminó pero se perdió la respuesta.
alter table public.sheets add column replaced_by uuid,
  add constraint replacement_same_org foreign key(org_id,replaced_by) references public.sheets(org_id,id),
  add constraint replacement_distinct check(replaced_by is null or (replaced_by<>id and status='discarded'));

create function public.replace_uploaded_sheet(p_previous uuid,p_version integer,p_id uuid,
  p_filename text,p_mime text,p_size bigint,p_hash text,p_allow_duplicate boolean)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  old_sheet public.sheets%rowtype;
  other_id uuid;
  receipt jsonb;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into old_sheet from public.sheets where org_id=org and id=p_previous for update;
  if not found or p_id is null or p_previous=p_id then raise exception 'REPLACEMENT_CONFLICT'; end if;
  if old_sheet.replaced_by=p_id then
    return public.register_uploaded_sheet(p_id,old_sheet.technician_id,p_filename,p_mime,p_size,p_hash,
      true,old_sheet.installation_id,old_sheet.sheet_date);
  end if;
  if old_sheet.review_version is distinct from p_version or
    not (old_sheet.status in ('uploaded','failed','ready_for_review') or
      (old_sheet.status='processing' and coalesce(old_sheet.extraction_started_at,old_sheet.created_at)<now()-interval '5 minutes'))
    or exists(select from public.sheets where id=p_id)
    then raise exception 'REPLACEMENT_CONFLICT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(org::text||':sheet:'||p_hash,0));
  if p_allow_duplicate is not true then
    select id into other_id from public.sheets where org_id=org and id<>p_previous and file_hash=p_hash
      and status<>'discarded' order by created_at,id limit 1;
    if found then return jsonb_build_object('id',other_id,'duplicate',true); end if;
  end if;
  receipt:=public.register_uploaded_sheet(p_id,old_sheet.technician_id,p_filename,p_mime,p_size,p_hash,
    true,old_sheet.installation_id,old_sheet.sheet_date);
  update public.sheets set status='discarded',replaced_by=p_id,review_version=review_version+1
    where id=p_previous and org_id=org;
  return receipt;
end;
$$;
revoke all on function public.sheet_activity(uuid[]),
  public.replace_uploaded_sheet(uuid,integer,uuid,text,text,bigint,text,boolean) from public,anon;
grant execute on function public.sheet_activity(uuid[]),
  public.replace_uploaded_sheet(uuid,integer,uuid,text,text,bigint,text,boolean) to authenticated;

create or replace view public.sheet_overview with (security_invoker=true) as
select s.id,s.org_id,s.original_filename,s.storage_path,s.mime_type,s.status,s.sheet_date,
  s.created_at,s.processing_requested_at,s.extraction_started_at,s.extraction_error,
  t.full_name as technician_name,i.name as installation_name,i.code as installation_code,
  case when jsonb_typeof(s.validation_snapshot->'alerts')='array' then jsonb_array_length(s.validation_snapshot->'alerts')
       when jsonb_typeof(s.validation_snapshot)='array' then jsonb_array_length(s.validation_snapshot)
       else (select sum(cardinality(l.flags))::integer from public.sheet_lines l
             where l.org_id=s.org_id and l.sheet_id=s.id and l.status<>'removed') end as alert_count,
  s.review_version,s.replaced_by,
  case when s.status='ready_for_review' then
    (select case when count(*)=0 then 'empty' when bool_and(l.legibility is not distinct from 'illegible') then 'illegible' end
      from public.sheet_lines l where l.sheet_id=s.id and l.org_id=s.org_id)
  end as reading_issue
from public.sheets s
join public.technicians t on t.id=s.technician_id and t.org_id=s.org_id
left join public.installations i on i.id=s.installation_id and i.org_id=s.org_id;
