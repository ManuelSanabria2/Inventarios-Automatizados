begin;
set local plpgsql.check_asserts = on;
do $$
declare
  actor uuid := gen_random_uuid();
  other_actor uuid := gen_random_uuid();
  org uuid;
  mat uuid;
  other_mat uuid;
  tech uuid;
  inst uuid;
  items jsonb;
begin
  insert into auth.users(id) values (actor),(other_actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org := public.bootstrap_organization('Catálogo A','Ana');
  insert into public.materials(org_id,code,name,unit,category)
    values(org,'A%_01','CÓDO 3/4"','und','PVC, agua') returning id into mat;
  insert into public.materials(org_id,code,name,unit)
    values(org,'AXX01','Manguera','m') returning id into other_mat;
  insert into public.technicians(org_id,full_name) values(org,'Juan') returning id into tech;
  insert into public.installations(org_id,code,name) values(org,'1','Prueba') returning id into inst;
  assert (select count(*) from public.search_catalog('a%_01'))=1;
  assert (select main_balance from public.search_catalog('codo 3/4 pulgadas','PVC, agua',true))=0;
  assert public.material_categories()=array['PVC, agua'];
  items := jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',3.125));
  perform public.post_stock_in(items || items,'Test');
  perform public.assign_material(tech,inst,items,null);
  assert (select main_balance from public.search_catalog('Codo'))=3.125;
  assert (select sum(balance) from public.material_balances(mat))=6.25;
  assert (select count(*) from public.material_balances(other_mat) where balance=0)=2;
  insert into public.material_aliases(org_id,material_id,alias) values(org,mat,'Curva 3/4"');
  update public.materials set is_active=false where id=mat;
  assert (select count(*) from public.search_catalog('','',false))=1;
  assert (select material_id from public.alias_owner('CÚRVA 3/4 pulg'))=mat;
  begin
    insert into public.material_aliases(org_id,material_id,alias) values(org,other_mat,'curva 3/4 pulgadas');
    assert false;
  exception when unique_violation then null; end;
  update public.materials set is_active=true where id=mat;
  assert (select main_balance from public.search_catalog('','',true) where id=mat)=3.125;
  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  perform public.bootstrap_organization('Catálogo B','Luis');
  assert not exists(select from public.search_catalog());
  assert not exists(select from public.alias_owner('Curva 3/4"'));
  assert not exists(select from public.material_balances(mat));
  assert cardinality(public.material_categories())=0;
  reset role;
end;
$$;
rollback;
