-- Ejecutar en el editor SQL del proyecto elegido. Solo consulta metadatos.
-- Una fila con ok=false requiere revisión antes de cargar datos reales.
with expected(name) as (
  values ('organizations'),('profiles'),('org_settings'),('materials'),('material_aliases'),
    ('technicians'),('installations'),('warehouses'),('inventory_movements'),('sheets'),
    ('sheet_lines'),('material_rules'),('stock_imports'),('transfer_requests'),('extraction_limits')
), required_rpc(name) as (
  values ('bootstrap_organization'),('current_org_id'),('post_stock_in'),('assign_material'),
    ('return_material'),('adjust_stock'),('confirm_sheet'),('void_sheet'),('match_materials'),
    ('register_uploaded_sheet'),('start_sheet_extraction'),('sheet_matching_context'),('finish_sheet_extraction'),('sheet_review_context'),
    ('review_inputs'),('save_sheet_review'),('take_import_slot'),('report_data'),('dashboard_summary'),('low_stock_catalog'),('sheet_activity'),('replace_uploaded_sheet'),
    ('normalize_text'),('immutable_unaccent'),('save_org_settings'),('material_balances'),('alias_owner'),
    ('material_categories'),('search_catalog'),('adjustment_preview'),('transfer_stock'),('catalog_existing_codes'),
    ('import_catalog'),('stock_import_materials'),('import_stock_batch')
), checks as (
  select 'Tablas esperadas en public' as control, not exists (
    select from expected e where not exists (
      select from pg_tables t where t.schemaname='public' and t.tablename=e.name
    )
  ) as ok
  union all
  select 'RLS en todas las tablas de public',not exists(
    select from pg_tables where schemaname='public' and not rowsecurity
  )
  union all
  select 'Acceso de usuarios a RPC esenciales, sin acceso anónimo',not exists(
    select from required_rpc r where not exists (
      select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=r.name
        and has_function_privilege('authenticated',p.oid,'EXECUTE')
        and not has_function_privilege('anon',p.oid,'EXECUTE')
    )
  )
  union all
  select 'Funciones con ruta fija y sin ejecución anónima',not exists(
    select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','inventory_private')
    and not exists(select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
    and (has_function_privilege('anon',p.oid,'EXECUTE')
      or not coalesce(p.proconfig @> array['search_path=pg_catalog'],false)
      or ((p.prorettype='trigger'::regtype or n.nspname='inventory_private' or p.proname='_write_inventory')
        and has_function_privilege('authenticated',p.oid,'EXECUTE')))
  )
  union all
  select 'Cuotas privadas de importación',exists(
    select from pg_class c where c.oid=to_regclass('inventory_private.import_limits') and c.relrowsecurity
      and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  )
  union all
  select 'Vistas con permisos del usuario',not exists(
    select from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='v'
      and not coalesce(c.reloptions @> array['security_invoker=true'],false)
  )
  union all
  select 'Confirmación interna sin acceso de clientes',exists(
    select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='inventory_private' and p.proname='confirm_sheet'
      and not has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
  )
  union all
  select 'Libro sin escritura directa de clientes',exists(
    select from pg_class c where c.oid=to_regclass('public.inventory_movements')
      and not has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
      and not has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
  )
  union all
  select 'Vista de saldos con permisos del usuario',exists(
    select from pg_class c where c.oid=to_regclass('public.stock_balances')
      and 'security_invoker=true'=any(c.reloptions)
  )
  union all
  select 'Bucket privado de hojas',exists(
    select from storage.buckets where id='sheet-files' and public=false
      and file_size_limit between 1 and 15728640
      and allowed_mime_types=array['image/jpeg','application/pdf']
  )
  union all
  select 'Presencia de las tres políticas de archivos',count(*)=3
    and not exists(
      select from pg_policies where schemaname='storage' and tablename='objects'
        and permissive='PERMISSIVE' and roles && array['anon','authenticated','public']::name[]
        and policyname not in ('sheet_files_upload','sheet_files_read','sheet_files_delete')
    )
    from pg_policies where schemaname='storage' and tablename='objects'
      and policyname in ('sheet_files_upload','sheet_files_read','sheet_files_delete')
      and 'authenticated'=any(roles)
)
select control,ok from checks order by ok,control;
