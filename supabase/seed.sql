-- Solo desarrollo. Cuenta ficticia sin credenciales. Repetir el seed conserva
-- cambios de la demo y no duplica ingresos. Para vincular una cuenta local
-- registrada en Auth, sin perfil, ejecutar como postgres en el editor SQL
-- antes de llamar a bootstrap_organization (sustituir el UUID del usuario):
-- insert into public.profiles(id, org_id, full_name, role)
-- values ('<UUID_DE_AUTH>', 'de000000-0000-4000-8000-000000000001', 'Prueba local', 'owner');
do $$
declare
  org constant uuid := 'de000000-0000-4000-8000-000000000001';
  actor constant uuid := 'de000000-0000-4000-8000-000000000002';
  items jsonb;
begin
  if exists(select from public.organizations where id=org) then return; end if;
  insert into auth.users(id) values(actor);
  insert into public.organizations(id,name) values(org,'DEMO FICTICIA · Plomería Planeta Azul');
  insert into public.profiles(id,org_id,full_name,role) values(actor,org,'Demo sin acceso','owner');

  insert into public.materials(org_id,code,name,unit,category)
  select org,code,name,unit,category from (values
    ('T01','Tubería PVC 1/2"','m','Tubería'),
    ('T02','Tubería PVC 3/4"','m','Tubería'),
    ('T03','Tubería PVC 1"','m','Tubería'),
    ('T04','Tubería cobre 1/2"','m','Tubería'),
    ('T05','Tubería PE gas 20 mm','m','Tubería'),
    ('A01','T PVC 1/2"','und','Accesorios'),
    ('A02','T PVC 3/4"','und','Accesorios'),
    ('A03','T cobre 1/2"','und','Accesorios'),
    ('A04','Codo PVC 90° 1/2"','und','Accesorios'),
    ('A05','Codo PVC 90° 3/4"','und','Accesorios'),
    ('A06','Unión PVC 1/2"','und','Accesorios'),
    ('M01','Manguera gas 3/8"','m','Mangueras'),
    ('M02','Manguera gas 1/2"','m','Mangueras'),
    ('M03','Manguera agua 5/8"','m','Mangueras'),
    ('M04','Manguera agua 3/4"','m','Mangueras'),
    ('R01','Reducción PVC 1" x 3/4"','und','Reducciones'),
    ('R02','Reducción PVC 3/4" x 1/2"','und','Reducciones'),
    ('R03','Reducción latón 1/2" x 3/8"','und','Reducciones'),
    ('L01','Llave de paso gas 1/2"','und','Llaves'),
    ('L02','Llave esfera 3/4"','und','Llaves'),
    ('L03','Llave jardín 1/2"','und','Llaves'),
    ('C01','Abrazadera 1/2"','und','Fijaciones'),
    ('C02','Abrazadera 3/8"','und','Fijaciones'),
    ('S01','Cinta PTFE','rollo','Selladores'),
    ('S02','Soldadura PVC','frasco','Selladores')
  ) as catalog(code,name,unit,category);

  insert into public.material_aliases(org_id,material_id,alias,source)
  select org,m.id,a.alias,'manual' from (values
    ('T01','Tubo PVC media'),('T02','Tubo PVC tres cuartos'),
    ('A01','Tee PVC 1/2 pulg'),('A02','Tee PVC 3/4 pulg'),
    ('M01','Mang gas 3/8'),('R02','Reductor 3/4 a 1/2'),
    ('L01','Válvula gas media'),('S01','Teflón')
  ) a(code,alias) join public.materials m on m.org_id=org and m.code=a.code;

  insert into public.technicians(org_id,full_name)
  select org,'Técnico ficticio ' || i from generate_series(1,4) i;
  insert into public.installations(org_id,code,name)
  select org,'DEMO-' || i,'Obra simulada ' || i from generate_series(1,3) i;

  insert into public.material_rules(org_id,name,trigger_material_id,trigger_category,
                                    required_material_id,mode,value,severity)
  select org,r.name,t.id,r.category,m.id,r.mode,r.qty,r.severity
  from (values
    ('Demo manguera media','M02',null,'C01','per_trigger_unit',2,'warning'),
    ('Demo manguera tres octavos','M01',null,'C02','min_fixed',2,'error'),
    ('Demo llaves',null,'Llaves','S01','min_fixed',1,'warning')
  ) r(name,code,category,required,mode,qty,severity)
  join public.materials m on m.org_id=org and m.code=r.required
  left join public.materials t on t.org_id=org and t.code=r.code;

  select jsonb_agg(jsonb_build_object('material_id',id,'quantity',case unit when 'm' then 100 else 20 end))
    into items from public.materials where org_id=org;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform public.post_stock_in(items,'Inventario inicial ficticio');
end;
$$;
