begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  org uuid;
  other_org uuid;
  tee uuid;
  hose uuid;
  foreign_hose uuid;
  fixed uuid;
  grouped uuid;
begin
  insert into auth.users(id) values(actor),(outsider);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  other_org:=public.bootstrap_organization('B','Juan');
  insert into public.materials(org_id,code,name,unit,category)
    values(other_org,'M','Manguera','m','Mangueras') returning id into foreign_hose;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('A','Ana');
  insert into public.materials(org_id,code,name,unit,category)
    values(org,'T','T de P a P','und','Accesorios') returning id into tee;
  insert into public.materials(org_id,code,name,unit,category)
    values(org,'M','Manguera 1/2"','m','Mangueras') returning id into hose;

  insert into public.material_rules(org_id,name,trigger_material_id,required_material_id,mode,value,severity,message)
    values(org,'T y manguera',tee,hose,'min_fixed',1,'warning','  Revisa el tramo  ') returning id into fixed;
  assert (select message='Revisa el tramo' and is_active from public.material_rules where id=fixed);
  insert into public.material_rules(org_id,name,trigger_category,required_material_id,mode,value,severity)
    values(org,'Proporcional','Accesorios',hose,'per_trigger_unit',1.25,'error') returning id into grouped;
  update public.material_rules set name='Otra regla',message=' ' where id=grouped;
  assert (select message is null and name='Otra regla' from public.material_rules where id=grouped);

  begin
    update public.material_rules set required_material_id=tee where id=fixed;
    assert false;
  exception when check_violation then null; end;
  begin
    update public.material_rules set trigger_category='Mangueras' where id=grouped;
    assert false;
  exception when raise_exception then assert sqlerrm='SELF_TRIGGER_CATEGORY'; end;
  begin
    update public.material_rules set trigger_category='Inexistente' where id=grouped;
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_RULE_CATEGORY'; end;
  begin
    update public.material_rules set value=0 where id=fixed;
    assert false;
  exception when check_violation then null; end;
  begin
    update public.material_rules set required_material_id=foreign_hose where id=fixed;
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_RULE_MATERIAL'; end;
  begin
    insert into public.material_rules(org_id,name,trigger_material_id,required_material_id,mode,value,severity)
      values(org,'Otro título',tee,hose,'min_fixed',1,'error');
    assert false;
  exception when unique_violation then null; end;
  begin
    update public.material_rules set trigger_material_id=null,trigger_category='Accesorios',mode='per_trigger_unit',value=1.25 where id=fixed;
    assert false;
  exception when unique_violation then null; end;
  assert (select count(*)=2 from public.material_rules);
  update public.materials set is_active=false where id=hose;
  update public.material_rules set is_active=false where id=fixed;
  begin
    update public.material_rules set is_active=true where id=fixed;
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_RULE_MATERIAL'; end;
  update public.materials set is_active=true where id=hose;
  update public.material_rules set is_active=true where id=fixed;
  assert (select is_active from public.material_rules where id=fixed);

  perform set_config('request.jwt.claim.sub',outsider::text,true);
  assert not exists(select from public.material_rules);
  delete from public.material_rules where id=fixed;
  assert not found;
  update public.material_rules set is_active=false where id=grouped;
  assert not found;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  delete from public.material_rules where id=fixed;
  assert (select count(*)=1 from public.material_rules);
  assert not exists(select from public.inventory_movements);
  reset role;
end;
$$;
rollback;
