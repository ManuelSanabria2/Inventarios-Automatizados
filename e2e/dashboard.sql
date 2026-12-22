-- Solo en la transacción de Playwright, antes de volver al rol authenticated.
-- 500 ingresos y 450 hojas con diez consumos cada una.
reset role;
do $$
declare
  org uuid:=public.current_org_id();
  tech uuid;
  wh uuid;
  main uuid;
begin
  assert (select name from public.organizations where id=org)='Taller de prueba';
  insert into public.technicians(org_id,full_name) values(org,'Carolina Pérez') returning id into tech;
  insert into public.technicians(org_id,full_name) values(org,'Pedro Ruiz');
  select id into wh from public.warehouses where technician_id=tech;
  select id into main from public.warehouses where org_id=org and kind='main';
  insert into public.materials(org_id,code,name,unit,min_stock)
    select org,'MAT-'||n,
      case n when 1 then 'Manguera de gas 1/2"'
        when 2 then 'Tubería de cobre 3/4"'
        when 3 then 'Cinta de teflón'
        when 4 then 'Tubo flexible 20 mm'
        when 5 then 'Manguera de polietileno 1/2"'
        else 'Tubo de prueba '||n end,
      'm', case when n<=3 then 100 else 10 end
    from generate_series(1,500) n;
  insert into public.inventory_movements(org_id,warehouse_id,material_id,movement_type,quantity,created_by,created_at)
    select org,main,id,'stock_in',100,auth.uid(),now()-interval '31 days'
    from public.materials where org_id=org;
  insert into public.sheets(org_id,technician_id,status,storage_path,original_filename,mime_type,file_size,file_hash,created_at)
    select org,tech,case when n<=450 then 'confirmed' when n<=452 then 'ready_for_review' else 'failed' end,
      'demo/'||n,'demo.pdf','application/pdf',1,n::text,now()-n*interval '90 minutes'
    from generate_series(1,453) n;
  insert into public.inventory_movements(org_id,warehouse_id,material_id,movement_type,quantity,created_by,sheet_id,created_at)
    select org,wh,m.id,'consumption',n-11,auth.uid(),s.id,s.created_at
    from public.sheets s cross join generate_series(1,10) n
    join public.materials m on m.org_id=org and m.code='MAT-'||n
    where s.org_id=org and status='confirmed';
end;
$$;
set local role authenticated;
