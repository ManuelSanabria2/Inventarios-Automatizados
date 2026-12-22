begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  org uuid;
  other_org uuid;
  technician uuid;
  hose uuid;
  inactive uuid;
  sheet uuid:=gen_random_uuid();
  started timestamptz;
  context jsonb;
  result jsonb;
begin
  insert into auth.users(id) values(actor),(outsider);
  assert not has_function_privilege('anon','public.sheet_matching_context(uuid,timestamptz,text[],text[])','EXECUTE');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  other_org:=public.bootstrap_organization('B','Juan');
  insert into public.materials(org_id,code,name,unit) values(other_org,'MAN-012','Manguera 1/2','m');
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('A','Luz');
  insert into public.technicians(org_id,full_name) values(org,'Ana') returning id into technician;
  insert into public.materials(org_id,code,name,unit) values(org,'MAN-012','Manguera 1/2','m') returning id into hose;
  insert into public.material_aliases(org_id,material_id,alias) values(org,hose,'Flexible de gas');
  insert into public.materials(org_id,code,name,unit,is_active) values(org,'AN','Manguera 3/4','m',false) returning id into inactive;
  insert into public.sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash)
    values(sheet,org,technician,'original.jpg','prueba.jpg','image/jpeg',12,repeat('a',64));
  select started_at into started from public.start_sheet_extraction(sheet,'prueba');
  context:=public.sheet_matching_context(sheet,started,
    array['','FLEXIBLE de GÁS','Manguera 3/4','Manguera 1/2'],array['MAN-012','AN']);
  assert context is not null and jsonb_array_length(context->'materials')=1;
  assert context#>>'{materials,0,id}'=hose::text;
  assert (context#>>'{settings,match_auto_threshold}')::numeric=0.85;
  assert context#>'{hits,0}'='[]'::jsonb;
  assert context#>>'{hits,1,0,material_id}'=hose::text and context#>>'{hits,1,0,exact_alias}'='true';
  assert context#>>'{hits,2,0,material_id}'=hose::text and context#>>'{hits,2,0,exact_alias}'='false';
  assert context#>>'{hits,3,0,matched_on}'='name';
  assert public.sheet_matching_context(sheet,started-interval '1 second',array['Flexible'],array['MAN-012']) is null;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  assert public.sheet_matching_context(sheet,started,array['Flexible'],array['MAN-012']) is null;
  perform set_config('request.jwt.claim.sub',actor::text,true);

  result:=jsonb_build_object('header','{}'::jsonb,'sheet_quality','{}'::jsonb,'lines',jsonb_build_array(
    jsonb_build_object('description','Flexible de gas','quantity_text','2','page',1,
      'match',jsonb_build_object('status','ok','score',1,'method','alias','materialId',hose,'flags','[]'::jsonb,
      'candidates',jsonb_build_array(jsonb_build_object('materialId',hose,'score',1)))),
    jsonb_build_object('description','Manguera 3/4','quantity_text','3','page',1,
      'match',jsonb_build_object('status','needs_review','score',0.60,'method','similarity','materialId',null,
      'flags',jsonb_build_array('DIMENSION_MISMATCH'),'candidates',jsonb_build_array(jsonb_build_object('materialId',hose,'score',0.60))))));
  begin
    perform public.finish_sheet_extraction(sheet,started,
      jsonb_set(result,'{lines,0,match,flags}',jsonb_build_array('DIMENSION_MISMATCH')));
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_RESOLUTION'; end;
  update public.materials set is_active=false where id=hose;
  begin
    perform public.finish_sheet_extraction(sheet,started,result);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
  assert not exists(select from public.sheet_lines where sheet_id=sheet);
  assert (select status='processing' from public.sheets where id=sheet);
  update public.materials set is_active=true where id=hose;
  assert public.finish_sheet_extraction(sheet,started,result);
  assert (select status='ready_for_review' from public.sheets where id=sheet);
  assert (select material_id=hose and status='ok' and match_method='alias' and match_score=1
    from public.sheet_lines where sheet_id=sheet and line_no=1);
  assert (select material_id is null and match_score=0.6 and match_method='similarity' and status='needs_review'
    and flags=array['DIMENSION_MISMATCH'] and candidates#>>'{0,materialId}'=hose::text
    from public.sheet_lines where sheet_id=sheet and line_no=2);
  assert not exists(select from public.inventory_movements);
  reset role;
end;
$$;
rollback;
