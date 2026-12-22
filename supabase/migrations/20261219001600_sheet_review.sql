-- La revisión lee una sola instantánea con los permisos del usuario.
create index sheet_lines_history on public.sheet_lines(org_id, material_id, sheet_id)
  include (quantity) where status <> 'removed' and quantity > 0;

create function public.sheet_review_context(p_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  with target as (
    select * from public.sheets where id=p_id and org_id=public.current_org_id()
  ), lines as (
    select l.* from public.sheet_lines l join target s
      on l.sheet_id=s.id and l.org_id=s.org_id
  ), selected as (
    select distinct material_id from lines where material_id is not null and status <> 'removed'
  ), rules as (
    select r.* from public.material_rules r join target s on r.org_id=s.org_id where r.is_active
  ), history as (
    select l.material_id, jsonb_agg(l.quantity order by l.quantity) samples
    from target s join public.sheets prior on prior.org_id=s.org_id and prior.id<>s.id
      and prior.status='confirmed' and (s.confirmed_at is null or prior.confirmed_at<s.confirmed_at)
    join public.sheet_lines l on l.sheet_id=prior.id and l.org_id=s.org_id
    join selected m on m.material_id=l.material_id
    where l.status<>'removed' and l.quantity>0
    group by l.material_id
  )
  select jsonb_build_object(
    'sheet',to_jsonb(s),
    'technician',jsonb_build_object('id',t.id,'full_name',t.full_name),
    'installation',case when i.id is not null then jsonb_build_object('id',i.id,'name',i.name,'code',i.code) end,
    'settings',to_jsonb(o)-'org_id',
    'lines',coalesce((select jsonb_agg(l order by l.line_no) from lines l),'[]'),
    'rules',coalesce((select jsonb_agg(r order by r.id) from rules r),'[]'),
    'materials',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'code',m.code,'unit',m.unit,
        'category',m.category,'max_reasonable_qty',m.max_reasonable_qty,'is_active',m.is_active,
        'balance',coalesce(b.balance,0),'history',coalesce(h.samples,'[]')) order by m.id)
      from public.materials m
      left join history h on h.material_id=m.id
      left join public.stock_balances b on b.org_id=s.org_id and b.warehouse_id=w.id and b.material_id=m.id
      where m.org_id=s.org_id and m.id in
        (select material_id from lines union select required_material_id from rules)
    ),'[]'),
    'existingSheets',coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'file_hash',c.file_hash,'sheet_date',c.sheet_date,
        'technician_id',c.technician_id,'installation_id',c.installation_id,
        'material_ids',array(select distinct l.material_id from public.sheet_lines l
          where l.sheet_id=c.id and l.org_id=s.org_id and l.status<>'removed'
            and l.material_id is not null order by l.material_id)) order by c.id)
      from public.sheets c
      where c.org_id=s.org_id and c.id<>s.id and (c.file_hash=s.file_hash or
        (c.technician_id=s.technician_id and c.installation_id is not distinct from s.installation_id
          and c.sheet_date=s.sheet_date))
    ),'[]')
  )
  from target s
  join public.org_settings o on o.org_id=s.org_id
  join public.technicians t on t.org_id=s.org_id and t.id=s.technician_id
  join public.warehouses w on w.org_id=s.org_id and w.technician_id=t.id and w.kind='technician'
  left join public.installations i on i.org_id=s.org_id and i.id=s.installation_id;
$$;
revoke all on function public.sheet_review_context(uuid) from public, anon;
grant execute on function public.sheet_review_context(uuid) to authenticated;
