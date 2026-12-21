begin;
set local plpgsql.check_asserts=on;
do $$
declare
 actor uuid:=gen_random_uuid();
 other_actor uuid:=gen_random_uuid();
 org uuid;
 key_id uuid:=gen_random_uuid();
 a uuid;
 b uuid;
 part jsonb;
 result jsonb;
 expected_ref text;
begin
 insert into auth.users(id) values(actor),(other_actor);
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 org:=public.bootstrap_organization('Prueba de ingresos','Ana');
 insert into public.materials(org_id,code,name,unit) values(org,'T01','Tubo','m') returning id into a;
 insert into public.materials(org_id,code,name,unit) values(org,'T02','Manguera','m') returning id into b;
 assert not has_table_privilege('authenticated','public.stock_imports','INSERT,UPDATE,DELETE,TRUNCATE');
 assert not has_function_privilege('anon','public.import_stock_batch(uuid,text,text,text,integer,integer,jsonb)','EXECUTE');
 part:=jsonb_build_array(jsonb_build_object('material_id',a,'code','T01','unit','m','quantity',1.5));
 result:=public.import_stock_batch(key_id,'Remisión 1234',repeat('a',64),repeat('b',64),1,2,part);
 assert result->>'outcome'='applied';
 assert (select balance from public.stock_balances where material_id=a)=1.5;
 result:=public.import_stock_batch(gen_random_uuid(),'Remisión 1234',repeat('a',64),repeat('b',64),1,2,part);
 assert result->>'outcome'='previous';
 assert (result->>'completed')::int=1;
 result:=public.import_stock_batch(gen_random_uuid(),'Remisión 1234',repeat('a',64),repeat('c',64),1,2,part);
 assert result->>'outcome'='changed';
 update public.materials set is_active=false where id=b;
 begin
   perform public.import_stock_batch(key_id,'Remisión 1234',repeat('a',64),repeat('b',64),2,2,
    jsonb_build_array(jsonb_build_object('material_id',b,'code','T02','unit','m','quantity',3)));
   assert false;
 exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
 update public.materials set is_active=true where id=b;
 -- El segundo ítem (orden por UUID) falla dentro de post_stock_in.
 begin
   perform public.import_stock_batch(key_id,'Remisión 1234',repeat('a',64),repeat('b',64),2,2,
     (select jsonb_agg(jsonb_build_object('material_id',id,'code',code,'unit',unit,'quantity',case when id=least(a,b) then 1 else 0 end)) from public.materials));
   assert false;
 exception when raise_exception then assert sqlerrm='INVALID_QUANTITY'; end;
 assert (select completed_batches from public.stock_imports)=1;
 assert (select count(*) from public.inventory_movements)=1;
 result:=public.import_stock_batch(gen_random_uuid(),'Remisión 1234',repeat('a',64),repeat('b',64),2,2,
    jsonb_build_array(jsonb_build_object('material_id',b,'code','T02','unit','m','quantity',3)));
 assert (result->>'completed')::int=2 and (result->>'importId')::uuid=key_id;
 result:=public.import_stock_batch(gen_random_uuid(),' Remisión 1234 ',repeat('a',64),repeat('b',64),1,2,part);
 assert result->>'outcome'='duplicate';
 assert (select count(*) from public.inventory_movements)=2;
 assert (select sum(balance) from public.stock_balances)=4.5;
 expected_ref:='Remisión 1234 [import:'||key_id||']';
 assert (select bool_and(starts_with(reference,expected_ref) and movement_type='stock_in') from public.inventory_movements);
 assert (select balance from public.stock_balances where material_id=b)=3;
 begin
   perform public.import_stock_batch(gen_random_uuid(),' ',repeat('c',64),repeat('b',64),1,1,part);
   assert false;
 exception when raise_exception then assert sqlerrm='REFERENCE_REQUIRED'; end;

 -- Otro contratista puede usar la misma remisión sin ver el avance
 -- anterior ni registrar movimientos para los materiales de la primera empresa.
 perform set_config('request.jwt.claim.sub',other_actor::text,true);
 org:=public.bootstrap_organization('Otra empresa','Beatriz');
 assert not exists(select from public.stock_imports);
 assert not exists(select from public.stock_import_materials(array['T01']));
 begin
   perform public.import_stock_batch(key_id,'Remisión 1234',repeat('a',64),repeat('b',64),1,1,part);
   assert false;
 exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
 assert not exists(select from public.stock_imports);
 insert into public.materials(org_id,code,name,unit) values(org,'T01','Tubo B','m') returning id into b;
 result:=public.import_stock_batch(key_id,'Remisión 1234',repeat('a',64),repeat('b',64),1,1,
   jsonb_build_array(jsonb_build_object('material_id',b,'code','T01','unit','m','quantity',7)));
 assert result->>'outcome'='applied';
 assert (select sum(balance) from public.stock_balances)=7;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 assert (select sum(balance) from public.stock_balances)=4.5;
 assert (select count(*) from public.stock_imports)=1;
 reset role;
end;
$$;
rollback;
