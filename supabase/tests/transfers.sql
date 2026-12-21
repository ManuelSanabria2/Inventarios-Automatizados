-- La prueba de dos conexiones se ejecuta también en ledger.sql con dblink.
begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  inst uuid;
  mat uuid;
  other_mat uuid;
  key uuid:=gen_random_uuid();
  back uuid:=gen_random_uuid();
  items jsonb;
  result jsonb;
  detail text;
begin
  insert into auth.users(id) values(actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Empresa de prueba','Julia');
  insert into public.technicians(org_id,full_name) values(org,'Carlos') returning id into tech;
  insert into public.installations(org_id,code,name) values(org,'A1','Edificio') returning id into inst;
  insert into public.materials(org_id,code,name,unit) values(org,'T01','Tubo','m') returning id into mat;
  insert into public.materials(org_id,code,name,unit) values(org,'T02','Codo','und') returning id into other_mat;
  assert not has_table_privilege('authenticated','public.transfer_requests','SELECT,INSERT,UPDATE,DELETE');
  assert not has_function_privilege('anon','public.assign_material(uuid,uuid,jsonb,text,uuid)','EXECUTE');

  items:=jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',5));
  perform public.post_stock_in(items,'Prueba');
  items:=jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',3.25));
  result:=public.assign_material(tech,null,items,'Entrega',key);
  assert result->>'replayed'='false';
  assert (select balance from public.transfer_stock() where id=mat)=1.75;
  assert (select balance from public.transfer_stock(tech) where id=mat)=3.25;
  assert (select count(*) from public.inventory_movements where reference=key::text and reason='Entrega' and installation_id is null)=2;
  result:=public.assign_material(tech,null,items,'Entrega',key);
  assert result->>'replayed'='true';
  begin
    perform public.assign_material(tech,inst,items,'Entrega',key);
    assert false;
  exception when raise_exception then assert sqlerrm='IDEMPOTENCY_CONFLICT'; end;
  begin
    perform public.assign_material(tech,null,items||items,null,gen_random_uuid());
    assert false;
  exception when raise_exception then assert sqlerrm='DUPLICATE_MATERIAL'; end;
  begin
    perform public.assign_material(tech,inst,items,null,back);
    assert false;
  exception when raise_exception then
    get stacked diagnostics detail=pg_exception_detail;
    assert sqlerrm='INSUFFICIENT_STOCK: T01';
    assert (detail::jsonb->>'available')::numeric=1.75;
  end;
  assert (select count(*) from public.inventory_movements)=3;
  -- Una clave de una operación fallida no queda consumida.
  result:=public.return_material(tech,items,'Sobrante',back,inst);
  assert result->>'replayed'='false';
  result:=public.return_material(tech,items,'Sobrante',back,inst);
  assert result->>'replayed'='true';
  assert (select balance from public.transfer_stock() where id=mat)=5;
  assert not exists(select from public.transfer_stock(tech));
  assert (select count(*) from public.inventory_movements where reference=back::text and installation_id=inst)=2;
  begin
    perform public.return_material(tech,items,null,gen_random_uuid());
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: T01'; end;
  begin
    perform public.assign_material(tech,inst,items||jsonb_build_array(jsonb_build_object('material_id',other_mat,'quantity',1)),null,gen_random_uuid());
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: T02'; end;
  assert (select count(*) from public.inventory_movements)=5;
  update public.installations set status='closed' where id=inst;
  begin
    perform public.assign_material(tech,inst,items,null,gen_random_uuid());
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_INSTALLATION'; end;
  update public.technicians set is_active=false where id=tech;
  begin
    perform public.assign_material(tech,null,items,null,gen_random_uuid());
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
  assert not exists(select from public.inventory_movements where transfer_group_id is not null
    group by transfer_group_id having count(*)<>2 or sum(quantity)<>0 or count(distinct reference)<>1);
  reset role;
end;
$$;
rollback;
