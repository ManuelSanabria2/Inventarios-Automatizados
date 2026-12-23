-- Índices de rendimiento para consultas de saldos, reportes y listados.
-- Se agregan sobre la migración 23 (security.sql) existente.

-- Saldos de bodega: consulta frecuente de stock_balances (vista que suma
-- inventory_movements por org, bodega y material).
CREATE INDEX IF NOT EXISTS idx_inventory_movements_org_warehouse_material
  ON inventory_movements(org_id, warehouse_id, material_id);

-- Saldos por organización y fecha (historial, reportes).
CREATE INDEX IF NOT EXISTS idx_inventory_movements_org_created_at
  ON inventory_movements(org_id, created_at DESC);

-- Listado de hojas: filtrado por organización, estado y fecha.
CREATE INDEX IF NOT EXISTS idx_sheets_org_status_created_at
  ON sheets(org_id, status, created_at DESC);

-- Hojas por técnico (consulta de bodega del técnico).
CREATE INDEX IF NOT EXISTS idx_sheets_org_technician
  ON sheets(org_id, technician_id);

-- Líneas de hoja: validaciones y revisión por hoja.
CREATE INDEX IF NOT EXISTS idx_sheet_lines_sheet_id_status
  ON sheet_lines(sheet_id, status);

-- Reglas de materiales activas: motor de reglas por hoja.
CREATE INDEX IF NOT EXISTS idx_material_rules_org_active
  ON material_rules(org_id, is_active);

-- Límites de extracción por organización.
CREATE INDEX IF NOT EXISTS idx_extraction_limits_org
  ON public.extraction_limits(org_id);
