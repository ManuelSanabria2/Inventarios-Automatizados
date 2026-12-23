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
    ('review_inputs'),('save_sheet_review'),('report_data'),('dashboard_summary'),('low_stock_catalog'),('sheet_activity'),('replace_uploaded_sheet')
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
  )
  union all
  select 'Presencia de las tres políticas de archivos',count(*)=3
    from pg_policies where schemaname='storage' and tablename='objects'
      and policyname in ('sheet_files_upload','sheet_files_read','sheet_files_delete')
      and 'authenticated'=any(roles)
)
select control,ok from checks order by ok,control;
