-- Solo para e2e/demo.ts, después de dashboard.sql. Datos ficticios.
reset role;
-- Las hojas confirmadas están protegidas: solo aquí se omite para darles un original.
set session_replication_role=replica;
update public.sheets set storage_path=org_id||'/'||id||'/original.pdf';
set session_replication_role=origin;
update public.materials set
  name=(array['Tubo PVC','Tubería de cobre','Manguera flexible','Cable de cobre','Perfil de aluminio'])[1+n%5]
    ||' '||(array['1/2"','3/4"','1"','1 1/4"','2"'])[1+(n/5)%5]||' serie '||n,
  category=(array['Tubería','Tubería','Mangueras','Eléctrico','Perfiles'])[1+n%5]
from (select id mid,substr(code,5)::int n from public.materials where code like 'MAT-%') x
where id=mid and n>5;
update public.materials set category='Gas' where code in ('MAT-1','MAT-2','MAT-3','MAT-4','MAT-5');
insert into public.installations(org_id,code,name,address)
  select id,'OB-01','Edificio Los Cedros','Calle de ejemplo 1' from public.organizations
  union all select id,'OB-02','Conjunto El Roble','Calle de ejemplo 2' from public.organizations;
insert into public.material_aliases(org_id,material_id,alias)
  select org_id,id,'Manguera gas media' from public.materials where code='MAT-1';
insert into public.material_rules(org_id,name,trigger_material_id,required_material_id,mode,value,severity)
  select a.org_id,'Manguera de gas con cinta de teflón',a.id,b.id,'per_trigger_unit',0.5,'warning'
    from public.materials a,public.materials b where a.code='MAT-1' and b.code='MAT-3'
  union all select a.org_id,'Cobre con tubo flexible',a.id,b.id,'min_fixed',1,'error'
    from public.materials a,public.materials b where a.code='MAT-2' and b.code='MAT-4';
insert into public.sheet_lines(sheet_id,org_id,line_no,raw_text,raw_quantity_text,quantity,unit,status,material_id,candidates)
  select s.id,s.org_id,n,(array['Manguera gas 1/2','Tubo cobre 3/4','cinta teflon'])[n],n::text,n,'m',
    case when n=3 then 'needs_review' else 'ok' end,m.id,jsonb_build_array(jsonb_build_object('materialId',m.id))
  from public.sheets s cross join generate_series(1,3) n
  join public.materials m on m.code='MAT-'||n where s.status='ready_for_review';
