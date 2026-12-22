\set ON_ERROR_STOP on
-- Solo en una base local desechable. Requiere psql, permisos de administrador
-- y conexión local de dblink por socket. Se confirman los datos de prueba.
create extension if not exists dblink with schema extensions;
set search_path = public, extensions;
set plpgsql.check_asserts = on;

create temporary table fixture as
select gen_random_uuid() as a, gen_random_uuid() as b, gen_random_uuid() as u,
       gen_random_uuid() as t, gen_random_uuid() as i, gen_random_uuid() as m,
       gen_random_uuid() as other, gen_random_uuid() as inactive;

create function pg_temp.items(mid uuid, qty numeric) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('material_id',mid,'quantity',qty));
$$;

do $$
declare
  f fixture%rowtype;
  wh uuid;
  tw uuid;
  before_count int;
  bad uuid;
begin
  select * into f from fixture;
  insert into auth.users(id) values(f.u);
  insert into organizations(id,name) values(f.a,'A'),(f.b,'B');
  insert into profiles(id,org_id,full_name) values(f.u,f.a,'Test');
  insert into technicians(id,org_id,full_name) values(f.t,f.a,'Ana');
  insert into installations(id,org_id,code,name) values(f.i,f.a,'I','Obra');
  insert into materials(id,org_id,code,name,unit,is_active) values
    (f.m,f.a,'M','Cable','m',true),(f.other,f.b,'M','Cable','m',true),
    (f.inactive,f.a,'OFF','Tubo','m',false);
  select id into strict wh from warehouses where org_id=f.a and kind='main';
  select id into strict tw from warehouses where technician_id=f.t;

  assert not has_table_privilege('authenticated','inventory_movements','INSERT,UPDATE,DELETE,TRUNCATE');
  assert not has_table_privilege('anon','inventory_movements','INSERT,UPDATE,DELETE,TRUNCATE');
  assert not has_function_privilege('authenticated',
    '_write_inventory(text,jsonb,uuid,uuid,uuid,text,text)','EXECUTE');
  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform post_stock_in(pg_temp.items(f.m,1),null);
    assert false;
  exception when raise_exception then assert sqlerrm='NOT_AUTHENTICATED'; end;
  perform set_config('request.jwt.claim.sub',f.u::text,true);
  foreach bad in array array[f.other,f.inactive,gen_random_uuid()] loop
    begin
      perform post_stock_in(pg_temp.items(bad,1),null);
      assert false;
    exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
  end loop;
  insert into technicians(id,org_id,full_name) values(f.other,f.b,'Otro');
  insert into installations(id,org_id,code,name) values(f.other,f.b,'I','Otra');
  begin
    perform assign_material(f.other,f.i,pg_temp.items(f.m,1),null);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
  begin
    perform assign_material(f.t,f.other,pg_temp.items(f.m,1),null);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_INSTALLATION'; end;
  begin
    perform adjust_stock((select id from warehouses where org_id=f.b and kind='main'),f.m,1,'Otro');
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_WAREHOUSE'; end;
  set local role authenticated;
  begin
    insert into inventory_movements(org_id,warehouse_id,material_id,quantity,movement_type,created_by)
    values(f.a,wh,f.m,99,'stock_in',f.u);
    assert false;
  exception when insufficient_privilege then null; end;
  perform post_stock_in(pg_temp.items(f.m,10),'Entrada');
  reset role;
  assert (select balance from stock_balances where warehouse_id=wh)=10;
  begin
    update inventory_movements set quantity=100 where org_id=f.a;
    assert false;
  exception when raise_exception then assert sqlerrm='IMMUTABLE_MOVEMENT'; end;
  begin
    delete from inventory_movements where org_id=f.a;
    assert false;
  exception when raise_exception then assert sqlerrm='IMMUTABLE_MOVEMENT'; end;

  perform assign_material(f.t,f.i,pg_temp.items(f.m,6),'Obra');
  assert (select balance from stock_balances where warehouse_id=wh)=4;
  assert (select balance from stock_balances where warehouse_id=tw)=6;
  select count(*) into before_count from inventory_movements where org_id=f.a;
  assert before_count=3;
  begin
    perform assign_material(f.t,f.i,pg_temp.items(f.m,3)||pg_temp.items(f.m,3),null);
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: M'; end;
  assert (select count(*) from inventory_movements where org_id=f.a)=before_count;
  begin
    perform return_material(f.t,pg_temp.items(f.m,7),null);
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: M'; end;
  perform return_material(f.t,pg_temp.items(f.m,2),'Sobrante');
  assert (select balance from stock_balances where warehouse_id=tw)=4;
  assert (select balance from stock_balances where warehouse_id=wh)=6;
  begin
    perform adjust_stock(wh,f.m,-7,'Conteo');
    assert false;
  exception when raise_exception then assert sqlerrm='INSUFFICIENT_STOCK: M'; end;
  begin
    perform adjust_stock(wh,f.m,1,' ');
    assert false;
  exception when raise_exception then assert sqlerrm='REASON_REQUIRED'; end;
  perform adjust_stock(wh,f.m,-1,'Conteo');
  assert (select balance from stock_balances where warehouse_id=wh)=5;
  assert (select count(*) from inventory_movements where org_id=f.a)=6;
