begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  other_actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  wh uuid;
  main uuid;
  active uuid:=gen_random_uuid();
  second_sheet uuid:=gen_random_uuid();
  cancelled uuid:=gen_random_uuid();
  result jsonb;
begin
  assert not has_function_privilege('anon','public.dashboard_summary()','execute');
  assert not has_function_privilege('anon','public.low_stock_catalog(text)','execute');
  insert into auth.users(id) values(actor),(other_actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Taller A','Ana');
  insert into public.technicians(org_id,full_name) values(org,'Luis') returning id into tech;
  select id into wh from public.warehouses where technician_id=tech;
  select id into main from public.warehouses where org_id=org and kind='main';
  insert into public.materials(org_id,code,name,unit,min_stock)
  select org,'T'||n,'Tubo '||n,'m',case n when 1 then 0 when 2 then 3 when 3 then 1 end
  from generate_series(1,7) n;

  -- Solo el propietario prepara el histórico con fechas controladas.
  reset role;
  insert into public.sheets(org_id,technician_id,id,status,storage_path,original_filename,mime_type,file_size,file_hash)
  select org,tech,stub.id,stub.status,stub.id::text,'demo.pdf','application/pdf',1,stub.id::text
  from (values (active,'confirmed'),(second_sheet,'confirmed'),(cancelled,'voided'),(gen_random_uuid(),'failed'),
    (gen_random_uuid(),'ready_for_review'),(gen_random_uuid(),'ready_for_review')) stub(id,status);

  insert into public.inventory_movements(org_id,warehouse_id,material_id,movement_type,quantity,sheet_id,created_by,created_at)
  select org,wh,id,'consumption',-n,active,actor,now()-interval '30 days'
  from generate_series(1,6) n join public.materials on org_id=org and code='T'||n;
  insert into public.inventory_movements(org_id,warehouse_id,material_id,movement_type,quantity,sheet_id,created_by,created_at)
  select org,x.warehouse,m.id,x.kind,x.qty,x.sheet,actor,x.ts
  from (values
    ('T2',main,'stock_in',3,null::uuid,now()),
    ('T3',main,'stock_in',2,null,now()-interval '1 hour'),
    ('T1',wh,'consumption',-5,second_sheet,now()-interval '1 day'),
    ('T7',wh,'consumption',-100,active,now()-interval '30 days 1 second'),
    ('T7',wh,'consumption',-200,cancelled,now()-interval '2 days'),
    ('T7',wh,'consumption_reversal',200,cancelled,now()-interval '1 day')
  ) x(code,warehouse,kind,qty,sheet,ts)
  join public.materials m on m.org_id=org and m.code=x.code;
  set local role authenticated;
  result:=public.dashboard_summary();
  assert result @> '{"organization":"Taller A","review":2,"failed":1,"low":2,"negative":1,"has_catalog":true}';
  assert (select array_agg(code order by code) from public.low_stock_catalog())=array['T1','T2'];
  assert (select code from public.low_stock_catalog('túbo 2'))='T2';
  assert jsonb_path_query_array(result,'$.popular[*].code')='["T1","T6","T5","T4","T3"]'::jsonb;
  assert jsonb_path_query_array(result,'$.popular[*].quantity')='[6,6,5,4,3]'::jsonb;
  assert jsonb_array_length(result->'recent')=10;
  assert result#>>'{recent,0,material_name}'='Tubo 2';
  assert result#>>'{recent,1,material_name}'='Tubo 3';

  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  perform public.bootstrap_organization('Taller B','Beto');
  assert public.dashboard_summary()='{"organization":"Taller B","review":0,"failed":0,"low":0,
    "negative":0,"has_catalog":false,"popular":[],"recent":[]}'::jsonb;
  assert not exists(select from public.low_stock_catalog());
end;
$$;
rollback;
