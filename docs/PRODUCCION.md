# PRODUCCION.md — Checklist de despliegue y operación en producción

> inv-contratista · Sistema de control de inventarios para contratistas.
> Este documento es la guía de referencia para dejar el sistema en producción, documentado y con respaldo.

---

## 1. Proyecto de Supabase de producción (separado del desarrollo)

- [ ] Crear un **nuevo proyecto de Supabase** exclusivo para producción. No reutilizar el proyecto de desarrollo ni de pruebas.
- [ ] Elegir la región más cercana a la ubicación del contratista (para reducir latencia y cumplir con residencia de datos si aplica).
- [ ] Anotar: Project Ref, URL del proyecto, clave pública (anon key), y contraseña de PostgreSQL (solo para administración, nunca en Next.js).
- [ ] Verificar que el plan de Supabase sea apto para uso comercial (verificar términos vigentes en [supabase.com/pricing](https://supabase.com/pricing)). El plan gratuito tiene límites de base de datos, Storage y solicitudes API que pueden no ser suficientes para operación continua con clientes reales.
- [ ] Aplicar **todas las migraciones** en orden:
  ```bash
  npx supabase link <PROJECT_REF_PRODUCCION>
  npx supabase db push --remote --dry-run
  npx supabase db push --remote
  ```
- [ ] Ejecutar `scripts/verify-mvp.sql` en el editor SQL de producción. Los 11 controles deben devolver `true` antes de cargar datos reales.
- [ ] **No** usar `seed.sql`, datos de demostración ni `--include-seed` sobre la base de producción.

---

## 2. Variables de entorno en Vercel

Crear el proyecto en Vercel importando el repositorio Git (`ManuelSanabria2/Inventarios-Automatizados`). Configurar las variables por entorno (Producción y Vista previa por separado).

| Variable | Alcance | Valor en producción | Notas |
|----------|---------|---------------------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | Cliente + servidor | URL HTTPS del proyecto de Supabase | Sin rutas adicionales |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente + servidor | Clave pública (anon key) del proyecto de Supabase | Verificar nombre vigente en docs de Supabase |
| `GEMINI_API_KEY` | Solo servidor | Clave de Gemini (sin prefijo `NEXT_PUBLIC_`) | Nunca exponer al navegador |
| `GEMINI_MODEL` | Solo servidor | `gemini-3.5-flash-lite` (o el modelo habilitado vigente) | Verificar disponibilidad y deprecaciones |
| `SITE_URL` | Solo servidor | Origen HTTPS de la aplicación, sin ruta | Se usa en los enlaces de los correos |
| `MAX_UPLOAD_MB` | Servidor + cliente | `15` (o el límite acordado con Storage) | 1 a 15 MiB |

- [ ] En **Project Settings → Environment Variables**, agregar cada variable para **Producción** y **Vista previa** con valores independientes.
- [ ] Nunca subir `.env.local` al repositorio. Está en `.gitignore`.
- [ ] Después de cambiar variables, volver a desplegar en Vercel.

---

## 3. Dominio personalizado y HTTPS

- [ ] Agregar el dominio personalizado en Vercel (Settings → Domains).
- [ ] Vercel gestiona el certificado SSL automáticamente (HTTPS). Verificar que el dominio resuelva con candado cerrado.
- [ ] `SITE_URL` debe ser el origen HTTPS definitivo (ej. `https://inventario.empresa.com`).
- [ ] No usar comodines, `localhost` ni entornos de prueba en producción.

---

## 4. URL de redirección de autenticación

En Supabase Dashboard → Authentication → URL Configuration:

- [ ] **Site URL**: `https://DOMINIO_PRODUCCION` (mismo origen HTTPS que en Vercel).
- [ ] **Redirect URLs** (exactas, sin comodines):
  - `https://DOMINIO_PRODUCCION/auth/callback`
  - `https://DOMINIO_PRODUCCION/auth/callback?recuperar=1`
- [ ] Activar **Confirm Email** en Supabase Auth.
- [ ] Verificar remitente y SMTP de correo.
- [ ] Desactivar proveedores de acceso no usados (Google, Apple, etc. si no se necesitan).
- [ ] Desactivar **Allow new users to sign up** una vez creada la cuenta del propietario del contratista.

---

## 5. Registros públicos deshabilitados

- [ ] En Supabase Auth → Settings, desactivar **Enable email confirmations** solo si no se usa; de lo contrario dejar activado y exigir confirmación de correo antes del alta.
- [ ] Desactivar **Allow new users to sign up** en la configuración de Auth una vez creada la cuenta del propietario.
- [ ] Probar que una cuenta nueva queda rechazada y que el propietario conserva acceso, cierre de sesión y recuperación de contraseña.

---

## 6. Planes de Vercel y Supabase para uso comercial

- [ ] Verificar los términos vigentes y los límites de cada plan antes de contratar:
  - [Vercel pricing](https://vercel.com/pricing) — revisar límites de funciones, duración, banda ancha y almacenamiento.
  - [Supabase pricing](https://supabase.com/pricing) — revisar límites de base de datos, Storage, solicitudes API y ancho de banda.
- [ ] Elegir planes que cubran: número de técnicos, hojas por mes, tamaño de archivos (hasta 15 MB cada uno) y usuarios concurrentes esperados.
- [ ] Anotar en este documento el plan contratado, fecha de contratación y responsable de renovación.

---

## 7. Límites de cuota de Gemini y qué hacer si se agotan

- [ ] Verificar el plan y la cuota de [Google AI Studio / Gemini API](https://aistudio.google.com/apikey).
- [ ] La clave `GEMINI_API_KEY` vive solo en el servidor (variable de entorno de Vercel, nunca `NEXT_PUBLIC_`).
- [ ] La aplicación envía una hoja a Gemini por subida. Si la cuota se agota:
  - Las nuevas lecturas fallan con error claro en español.
  - Las hojas ya subidas permanecen en estado `uploaded` o `failed` y se pueden reintentar.
  - El contratista puede seguir usando el inventario (consultar saldos, asignar, devolver) mientras se resuelve la cuota.
- [ ] Plan de contingencia:
  1. Revisar el consumo de la cuota en Google AI Studio.
  2. Si se agota, esperar al restablecimiento diario o contratar un plan superior.
  3. Reintentar las hojas fallidas desde el listado de hojas (acción "Iniciar lectura" o "Reintentar").
  4. Si es recurrente, considerar reducir el tamaño de imágenes enviadas o agrupar lecturas.

---

## 8. Respaldos y restauración

### 8.1 Base de datos (PostgreSQL)

Supabase realiza respaldos automáticos de la base de datos según el plan contratado. **Nota importante: los respaldos de Supabase no incluyen los objetos de Storage** (archivos de hojas).

- [ ] Registrar en ENTREGA.md: responsable de respaldos, periodicidad y fecha de última restauración probada.
- [ ] Programar una prueba de restauración en un entorno de prueba (proyecto de Supabase separado) al menos una vez al mes.
- [ ] Para restaurar: usar `pg_restore` o la opción de restauración del dashboard de Supabase sobre el respaldo descargado.
- [ ] Los scripts SQL de verificación (`supabase/tests/` y `scripts/verify-mvp.sql`) son de solo lectura y sirven para validar que la restauración quedó correcta.

### 8.2 Archivos de Storage (bucket `sheet-files`)

- [ ] El bucket `sheet-files` es privado. Cada objeto se guarda bajo `{org_id}/{sheet_id}/original.{ext}` y `{org_id}/{sheet_id}/thumbnail.jpg`.
- [ ] Política de conservación: conservar los archivos de hojas mientras exista el registro de la hoja en la tabla `sheets`. Al anular una hoja, el archivo se conserva por trazabilidad (no se borra automáticamente).
- [ ] Los archivos no están incluidos en los respaldos automáticos de Supabase. Se recomienda exportar periódicamente (mensual) el contenido del bucket a un repositorio propio del cliente.
- [ ] Para exportar archivos: usar la CLI de Supabase o el SDK con paginado sobre `storage.from('sheet-files').list()` y descargar cada objeto.

---

## 9. Exportación de todos los datos del cliente a Excel

Se agregó el script `scripts/export-client-data.mjs` que exporta a Excel:

- `materials.xlsx` — catálogo de materiales
- `material_aliases.xlsx` — alias
- `technicians.xlsx` — técnicos
- `installations.xlsx` — instalaciones
- `warehouses.xlsx` — bodegas
- `inventory_movements.xlsx` — libro de movimientos completo
- `sheets.xlsx` — encabezado de hojas
- `sheet_lines.xlsx` — líneas de hojas
- `material_rules.xlsx` — reglas de materiales

Uso (requiere variables de entorno de producción):

```bash
npm run export:client-data
```

El script lee los datos vía Supabase (clave de servicio o anon key con permisos de lectura) y escribe un archivo Excel por tabla en `export/`.

---

## 10. Monitoreo y alertas

### 10.1 Registro de errores del servidor

- [ ] Configurar un servicio de registro de errores (por ejemplo, un endpoint propio, un proveedor de APM, o los logs de Vercel).
- [ ] **Nunca enviar contenido de las hojas** (imágenes, PDF, texto extraído) a servicios externos de monitoreo. Solo registrar: código de error, tipo de operación, organización (sin nombres de técnicos ni clientes), timestamp y ruta.
- [ ] Las rutas de la aplicación ya devuelven errores genéricos al cliente y registran el detalle solo en logs del servidor.

### 10.2 Alerta cuando la extracción falla repetidamente

- [ ] Monitorear la ruta `POST /api/sheets/{id}/process`. Si una hoja entra en estado `failed` o permanece en `processing` por más de 5 minutos, se considera atascada.
- [ ] Configurar una alerta (manual o automática) cuando:
  - Más de 5 extracciones fallen en una hora para la misma organización, o
  - Una hoja lleve más de 5 minutos en estado `processing`.
- [ ] La interfaz ya muestra un aviso de "lectura atascada" y permite reintentar.

---

## 11. Checklist antes de abrir acceso al cliente

- [ ] Migraciones aplicadas en producción (hasta la 23 + índice de rendimiento).
- [ ] `scripts/verify-mvp.sql` con los 11 controles en `true`.
- [ ] Variables de entorno configuradas en Vercel (Producción y Vista previa).
- [ ] Dominio personalizado con HTTPS activo.
- [ ] URL de redirección de autenticación configuradas en Supabase.
- [ ] Registros públicos deshabilitados y cuenta del propietario creada.
- [ ] Correo de confirmación y SMTP verificados.
- [ ] Prueba de humo exitosa en producción (ver sección 12).
- [ ] Prueba de restauración de respaldo exitosa en entorno de prueba.
- [ ] Responsable de soporte y facturación registrado en ENTREGA.md.

---

## 12. Prueba de humo en producción (cuenta real del cliente)

1. Crear la cuenta del propietario en la aplicación de producción.
2. Completar la organización (nombre, empresa).
3. Importar catálogo (Excel con materiales).
4. Importar ingreso de inventario (bodega principal).
5. Registrar un técnico y una instalación.
6. Asignar material del técnico.
7. Subir una hoja (foto o PDF).
8. Revisar la extracción de IA y confirmar.
9. Verificar que el saldo del técnico y de la bodega principal se actualizó correctamente.
10. Anular una hoja de prueba y verificar que los saldos se revierten.

Si algún paso falla, no abrir el acceso al cliente hasta corregirlo.

---

## 13. Responsables y contactos

| Rol | Nombre | Correo | Teléfono |
|-----|--------|--------|----------|
| Propietario del contratista | | | |
| Responsable de soporte técnico | | | |
| Responsable de facturación (Vercel / Supabase / Gemini) | | | |

Última actualización de este documento: `{{FECHA}}`.
