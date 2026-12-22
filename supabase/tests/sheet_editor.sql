begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  org uuid;
  other_org uuid;
  tech uuid;
  material uuid;
  foreign_material uuid;
  target uuid;
  original uuid;
  manual uuid:=gen_random_uuid();
  request_id uuid:=gen_random_uuid();
  draft jsonb;
begin
  assert not has_function_privilege('anon','public.save_sheet_review(uuid,integer,uuid,jsonb,boolean)','execute');
  assert not has_function_privilege('anon','public.confirm_sheet(uuid,jsonb,boolean,jsonb)','execute');
  insert into auth.users(id) values(actor),(outsider);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  other_org:=public.bootstrap_organization('Otro equipo','Lucía');
  insert into public.materials(org_id,code,name,unit) values(other_org,'M','Manguera','m') returning id into foreign_material;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Revisión móvil','Ana');
  insert into public.technicians(org_id,full_name) values(org,'Ana') returning id into tech;
  insert into public.materials(org_id,code,name,unit) values(org,'M','Manguera','m') returning id into material;
  insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,'original.jpg','prueba','image/jpeg',1,'A','ready_for_review') returning id into target;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,raw_quantity_text,status)
    values(org,target,1,'Manguera','I,5','unmatched') returning id into original;
  draft:=jsonb_build_object('technician_id',tech,'sheet_date','2026-12-05','lines',jsonb_build_array(
    jsonb_build_object('id',original,'material_id',material,'amount','1,5','quantity',1.5,'unit','m','removed',false,'reviewed',true),
    jsonb_build_object('id',manual,'amount','2,','quantity',null,'removed',true,'reviewed',false)));
  assert jsonb_array_length(public.review_inputs(target,draft,true)->'catalog')=1;
  assert public.save_sheet_review(target,0,request_id,draft,false)=1;
  assert public.save_sheet_review(target,0,request_id,draft,false)=1;
  assert (select count(*)=2 from public.sheet_lines where sheet_id=target);
  assert (select user_edited and reviewed and quantity=1.5 and raw_text='Manguera' and raw_quantity_text='I,5'
    and match_method='manual' from public.sheet_lines where id=original);
  assert (select line_no=2 and status='removed' and draft_quantity='2,' and quantity is null from public.sheet_lines where id=manual);
  begin
    perform public.save_sheet_review(target,0,gen_random_uuid(),draft,false);
    assert false,'Una segunda pestaña sobrescribió la primera';
  exception when raise_exception then assert sqlerrm='REVIEW_CONFLICT'; end;
  begin
    perform public.save_sheet_review(target,1,gen_random_uuid(),jsonb_set(draft,'{lines,0,material_id}',to_jsonb(foreign_material)),false);
    assert false,'Aceptó un material ajeno';
  exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
  begin
    perform public.save_sheet_review(target,1,gen_random_uuid(),draft#-'{lines,0}',false);
    assert false,'Permitió omitir una línea';
  exception when raise_exception then assert sqlerrm='INVALID_LINES'; end;
  -- El editor mostró un saldo de 1. Al bloquear el material ya es cero.
  begin
    perform public.confirm_sheet(target,jsonb_build_array(jsonb_build_object('line_id',original,'material_id',material,
      'quantity',1.5,'unit','m','learned_text','manguera')),true,jsonb_build_object('reviewVersion',1,
      'header',jsonb_build_object('technician_id',tech,'installation_id',null,'sheet_date','2026-12-05'),
      'acknowledgedErrors',true,'shortages',jsonb_build_array(jsonb_build_object('material_id',material,'required',1.5,'available',1))));
    assert false,'Confirmó con un faltante distinto del reconocido';
  exception when raise_exception then assert sqlerrm='REVIEW_CONFLICT'; end;
  assert not exists(select from public.inventory_movements where sheet_id=target);
  assert not exists(select from public.material_aliases where material_id=material);
  assert (select review_version=1 and status='ready_for_review' and sheet_date='2026-12-05' from public.sheets where id=target);

  perform set_config('request.jwt.claim.sub',outsider::text,true);
  assert public.review_inputs(target,draft,true) is null;
  begin
    perform public.save_sheet_review(target,1,gen_random_uuid(),'{}',true);
    assert false,'Descartó una hoja ajena';
  exception when raise_exception then assert sqlerrm='SHEET_NOT_EDITABLE'; end;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  assert public.save_sheet_review(target,1,gen_random_uuid(),'{}',true)=2;
  begin
    perform public.save_sheet_review(target,2,gen_random_uuid(),draft,false);
    assert false,'Editó una hoja descartada';
  exception when raise_exception then assert sqlerrm='SHEET_NOT_EDITABLE'; end;
  begin
    perform public.confirm_sheet(target,'[]',false,'{}');
    assert false,'Confirmó una hoja descartada';
  exception when raise_exception then assert sqlerrm='SHEET_NOT_CONFIRMABLE'; end;
  assert (select status='discarded' from public.sheets where id=target);
end;
$$;
rollback;
