begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  other_actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  sheet uuid:=gen_random_uuid();
  attempt record;
  expired timestamptz;
  result jsonb:='{
    "header":{"date_text":"03/04"},
    "sheet_quality":{"cropped":false},
    "lines":[
      {"page":1,"row":1,"match":{"status":"unmatched","materialId":null,"method":null,"score":0,"flags":[],"candidates":[]},"description":"Mangera","quantity_text":"1,5","quantity":1.5,"unit":"m","confidence":0.86,"legibility":"clear"},
      {"page":2,"row":1,"match":{"status":"unmatched","materialId":null,"method":null,"score":0,"flags":[],"candidates":[]},"description":"Codo","quantity_text":"","quantity":null,"unit":null,"confidence":0.2,"legibility":"partial"}
    ]}';
begin
  insert into auth.users(id) values(actor),(other_actor);
  assert not has_function_privilege('anon','public.start_sheet_extraction(uuid,text)','EXECUTE');
  assert not has_table_privilege('authenticated','public.extraction_limits','SELECT,INSERT,UPDATE,DELETE');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Extracción','Ana');
  insert into public.technicians(org_id,full_name) values(org,'Leo') returning id into tech;
  insert into public.sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash)
  values(sheet,org,tech,org||'/'||sheet||'/original.jpg','prueba.jpg','image/jpeg',12,repeat('a',64));

  select * into attempt from public.start_sheet_extraction(sheet,'modelo');
  assert attempt.outcome='STARTED' and attempt.started_at is not null;
  assert (select outcome='CONFLICT' from public.start_sheet_extraction(sheet,'otro'));
  assert (select status='processing' and extraction_model='modelo' and extraction_started_at=attempt.started_at
    from public.sheets where id=sheet);

  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  perform public.bootstrap_organization('Otra empresa','Iván');
  assert (select outcome='NOT_FOUND' and storage_path is null from public.start_sheet_extraction(sheet,'otro'));
  assert not public.finish_sheet_extraction(sheet,attempt.started_at,result);
  perform set_config('request.jwt.claim.sub',actor::text,true);

  update public.sheets set status='failed',extraction_error='Fallo' where id=sheet;
  select * into attempt from public.start_sheet_extraction(sheet,'nuevo');
  assert attempt.outcome='STARTED';
  assert (select extraction_error is null from public.sheets where id=sheet);
  update public.sheets set extraction_started_at=now()-interval '6 minutes' where id=sheet
    returning extraction_started_at into expired;
  select * into attempt from public.start_sheet_extraction(sheet,'nuevo');
  assert attempt.outcome='STARTED';
  assert not public.finish_sheet_extraction(sheet,expired,result);
  begin
    perform public.finish_sheet_extraction(sheet,attempt.started_at,result #- '{lines,1,description}');
    assert false;
  exception when not_null_violation then null;
  end;
  assert (select status='processing' and header_extracted is null from public.sheets where id=sheet);
  assert not exists(select from public.sheet_lines where sheet_id=sheet);
  assert public.finish_sheet_extraction(sheet,attempt.started_at,result);
  assert not public.finish_sheet_extraction(sheet,attempt.started_at,result);
  assert (select status='ready_for_review' and header_extracted=result->'header'
    and quality_notes=result->'sheet_quality' and extraction_finished_at>=extraction_started_at from public.sheets where id=sheet);
  assert (select count(*)=2 from public.sheet_lines where sheet_id=sheet and status='unmatched' and material_id is null);
  assert (select raw_text='Mangera' and raw_quantity_text='1,5' and quantity=1.5 and raw_unit='m'
    and model_confidence=0.86 and legibility='clear' from public.sheet_lines where sheet_id=sheet and line_no=1);
  assert (select page=2 and quantity is null from public.sheet_lines where sheet_id=sheet and line_no=2);
  assert not exists(select from public.inventory_movements);
  for n in 5..20 loop
    assert (select outcome='CONFLICT' from public.start_sheet_extraction(sheet,'otro'));
  end loop;
  assert (select outcome='RATE_LIMIT' from public.start_sheet_extraction(sheet,'otro'));
  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  assert (select outcome='NOT_FOUND' from public.start_sheet_extraction(sheet,'otro'));
  reset role;
end;
$$;
rollback;