end;
$$;

-- A retiene el bloqueo tras retirar 4 de 5. B intenta retirar otros 4.
select dblink_connect('b',format('dbname=%L port=%s',current_database(),current_setting('port')));
select dblink_exec('b',format('set request.jwt.claim.sub = %L',u)) from fixture;
select dblink_exec('b','set role authenticated');
select dblink_exec('b','set statement_timeout = 15000');
create temp table remote_session as
select * from dblink('b','select pg_backend_pid()') as r(pid int);
begin;
select set_config('request.jwt.claim.sub',u::text,true) from fixture;
select assign_material(t,i,pg_temp.items(m,4),'A') from fixture;
select dblink_send_query('b',format('select public.assign_material(%L,%L,%L,%L)',
  t,i,pg_temp.items(m,4),'B')) from fixture;
do $$
begin
  for attempt in 1..100 loop
    if exists (select from pg_locks join remote_session using(pid)
               where locktype='advisory' and not granted
                 and pg_backend_pid()=any(pg_blocking_pids(pid))) then
      raise notice 'B espera el bloqueo de A';
      return;
    end if;
    perform pg_sleep(0.05);
  end loop;
  raise exception 'No se observó el bloqueo';
end;
$$;
commit;

do $$
declare org uuid := (select a from fixture);
begin
  perform * from dblink_get_result('b',false) as r(result jsonb);
  assert dblink_error_message('b') like '%INSUFFICIENT_STOCK: M%';
  assert (select balance from stock_balances join warehouses w on w.id=warehouse_id
          where w.org_id=org and kind='main')=1;
  assert (select count(*) from inventory_movements where org_id=org)=8;
  assert (select count(distinct transfer_group_id) from inventory_movements where org_id=org)=3;
  assert not exists (select from inventory_movements where org_id=org and transfer_group_id is not null
    group by transfer_group_id having sum(quantity)<>0 or count(*)<>2 or count(distinct warehouse_id)<>2);
  raise notice 'Libro y concurrencia correctos';
end;
$$;
select dblink_disconnect('b');

-- Dos sesiones intentan confirmar el mismo borrador. La primera mantiene
-- abierta la transacción para comprobar que la segunda espera por la hoja.
create temporary table review_race as
select gen_random_uuid() as target,gen_random_uuid() as line_id,a,u,t,m from fixture;
insert into public.sheets(id,org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status,created_by)
select target,a,t,'carrera','prueba.jpg','image/jpeg',1,'carrera','ready_for_review',u from review_race;
insert into public.sheet_lines(id,org_id,sheet_id,line_no,raw_text,material_id,quantity,unit,status)
select line_id,a,target,1,'Cable',m,1,'m','ok' from review_race;
create temporary table confirmation_args as
select target,u,jsonb_build_array(jsonb_build_object('line_id',line_id,'material_id',m,'quantity',1,'unit','m')) as items,
  jsonb_build_object('reviewVersion',0,'header',jsonb_build_object('technician_id',t,'installation_id',null,'sheet_date',null),
    'shortages','[]'::jsonb) as snapshot from review_race;
grant select on confirmation_args to authenticated;
select dblink_connect('second_review',format('dbname=%L port=%s',current_database(),current_setting('port')));
select dblink_exec('second_review',format('set request.jwt.claim.sub = %L',u)) from confirmation_args;
select dblink_exec('second_review','set role authenticated');
select dblink_exec('second_review','set statement_timeout = 15000');
create temporary table reviewing as
select * from dblink('second_review','select pg_backend_pid()') as r(pid int);

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub',u::text,true) from confirmation_args;
select public.confirm_sheet(target,items,false,snapshot) from confirmation_args;
reset role;
select dblink_send_query('second_review',format('select public.confirm_sheet(%L,%L,false,%L)',
  target,items,snapshot)) from confirmation_args;
do $$
begin
  for attempt in 1..100 loop
    if exists(select from reviewing where pg_backend_pid()=any(pg_blocking_pids(pid))) then
      raise notice 'Segunda confirmación en espera del bloqueo de hoja';
      return;
    end if;
    perform pg_sleep(0.05);
  end loop;
  raise exception 'No se observó la espera de la segunda confirmación';
end;
$$;
commit;

do $$
declare org uuid := (select a from fixture);
begin
  perform * from dblink_get_result('second_review',false) as r(result jsonb);
  assert dblink_error_message('second_review') like '%SHEET_ALREADY_CONFIRMED%';
  assert (select count(*)=1 and sum(quantity)=-1 from public.inventory_movements
    where org_id=org and sheet_id=(select target from review_race));
  raise notice 'Confirmación concurrente correcta, un solo consumo';
end;
$$;
select dblink_disconnect('second_review');
