-- Prueba de integración de la revisión guardada, el libro, los alias y la anulación.
begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid:=gen_random_uuid();
  org uuid;
  tech uuid;
  wh uuid;
  site uuid;
  hose uuid;
  fitting uuid;
  target uuid;
  items jsonb;
  snapshot jsonb;
  first_result jsonb;
  before_retry jsonb;
begin
  assert not has_function_privilege('authenticated','inventory_private.confirm_sheet(uuid,jsonb,boolean,jsonb)','execute');
  assert not has_function_privilege('anon','public.confirm_sheet(uuid,jsonb,boolean,jsonb)','execute');
  assert to_regprocedure('public.confirm_sheet_review(uuid,integer,jsonb,jsonb)') is null;
  insert into auth.users(id) values(actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org:=public.bootstrap_organization('Consumo ficticio','Ana');
  insert into public.technicians(org_id,full_name) values(org,'Luz') returning id into tech;
  select id into strict wh from public.warehouses where technician_id=tech;
  insert into public.installations(org_id,code,name) values(org,'F1','Taller') returning id into site;
  insert into public.materials(org_id,code,name,unit) values(org,'MG','Manguera 1/2','m') returning id into hose;
  insert into public.materials(org_id,code,name,unit) values(org,'TE','Te de gas','und') returning id into fitting;
  perform public.adjust_stock(wh,hose,12,'Inventario inicial');
  perform public.adjust_stock(wh,fitting,6,'Inventario inicial');

  insert into public.sheets(org_id,technician_id,installation_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,site,'1','ficticia.jpg','image/jpeg',1,'F1','ready_for_review') returning id into target;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,material_id,quantity,unit,status,user_edited,match_method,candidates) values
    (org,target,1,' MÁNG 1/2"',hose,2.5,'m','ok',true,'manual',jsonb_build_array(jsonb_build_object('materialId',fitting))),
    (org,target,2,'mang 1/2 pulg',hose,1.25,'m','ok',true,'manual','[]'),
    (org,target,3,'T sugerida',fitting,2,'und','ok',true,'manual',jsonb_build_array(jsonb_build_object('materialId',fitting))),
    (org,target,4,'T automática',fitting,1,'und','ok',true,'name','[]');
  select jsonb_agg(jsonb_build_object('line_id',id,'material_id',material_id,'quantity',quantity,'unit',unit)
    || case when line_no<=2 then '{"learned_text":"mang 1/2 in"}'::jsonb else '{}'::jsonb end order by line_no)
    into items from public.sheet_lines where sheet_id=target;
  snapshot:=jsonb_build_object('reviewVersion',0,'header',jsonb_build_object('technician_id',tech,'installation_id',site,'sheet_date',null),
    'shortages','[]'::jsonb,'alerts','[{"code":"DUPLICATE_LINE","severity":"warning","message":"Material repetido"}]'::jsonb);
  begin
    perform public.confirm_sheet(target,jsonb_set(items,'{0,quantity}','11'),false,snapshot);
    assert false,'Se aceptó una cantidad diferente del borrador';
  exception when raise_exception then assert sqlerrm='REVIEW_CONFLICT'; end;
  begin
    perform public.confirm_sheet(target,jsonb_set(items,'{2,learned_text}','"alias inyectado"'),false,snapshot);
    assert false,'Se aceptó un alias ajeno a la corrección';
  exception when raise_exception then assert sqlerrm='REVIEW_CONFLICT'; end;
  assert not exists(select from public.inventory_movements where sheet_id=target);
  first_result:=public.confirm_sheet(target,items,false,snapshot);
  assert first_result->>'movements'='2';
  assert (select count(*)=2 and bool_and(warehouse_id=wh and installation_id=site and created_by=actor and movement_type='consumption')
    from public.inventory_movements where sheet_id=target);
  assert (select consumed=3.75 and balance=8.25 from public.sheet_consumption_summary where sheet_id=target and material_id=hose);
  assert (select consumed=3 and balance=3 from public.sheet_consumption_summary where sheet_id=target and material_id=fitting);
  assert (select count(*)=1 and bool_and(material_id=hose and alias='mang 1/2 in' and source='learned') from public.material_aliases);
  select to_jsonb(s) into before_retry from public.sheets s where id=target;
  begin
    perform public.confirm_sheet(target,items,false,snapshot);
    assert false,'Se confirmó dos veces';
  exception when raise_exception then assert sqlerrm='SHEET_ALREADY_CONFIRMED'; end;
  assert (select to_jsonb(s)=before_retry from public.sheets s where id=target);
  assert (select count(*)=2 from public.inventory_movements where sheet_id=target);
  perform public.void_sheet(target,'Doble registro');
  assert (select status='voided' and void_reason='Doble registro' and voided_by=actor and validation_snapshot=snapshot
    from public.sheets where id=target);
  assert (select count(*)=4 from public.inventory_movements where sheet_id=target);
  assert not exists(select from public.inventory_movements where sheet_id=target
    group by material_id having sum(quantity)<>0 or count(*)<>2);
  assert (select balance=12 from public.stock_balances where warehouse_id=wh and material_id=hose);
  assert (select balance=6 from public.stock_balances where warehouse_id=wh and material_id=fitting);
  begin
    perform public.confirm_sheet(target,items,false,snapshot);
    assert false,'Se reconfirmó una hoja anulada';
  exception when raise_exception then assert sqlerrm='SHEET_NOT_CONFIRMABLE'; end;
end;
$$;
rollback;
