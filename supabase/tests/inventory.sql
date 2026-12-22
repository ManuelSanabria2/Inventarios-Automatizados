begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  inst uuid;
  mat uuid;
  main uuid;
  wh uuid;
  sheet uuid;
  line uuid;
  preview jsonb;
  note text;
begin
  insert into auth.users(id) values(actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Inventario de prueba','Ana Gómez');
  insert into public.technicians(org_id,full_name) values(org,'Lina') returning id into tech;
  insert into public.installations(org_id,code,name) values(org,'O1','Torre A') returning id into inst;
  insert into public.materials(org_id,code,name,unit,min_stock) values(org,'M1','Tubo','m',5) returning id into mat;
  select id into strict main from public.warehouses where kind='main';
  select id into strict wh from public.warehouses where technician_id=tech;
  perform public.post_stock_in(jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',10)),'Entrada inicial');
  perform public.assign_material(tech,inst,jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',6)),'Instalación');
  perform public.return_material(tech,jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',1)),'Sobra',gen_random_uuid(),inst);
  assert (select main_balance=5 and main_balance=min_stock from public.search_catalog());
  assert (select balance=5 from public.transfer_stock(tech));
  assert (select count(*) from public.movement_history where technician_id=tech and installation_id=inst)=4;

  insert into public.sheets(org_id,technician_id,installation_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
  values(org,tech,inst,'foto','Prueba.jpg','image/jpeg',10,'hash','ready_for_review') returning id into sheet;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,material_id,quantity,unit) values(org,sheet,1,'Tubo',mat,7,'m') returning id into line;
  perform public.confirm_sheet(sheet,jsonb_build_array(jsonb_build_object('line_id',line,'material_id',mat,'quantity',7,'unit','m')),true,
    jsonb_build_object('reviewVersion',0,'header',jsonb_build_object('technician_id',tech,'installation_id',inst,'sheet_date',null),
      'acknowledgedErrors',true,'shortages',jsonb_build_array(jsonb_build_object('material_id',mat,'required',7,'available',5))));
  assert (select balance=-2 from public.transfer_stock(tech));
  assert (select has_negative from public.technician_overview);
  assert (select assigned=6 and returned=1 and consumed=7 from public.installation_activity);
  assert (select sheet_id=sheet and author_name='Ana Gómez' and quantity=-7 from public.movement_history where movement_type='consumption');

  foreach note in array array[null,'','   ',E'  abcd\t'] loop
    begin
      perform public.adjust_stock(main,mat,1,note);
      assert false;
    exception when raise_exception then assert sqlerrm='REASON_REQUIRED'; end;
  end loop;
  begin
    perform public.adjust_stock(wh,mat,1,'Conteo físico');
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: M1'; end;
  begin
    perform public.adjust_stock(main,mat,-6,'Conteo físico');
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: M1'; end;
  assert (select count(*) from public.movement_history)=6;
  preview:=public.adjustment_preview(wh,mat,3);
  assert (preview->>'before')::numeric=-2 and (preview->>'after')::numeric=1;
  perform public.adjust_stock(wh,mat,3,'  Conteo físico  ',-2);
  begin
    perform public.adjust_stock(wh,mat,3,'Conteo físico',-2);
    assert false;
  exception when raise_exception then assert sqlerrm='BALANCE_CHANGED'; end;
  perform public.adjust_stock(main,mat,-1.5,'Tubo dañado',5);
  assert (select main_balance=3.5 from public.search_catalog());
  assert (select balance=1 from public.transfer_stock(tech));
  assert (select count(*) from public.movement_history)=8;
  assert (select count(*) from public.movement_history where movement_type='adjustment' and technician_id=tech
    and material_id=mat and reason='Conteo físico' and quantity=3 and created_by=actor
    and local_date=(now() at time zone 'America/Bogota')::date)=1;
  perform public.void_sheet(sheet,'Corrección de hoja');
  assert (select assigned=6 and returned=1 and consumed=0 from public.installation_activity);
  assert (select balance=8 from public.transfer_stock(tech));
  assert (select count(*) from public.movement_history where sheet_id=sheet)=2;
  reset role;
end;
$$;
rollback;
