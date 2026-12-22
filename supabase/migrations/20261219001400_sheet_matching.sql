-- Mantener el contrato de la RPC. Trigramas idénticos no implican igualdad
-- literal (p. ej., la puntuación puede ser distinta).
create or replace function public.match_materials(p_text text,p_limit int default 3)
returns table(material_id uuid,code text,name text,unit text,score real,matched_on text)
language sql stable security definer set search_path=pg_catalog as $$
  with params as (
    select public.current_org_id() org, public.normalize_text(p_text) q
  ), hits as (
    select m.id, m.normalized_name=q as exact,
      extensions.similarity(m.normalized_name,q) s,'name' via
    from public.materials m join params on m.org_id=org
    where m.is_active and q<>'' and (m.normalized_name=q or m.normalized_name operator(extensions.%) q)
    union all
    select a.material_id, a.normalized_alias=q,
      extensions.similarity(a.normalized_alias,q) s,'alias'
    from public.material_aliases a join params on a.org_id=org
    where q<>'' and (a.normalized_alias=q or a.normalized_alias operator(extensions.%) q)
  ), best as (
    select distinct on (id) * from hits order by id,exact desc,s desc,via desc
  )
  select m.id,m.code,m.name,m.unit,case when b.exact then 1::real else b.s end,b.via
  from best b join public.materials m on m.id=b.id
  where m.is_active and m.org_id=public.current_org_id()
  order by b.exact desc,b.s desc,m.code limit greatest(0,coalesce(p_limit,3));
$$;

-- Una ida a PostgREST por hoja. Las búsquedas de cada renglón y los ajustes
-- comparten la misma instantánea, sin descargar el catálogo del contratista.
create function public.sheet_matching_context(
  p_id uuid,p_started_at timestamptz,p_texts text[],p_codes text[]
) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select jsonb_build_object(
    'settings',jsonb_build_object('match_auto_threshold',o.match_auto_threshold,
        'match_review_threshold',o.match_review_threshold),
    'materials',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'code',m.code,'name',m.name,
        'unit',m.unit,'is_active',m.is_active))
      from public.materials m where m.org_id=s.org_id and m.is_active and m.code=any(p_codes)
    ),'[]'::jsonb),
    'hits',coalesce((
      select jsonb_agg(coalesce((
        select jsonb_agg(to_jsonb(h)||jsonb_build_object('exact_alias',exists(
          select from public.material_aliases a where a.org_id=s.org_id
            and a.material_id=h.material_id and a.normalized_alias=public.normalize_text(line.description)
        )))
        from public.match_materials(line.description,3) h
      ),'[]'::jsonb) order by line.n)
      from unnest(p_texts) with ordinality line(description,n)
    ),'[]'::jsonb)
  )
  from public.sheets s join public.org_settings o on o.org_id=s.org_id
  where s.id=p_id and s.org_id=public.current_org_id() and s.status='processing'
    and s.extraction_started_at=p_started_at;
$$;
revoke all on function public.sheet_matching_context(uuid,timestamptz,text[],text[]) from public,anon;
grant execute on function public.sheet_matching_context(uuid,timestamptz,text[],text[]) to authenticated;

create or replace function public.finish_sheet_extraction(p_id uuid,p_started_at timestamptz,p_result jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  selected_id uuid;
begin
  if org is null then raise exception 'NOT_AUTHENTICATED'; end if;
  perform from public.sheets where org_id=org and id=p_id and status='processing'
    and extraction_started_at=p_started_at for update;
  if not found then return false; end if;

  if jsonb_typeof(p_result->'lines') is distinct from 'array'
     or jsonb_typeof(p_result->'header') is distinct from 'object'
     or jsonb_typeof(p_result->'sheet_quality') is distinct from 'object'
     then raise exception 'INVALID_EXTRACTION'; end if;

  if exists(
    select from jsonb_array_elements(p_result->'lines') line
    cross join lateral (select line->'match' as r) resolution
    where coalesce(r->>'status','') not in ('ok','needs_review','unmatched')
      or (r->>'status'='ok') <> (r->>'materialId' is not null)
      or jsonb_typeof(r->'score') is distinct from 'number'
      or (r->>'score')::numeric not between 0 and 1
      or jsonb_typeof(r->'candidates') is distinct from 'array'
      or jsonb_array_length(r->'candidates')>3
      or jsonb_typeof(r->'flags') is distinct from 'array'
      or ((r->'flags') ? 'DIMENSION_MISMATCH' and
          (r->>'status'='ok' or (r->>'score')::numeric>0.60))
      or (line->>'legibility'='illegible' and r->>'status'='ok')
  ) then raise exception 'INVALID_RESOLUTION'; end if;

  -- Si se desactivó un material durante la lectura, fallar el lote completo.
  for selected_id in
    select distinct (line#>>'{match,materialId}')::uuid from jsonb_array_elements(p_result->'lines') line
      where line#>>'{match,materialId}' is not null order by 1
  loop
    perform from public.materials where org_id=org and id=selected_id and is_active for share;
    if not found then raise exception 'INVALID_MATERIAL'; end if;
  end loop;

  insert into public.sheet_lines(org_id,sheet_id,line_no,page,raw_text,raw_quantity_text,
    raw_unit,quantity,unit,model_confidence,legibility,material_id,match_score,match_method,candidates,status,flags)
  select org,p_id,position_no,(line->>'page')::integer,line->>'description',line->>'quantity_text',
    line->>'unit',(line->>'quantity')::numeric,line->>'unit',(line->>'confidence')::numeric,
    line->>'legibility',(r->>'materialId')::uuid,(r->>'score')::numeric,r->>'method',r->'candidates',
    r->>'status',array(select jsonb_array_elements_text(r->'flags'))
  from jsonb_array_elements(p_result->'lines') with ordinality as items(line,position_no)
  cross join lateral (select line->'match' as r) resolution;

  update public.sheets set status='ready_for_review', extraction_finished_at=clock_timestamp(),
    header_extracted=p_result->'header',quality_notes=p_result->'sheet_quality',extraction_error=null
    where org_id=org and id=p_id;
  return true;
end;
$$;
