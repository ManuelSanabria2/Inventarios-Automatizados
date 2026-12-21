-- Los permisos SQL limitan operaciones y columnas. RLS delimita las filas.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'organizations','profiles','inventory_movements','org_settings','materials',
    'material_aliases','technicians','installations','warehouses','sheets',
    'sheet_lines','material_rules'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select on public.%I to authenticated', tbl);

    if tbl not in ('organizations','profiles','inventory_movements') then
      execute format('grant insert, update, delete on public.%I to authenticated', tbl);
      execute format('create policy org_crud on public.%I for all to authenticated
        using (org_id = (select public.current_org_id()))
        with check (org_id = (select public.current_org_id()))', tbl);
    end if;
  end loop;
end;
$$;

revoke all on public.stock_balances from public, anon, authenticated;
grant select on public.stock_balances to authenticated;
revoke execute on function public.current_org_id() from public, anon;
grant execute on function public.current_org_id() to authenticated;

grant update(name) on public.organizations to authenticated;
create policy org_read on public.organizations for select to authenticated
  using (id = (select public.current_org_id()));
create policy org_rename on public.organizations for update to authenticated
  using (id = (select public.current_org_id()))
  with check (id = (select public.current_org_id()));

grant update(full_name) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or org_id = (select public.current_org_id()));
create policy profile_rename on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and org_id = (select public.current_org_id()));

create policy movements_read on public.inventory_movements for select to authenticated
  using (org_id = (select public.current_org_id()));

create policy sheet_files_read on storage.objects for select to authenticated
  using (bucket_id = 'sheet-files' and (storage.foldername(name))[1] = (select public.current_org_id())::text);
create policy sheet_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'sheet-files' and (storage.foldername(name))[1] = (select public.current_org_id())::text);
create policy sheet_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sheet-files' and (storage.foldername(name))[1] = (select public.current_org_id())::text);

create function public.bootstrap_organization(p_org_name text, p_full_name text)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  org uuid;
begin
  if actor is null then raise exception 'NOT_AUTHENTICATED'; end if;
  -- Serializa el alta por usuario. La PK de profiles también impide duplicados.
  perform pg_advisory_xact_lock(hashtextextended('bootstrap:' || actor::text, 0));
  if exists(select from public.profiles where id = actor) then
    raise exception 'ALREADY_ONBOARDED';
  end if;
  insert into public.organizations(name) values (btrim(p_org_name)) returning id into org;
  insert into public.profiles(id, org_id, full_name, role)
    values (actor, org, btrim(p_full_name), 'owner');
  return org;
end;
$$;
revoke all on function public.bootstrap_organization(text,text) from public, anon;
grant execute on function public.bootstrap_organization(text,text) to authenticated;
