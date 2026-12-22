begin;
set local plpgsql.check_asserts=on;
do $$
declare
  org uuid;
  other_org uuid;
  actor uuid:=gen_random_uuid();
  outsider uuid:=gen_random_uuid();
  tech uuid;
  wh uuid;
  inst uuid;
  mat uuid;
  sh uuid;
  lines jsonb;
  details text;
  snapshot jsonb;
begin
  assert exists(select from storage.buckets where id='sheet-files' and public=false);
  insert into auth.users(id) values(actor),(outsider);
  insert into organizations(name) values('A') returning id into org;
  insert into organizations(name) values('B') returning id into other_org;
  insert into profiles(id,org_id,full_name) values(actor,org,'A'),(outsider,other_org,'B');
  perform set_config('request.jwt.claim.sub',actor::text,true);
  insert into technicians(org_id,full_name) values(org,'Ana') returning id into tech;
  select id into strict wh from warehouses where technician_id=tech;
  insert into installations(org_id,code,name) values(org,'I','Obra') returning id into inst;
  insert into materials(org_id,code,name,unit) values(org,'M','Cable','m') returning id into mat;
  insert into materials(org_id,code,name,unit,is_active) values(other_org,'M','Cable','m',true),(org,'X','Cable','m',false);
  assert (select count(*) from match_materials('CÁBLE'))=1;
  perform adjust_stock(wh,mat,5,'Inicio');

  for k in 1..2 loop
    insert into sheets(org_id,technician_id,installation_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
    values(org,tech,inst,'file'||k,'test','image/jpeg',10,'hash'||k,'ready_for_review') returning id into sh;
    insert into sheet_lines(org_id,sheet_id,line_no,raw_text,material_id,quantity,unit,user_edited,match_method)
      select org,sh,n,'Hilo'||k,mat,k+1,'m',true,'manual' from generate_series(1,2) n;
    snapshot:=jsonb_build_object('test',true,'reviewVersion',0,'header',jsonb_build_object(
      'technician_id',tech,'installation_id',inst,'sheet_date',null),'acknowledgedErrors',true,
      'shortages',case when k=2 then jsonb_build_array(jsonb_build_object('material_id',mat,'required',6,'available',5)) else '[]'::jsonb end);
    select jsonb_agg(jsonb_build_object('line_id',id,'material_id',mat,'quantity',k+1,'unit','m','learned_text','hilo'||k) order by line_no)
    into lines from sheet_lines where sheet_id=sh;
    perform set_config('request.jwt.claim.sub',outsider::text,true);
    begin
      perform confirm_sheet(sh,lines,true,'{}');
      assert false;
    exception when raise_exception then assert sqlerrm='SHEET_NOT_CONFIRMABLE'; end;
    perform set_config('request.jwt.claim.sub',actor::text,true);
    set local role authenticated;
    begin
      update sheets set status='confirmed',confirmed_by=actor,confirmed_at=now() where id=sh;
      assert false, 'La confirmación directa debe fallar';
    exception when raise_exception then assert sqlerrm='SHEET_LOCKED'; end;
    assert not exists(select from inventory_movements where sheet_id=sh);
    if k=2 then
      begin
        perform confirm_sheet(sh,lines,false,snapshot);
        assert false;
      exception when raise_exception then
        get stacked diagnostics details=pg_exception_detail;
        assert sqlerrm='INSUFFICIENT_TECHNICIAN_STOCK' and (details::jsonb->0->>'required')::numeric=6;
      end;
      assert not exists(select from inventory_movements where sheet_id=sh);
      assert not exists(select from sheet_lines where sheet_id=sh and (material_id is distinct from mat or quantity is distinct from k+1 or status<>'unmatched'));
      assert not exists(select from material_aliases where org_id=org and alias='hilo2');
      assert (select status from sheets where id=sh)='ready_for_review';
    end if;
    perform confirm_sheet(sh,lines,k=2,snapshot);
    assert (select status='confirmed' and confirmed_by=actor and confirmed_at is not null
      and validation_snapshot @> '{"test":true}' and (validation_snapshot ? 'EXCEEDS_TECHNICIAN_STOCK')=(k=2)
      from sheets where id=sh);
    assert (select balance from stock_balances where warehouse_id=wh)=5-2*(k+1);
    assert exists(select from match_materials('Hilo'||k) where material_id=mat and matched_on='alias' and score=1);
    begin
      perform confirm_sheet(sh,lines,true,'{}');
      assert false;
    exception when raise_exception then assert sqlerrm='SHEET_ALREADY_CONFIRMED'; end;
    assert (select count(*) from inventory_movements where sheet_id=sh)=1;
    assert exists(select from inventory_movements where sheet_id=sh and movement_type='consumption'
      and quantity=-2*(k+1) and warehouse_id=wh and installation_id=inst and material_id=mat);
    begin
      update sheet_lines set quantity=1 where sheet_id=sh;
      assert false;
    exception when raise_exception then assert sqlerrm='SHEET_LOCKED'; end;
    begin
      perform void_sheet(sh,' ');
      assert false;
    exception when raise_exception then assert sqlerrm='REASON_REQUIRED'; end;
    begin
      update sheets set status='voided',voided_by=actor,voided_at=now() where id=sh;
      assert false, 'La anulación directa debe fallar';
    exception when raise_exception then assert sqlerrm='SHEET_LOCKED'; end;
    perform void_sheet(sh,'Corrección');
    begin
      perform void_sheet(sh,'Repetición');
      assert false;
    exception when raise_exception then assert sqlerrm='SHEET_NOT_VOIDABLE'; end;
    assert (select count(*)=2 and sum(quantity)=0 and bool_or(movement_type='consumption_reversal')
      from inventory_movements where sheet_id=sh);
    assert (select balance from stock_balances where warehouse_id=wh)=5;
    assert (select status='voided' and voided_by=actor and void_reason='Corrección' from sheets where id=sh);
    reset role;
  end loop;
  raise notice 'Hojas correctas';
end;
$$;
rollback;
