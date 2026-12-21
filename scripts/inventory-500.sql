-- Solo en una base local de pruebas. Usar una cuenta de prueba con una
-- organización vacía llamada QA Inventario 500. Ejecutar en su sesión o con
-- set local role authenticated y request.jwt.claim.sub dentro de una transacción.
-- El primer material queda justo en el mínimo y el segundo por debajo.
do $$
declare
  org uuid := public.current_org_id();
  items jsonb;
begin
  if not exists(select from public.organizations where id=org and name='QA Inventario 500')
    or exists(select from public.materials where org_id=org) then
    raise exception 'Se necesita una organización vacía llamada QA Inventario 500';
  end if;
  insert into public.materials(org_id,code,name,unit,min_stock,category)
  select org,'QA-'||lpad(n::text,3,'0'),'Tubo de prueba '||n,'m',
    case when n=1 then 10 when n=2 then 12 else 3 end,'Prueba'
  from generate_series(1,500) n;
  select jsonb_agg(jsonb_build_object('material_id',id,'quantity',10)) into items
    from public.materials where org_id=org;
  perform public.post_stock_in(items,'Carga de prueba de 500 materiales');
end;
$$;
