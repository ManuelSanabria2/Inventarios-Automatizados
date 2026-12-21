-- Ejecutar en la base de desarrollo con ON_ERROR_STOP. Se revierte al terminar.
begin;
set local plpgsql.check_asserts=on;
do $$
declare
  actor uuid := gen_random_uuid();
  org uuid;
  batch jsonb;
  result jsonb;
  mat uuid;
  other_mat uuid;
  previous_movement uuid;
begin
  insert into auth.users(id) values(actor);
  set local role authenticated;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  org := public.bootstrap_organization('Importaciones de prueba','Ana');

  for pass in 1..2 loop
    for offset_rows in 0..1 loop
      select jsonb_agg(jsonb_build_object(
        'rowNumber',i+1,'code','M'||i,'name','Tubo '||i||' v'||pass,
        'unit','m','category','PVC','minStock',2,'aliases',array['Tubería '||i,'TUBERIA '||i]
      )) into batch from generate_series(1+500*offset_rows,500+500*offset_rows) i;
      result := public.import_catalog(batch);
      assert (result->>'created')::int = (case pass when 1 then 500 else 0 end);
      assert (result->>'updated')::int = (case pass when 2 then 500 else 0 end);
      assert result->'rejected'='[]'::jsonb;
    end loop;
    assert (select count(*) from public.materials)=1000;
    assert (select count(*) from public.material_aliases where source='import')=1000;
    if pass=1 then
      assert not exists(select from public.inventory_movements);
      select id into strict mat from public.materials where code='M1';
      perform public.post_stock_in(jsonb_build_array(jsonb_build_object('material_id',mat,'quantity',7.5)),'Control');
      select id into strict previous_movement from public.inventory_movements;
      update public.materials set is_active=false,max_reasonable_qty=10 where id=mat;
    end if;
  end loop;
  assert (select name='Tubo 1 v2' and not is_active and max_reasonable_qty=10 from public.materials where id=mat);
  assert (select cardinality(public.catalog_existing_codes(array['M1','M1000','Otro'])))=2;
  select id into strict other_mat from public.materials where code='M2';
  result:=public.import_catalog(jsonb_build_array(
    jsonb_build_object('rowNumber',2,'code','M2','name','Nuevo nombre','unit','m','aliases',array['Tubería 1','Otra forma'],'quantity',999),
    jsonb_build_object('rowNumber',3,'code','M3','name','No guardar','unit','','aliases',array['No guardar'])
  ));
  assert result @> '{"created":0,"updated":1,"aliasConflicts":1,"rejected":[3]}'::jsonb;
  assert (select category='PVC' and min_stock=2 and name='Nuevo nombre' from public.materials where id=other_mat);
  assert (select name from public.materials where code='M3')='Tubo 3 v2';
  assert (select material_id from public.alias_owner('Tubería 1'))=mat;
  assert (select material_id from public.alias_owner('Otra forma'))=other_mat;
  assert not exists(select from public.alias_owner('No guardar'));
  begin
    perform public.import_catalog(batch || (batch->0));
    assert false;
  exception when raise_exception then assert sqlerrm='INVALID_BATCH'; end;
  assert (select count(*)=1 and bool_and(id=previous_movement) from public.inventory_movements);
  assert (select balance from public.stock_balances where material_id=mat)=7.5;
  reset role;
end;
$$;
rollback;
