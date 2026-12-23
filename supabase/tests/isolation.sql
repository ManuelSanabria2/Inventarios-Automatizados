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

  assert not exists(
    select from pg_proc p where p.pronamespace in ('public'::regnamespace,'inventory_private'::regnamespace)
    and not exists (select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
    and (has_function_privilege('anon',p.oid,'EXECUTE')
         or not coalesce(p.proconfig @> array['search_path=pg_catalog'],false)
         or (p.prorettype='trigger'::regtype and has_function_privilege('authenticated',p.oid,'EXECUTE')))
  ),'Privilegios o ruta de búsqueda de una función';
  assert not has_function_privilege('authenticated','public._write_inventory(text,jsonb,uuid,uuid,uuid,text,text)','EXECUTE');
  assert not has_schema_privilege('authenticated','inventory_private','USAGE');
  assert not exists(
    select from pg_class c where c.relnamespace='public'::regnamespace and relkind in ('r','p','v')
    and (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      or has_table_privilege('authenticated',c.oid,'TRUNCATE,TRIGGER')
      or (c.relkind='v' and (not coalesce(c.reloptions @> array['security_invoker=true'],false)
        or has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE'))))
  ),'Permiso de tabla o vista inesperado';
  assert not has_table_privilege('authenticated','public.stock_imports','INSERT,UPDATE,DELETE');
  assert not has_table_privilege('authenticated','public.transfer_requests','SELECT,INSERT,UPDATE,DELETE');
  assert not has_table_privilege('authenticated','public.extraction_limits','SELECT,INSERT,UPDATE,DELETE');
  assert not has_table_privilege('authenticated','inventory_private.import_limits','SELECT,INSERT,UPDATE,DELETE');
  assert exists(select from storage.buckets where id='sheet-files' and not public
    and file_size_limit between 1 and 15728640 and allowed_mime_types=array['image/jpeg','application/pdf']);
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
  ib uuid;
  upload_id uuid:=gen_random_uuid();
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
  insert into public.installations(org_id,code,name) values(b,'B','Obra B') returning id into ib;
  update public.materials set category='Privada B',min_stock=20 where id=mb;
  insert into public.material_aliases(org_id,material_id,alias,source) values(b,mb,'Alias B','manual');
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
    'warehouses','sheets','sheet_lines','material_rules','inventory_movements','stock_balances','org_settings',
    'stock_imports','technician_overview','sheet_overview','movement_history','installation_activity','sheet_consumption_summary']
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


  -- Las vistas y las RPC de las fases 2 a 8 conservan el ámbito de la sesión.
  assert public.immutable_unaccent('Á')='A' and public.normalize_text('TÚBO')='tubo';
  perform public.save_org_settings('Nueva A','A editado',0.88,0.5,0.7,2,5);
  assert not exists(select from public.search_catalog() where id=mb);
  assert not exists(select from public.low_stock_catalog() where id=mb);
  assert not exists(select from public.alias_owner('Alias B'));
  assert not exists(select from public.material_balances(mb));
  assert not ('Privada B'=any(public.material_categories()));
  assert public.catalog_existing_codes(array['B'])='{}'::text[];
  assert not exists(select from public.stock_import_materials(array['B']));
  assert not exists(select from public.transfer_stock(tb));
  assert not exists(select from public.transfer_stock() where id=mb);
  assert public.dashboard_summary() @> '{"organization":"Nueva A","review":0,"recent":[],"popular":[]}';
  assert public.sheet_activity(array[sb]) @> '{"count":0,"ready":[],"failed":[],"pending":[]}';
  assert public.sheet_review_context(sb) is null;
  assert public.review_inputs(sb,jsonb_build_object('technician_id',tb),true) is null;
  assert public.sheet_matching_context(sb,now(),array['B'],array['B']) is null;
  assert (select outcome from public.start_sheet_extraction(sb,'modelo'))='NOT_FOUND';
  assert public.finish_sheet_extraction(sb,now(),'{}')=false;
  assert public.report_data('technician',tb)->'rows'='[]';
  assert public.report_data('inventory',wb)->'rows'='[]';
  assert public.report_data('material',mb)->'rows'='[]';
  assert public.report_data('installation',ib)->'rows'='[]';
  assert public.report_data('sheets')->'rows'='[]';
  begin
    perform public.adjustment_preview(wb,mb,1);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_WAREHOUSE'; end;
  begin
    perform public.save_sheet_review(sb,0,gen_random_uuid(),'{}',true);
    assert false;
  exception when raise_exception then assert sqlerrm='SHEET_NOT_EDITABLE'; end;
  begin
    perform public.replace_uploaded_sheet(sb,0,gen_random_uuid(),'x.pdf','application/pdf',1,repeat('a',64),true);
    assert false;
  exception when raise_exception then assert sqlerrm='REPLACEMENT_CONFLICT'; end;
  insert into storage.objects(bucket_id,name) values('sheet-files',a::text||'/'||upload_id::text||'/original.pdf');
  begin
    perform public.register_uploaded_sheet(upload_id,tb,'x.pdf','application/pdf',1,repeat('a',64),false);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
  begin
    perform public.register_uploaded_sheet(upload_id,ta,'x.pdf','application/pdf',1,repeat('a',64),false,ib);
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_INSTALLATION'; end;
  begin
    perform public.import_stock_batch(gen_random_uuid(),'prueba',repeat('a',64),repeat('b',64),1,1,
      jsonb_build_array(jsonb_build_object('material_id',mb,'code','B','unit','m','quantity',1)));
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_MATERIAL'; end;
  assert not exists(select from public.stock_imports);
  assert not exists(select from public.inventory_movements);
  perform public.import_catalog(jsonb_build_array(jsonb_build_object('rowNumber',2,'code','B',
      'name','Mismo código en A','unit','m','org_id',b,'id',mb)));
  assert exists(select from public.materials where org_id=a and code='B' and id<>mb);
  for i in 1..60 loop assert public.take_import_slot('action'); end loop;
  assert not public.take_import_slot('action');
  for i in 2..30 loop assert public.take_import_slot('write'); end loop;
  begin
    perform public.import_catalog('[{"rowNumber":2,"code":"LIMIT","name":"Tubo","unit":"m"}]');
    assert false;
  exception when raise_exception then assert sqlerrm='RATE_LIMIT'; end;
  begin
    perform public.import_stock_batch(gen_random_uuid(),'prueba',repeat('a',64),repeat('b',64),1,1,items);
    assert false;
  exception when raise_exception then assert sqlerrm='RATE_LIMIT'; end;
  assert not exists(select from public.materials where code='LIMIT');

  perform set_config('request.jwt.claim.sub',ub::text,true);
  assert public.take_import_slot('action') and public.take_import_slot('write');
  assert (select name from public.organizations where id=b)='Organización B';
  assert (select full_name from public.profiles where id=ub)='Usuario B';
  assert (select match_auto_threshold from public.org_settings where org_id=b)=0.85;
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
