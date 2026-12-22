drop function public.request_sheet_processing(uuid);
drop index public.sheets_processing_requests;

-- Solo la RPC puede cambiar la ventana. Se conservan como máximo 20
-- marcas por usuario, sin nombres de archivos ni texto de las hojas.
create table public.extraction_limits (
  user_id uuid primary key references auth.users on delete cascade,
  org_id uuid not null references public.organizations on delete cascade,
  requests timestamptz[] not null
);
alter table public.extraction_limits enable row level security;
revoke all on public.extraction_limits from public, anon, authenticated;

create function public.start_sheet_extraction(p_id uuid, p_model text)
returns table(outcome text, started_at timestamptz, storage_path text, mime_type text,
              file_size bigint, file_hash text)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  actor uuid:=auth.uid();
  org uuid:=public.current_org_id();
  recent timestamptz[];
  stamp timestamptz;
begin
  if actor is null or org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||':processing',0));
  stamp:=clock_timestamp();
  select array_agg(t) into recent from public.extraction_limits l,
    unnest(l.requests) t where l.user_id=actor and t>stamp-interval '1 minute';
  if cardinality(recent)>=20 then
    outcome:='RATE_LIMIT';
    return next;
    return;
  end if;
  insert into public.extraction_limits(user_id,org_id,requests)
    values(actor,org,array_append(recent,stamp))
    on conflict(user_id) do update set requests=excluded.requests,org_id=excluded.org_id;

  -- Una lectura caducada se recupera en el mismo UPDATE. La marca de tiempo
  -- de PostgreSQL identifica el intento hasta que se guarde su resultado.
  update public.sheets s set status='processing',processing_requested_at=stamp,
    extraction_started_at=stamp,extraction_finished_at=null,extraction_error=null,
    extraction_model=p_model
  where s.id=p_id and s.org_id=org and (
    s.status in ('uploaded','failed') or
    (s.status='processing' and coalesce(s.extraction_started_at,s.created_at)<stamp-interval '5 minutes')
  )
  returning s.extraction_started_at,s.storage_path,s.mime_type,s.file_size,s.file_hash
    into started_at,storage_path,mime_type,file_size,file_hash;
  if found then outcome:='STARTED';
  elsif exists(select from public.sheets s where s.id=p_id and s.org_id=org)
    then outcome:='CONFLICT';
  else outcome:='NOT_FOUND';
  end if;
  return next;
end;
$$;

create function public.finish_sheet_extraction(p_id uuid,p_started_at timestamptz,p_result jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if jsonb_typeof(p_result->'lines') is distinct from 'array'
     or jsonb_typeof(p_result->'header') is distinct from 'object'
     or jsonb_typeof(p_result->'sheet_quality') is distinct from 'object'
     then raise exception 'INVALID_EXTRACTION'; end if;
  update public.sheets set status='ready_for_review', extraction_finished_at=clock_timestamp(),
    header_extracted=p_result->'header',quality_notes=p_result->'sheet_quality',extraction_error=null
    where org_id=org and id=p_id and status='processing' and extraction_started_at=p_started_at;
  if not found then return false; end if;

  -- La numeración impresa puede reiniciar en cada página. line_no es único en la hoja.
  insert into public.sheet_lines(org_id,sheet_id,line_no,page,raw_text,raw_quantity_text,
    raw_unit,quantity,unit,model_confidence,legibility,status)
  select org,p_id,position_no,(line->>'page')::integer,line->>'description',line->>'quantity_text',
    line->>'unit',(line->>'quantity')::numeric,line->>'unit',(line->>'confidence')::numeric,
    line->>'legibility','unmatched'
  from jsonb_array_elements(p_result->'lines') with ordinality as items(line,position_no);
  return true;
end;
$$;
revoke all on function public.start_sheet_extraction(uuid,text),
  public.finish_sheet_extraction(uuid,timestamptz,jsonb) from public,anon;
grant execute on function public.start_sheet_extraction(uuid,text),
  public.finish_sheet_extraction(uuid,timestamptz,jsonb) to authenticated;
