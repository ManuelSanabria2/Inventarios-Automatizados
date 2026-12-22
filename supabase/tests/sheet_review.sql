begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  other_tech uuid;
  wh uuid;
  hose uuid;
  fitting uuid;
  target uuid;
  earlier uuid;
  cancelled uuid;
  same_file uuid;
  context jsonb;
  item jsonb;
  initial_count int;
begin
  assert not has_function_privilege('anon','public.sheet_review_context(uuid)','EXECUTE');
  assert not (select prosecdef from pg_proc where oid='public.sheet_review_context(uuid)'::regprocedure);
  insert into auth.users(id) values(actor),(outsider);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Revisión','Ana');
  update public.org_settings set outlier_min_samples=2 where org_id=org;
  insert into public.technicians(org_id,full_name) values(org,'Ana Gómez') returning id into tech;
  insert into public.technicians(org_id,full_name) values(org,'Pedro') returning id into other_tech;
  select id into strict wh from public.warehouses where org_id=org and technician_id=tech;
  insert into public.materials(org_id,code,name,unit) values(org,'MG','Manguera 1/2','m') returning id into hose;
  insert into public.materials(org_id,code,name,unit) values(org,'TE','Te','und') returning id into fitting;
  insert into public.material_rules(org_id,name,trigger_material_id,required_material_id,mode,value,severity,is_active)
    values(org,'Conexión',hose,fitting,'min_fixed',1,'error',true),
          (org,'Desactivada',hose,fitting,'min_fixed',2,'error',false);
  perform public.adjust_stock(wh,hose,15,'Saldo inicial');
  perform public.adjust_stock((select id from public.warehouses where technician_id=other_tech),hose,70,'Otro técnico');

  insert into public.sheets(org_id,technician_id,sheet_date,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,'2026-12-01','1','prueba','image/jpeg',1,'A','ready_for_review') returning id into target;
  insert into public.sheets(org_id,technician_id,sheet_date,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,'2026-12-01','2','prueba','image/jpeg',1,'B','ready_for_review') returning id into earlier;
  insert into public.sheets(org_id,technician_id,sheet_date,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,'2026-11-30','3','prueba','image/jpeg',1,'C','ready_for_review') returning id into cancelled;
  insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash)
    values(org,other_tech,'4','prueba','image/jpeg',1,'A') returning id into same_file;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,material_id,quantity,unit,status) values
    (org,target,2,'Manguera',hose,5,'m','ok'),(org,target,1,'Manguera',hose,4,'m','ok'),
    (org,earlier,1,'Manguera',hose,3,'m','ok'),(org,earlier,2,'Manguera',hose,4,'m','ok'),
    (org,earlier,3,'Te',fitting,99,'und','removed'),(org,earlier,4,'Manguera',hose,97,'m','removed'),
    (org,cancelled,1,'Manguera',hose,2,'m','ok'),(org,same_file,1,'Manguera',hose,98,'m','ok');

  for item in
    select jsonb_build_object('sheet',sheet_id,'lines',jsonb_agg(jsonb_build_object(
      'line_id',id,'material_id',material_id,'quantity',quantity,'unit',unit) order by line_no))
    from public.sheet_lines where sheet_id in (earlier,cancelled) and status<>'removed' group by sheet_id
  loop
    perform public.confirm_sheet((item->>'sheet')::uuid,item->'lines',false,
      jsonb_build_object('reviewVersion',0,'header',jsonb_build_object('technician_id',tech,'installation_id',null,
        'sheet_date',(select sheet_date from public.sheets where id=(item->>'sheet')::uuid)),'shortages','[]'::jsonb));
  end loop;
  perform public.void_sheet(cancelled,'Corrección');
  select count(*) into initial_count from public.inventory_movements;

  context:=public.sheet_review_context(target);
  assert context#>>'{sheet,id}'=target::text;
  assert context#>>'{settings,outlier_min_samples}'='2';
  assert context#>>'{technician,full_name}'='Ana Gómez';
  assert context->'installation'='null'::jsonb;
  assert context#>>'{lines,0,line_no}'='1' and jsonb_array_length(context->'lines')=2;
  assert jsonb_array_length(context->'rules')=1 and context#>>'{rules,0,name}'='Conexión';
  assert jsonb_array_length(context->'materials')=2;
  select m into strict item from jsonb_array_elements(context->'materials') m where m->>'id'=hose::text;
  assert (item->>'balance')::numeric=8;
  assert item->'history'='[3,4]'::jsonb;
  select m into strict item from jsonb_array_elements(context->'materials') m where m->>'id'=fitting::text;
  assert (item->>'balance')::numeric=0 and item->'history'='[]'::jsonb;
  assert jsonb_array_length(context->'existingSheets')=2;
  assert context->'existingSheets' @> jsonb_build_array(
    jsonb_build_object('id',earlier,'material_ids',jsonb_build_array(hose)),
    jsonb_build_object('id',same_file));
  assert (select count(*) from public.inventory_movements)=initial_count;
  assert (select status from public.sheets where id=target)='ready_for_review';
  assert public.sheet_review_context(gen_random_uuid()) is null;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform public.bootstrap_organization('Otra empresa','Luz');
  assert public.sheet_review_context(target) is null;
end;
$$;
rollback;
