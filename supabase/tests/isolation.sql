-- Ejecutar con psql -v ON_ERROR_STOP=1 sobre Supabase local.
-- Solo metadatos sintéticos. No se crean ni eliminan archivos físicos.
begin;
set local plpgsql.check_asserts = on;
-- Emula la sesión de Storage para probar DELETE bajo RLS en storage.objects.
set local storage.allow_delete_query = 'true';

do $$
declare
  exposed text;
begin
  select string_agg(relname, ', ' order by relname) into exposed
  from pg_class where relnamespace='public'::regnamespace
    and relkind in ('r','p') and not relrowsecurity;
  if exposed is not null then raise exception 'Tablas sin RLS: %', exposed; end if;
  assert (select relrowsecurity from pg_class where oid='storage.objects'::regclass);
  assert not exists (
    select from pg_policies where schemaname='public' and roles && array['anon','public']::name[]
  );
  assert not has_function_privilege('anon','public.bootstrap_organization(text,text)','EXECUTE');
  assert not has_table_privilege('anon','public.materials','SELECT,INSERT,UPDATE,DELETE');
end;
$$;

do $$
declare
  ua uuid := gen_random_uuid();
  ub uuid := gen_random_uuid();
  peer uuid := gen_random_uuid();
  a uuid;
  b uuid;
  ma uuid;
  mb uuid;
  ta uuid;
  tb uuid;
  ia uuid;
  wb uuid;
  sb uuid;
  pb text;
  pa text;
  tbl text;
  visible boolean;
  items jsonb;
