begin;
set local plpgsql.check_asserts=on;
do $$
declare
 actor uuid:=gen_random_uuid();
 second_actor uuid:=gen_random_uuid();
 org uuid;
 tech uuid;
 other_tech uuid;
 inst uuid;
 first_id uuid:=gen_random_uuid();
 second_id uuid:=gen_random_uuid();
 result jsonb;
 requested timestamptz;
begin
 insert into auth.users(id) values(actor),(second_actor);
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 org:=public.bootstrap_organization('Prueba subida','Ana');
 insert into public.technicians(org_id,full_name) values(org,'Leo') returning id into tech;
 insert into public.installations(org_id,code,name) values(org,'O1','Casa') returning id into inst;
 begin
   perform public.register_uploaded_sheet(first_id,tech,'obra.png','image/jpeg',10,repeat('a',64),false);
   assert false;
 exception when raise_exception then assert sqlerrm='MISSING_OBJECT'; end;
 insert into storage.objects(bucket_id,name) values
 ('sheet-files',org||'/'||first_id||'/original.jpg'),('sheet-files',org||'/'||second_id||'/original.jpg');
 begin
   perform public.register_uploaded_sheet(first_id,tech,'obra.png','image/jpeg',10,'invalido',false);
   assert false;
 exception when raise_exception then assert sqlerrm='INVALID_FILE'; end;
 result:=public.register_uploaded_sheet(first_id,tech,'obra.png','image/jpeg',10,repeat('a',64),false,inst,'2026-02-10');
 assert result->>'duplicate'='false';
 assert (select status='uploaded' and sheet_date='2026-02-10' and created_by=actor and storage_path=org||'/'||first_id||'/original.jpg' from public.sheets);
 result:=public.register_uploaded_sheet(first_id,tech,'obra.png','image/jpeg',10,repeat('a',64),false,inst,'2026-02-10');
 assert result->>'id'=first_id::text;
 assert (select count(*) from public.sheets)=1;
 result:=public.register_uploaded_sheet(second_id,tech,'otro.png','image/jpeg',10,repeat('a',64),false);
 assert result->>'duplicate'='true' and result->>'id'=first_id::text;
 assert (select count(*) from public.sheets)=1;
 result:=public.register_uploaded_sheet(second_id,tech,'otro.png','image/jpeg',10,repeat('a',64),true);
 assert (select count(*) from public.sheet_overview)=2;
 assert public.request_sheet_processing(first_id)='queued';
 select processing_requested_at into requested from public.sheets where id=first_id;
 assert requested is not null;
 assert public.request_sheet_processing(first_id)='queued';
 assert (select processing_requested_at=requested and status='uploaded' from public.sheets where id=first_id);
 update public.sheets set validation_snapshot='{"alerts":[{},{}]}' where id=first_id;
 assert (select alert_count=2 and technician_name='Leo' and installation_code='O1' from public.sheet_overview where id=first_id);
 assert not exists(select from public.inventory_movements);
 perform set_config('request.jwt.claim.sub',second_actor::text,true);
 org:=public.bootstrap_organization('Segunda empresa','Juan');
 assert not exists(select from public.sheet_overview);
 begin
  perform public.request_sheet_processing(first_id);
  assert false;
 exception when raise_exception then assert sqlerrm='SHEET_NOT_FOUND'; end;
 insert into public.technicians(org_id,full_name) values(org,'Lina') returning id into other_tech;
 second_id:=gen_random_uuid();
 insert into storage.objects(bucket_id,name) values('sheet-files',org||'/'||second_id||'/original.pdf');
 begin
   perform public.register_uploaded_sheet(second_id,tech,'obra.pdf','application/pdf',20,repeat('a',64),false);
   assert false;
 exception when raise_exception then assert sqlerrm='INVALID_TECHNICIAN'; end;
 result:=public.register_uploaded_sheet(second_id,other_tech,'obra.pdf','application/pdf',20,repeat('a',64),false);
 assert result->>'duplicate'='false';
 reset role;
end;
$$;
rollback;
