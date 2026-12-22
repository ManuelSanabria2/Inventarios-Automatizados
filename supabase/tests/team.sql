begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  other_actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  wh uuid;
  inst uuid;
  first_mat uuid;
  second_mat uuid;
  sheet uuid;
  line uuid;
  items jsonb;
begin
  insert into auth.users(id) values(actor),(other_actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Empresa de pruebas','Ana');
  insert into public.technicians(org_id,full_name) values(org,'Andrés') returning id into tech;
  select id into strict wh from public.warehouses where technician_id=tech and org_id=org and kind='technician';
  assert (select item_count=0 and not has_negative from public.technician_overview where id=tech);
  update public.technicians set full_name='Andrés Ruiz',phone='3001234567' where id=tech;
  assert (select name='Andrés Ruiz' from public.warehouses where id=wh);
  insert into public.installations(org_id,code,name) values(org,'OB-01','Prueba') returning id into inst;
  begin
    insert into public.installations(org_id,code,name) values(org,'OB-01','Repetida');
    assert false;
  exception when unique_violation then null; end;
  insert into public.materials(org_id,code,name,unit) values(org,'T01','Tubo','m') returning id into first_mat;
  insert into public.materials(org_id,code,name,unit) values(org,'T02','Manguera','m') returning id into second_mat;
  items:=jsonb_build_array(jsonb_build_object('material_id',first_mat,'quantity',2),jsonb_build_object('material_id',second_mat,'quantity',2));
  perform public.post_stock_in(items,'Prueba de equipo');
  perform public.assign_material(tech,inst,items,'Entrega');
  assert (select item_count=2 and not has_negative from public.technician_overview where id=tech);

  -- +2 en un material y -2 en otro no se compensan entre sí.
  insert into public.sheets(org_id,technician_id,installation_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
  values(org,tech,inst,'prueba','imagen','image/jpeg',10,'prueba','ready_for_review') returning id into sheet;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,material_id,quantity,unit) values(org,sheet,1,'Tubo',first_mat,4,'m') returning id into line;
  perform public.confirm_sheet(sheet,jsonb_build_array(jsonb_build_object('line_id',line,'material_id',first_mat,'quantity',4,'unit','m')),true,
    jsonb_build_object('reviewVersion',0,'header',jsonb_build_object('technician_id',tech,'installation_id',inst,'sheet_date',null),
      'acknowledgedErrors',true,'shortages',jsonb_build_array(jsonb_build_object('material_id',first_mat,'required',4,'available',2))));
  update public.technicians set is_active=false where id=tech;
  update public.installations set status='closed' where id=inst;
  assert (select item_count=2 and has_negative and not is_active from public.technician_overview where id=tech);
  assert (select count(*) from public.inventory_movements where warehouse_id=wh)=3;
  assert (select technician_id=tech from public.warehouses where id=wh);
  update public.installations set status='open' where id=inst;
  perform public.void_sheet(sheet,'Prueba de devolución');
  perform public.return_material(tech,items,'Devolución');
  assert (select item_count=0 and not has_negative from public.technician_overview where id=tech);
  update public.warehouses set name='Bodega norte' where id=wh;
  update public.technicians set is_active=true, full_name='Andrés R.' where id=tech;
  assert (select name='Bodega norte' from public.warehouses where id=wh);

  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  org:=public.bootstrap_organization('Segunda empresa','Pedro');
  assert not exists(select from public.technician_overview);
  insert into public.installations(org_id,code,name) values(org,'OB-01','Otra empresa');
  update public.technicians set is_active=false where id=tech;
  assert not found;
  update public.installations set status='closed' where id=inst;
  assert not found;
  reset role;
end;
$$;
rollback;
