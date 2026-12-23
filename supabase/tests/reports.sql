begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  org uuid;
  luz uuid;
  leo uuid;
  wh1 uuid;
  wh2 uuid;
  main uuid;
  site uuid;
  hose uuid;
  tee uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid();
  d uuid:=gen_random_uuid();
  result jsonb;
  report_kind text;
begin
  assert not has_function_privilege('anon','public.report_data(text,uuid,date,date)','EXECUTE');
  assert (select not prosecdef and provolatile='s' from pg_proc
          where oid='public.report_data(text,uuid,date,date)'::regprocedure);
  insert into auth.users(id) values(actor),(outsider);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Prueba de reportes','Ana');
  insert into public.technicians(org_id,full_name,created_at) values(org,'Luz','2024-01-01') returning id into luz;
  insert into public.technicians(org_id,full_name,created_at) values(org,'Leo','2024-01-01') returning id into leo;
  select id into wh1 from public.warehouses where technician_id=luz;
  select id into wh2 from public.warehouses where technician_id=leo;
  select id into main from public.warehouses where org_id=org and kind='main';
  insert into public.installations(org_id,code,name) values(org,'A','Taller') returning id into site;
  insert into public.materials(org_id,code,name,unit,created_at) values(org,'001','Manguera','m','2024-01-01') returning id into hose;
  insert into public.materials(org_id,code,name,unit,created_at) values(org,'T','Te','und','2024-01-01') returning id into tee;

  -- Fechas históricas controladas, con una reversión al día siguiente.
  reset role;
  insert into public.sheets(id,org_id,technician_id,installation_id,status,storage_path,original_filename,
    mime_type,file_size,file_hash,confirmed_by,sheet_date,validation_snapshot,created_at)
  select x.id,org,x.tech,x.work,x.state,x.id::text,x.file,'application/pdf',1,x.file,actor,x.day,
    '{"alerts":[{},{}]}','2025-01-11 04:59:59+00'
  from (values
    (a,luz,site,'confirmed','a.pdf',date '2025-01-10'),
    (b,leo,site,'confirmed','b.pdf',null),
    (c,luz,site,'voided','c.pdf','2025-01-10'),
    (d,luz,null,'confirmed','d.pdf','2025-01-11')
  ) x(id,tech,work,state,file,day);
  insert into public.inventory_movements(org_id,warehouse_id,material_id,movement_type,quantity,sheet_id,installation_id,created_by,created_at)
  select org,x.wh,x.mat,x.kind,x.qty,x.sheet,x.work,actor,x.ts
  from (values
    (main,hose,'stock_in',20,null::uuid,null::uuid,timestamptz '2025-01-09 08:00+00'),
    (wh1,hose,'adjustment',10,null,null,'2025-01-09 08:00+00'),
    (wh1,tee,'adjustment',4,null,null,'2025-01-09 08:00+00'),
    (wh2,hose,'adjustment',1,null,null,'2025-01-09 08:00+00'),
    (wh1,hose,'consumption',-2.5,a,site,'2025-01-10 05:00+00'),
    (wh1,tee,'consumption',-1,a,site,'2025-01-10 05:00+00'),
    (wh2,hose,'consumption',-3,b,site,'2025-01-11 04:59:59+00'),
    (wh1,hose,'consumption',-4,c,site,'2025-01-10 10:00+00'),
    (wh1,hose,'consumption_reversal',4,c,site,'2025-01-11 07:00+00'),
    (wh1,hose,'consumption',-1,d,null,'2025-01-11 05:00+00')
  ) x(wh,mat,kind,qty,sheet,work,ts);
  set local role authenticated;
  result:=public.report_data('installation',site,'2025-01-10','2025-01-10');
  assert result->>'sheet_count'='2' and jsonb_array_length(result->'rows')=2;
  assert result->'rows' @> '[{"code":"001","consumed":5.5},{"code":"T","consumed":1}]';
  result:=public.report_data('technician',luz,'2025-01-10','2025-01-10');
  assert result->>'sheet_count'='1';
  assert result->'rows' @> '[{"code":"001","consumed":2.5,"balance":6.5},{"code":"T","consumed":1,"balance":3}]';
  result:=public.report_data('material',hose);
  assert result->>'sheet_count'='3' and jsonb_array_length(result->'rows')=3;
  assert result->'rows' @> '[{"technician":"Leo","installation":"A · Taller","consumed":3},
    {"technician":"Luz","installation":"Sin instalación","consumed":1},
    {"technician":"Luz","installation":"A · Taller","consumed":2.5}]';
  assert (select sum((r->>'consumed')::numeric) from jsonb_array_elements(result->'rows') r)
    =(select -sum(quantity) from public.inventory_movements where material_id=hose and sheet_id is not null);
  result:=public.report_data('inventory');
  assert jsonb_array_length(result->'rows')=6;
  assert result->'rows' @> '[{"warehouse":"Bodega principal","code":"001","balance":20},
    {"warehouse":"Leo","code":"001","balance":-2},{"warehouse":"Leo","code":"T","balance":0},
    {"warehouse":"Luz","code":"001","balance":6.5},{"warehouse":"Luz","code":"T","balance":3}]';
  result:=public.report_data('inventory',wh1,null,'2025-01-10');
  assert jsonb_array_length(result->'rows')=2 and result->'rows' @> '[{"code":"001","balance":3.5}]';
  result:=public.report_data('sheets',null,'2025-01-10','2025-01-10');
  assert jsonb_array_length(result->'rows')=3;
  assert result->'rows' @> '[{"filename":"c.pdf","status":"voided","alerts":2,"confirmed_by":"Ana"},
    {"filename":"b.pdf","day":"2025-01-10"}]';
  begin
    perform public.report_data('installation',site,'2025-01-11','2025-01-10');
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_DATE_RANGE'; end;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform public.bootstrap_organization('Otra empresa','Beto');
  foreach report_kind in array array['installation','technician','material','inventory','sheets'] loop
    assert public.report_data(report_kind)->'rows'='[]'::jsonb;
  end loop;
  assert public.report_data('material',hose)->'rows'='[]'::jsonb;
end;
$$;
rollback;
