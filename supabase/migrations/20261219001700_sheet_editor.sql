-- Versión común para encabezado y líneas. Los originales de extracción no se sobrescriben.
alter table public.sheets add column review_version integer not null default 0,
  add column last_review_request uuid;
alter table public.sheet_lines add column reviewed boolean not null default false,
  add column draft_quantity text;

-- Solo las candidatas del encabezado elegido. La hoja en edición nunca se compara consigo misma.
create function public.review_inputs(p_id uuid, p_header jsonb, p_catalog boolean)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  with target as (
    select * from public.sheets where id=p_id and org_id=public.current_org_id()
  ), history as (
    select l.material_id,jsonb_agg(l.quantity) samples from target s
    join public.sheets h on h.org_id=s.org_id and h.status='confirmed' and h.id<>s.id
    join public.sheet_lines l on l.sheet_id=h.id and l.org_id=s.org_id
    where p_catalog and l.status<>'removed' and l.quantity>0 and l.material_id is not null
    group by l.material_id
  )
  select jsonb_build_object(
    'catalog',case when p_catalog then coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'code',m.code,'name',m.name,'unit',m.unit,
        'category',m.category,'is_active',m.is_active,'max_reasonable_qty',m.max_reasonable_qty,
        'history',coalesce(h.samples,'[]')) order by m.name,m.id)
      from public.materials m left join history h on h.material_id=m.id
      where m.org_id=s.org_id
    ),'[]') else '[]'::jsonb end,
    'balances',coalesce((select jsonb_object_agg(b.material_id,b.balance)
      from public.stock_balances b where b.org_id=s.org_id and b.warehouse_id=w.id),'{}'),
    'existingSheets',coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'file_hash',case when c.file_hash=s.file_hash then s.file_hash else '' end,
        'sheet_date',c.sheet_date,'technician_id',c.technician_id,'installation_id',c.installation_id,
        'material_ids',array(select distinct l.material_id from public.sheet_lines l where l.sheet_id=c.id
          and l.org_id=s.org_id and l.status<>'removed' and l.material_id is not null)) order by c.id)
      from public.sheets c where c.org_id=s.org_id and c.id<>s.id and
        (c.file_hash=s.file_hash or (c.technician_id=(p_header->>'technician_id')::uuid and
          c.installation_id is not distinct from (p_header->>'installation_id')::uuid and c.sheet_date=(p_header->>'sheet_date')::date))
    ),'[]')
  ) from target s join public.warehouses w on w.org_id=s.org_id and w.technician_id=(p_header->>'technician_id')::uuid;
$$;

create function public.save_sheet_review(p_id uuid,p_version integer,p_request uuid,p_draft jsonb,p_discard boolean)
returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  sh public.sheets%rowtype;
  tech uuid:=(p_draft->>'technician_id')::uuid;
  inst uuid:=(p_draft->>'installation_id')::uuid;
  items jsonb:=p_draft->'lines';
  n integer;
