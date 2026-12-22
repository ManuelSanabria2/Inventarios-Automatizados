begin;
set local plpgsql.check_asserts=on;
do $$
declare
 actor uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid();
 org uuid;
 other_org uuid;
 tech uuid;
 other_tech uuid;
 original uuid;
 active uuid;
 failed uuid;
 replacement uuid:=gen_random_uuid();
 foreign_id uuid;
 activity jsonb;
 result jsonb;
begin
 assert not has_function_privilege('anon','public.sheet_activity(uuid[])','execute');
 assert not has_function_privilege('anon','public.replace_uploaded_sheet(uuid,integer,uuid,text,text,bigint,text,boolean)','execute');
 insert into auth.users(id) values(actor),(outsider);
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 other_org:=public.bootstrap_organization('Empresa B','Sara');
 insert into public.technicians(org_id,full_name) values(other_org,'B') returning id into other_tech;
 insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
 values(other_org,other_tech,'ajena','a','image/jpeg',2,'A','ready_for_review') returning id into foreign_id;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 org:=public.bootstrap_organization('Empresa A','Ana');
 insert into public.technicians(org_id,full_name) values(org,'A') returning id into tech;
 insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status,sheet_date)
 values(org,tech,'anterior','prueba','image/jpeg',2,'B','ready_for_review','2026-12-03') returning id into original;
 insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status,extraction_started_at)
 values(org,tech,'procesando','p','image/jpeg',2,'C','processing',now()) returning id into active;
 insert into public.sheets(org_id,technician_id,storage_path,original_filename,mime_type,file_size,file_hash,status)
 values(org,tech,'fallida','f','image/jpeg',2,'D','failed') returning id into failed;
 activity:=public.sheet_activity(array[original,active,failed,foreign_id]);
 assert activity=jsonb_build_object('count',1,'ready',jsonb_build_array(original),'pending',jsonb_build_array(active),
  'failed',jsonb_build_array(failed),'stuck','[]'::jsonb);
 assert (select reading_issue='empty' from public.sheet_overview where id=original);
 insert into public.sheet_lines(org_id,sheet_id,line_no,raw_text,legibility)
 values(org,original,1,'','illegible');
 assert (select reading_issue='illegible' from public.sheet_overview where id=original);
 begin
  perform public.replace_uploaded_sheet(foreign_id,0,replacement,'foto','image/jpeg',2,repeat('0',64),false);
  assert false;
 exception when raise_exception then assert sqlerrm='REPLACEMENT_CONFLICT';end;
 begin
  perform public.replace_uploaded_sheet(active,0,replacement,'foto','image/jpeg',2,repeat('0',64),false);
  assert false;
 exception when raise_exception then assert sqlerrm='REPLACEMENT_CONFLICT';end;
 update public.sheets set extraction_started_at=now()-interval '6 minutes' where id=active;
 assert public.sheet_activity('{}')->'stuck'=jsonb_build_array(active);
 begin
  perform public.replace_uploaded_sheet(original,0,replacement,'foto','image/jpeg',2,repeat('0',64),false);
  assert false;
 exception when raise_exception then assert sqlerrm='MISSING_OBJECT';end;
 assert (select status='ready_for_review' from public.sheets where id=original);
 insert into storage.objects(bucket_id,name) values('sheet-files',org::text||'/'||replacement::text||'/original.jpg');
 begin
  perform public.replace_uploaded_sheet(original,1,replacement,'foto','image/jpeg',2,repeat('0',64),false);
  assert false;
 exception when raise_exception then assert sqlerrm='REPLACEMENT_CONFLICT';end;
 result:=public.replace_uploaded_sheet(original,0,replacement,'foto','image/jpeg',2,repeat('0',64),false);
 assert result=jsonb_build_object('id',replacement,'duplicate',false);
 assert public.replace_uploaded_sheet(original,0,replacement,'foto','image/jpeg',2,repeat('0',64),false)=result;
 assert (select status='discarded' and replaced_by=replacement from public.sheets where id=original);
 assert (select status='uploaded' and technician_id=tech and sheet_date='2026-12-03' from public.sheets where id=replacement);
 assert public.sheet_activity(array[original])->>'count'='0';
 assert not exists(select from public.inventory_movements);
end;
$$;
rollback;