begin
  insert into auth.users(id) values(ua),(ub),(peer);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',ub::text,true);
  b := public.bootstrap_organization('Organización B','Usuario B');
  pb := b::text || '/b.pdf';
  insert into public.materials(org_id,code,name,unit) values(b,'B','Exclusivo B','m') returning id into mb;
  insert into public.technicians(org_id,full_name) values(b,'Técnico B') returning id into tb;
  select id into strict wb from public.warehouses where kind='main';
  insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
  values(b,tb,pb,'b.pdf','application/pdf',12,'B','ready_for_review') returning id into sb;
  insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text) values(b,sb,1,'B');
  insert into storage.objects(bucket_id,name) values('sheet-files',pb);
  items := jsonb_build_array(jsonb_build_object('material_id',mb,'quantity',10));
  perform public.post_stock_in(items,'B');
  assert (select balance from public.stock_balances where warehouse_id=wb)=10;
  assert exists(select from storage.objects where bucket_id='sheet-files' and name=pb);

  perform set_config('request.jwt.claim.sub',ua::text,true);
  assert public.current_org_id() is null;
  assert not exists(select from public.materials);
  a := public.bootstrap_organization('Organización A','Usuario A');
  assert a <> b and public.current_org_id()=a;
  assert (select count(*) from public.warehouses where kind='main')=1;
  assert (select count(*) from public.org_settings)=1;
  begin
    perform public.bootstrap_organization('Duplicada','Usuario A');
    assert false;
  exception when raise_exception then assert sqlerrm='ALREADY_ONBOARDED'; end;

  reset role;
  insert into public.profiles(id,org_id,full_name) values(peer,a,'Colega A');
  set local role authenticated;
  assert (select count(*) from public.profiles)=2;
  assert not exists(select from public.profiles where id=ub);
  update public.profiles set full_name='A editado' where id=ua;
  assert found;
  update public.profiles set full_name='Otro' where id in (peer,ub);
  assert not found;
  begin
    update public.profiles set org_id=b where id=ua;
    assert false;
  exception when insufficient_privilege then null; end;
  assert not has_column_privilege('authenticated','public.profiles','role','UPDATE');
  assert not has_column_privilege('authenticated','public.organizations','id','UPDATE');
  update public.organizations set name='Nueva A' where id=a;
  assert found;
  update public.organizations set name='Otra' where id=b;
  assert not found;
  assert (select count(*) from public.organizations)=1;

  foreach tbl in array array['materials','technicians','installations','material_aliases',
    'warehouses','sheets','sheet_lines','material_rules','inventory_movements','stock_balances','org_settings']
  loop
    execute format('select exists(select from public.%I where org_id=$1)',tbl) into visible using b;
    assert not visible, tbl;
  end loop;

  insert into public.materials(org_id,code,name,unit) values(a,'A','Tubo A','m') returning id into ma;
  insert into public.technicians(org_id,full_name) values(a,'Técnico A') returning id into ta;
  insert into public.installations(org_id,code,name) values(a,'A','Obra A') returning id into ia;
  update public.materials set name='Editado' where id=mb;
  assert not found;
  update public.technicians set full_name='Editado' where id=tb;
  assert not found;
  update public.sheets set notes='Editado' where id=sb;
  assert not found;
  delete from public.materials where id=mb;
  assert not found;
  delete from public.technicians where id=tb;
  assert not found;
  delete from public.sheets where id=sb;
  assert not found;
  begin
    update public.materials set org_id=b where id=ma;
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into public.materials(org_id,code,name,unit) values(b,'X','X','m');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into public.technicians(org_id,full_name) values(b,'Ajeno');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash)
    values(b,tb,pb,'b.pdf','application/pdf',12,'B');
    assert false;
  exception when insufficient_privilege then null; end;
  assert not has_table_privilege('authenticated','public.inventory_movements','INSERT,UPDATE,DELETE,TRUNCATE');
  begin
    update public.inventory_movements set quantity=20 where org_id=b;
    assert false;
  exception when insufficient_privilege then null; end;

  pa := a::text || '/a.pdf';
  insert into storage.objects(bucket_id,name) values('sheet-files',pa);
  assert exists(select from storage.objects where name=pa and bucket_id='sheet-files');
  assert not exists(select from storage.objects where name=pb and bucket_id='sheet-files');
  begin
    insert into storage.objects(bucket_id,name) values('sheet-files',b::text || '/ajeno.pdf');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects(bucket_id,name) values('sheet-files',a::text || '-otra/a.pdf');
    assert false;
  exception when insufficient_privilege then null; end;
  update storage.objects set name=a::text || '/movido.pdf'
    where bucket_id='sheet-files' and name in (pa,pb);
  assert not found;
  delete from storage.objects where bucket_id='sheet-files' and name=pb;
  assert not found;
  delete from storage.objects where bucket_id='sheet-files' and name=pa;
  assert found;

  assert not exists(select from public.match_materials('Exclusivo B') where material_id=mb);
  begin
    perform public.assign_material(tb,ia,items,null);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
  begin
    perform public.return_material(tb,items,null);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
  begin
    perform public.post_stock_in(items,null);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
  begin
    perform public.adjust_stock(wb,ma,1,'Test');
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_WAREHOUSE'; end;
  begin
    perform public.confirm_sheet(sb,'[]',true,'{}');
    assert false;
  exception when raise_exception then assert sqlerrm='SHEET_NOT_CONFIRMABLE'; end;
  begin
    perform public.void_sheet(sb,'Test');
    assert false;
  exception when raise_exception then assert sqlerrm='SHEET_NOT_VOIDABLE'; end;

  perform set_config('request.jwt.claim.sub',ub::text,true);
  assert exists(select from storage.objects where bucket_id='sheet-files' and name=pb);
  assert (select count(*) from public.inventory_movements)=1;
  assert (select balance from public.stock_balances where warehouse_id=wb)=10;
  assert (select name from public.materials where id=mb)='Exclusivo B';
  assert (select full_name from public.technicians where id=tb)='Técnico B';
  assert (select status='ready_for_review' and notes is null from public.sheets where id=sb);
  raise notice 'Aislamiento de organizaciones, perfiles, RPC y Storage correcto';
end;
$$;
rollback;