begin
  select * into sh from public.sheets where id=p_id and org_id=org for update;
  if not found or p_request is null then raise exception 'SHEET_NOT_EDITABLE'; end if;
  if sh.last_review_request=p_request and sh.review_version=p_version+1 then return sh.review_version; end if;
  if sh.status<>'ready_for_review' then raise exception 'SHEET_NOT_EDITABLE'; end if;
  if sh.review_version is distinct from p_version then raise exception 'REVIEW_CONFLICT'; end if;
  if p_discard then
    update public.sheets set status='discarded',review_version=p_version+1,last_review_request=p_request
      where id=p_id and org_id=org;
    return p_version+1;
  end if;
  if not exists(select from public.technicians t where t.id=tech and t.org_id=org and
    (t.is_active or t.id=sh.technician_id or exists(select from public.technician_overview v where v.id=t.id and v.item_count>0)))
    or (inst is not null and not exists(select from public.installations where id=inst and org_id=org
      and (status='open' or id=sh.installation_id))) then raise exception 'INVALID_HEADER'; end if;

  if jsonb_typeof(items) is distinct from 'array' or
    (select count(distinct x->>'id') from jsonb_array_elements(items) x)<>jsonb_array_length(items) or
    exists(select from public.sheet_lines l where l.sheet_id=p_id and l.org_id=org and
      not exists(select from jsonb_array_elements(items) x where (x->>'id')::uuid=l.id))
    then raise exception 'INVALID_LINES'; end if;
  if exists(
    select from jsonb_to_recordset(items) x(id uuid,material_id uuid)
    left join public.sheet_lines l on l.id=x.id and l.sheet_id=p_id and l.org_id=org
    where x.material_id is not null and x.material_id is distinct from l.material_id
    and not exists(select from public.materials where org_id=org and id=x.material_id and is_active)
  ) then raise exception 'INVALID_MATERIAL'; end if;

  update public.sheet_lines l set
    user_edited=true,reviewed=x.reviewed,draft_quantity=x.amount,quantity=x.quantity,unit=x.unit,
    match_method=case when l.material_id is distinct from x.material_id then 'manual' else l.match_method end,
    match_score=case when l.material_id is distinct from x.material_id then null else l.match_score end,
    flags=case when l.material_id is distinct from x.material_id then '{}'::text[] else l.flags end,
    material_id=x.material_id,
    status=case when x.removed then 'removed' when x.material_id is null then 'unmatched' else 'ok' end
  from jsonb_to_recordset(items) x(id uuid,material_id uuid,amount text,quantity numeric(14,3),unit text,removed boolean,reviewed boolean)
  where l.id=x.id and l.sheet_id=p_id and l.org_id=org and
    ((l.material_id,l.quantity,l.unit,l.status='removed',l.reviewed) is distinct from
      (x.material_id,x.quantity,x.unit,x.removed,x.reviewed)
      or (l.draft_quantity is not null and l.draft_quantity is distinct from x.amount)
      or (l.draft_quantity is null and x.quantity is null and coalesce(x.amount,'')<>''));

  select coalesce(max(line_no),0) into n from public.sheet_lines where sheet_id=p_id and org_id=org;
  insert into public.sheet_lines(id,sheet_id,org_id,line_no,raw_text,material_id,quantity,draft_quantity,unit,
    match_method,status,reviewed,user_edited)
  select (x->>'id')::uuid,p_id,org,n+row_number() over(order by pos),'',(x->>'material_id')::uuid,
    (x->>'quantity')::numeric,x->>'amount',x->>'unit','manual',
    case when (x->>'removed')::boolean then 'removed' when x->>'material_id' is null then 'unmatched' else 'ok' end,
    (x->>'reviewed')::boolean,true
  from jsonb_array_elements(items) with ordinality as v(x,pos)
  where not exists(select from public.sheet_lines where sheet_id=p_id and org_id=org and id=(x->>'id')::uuid);

  update public.sheets set technician_id=tech,installation_id=inst,sheet_date=(p_draft->>'sheet_date')::date,
    review_version=p_version+1,last_review_request=p_request where id=p_id and org_id=org;
  return p_version+1;
end;
$$;

-- El libro vuelve a bloquear y comprobar los saldos. Un faltante distinto del reconocido revierte la operación.
create function public.confirm_sheet_review(p_id uuid,p_version integer,p_snapshot jsonb,p_shortages jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare
  org uuid:=public.current_org_id();
  sh public.sheets%rowtype;
  items jsonb;
  result jsonb;
begin
  select * into sh from public.sheets where org_id=org and id=p_id for update;
  if sh.status is distinct from 'ready_for_review' or sh.review_version is distinct from p_version then
    raise exception 'REVIEW_CONFLICT';
  end if;
  select jsonb_agg(jsonb_build_object('line_id',id,'material_id',material_id,'quantity',quantity,'unit',unit,
    'learned_text',case when match_method='manual' then nullif(raw_text,'') end) order by line_no)
    into items from public.sheet_lines where org_id=org and sheet_id=p_id and status<>'removed';
  result:=public.confirm_sheet(p_id,items,jsonb_array_length(p_shortages)>0,p_snapshot);
  if result->'shortages' is distinct from p_shortages then raise exception 'REVIEW_CONFLICT'; end if;
  return result;
end;
$$;

revoke all on function public.review_inputs(uuid,jsonb,boolean),
  public.save_sheet_review(uuid,integer,uuid,jsonb,boolean), public.confirm_sheet_review(uuid,integer,jsonb,jsonb)
  from public,anon;
grant execute on function public.review_inputs(uuid,jsonb,boolean),
  public.save_sheet_review(uuid,integer,uuid,jsonb,boolean), public.confirm_sheet_review(uuid,integer,jsonb,jsonb)
  to authenticated;
