begin;
set local plpgsql.check_asserts = on;

do $$
declare
  actor uuid := gen_random_uuid();
  org uuid;
begin
  insert into auth.users(id) values (actor);
  perform set_config('request.jwt.claim.sub', actor::text, true);
  set local role authenticated;
  org := public.bootstrap_organization('Empresa inicial', 'Nombre inicial');
  begin
    perform public.save_org_settings('Error', 'Error', 0.5, 0.5, 0, 1, 1);
    assert false, 'No debe admitir umbrales iguales';
  exception when check_violation then null;
  end;
  assert (select name from public.organizations where id = org) = 'Empresa inicial';
  assert (select full_name from public.profiles where id = actor) = 'Nombre inicial';
  begin
    update public.org_settings set outlier_factor = 0.9 where org_id = org;
    assert false, 'No debe admitir un factor menor que uno';
  exception when check_violation then null;
  end;
  perform public.save_org_settings('Mi empresa', 'Ana', 1, 0, 0.6, 1, 1);
  assert (select name from public.organizations where id = org) = 'Mi empresa';
  assert (select full_name from public.profiles where id = actor) = 'Ana';
  assert exists(select from public.org_settings where org_id = org
    and match_auto_threshold = 1 and match_review_threshold = 0
    and low_confidence_threshold = 0.6 and outlier_factor = 1 and outlier_min_samples = 1);
  reset role;
end;
$$;

rollback;
