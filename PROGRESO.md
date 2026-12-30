# PROGRESO.md

Bitácora del proyecto `inv-contratista`.

## Estado actual

- **Fase actual** · 7.3 completada en local. El recorrido desde el acceso hasta la bodega del técnico ya tiene pruebas móviles de extremo a extremo con extracción simulada. Quedan pendientes la prueba en teléfono con Supabase real y la medición de la extracción con hojas del cliente.
- **Base visual:** Tema único oscuro de vidrio sobre acero con acentos naranjas e IBM Plex Sans (clases `glass-*` y `code-label` en `src/app/globals.css`), componentes UI base en `src/components/ui`, `ResponsiveList`, `AppShell` con barra inferior de 5 destinos en móvil y barra lateral en escritorio, y catálogo interactivo `/dev/ui` solo en desarrollo.

## Decisiones

- **Next.js 16.5.3 + Tailwind CSS v4 + ESLint 10:** se usaron las versiones estables vigentes entregadas por `create-next-app@latest`.
- **Alias `@/*`:** configurado en `tsconfig.json` (`"@/*": ["./src/*"]`) y replicado en `vitest.config.mts` mediante `resolve.alias` con `node:url` para no añadir paquetes adicionales innecesarios.
- **`.gitignore` para `eval/samples` y `eval/reports`:** se ignoran los contenidos (`eval/samples/*` y `eval/reports/*`) manteniendo la excepción `!eval/samples/.gitkeep` y `!eval/reports/.gitkeep` para conservar la estructura de carpetas vacía en git sin exponer muestras ni reportes reales.
- **ESLint estricto en `npm run lint`:** se configuró `eslint --max-warnings=0` para garantizar que `npm run check` falle ante cualquier error o advertencia.
- **`src/app` con grupos vacíos:** se crearon `.gitkeep` en `(auth)` y `(app)` sin crear páginas de negocio ni rutas anticipadas.
- **Separación `src/lib/env.public.ts` vs `src/lib/env.ts`:** `env.ts` usa `import "server-only"` y valida las variables privadas (`GEMINI_API_KEY`, `GEMINI_MODEL`) junto con las públicas; el código de navegador (`src/lib/supabase/client.ts`) y `middleware.ts` importan únicamente `env.public.ts`, impidiendo que los nombres o esquemas de variables de servidor lleguen al bundle del cliente.
- **Validación al arranque en `src/instrumentation.ts`:** se valida `getServerEnv()` dentro de `register()` cuando `NEXT_RUNTIME === "nodejs"` y `NEXT_PHASE !== "phase-production-build"`, de modo que `npm run build` pueda ejecutarse sin `.env.local`, mientras que `next dev` / `next start` fallan al arrancar si falta alguna variable requerida.
- **`src/proxy.ts` en lugar de `src/middleware.ts`:** en Next.js 16.5.3 la convención `middleware.ts` está deprecada y reemplazada por `proxy.ts`. Se mantuvo el helper en `src/lib/supabase/middleware.ts` (según `INSTRUCCIONES.md` sección 5) invocado desde `src/proxy.ts`, usando `setAll(cookiesToSet, headers)` y `supabase.auth.getClaims()` de `@supabase/ssr@0.12.7`.
- **Conectividad en `/api/health`**. Comprueba Supabase Auth con la clave pública y sin credenciales privilegiadas. La verificación de base y Storage se realiza por separado.
- **Nombre de clave pública de Supabase:** se mantiene `NEXT_PUBLIC_SUPABASE_ANON_KEY` conforme a `INSTRUCCIONES.md` sección 13 y `.env.example` (compatible también con la clave publicable de Supabase).
- **Componentes UI propios sin dependencias pesadas:** en lugar de instalar librerías externas de íconos, primitivas o animaciones, se construyeron componentes accesibles propios en `src/components/ui` con Tailwind CSS v4, SVGs ligeros en `icons.tsx`, objetivos táctiles mínimos de 44 px, tamaño base de 16 px, tokens semánticos claro/oscuro por `prefers-color-scheme`, soporte `env(safe-area-inset-*)` (`viewportFit: "cover"`) y `Badge` con ícono + texto en estados `ok`, `warning` y `error`.

## Desviaciones

- En Next.js 16.5.3 se usó `src/proxy.ts` (convención vigente) en lugar de `src/middleware.ts` (deprecada) siguiendo las reglas de `AGENTS.md`.
- No existe `PROMPT_CHAIN.md` en el repositorio. La guía agrupa las tareas futuras según la especificación disponible.

## Deuda pendiente

- Completar la verificación remota y los pendientes de [puesta en marcha](PUESTA_EN_MARCHA.md).
- Configurar Playwright en `e2e/` cuando corresponda la fase de pruebas extremo a extremo y probar visualmente en celular real tras desplegar en Vercel.

## Registro por prompt

### Prompt base — Creación del proyecto base con herramientas de calidad

- **Archivos creados o modificados:**
  - `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`
  - `.prettierrc`, `.prettierignore`, `.gitignore`, `.env.example`
  - `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/favicon.ico`
  - `src/lib/domain/smoke.test.ts`
  - Carpetas base con `.gitkeep` según `INSTRUCCIONES.md` sección 5
  - `README.md`, `PROGRESO.md`
- **Decisiones tomadas:** ver sección _Decisiones_.
- **Deuda pendiente:** ver sección _Deuda pendiente_.
- **Qué debe probar el humano a mano:**
  1. Ejecutar `npm run check` y confirmar que lint, typecheck y pruebas pasan sin errores ni advertencias.
  2. Ejecutar `npm run dev`, abrir `http://localhost:3000` y verificar que se muestra la página de inicio en español y que `<html lang="es">` está presente en el DOM.

### Prompt 2 — Conexión con Supabase, validación de entorno y preparación de despliegue

- **Archivos creados o modificados:**
  - `package.json`, `package-lock.json` (`@supabase/supabase-js`, `@supabase/ssr`, `zod`, `server-only`)
  - `next.config.ts` (expone `MAX_UPLOAD_MB` con respaldo `"15"` al cliente)
  - `src/lib/env.public.ts`, `src/lib/env.ts`, `src/lib/env.test.ts`, `src/instrumentation.ts`
  - `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts`
  - `src/proxy.ts`, `src/app/api/health/route.ts`
  - `supabase/config.jsonc`, `supabase/.gitignore`, `supabase/README.md` (generados por `supabase init`)
  - `README.md`, `PROGRESO.md`
- **Decisiones tomadas:** ver sección _Decisiones_.
- **Deuda pendiente:** ver sección _Deuda pendiente_.
- **Qué debe probar el humano a mano:**
  1. Arrancar `npm run dev` sin `.env.local` (o quitando temporalmente `GEMINI_API_KEY` o `NEXT_PUBLIC_SUPABASE_URL`) y confirmar que el arranque falla mostrando el nombre de la variable faltante.
  2. Crear `.env.local` a partir de `.env.example` con las credenciales reales de Supabase y Gemini, ejecutar `npm run dev` y abrir `http://localhost:3000/api/health` verificando `{ "ok": true, "time": "..." }`.
  3. Enlazar el proyecto remoto con `npx supabase link <PROJECT_REF>` y configurar el proyecto en Vercel siguiendo la sección _Despliegue_ de `README.md`.

### Prompt 3 — Base visual mobile-first reutilizable

- **Archivos creados o modificados:**
  - `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
  - `src/components/ui/`: `cn.ts`, `icons.tsx`, `field-wrapper.tsx`, `button.tsx`, `input.tsx`, `number-input.tsx`, `select.tsx`, `combobox.tsx`, `textarea.tsx`, `card.tsx`, `badge.tsx`, `modal-base.tsx`, `dialog.tsx`, `sheet.tsx`, `confirm-dialog.tsx`, `toast.tsx`, `skeleton.tsx`, `empty-state.tsx`, `error-state.tsx`, `responsive-list.tsx`, `app-shell.tsx`, `index.ts` (eliminado `.gitkeep`)
  - `src/app/dev/ui/page.tsx`, `src/app/dev/ui/catalog-client.tsx`
  - `PROGRESO.md`
- **Decisiones tomadas:** ver sección _Decisiones_.
- **Deuda pendiente:** ver sección _Deuda pendiente_.
- **Qué debe probar el humano a mano:**
  1. Ejecutar `npm run dev`, abrir `http://localhost:3000/dev/ui` en modo móvil a `360 px` de ancho (DevTools) y comprobar que no existe scroll horizontal, que la barra inferior no tapa el último bloque y que `Sheet`, `Dialog`, `ConfirmDialog`, `Combobox` y `Toast` funcionan correctamente.
  2. Probar el modo oscuro del sistema operativo o DevTools (`prefers-color-scheme: dark`) para confirmar el contraste de textos, bordes, botones y badges.
  3. Desplegar en Vercel y verificar la carga desde el celular.

## 1.2 · Libro de movimientos · 2026-12-19

Migración `supabase/migrations/20261219000200_ledger.sql` y pruebas en `supabase/tests/ledger.sql`.

| Función           | Garantías                                                                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post_stock_in`   | Abona cantidades positivas a la principal y conserva la referencia.                                                                                     |
| `assign_material` | Exige técnico e instalación de la organización. Verifica existencias en la principal y registra salida y entrada al técnico con un UUID común por ítem. |
| `return_material` | Comprueba el saldo del técnico y devuelve a la principal mediante dos movimientos opuestos por ítem.                                                    |
| `adjust_stock`    | Exige bodega propia, motivo con contenido y variación distinta de cero. Rechaza un saldo final negativo.                                                |

Las cuatro RPC usan SECURITY DEFINER con ruta fija. El auxiliar compartido tiene ejecución revocada a clientes, obtiene la organización de `current_org_id()` y rechaza perfiles ausentes con `NOT_AUTHENTICATED`. Solo admite materiales activos propios. Cada respuesta incluye operación, número de ítems y filas, bodega inicial y destino cuando aplica. Las cantidades se redondean a tres decimales antes de validar el saldo.

El libro rechaza UPDATE y DELETE mediante trigger. Los roles anon y authenticated carecen de escritura directa. La vista `stock_balances` suma movimientos con permisos del invocador. Cada lote es atómico. Se bloquea por organización y material en orden de UUID hasta terminar la transacción. Se exige READ COMMITTED para que la consulta posterior al bloqueo vea los cambios confirmados. Las líneas repetidas cuentan los débitos anteriores del mismo lote.

### Verificación local

En PostgreSQL 17 desechable con roles y autenticación simulados se aplicaron ambas migraciones y pasó `psql -f supabase/tests/ledger.sql`. La prueba requiere dblink con acceso local y confirma sus datos. Se comprobó el rechazo de inserción directa, cambios al libro, referencias cruzadas entre organizaciones y materiales inactivos. Al pedir dos veces 3 unidades con saldo 4, falló la segunda línea y el recuento volvió a 3 filas.

Dos sesiones pidieron 4 unidades cada una con saldo 5. La prueba observó en pg_locks y pg_blocking_pids que B esperaba el bloqueo de A. Tras el COMMIT de A, B recibió `INSUFFICIENT_STOCK: M`. Quedó 1 unidad y cada grupo sumó cero.

### Pendiente de revisión

- Resuelto en 1.3 el vínculo del libro con las hojas y el bloqueo compartido.
- En 1.4 se protegieron perfiles y lecturas con RLS. Validar también con Supabase Auth real.

## 1.3 · Hojas y reglas

La migración `20261219000300_sheets.sql` añade las hojas, líneas, reglas, FK del libro y el bucket privado `sheet-files`. Las tres RPC usan SECURITY DEFINER, ruta fija y organización del perfil.

- `match_materials` compara nombres y alias normalizados con el umbral de similitud de pg_trgm. Devuelve una fila por material activo propio, elige el mejor puntaje y prefiere el nombre en empates. Sin perfil devuelve cero filas.
- `confirm_sheet` bloquea la hoja propia en revisión y exige exactamente una entrada por línea no eliminada. Guarda las correcciones y suma cantidades positivas a tres decimales por material activo. Bajo READ COMMITTED usa los mismos bloqueos del libro en orden de UUID. Si falta saldo, devuelve la lista en DETAIL. Solo true permite continuar y queda la lista en EXCEEDS_TECHNICIAN_STOCK dentro del snapshot. Registra un consumo por material, conserva alias existentes y guarda autor y fecha. Cualquier error revierte el conjunto. Repetir la confirmación devuelve SHEET_ALREADY_CONFIRMED.
- `void_sheet` exige motivo y bloquea una hoja propia confirmada. Compensa cada consumo original en la misma bodega e instalación, conserva los alias y registra motivo, autor y fecha. Repetir la anulación falla. Las hojas cerradas y sus líneas quedan protegidas contra edición por clientes.

Pasaron sheets.sql, normalize_text.sql y ledger.sql en PostgreSQL 17 local con Auth y Storage simulados. Dos líneas de 3 con saldo 5 fallaron sin autorización, dejaron −1 con autorización y volvieron a 5 al anular. Pendiente comprobar el bucket y Auth en Supabase real. Las políticas RLS corresponden a 1.4 y las validaciones de negocio a fase 6.

## 1.4 · Aislamiento y datos de desarrollo

- `20261219000400_rls.sql` activa RLS en las 12 tablas públicas. Los clientes autenticados operan dentro de su organización. El libro y la vista de saldos solo admiten lectura directa. Los permisos por columna restringen las ediciones de perfiles al nombre propio y las de organizaciones al nombre de la organización actual.
- `bootstrap_organization` obtiene el usuario de Auth, serializa el alta por usuario y crea organización, bodega principal, ajustes y perfil owner en una transacción. Una segunda llamada devuelve ALREADY_ONBOARDED.
- Las políticas de `sheet-files` permiten leer, crear y eliminar objetos con el UUID propio como primer directorio. Para cambiar un archivo se requiere una nueva carga. No se concede UPDATE.
- `supabase/tests/isolation.sql` falla si detecta una tabla pública sin RLS. Prueba dos organizaciones, usuarios con y sin perfil, un compañero de la misma organización, accesos cruzados por RPC y operaciones sobre metadatos de Storage. Se ejecuta con psql y ON_ERROR_STOP=1 en una base local. La transacción se revierte al terminar.
- `supabase/seed.sql` crea una organización ficticia y un autor de movimientos sin credenciales. Contiene 25 materiales con ingresos, 8 alias, 4 técnicos, 3 instalaciones y 3 reglas. Si existe la organización, repetirlo conserva los cambios. Para usar la demo, registrar una cuenta local y ejecutar el INSERT comentado al inicio del seed con su UUID antes del alta. Reservar el seed para desarrollo.
- Con Supabase local en ejecución y migraciones aplicadas, `npm run db:types` genera y formatea `src/lib/types/database.ts` desde public. La CLI queda fijada en las dependencias de desarrollo.

Pasaron isolation.sql, sheets.sql, normalize_text.sql, ledger.sql, npm run db:types con DB_TYPES_URL local, npm run check y npm run build. Se verificaron 12 tablas públicas con RLS y los recuentos del seed tras dos ejecuciones. El ensayo usó PostgreSQL 17 con esquemas de Auth y Storage simulados. Falta repetir en Supabase completo porque Docker agotó el espacio local al extraer la imagen de Postgres.

## 2.1 · Acceso y organización

Se añadieron las páginas de acceso en `src/app/(auth)`, el retorno de correo en `src/app/auth/callback`, el panel y el menú Más en `src/app/(app)`. El proxy delega en `src/lib/supabase/middleware.ts`. El layout protegido y cada lectura privada verifican también al usuario en el servidor.

- `src/lib/auth/session.ts` exige perfil por defecto. El modo session permite completar el alta, cambiar la contraseña y salir antes de tener perfil. El modo guest impide enviar formularios públicos con una sesión activa.
- Las acciones de `src/lib/auth/actions.ts` usan Supabase Auth, cookies y Zod. La contraseña nueva requiere ocho caracteres. Cuando Supabase oculta la existencia de una cuenta, el registro devuelve instrucciones neutrales. El cierre de sesión afecta a este navegador.
- Configurar `SITE_URL` con el origen exacto de la aplicación y autorizar en Auth las URL de retorno `/auth/callback` y `/auth/callback?recuperar=1`. Usar el mismo navegador y dominio para solicitar y abrir el enlace PKCE. En local el ejemplo usa http://127.0.0.1:3000.
- Se verificaron en Chrome a 360 px el acceso anónimo bloqueado, dos registros, el alta separada, el cierre y reingreso, los mensajes de credenciales inválidas y correo duplicado y el cambio de contraseña mediante código simulado. Se usaron las migraciones en PGlite con Auth y PostgREST simulados. Pendiente probar entrega y apertura de correos con Supabase real.

## 2.2 · Ajustes desde Más

- `src/app/(app)/settings` permite editar ambos nombres y cinco parámetros. Restablecer prepara los valores 0,85 / 0,50 / 0,70 / 2 / 5 en el formulario sin alterar nombres. Guardar cambios los hace persistentes.
- `src/lib/settings-schema.ts` acepta coma o punto decimal, exige umbrales de 0 a 1, asignación mayor que revisión, factor mínimo de 1 y muestras enteras positivas. `getOrgSettings()` en `src/lib/org-settings.ts` devuelve los cinco números de la organización de la sesión.
- La migración `20261219000500_org_settings.sql` endurece las restricciones y añade una operación atómica con permisos del usuario y RLS. Si hay datos previos con umbrales iguales o factor inferior a 1, se deben revisar antes de aplicar la migración. Los tipos de `src/lib/types/database.ts` se regeneraron con la CLI.
- Pasaron lint, TypeScript, 22 pruebas Vitest, build de producción, isolation.sql y settings.sql. Se compiló una copia en D: por el espacio limitado de C:. En Chrome se comprobó el guardado, recarga, aislamiento de la segunda cuenta, rechazo de umbrales iguales y restablecimiento sin cambiar el nombre.
- Prueba manual pendiente con el entorno real de Supabase y las migraciones aplicadas. Abrir Más, guardar un cambio, recargar, restablecer y guardar de nuevo. Confirmar que el panel refleja los nombres y la otra cuenta conserva sus parámetros.

## 3.1 · Gestión de materiales y alias

- En `src/app/(app)/materials`, Inventario abre el catálogo con búsqueda, filtros, paginación de 20 materiales y saldo de la bodega principal. Seleccionar el nombre abre el detalle para editar, cambiar el estado y administrar alias. Se usa desactivación reversible para conservar datos históricos. La interfaz no elimina materiales.
- El panel permite elegir una unidad o escribir otra y sugiere categorías existentes. Las acciones verifican el perfil, limitan el acceso a la organización y validan con los esquemas de `src/lib/domain/materials.ts`. Los valores opcionales aceptan coma o punto y hasta tres decimales. La restricción única resuelve conflictos de alias incluso en altas simultáneas.
- `20261219000600_material_catalog.sql` añade consultas con RLS para códigos literales, nombres normalizados, categorías, saldos por bodega y alias. Los campos normalizados se pueden omitir al insertar y los triggers existentes calculan su contenido. Se regeneró `src/lib/types/database.ts`. En `src/components/ui/select.tsx` se corrigió el tamaño de la flecha que tapaba los campos.
- Pasaron npm run check con 33 pruebas, npm run build, isolation.sql y materials.sql. En Chrome a 360 y 1366 px se comprobaron alta y edición, unidad libre, códigos duplicados, búsqueda por nombre con tildes y pulgadas, filtros, paginación, desactivación, reactivación, altas y bajas de alias y conflictos propios y con otro material. Las dos organizaciones usaron las mismas referencias sin mezclarse. Se probaron las migraciones con PGlite y una simulación local de Auth y PostgREST.
- Pendiente de comprobación en Supabase real. Tras aplicar la migración, buscar un material con existencias repartidas y comparar el saldo de la principal con el detalle. Intentar agregar en otro material un alias equivalente con tildes y comprobar que el aviso identifica al propietario original.

## 3.2 · Núcleo de importación de Excel

`src/lib/domain/excel/index.ts` exporta las funciones, los tipos y los esquemas Zod de catálogo e ingresos. Se añadió SheetJS CE 0.20.3 en package.json y package-lock.json. El módulo trabaja en memoria sin interfaz, red ni acceso a la base.

- `readWorkbook(buffer, hoja)` toma la primera hoja o la indicada por nombre o índice desde cero. Devuelve sheetName, sheetNames, headers y rows. La primera fila con contenido define los encabezados. El límite de 5000 se aplica a los datos con contenido de la hoja elegida. El símbolo excelRowNumber preserva la posición física en memoria para validar antes de serializar.
- `mapColumns(headers, kind)` devuelve mapping y missing. El mapeo conserva las claves originales de la hoja. Si hay varios sinónimos se prefiere el título de la plantilla.
- `validateRows(rows, mapping, kind, context)` recibe existingCodes como Map de código a booleano de actividad o como Set de códigos y un inactiveCodes opcional. Compara códigos exactos después de recortar espacios, de acuerdo con la unicidad del catálogo. Marca todas las apariciones de un código duplicado. El catálogo devuelve action create o update y los ingresos rechazan materiales ausentes o inactivos. Se redondea a tres decimales y se descartan del resultado válido las filas con errores.
- `buildTemplate(kind)` genera un ArrayBuffer XLSX con dos ejemplos. Los códigos de ingresos corresponden al catálogo de ejemplo.
- Pasaron 62 pruebas de Excel en excel.test.ts, 95 en total, lint, TypeScript y compilación. Como comprobación manual posterior, abrir ambas plantillas en Excel, insertar una fila vacía antes de una cantidad incorrecta y verificar que el error muestre el número de fila físico. La carga desde la interfaz y la persistencia quedan fuera de esta fase.

## 3.3 · Importación de catálogo

- Se accede desde Inventario → Importar catálogo. `src/app/(app)/materials/import` incluye la plantilla descargable, el selector de archivo, la vista previa y el resultado. El navegador lee la primera hoja y valida el archivo completo. Consulta los códigos existentes para estimar altas y cambios. Solo envía filas válidas al confirmar. Los errores se agrupan por fila y la vista previa muestra hasta diez filas válidas.
- `src/lib/domain/excel/catalog-import.ts` divide el envío en lotes de hasta 500 filas y reduce su tamaño cuando el contenido supera 700 000 bytes de JSON. Los CSV UTF-8 conservan los ceros iniciales. El servidor comprueba la sesión, revalida cada lote con el esquema del catálogo, detecta duplicados internos y descarta campos ajenos a la importación.
- `20261219000700_import_catalog.sql` añade las consultas de códigos e importación, reflejadas en `src/lib/types/database.ts`. Se mantienen los permisos del usuario y RLS. Cada lote constituye una transacción independiente. Los lotes ya confirmados se conservan si falla uno posterior. Se puede reintentar desde el lote sin confirmar mientras la pantalla siga abierta.
- El código exacto dentro de la organización identifica el material. Actualizar conserva el estado, la cantidad máxima razonable y los campos opcionales enviados en blanco. Un mínimo de cero sí sustituye el anterior. Los alias nuevos tienen origen import. Si un alias ya pertenece a otro material, se conserva el propietario y se informa el conflicto por separado. Las únicas tablas que reciben escrituras son materials y material_aliases.
- Pasaron las 108 pruebas Vitest del proyecto, lint, TypeScript, compilación, isolation.sql e import_catalog.sql. La prueba SQL comprobó dos pasadas de 1000 filas y que no cambiaron el movimiento ni el saldo de control. En Chrome a 360 y 1366 px se comprobó la descarga y lectura de la plantilla, el bloqueo de archivos sin filas válidas, el filtro de errores, una fila omitida con dos errores, 1000 altas, 1000 actualizaciones sin duplicados y la recuperación de un fallo en el segundo lote.
- Las verificaciones usaron PGlite con Auth y PostgREST simulados. Falta confirmar en Supabase real tras aplicar la migración. Probar un archivo con materiales ya existentes, comprobar la vista previa y comparar el saldo y los alias antes y después de dos importaciones.

## 3.4 · Ingresos de material a la bodega principal

- Desde Inventario → Importar ingresos se abre `/inventory/import`. Se comparte con la carga de catálogo la descarga de plantillas, la lectura local de Excel o CSV y la agrupación de errores por fila. Se consultan los códigos mediante `stock_import_materials` con los permisos del usuario. Se conserva la regla de 3.2 de una fila por código. Si se repite, se reportan y omiten todas las apariciones. La vista previa muestra cantidad, unidad y nota por material. Las notas solo se muestran en pantalla. `/inventory` permite consultar y buscar los saldos actuales de la bodega principal.
- `importStockIn(rows, reference)` exige sesión, revalida cantidades, códigos, unidades y metadatos con Zod y envía un lote de hasta 500 filas. El navegador también reduce los lotes según el tamaño del JSON. La referencia es obligatoria y admite hasta 200 caracteres. Cada movimiento guarda el texto, el UUID generado en el navegador y el número de lote.
- La migración `20261219000800_stock_import.sql` y los tipos generados incorporan `stock_imports`. RLS limita la lectura a la propia organización y se impide toda escritura directa de los clientes. La RPC `import_stock_batch` deriva la organización del perfil, verifica bajo bloqueo los identificadores, códigos, unidades y estado activo de los materiales y ejecuta `post_stock_in` en la misma transacción que registra el avance. Si falla, se revierte todo ese lote y se conservan los anteriores. Los saldos se calculan desde el libro.
- La restricción única por organización, huella SHA-256 de los bytes del archivo y referencia sin espacios exteriores protege contra reenvíos simultáneos y reintentos con un UUID nuevo. Cambiar solo el nombre del archivo conserva la huella. Volver a guardarlo podría cambiarla. Para continuar una carga parcial se debe conservar el archivo original y la referencia. Se bloquea el registro de avance y se comprueba la huella de las filas válidas y su división en lotes antes de continuar. Ante un error, `stockProgress` consulta los lotes confirmados. Si no hay conexión, se informa del último avance conocido y se puede reintentar de forma segura.
- Pasaron lint, TypeScript, las 130 pruebas Vitest, la compilación de producción, `isolation.sql` y `stock_import.sql`. Se comprobaron el aislamiento de dos empresas con la misma remisión, la inmutabilidad del avance frente al cliente, el rechazo de materiales desactivados y la reversión de un lote al fallar su segundo ítem.
- En Chrome a 360 y 1366 px, con saldos iniciales en cero, el CSV de control dejó M1 en 1,5 m y M2 en 3 m, para un total de 4,5 m. Se omitieron y reportaron un código inexistente, otro inactivo y una cantidad cero. Repetir el archivo con “Remisión 1234” conservó los dos movimientos. Con 501 materiales de 2 m, se simuló un fallo antes de aplicar el segundo lote y una respuesta perdida después de confirmarlo al reintentar. Quedaron los 501 ingresos previstos, con saldo conjunto final de 1006,5 m incluyendo el CSV inicial.
- Se volvió a probar en Chrome la importación de catálogo con 1000 altas y 1000 actualizaciones al reimportar, sin duplicados.
- Se usó PGlite con Auth y PostgREST simulados. Queda pendiente verificar en Supabase real después de aplicar la migración. Para reproducir la prueba, elegir dos materiales activos, anotar sus saldos y cargar una fila por material, más una con código inexistente. Comparar los incrementos y repetir el archivo con la misma referencia para comprobar el aviso de duplicado.

## 4.1 · Técnicos e instalaciones

- Equipo abre las pestañas de técnicos e instalaciones. Los datos se consultan por organización con RLS y se validan con Zod al guardar. Se permite editar y cambiar el estado sin borrar el historial. El código de obra es único dentro de la organización.
- La vista technician_overview usa los permisos del usuario y cuenta materiales con saldo distinto de cero. Cada saldo negativo se detecta de forma independiente. Al cambiar el nombre del técnico se actualiza el de la bodega solo si seguía usando el nombre anterior. La migración 20261219000900 incluye esta sincronización.
- TechnicianSelect excluye inactivos sin saldo e identifica los inactivos con saldo. Al desactivar se avisa que deben devolver el material y se permite continuar. InstallationSelect ofrece las obras abiertas. Ambos permiten buscar.
- Pasaron lint, TypeScript, 150 pruebas Vitest, compilación de producción, team.sql e isolation.sql. En Chrome a 360 px se creó un técnico desde Equipo y se comprobó directamente que tenía una única bodega de tipo technician. Se conservó su identificador tras editar, desactivar y reactivar. Se probó la advertencia con saldo, el alta y edición de obras, el código duplicado, la búsqueda sin tildes, los filtros, el cierre y la reapertura. Se revisó también la vista a 1366 px. Entorno local con PGlite, Auth y PostgREST simulados.

## 4.2 · Asignaciones y devoluciones

- Inventario y Bodega principal enlazan a `/inventory/assign` y `/inventory/return`. La página `/technicians/[id]` muestra saldos distintos de cero de la bodega del técnico, incluidos negativos e inactivos. El buscador de movimientos solo permite mover materiales activos con disponibilidad positiva. La instalación es opcional en ambos sentidos y, si se selecciona, debe estar abierta y pertenecer a la empresa.
- La vista de edición comprueba cantidades positivas con hasta tres decimales y permite corregir la línea existente al seleccionar de nuevo el material. La revisión agrupa los totales por unidad. Las acciones `assignMaterial` y `returnMaterial` autentican, revalidan con Zod y envían los identificadores, las cantidades, la nota y una clave UUID. La organización y las bodegas se determinan en PostgreSQL.
- La migración `20261219001000_transfers.sql` conserva el bloqueo por organización y material en orden de identificador. Se comprueba el saldo de origen después de obtener el bloqueo. Cada ítem crea un par con el mismo grupo y cantidades opuestas. Cualquier error revierte todos los pares. `INSUFFICIENT_STOCK` informa el código, la unidad y la disponibilidad leída bajo bloqueo. La pantalla actualiza el material afectado y permite corregir la cantidad.
- `transfer_requests` tiene RLS y no admite acceso directo del cliente. La reserva de la clave, la escritura de ambos movimientos con esa referencia y el recibo se confirman juntos. Un reintento idéntico devuelve el recibo anterior. Cambiar los datos con la misma clave produce `IDEMPOTENCY_CONFLICT`. Una transacción fallida libera la clave. Las llamadas SQL antiguas de 1.2 sin referencia siguen siendo válidas y no tienen deduplicación. La interfaz exige la clave en ambos sentidos y la reutiliza al reintentar desde el resumen. Volver a armar una operación crea una clave nueva.
- Se regeneraron los tipos de Supabase. Pasaron lint, TypeScript, las 164 pruebas de Vitest, la compilación de producción y los diez archivos de pruebas SQL sobre PostgreSQL 17 local con las migraciones desde cero. `supabase/tests/transfers.sql` cubre integración, repetición, conflicto de clave, cambios de saldo, rechazo de duplicados y reversión completa. El entorno local simula Auth, Storage y PostgREST. Pendiente comprobar en Supabase real.

### Prueba de dos pestañas

1. Partir de 5 m de T01 en la principal y 0 m en la bodega del técnico. Abrir dos pestañas de asignación con la misma sesión. En cada una elegir el mismo técnico, obra y material. Introducir 6 m y comprobar que no se puede avanzar. Cambiar a 4 m y revisar en ambas antes de confirmar.
2. Confirmar las dos casi a la vez. Se ejecutó en Chrome con Playwright. El entorno de prueba mantuvo abierta la primera transacción hasta observar en `pg_locks` y `pg_blocking_pids` que la segunda esperaba el bloqueo. Una operación terminó con éxito y la otra mostró T01 y 1 m disponible. Se verificaron 1 m en la principal y 4 m en la del técnico. `supabase/tests/ledger.sql` reproduce la espera con dos sesiones mediante dblink.
3. Devolver 1,5 m sin instalación. Se simuló la pérdida de la respuesta después de confirmar la devolución. Antes y después de reintentar quedaron 2,5 m en cada bodega y cinco movimientos en total, contando el ingreso inicial.

## 4.3 · Inventario, historial y ajustes

- La navegación Inventario abre `/inventory`. Desde allí se accede al catálogo, la pestaña Por técnico, los ingresos, las asignaciones, las devoluciones, los movimientos y los ajustes. Se marca stock bajo al alcanzar o quedar por debajo del mínimo configurado. Si no hay mínimo, no se genera la alerta.
- La migración `20261219001100_inventory_audit.sql` deja las consultas de saldo en `stock_balances`, incluida la comprobación de disponibilidad al confirmar hojas. La vista `installation_activity` calcula la actividad por obra en PostgreSQL. Solo cuenta el lado del técnico. Las entregas son brutas, las devoluciones se informan por separado y las anulaciones reducen el consumo. Los movimientos sin instalación afectan la bodega y quedan fuera del desglose por obra.
- `movement_history` permite consultar los dos lados de cada traslado al filtrar por técnico, con la bodega que corresponde a cada fila. Ambas vistas nuevas respetan los permisos del usuario. En `/inventory/movements` se combinan material, técnico, instalación, tipo y fechas locales inclusivas de Bogotá. El orden por fecha e identificador estabiliza la paginación de 20 movimientos. La ficha de lectura `/sheets/[id]` muestra la hoja vinculada y sus movimientos.
- El ajuste exige un motivo de al menos cinco caracteres tras recortar espacios. La acción valida la confirmación y el saldo revisado. El servidor genera la vista previa y `adjust_stock` comprueba de nuevo el saldo bajo el bloqueo del material. Si cambia, se exige revisar otra vez. Un ajuste que deje saldo negativo se rechaza, incluso al intentar sumar menos de lo necesario para cubrir un faltante. El movimiento conserva autor, fecha, motivo y cantidad con signo.

### Escenario de control

Se siguió un material en Chrome y en `supabase/tests/inventory.sql`. Los saldos esperados en metros se calcularon a mano.

| Operación                                | Principal | Técnico |
| ---------------------------------------- | --------: | ------: |
| Ingreso de 10                            |        10 |       0 |
| Entrega de 6 para Torre A                |         4 |       6 |
| Devolución de 1 para Torre A             |         5 |       5 |
| Hoja autorizada por 7                    |         5 |      −2 |
| Ajuste del técnico por +3, Conteo físico |         5 |       1 |
| Ajuste principal por −1,5, Tubo dañado   |       3,5 |       1 |

La interfaz mostró los saldos finales y la alerta de −2. La obra registró 6 asignados, 1 devuelto y 7 consumidos. En SQL se anuló después la hoja y se verificaron 0 consumidos y 8 en la bodega del técnico. En Chrome se intercaló un ingreso de 1 antes de confirmar la resta. Se rechazó la confirmación obsoleta, se compensó ese ingreso de prueba y se volvió a revisar antes de restar. También se probaron el motivo insuficiente, el ajuste que aún dejaría deuda, los filtros combinados, la segunda página y el enlace a la hoja.

### Rendimiento y verificación

- Para reproducir en una base local limpia, crear una cuenta de prueba con organización vacía llamada `QA Inventario 500`. Ejecutar `scripts/inventory-500.sql` con la sesión de esa cuenta. Genera 500 materiales con 10 m cada uno mediante `post_stock_in`. Los dos primeros quedan en el mínimo o por debajo. El script rechaza una organización distinta o con materiales existentes.
- Se midieron cinco navegaciones directas a `/inventory` en Chrome con Playwright a 360 × 800 y Next.js en modo producción. Desde el inicio de la navegación hasta mostrar el material 20 de la primera página y completar dos cuadros de pintura, las mediciones fueron 469, 767, 417, 434 y 401 ms. Mediana de 434 ms y máximo de 767 ms, por debajo del objetivo de 2 s. La consulta pagina en el servidor.
- Pasaron lint, TypeScript, 184 pruebas Vitest, la compilación de producción y los 11 archivos de pruebas SQL desde una base limpia. Se regeneraron los tipos. El entorno usó PostgreSQL 17 local con Auth, Storage y PostgREST simulados. La medición no incluye la latencia de un despliegue remoto de Supabase.

## 5.1 · Subida de hojas

- En `/sheets/new` se eligen técnico, instalación opcional y fecha opcional, inicialmente el día actual en Bogotá. Hay acceso a cámara trasera y selección múltiple. Cada archivo conserva un UUID propio durante la subida y los reintentos. Se validan el tipo, la firma inicial y el tamaño máximo de `MAX_UPLOAD_MB` antes de procesar.
- Se preparan los archivos de uno en uno para reducir el uso de memoria. Las imágenes respetan la orientación EXIF y se convierten a JPEG con calidad 0,8 y lado mayor de hasta 2000 px. El navegador usa `heic-to` si no puede decodificar HEIC. Los PDF conservan sus bytes. PDF.js genera una miniatura de la primera página cuando es posible. Si no puede renderizarla, la tarjeta identifica el documento como PDF.
- El SHA-256 corresponde a los bytes que se guardan. La subida es directa al bucket privado `sheet-files` con el token de sesión y progreso de XMLHttpRequest. El objeto principal usa `{org_id}/{sheet_id}/original.jpg` o `original.pdf` y la vista previa usa `thumbnail.jpg`. Se reintenta el archivo completo hasta tres veces tras pausas de 1, 2 y 4 s. Se permite reintentar manualmente mientras la página esté abierta. No se sobrescriben archivos.
- La acción de registro valida la sesión y los metadatos de Storage, reconstruye la ruta y verifica el formato del hash. La migración `20261219001200_sheet_upload.sql` comprueba la presencia del objeto, el técnico y la obra, y serializa por organización y hash. Repetir el mismo UUID recupera el registro. Si otro UUID tiene el mismo contenido, se solicita autorización explícita con enlace a la hoja existente. Ninguna de estas operaciones modifica el inventario.
- Tras el registro, cada hoja solicita lectura mediante `POST /api/sheets/{id}/process`. La solicitud queda en `processing_requested_at` de forma idempotente, con límite de 60 solicitudes nuevas por minuto por usuario. El estado permanece en `uploaded` y se ve como En cola. La extracción real y la transición a `processing` corresponden a 5.2. La lista ofrece cinco pestañas, alertas, paginación y miniaturas firmadas por diez minutos. El detalle permite abrir el original con un enlace válido durante cinco minutos.
- Pasaron lint, TypeScript, 215 pruebas Vitest, compilación y los 12 archivos SQL sobre PostgreSQL 17 con migraciones desde cero. En Chrome a 360 px se usaron archivos sintéticos y servicios locales que simulan Auth, Storage y PostgREST. Una foto JPEG de 3000 × 1800 con orientación EXIF 6 quedó en 1200 × 2000. Se verificaron los bytes del PDF, las rutas y hashes, la carga múltiple, WebP, el rechazo por tipo y tamaño y la confirmación de duplicado.
- La prueba de Chrome interrumpió la transmisión y simuló respuestas perdidas tras guardar el objeto y tras crear su fila. En otra subida se mantuvo la desconexión hasta mostrar Reintentar. Tras recuperar la red se completó sin duplicar registros. Se verificaron también las pestañas, el recuento de alertas y el acceso al original.
- Pendiente comprobar en un teléfono real con HTTPS y Supabase configurado. Probar la cámara, un HEIC, un PDF, interrumpir la conexión y verificar tras recuperarla que aparece una sola hoja por archivo salvo duplicados aceptados. La fase 5.2 debe consumir las solicitudes de lectura pendientes.

## 5.2 · Extracción y reintentos

- Se instaló [el SDK oficial de Google](https://ai.google.dev/gemini-api/docs/libraries). El módulo de servidor en `src/lib/ai` usa [generateContent con esquema de respuesta](https://googleapis.github.io/js-genai/release_docs/interfaces/types.GenerateContentConfig.html), temperatura cero y validación estricta. Se desactivaron los reintentos del SDK. Una reparación por JSON inválido comparte el plazo de 50 s. [Google retiró el modelo 2.5 Flash](https://ai.google.dev/gemini-api/docs/deprecations) y redirige ese nombre a `gemini-3.5-flash-lite`, nuevo valor por defecto si falta `GEMINI_MODEL`.
- La migración `20261219001300_sheet_extraction.sql` sustituye la solicitud en cola de 5.1. La RPC de inicio limita a 20 solicitudes por minuto por usuario en todas las instancias, deriva la organización de la sesión y solo reserva hojas subidas, fallidas o atascadas por más de cinco minutos. Otro intento concurrente recibe 409, otra organización 404. Solo la función puede modificar el contador.
- El POST de procesamiento devuelve 202 y usa `after` de Next.js. Se eligieron 120 s en [Vercel con Fluid Compute](https://vercel.com/docs/functions/configuring-functions/duration), dentro del límite de 300 s de Hobby. Se reservan 20 s para Storage, 50 para Gemini, 10 para guardar y margen para autenticación y errores. Se verifican ruta, tamaño, tipo, firma y hash antes de enviar el archivo.
- El cierre comprueba la marca de inicio sin perder microsegundos. Guarda encabezado, calidad, modelo, tiempos y líneas en orden de lectura, preservando página y cantidades literales. Las líneas quedan sin material, en `unmatched`. Un error revierte la escritura completa. No modifica existencias. Los errores se muestran en español y solo se registran su código y tiempo. Si se corta el proceso o falla la base al marcar el error, Hojas permite recuperar la lectura atascada. Las subidas pendientes de 5.1 tienen la acción Iniciar lectura.
- Pasaron 240 pruebas Vitest, lint, TypeScript, build y 13 archivos SQL sobre PostgreSQL 17 limpio. En Chrome móvil simulado se subió JPEG y PDF, se probó cuota agotada, reintento, recuperación y dos POST simultáneos (202 y 409), con una sola escritura. Se usó el SDK real con transporte simulado y servicios Supabase simulados contra SQL local. La clave sintética, su nombre y el prompt no aparecen en el paquete estático del navegador.
- Pendiente en entorno real con autorización y credenciales. Probar desde celular, comprobar `sheet_lines` contra el original, comprobar el cierre en caso de error y revisar manualmente la nueva función con privilegios y su aislamiento.

## 5.3 · Banco de evaluación

- [Guía y plantilla](eval/README.md). El comando `npm run eval` funciona sin Supabase. Con muestras reales utiliza directamente el cliente del servidor con dos trabajadores y cuatro segundos entre inicios. Con el directorio vacío ejecuta dos ejemplos PDF ficticios con respuestas predefinidas. La opción `--real` impide sustituir una evaluación real por la demostración.
- Se ignoran las tres carpetas de información privada. Solo se versionan los ejemplos sintéticos. El informe incluye totales por líneas, subtotal de legibles según criterio humano, errores concretos y fallos del servicio. El emparejamiento se hace por descripción, sin usar cantidades. `--catalog` queda reservado para compartir el algoritmo de fase 6.
- Pasaron lint, TypeScript y 252 pruebas Vitest, incluidas 12 del evaluador. La demostración encontró 5 de 6 líneas y 4 cantidades correctas entre las 5 encontradas, según los errores inyectados. Se probó también la ruta del SDK con dos peticiones interceptadas localmente, sin credenciales de Supabase.
- No hay mediciones reales, clave ni hojas disponibles. Antes de decidir la viabilidad hay que reunir al menos 20 muestras autorizadas con transcripción. Se propone aprobar solo si el recall y la exactitud de cantidades alcanzan ambos 90 % en las legibles. El propietario debe confirmar estos umbrales.

## Preparación del MVP tras 5.3

- [PUESTA_EN_MARCHA.md](PUESTA_EN_MARCHA.md) reúne el diagnóstico, las decisiones del propietario, las tareas funcionales restantes, el orden de configuración y una prueba de aceptación. El entorno local no está enlazado a servicios reales. No se hicieron despliegues ni cambios remotos.
- Se corrigieron los comandos de la CLI 3.7.0 en README. La comprobación de salud usa [el endpoint de Auth](https://supabase.com/kb/troubleshooting/how-do-i-check-gotrueapi-version-of-a-supabase-project-lQAnOR) porque [el esquema OpenAPI de la raíz REST dejó de ser accesible con clave pública](https://supabase.com/changelog/42949-breaking-change-removing-access-to-openapi-spec-via-the-anon-key). Se excluyen documentos reales y configuraciones locales de Git y de las cargas de Vercel CLI.
- `npm run mvp:check` informó cinco pendientes sin credenciales. Se verificó el caso de cero pendientes locales en un directorio de prueba con valores y referencias ficticias. Los siete controles de `scripts/verify-mvp.sql` pasaron con PostgreSQL 17 local y servicios de prueba. El script es de solo lectura y se debe repetir en el proyecto elegido.
- Pasaron 254 pruebas Vitest, lint, TypeScript y build. El paquete estático del navegador no contiene la clave sintética, su nombre ni el prompt. La prueba de calidad real y la revisión del contratista siguen pendientes.

## 6.1 · Normalización y resolución de materiales

- [normalize.ts](src/lib/domain/normalize.ts) comparte la normalización con la evaluación. Usa las 1650 sustituciones o eliminaciones del diccionario `unaccent` de PostgreSQL 17, agrupadas en [unaccent-data.ts](src/lib/domain/unaccent-data.ts) con su licencia. Después aplica minúsculas, pulgadas, filtro de caracteres y espacios. Vitest levanta PostgreSQL 17 en memoria con PGlite, aplica todas las migraciones y contrasta las dos funciones con los mismos 45 registros de [normalize_text.sql](supabase/tests/normalize_text.sql). Al actualizar la versión de PostgreSQL, volver a verificar el diccionario y la configuración regional del destino.
- [matching.ts](src/lib/domain/matching.ts) mantiene la decisión en funciones puras. Se reconocen los códigos como tokens completos con sus mayúsculas y separadores internos. Se priorizan los códigos, después los nombres o alias normalizados exactos y por último la similitud. Se guardan hasta tres candidatos distintos. Solo se asigna un ganador único, activo y por encima o en el umbral automático. Un empate en el primer lugar, dentro de la misma prioridad, obliga a revisar si alcanza el umbral de revisión. Por debajo se deja sin coincidencia. Una línea marcada ilegible nunca se asigna automáticamente.
- Las fracciones de plomería sin unidad se comparan como las mismas fracciones en pulgadas. Se unifican, entre otros, `½`, `1/2"` y `1/2 pulg`. Las medidas ausentes dan `unknown` sin penalización. Una diferencia explícita limita el candidato a 0,60 y añade `DIMENSION_MISMATCH`, incluso con código o alias exacto. Si el candidato ganador tiene esa marca, la línea conserva material nulo y jamás queda en `ok`, aunque se haya bajado el umbral automático.
- [resolve-sheet-lines.ts](src/lib/ai/resolve-sheet-lines.ts) recibe el identificador, las líneas recién extraídas, la marca del intento y la conexión autenticada de la ruta. Una sola llamada a `sheet_matching_context` consulta los ajustes de la organización, los códigos pertinentes y `match_materials` por línea. Verifica por separado la igualdad del alias porque un puntaje trigram de 1 no demuestra igualdad literal. El tiempo máximo de esta consulta es de 15 s dentro de los 120 s de la ruta.
- [Migración 14](supabase/migrations/20261219001400_sheet_matching.sql). La resolución se calcula en memoria antes de escribir. La transacción de cierre comprueba el intento y bloquea los materiales elegidos mientras verifica que siguen activos y en la organización. Inserta texto crudo y resolución juntos. Solo entonces marca la hoja lista para revisión. Un fallo revierte la escritura y permite reintentar. No hay cambios al inventario ni reevaluación de hojas anteriores. Se regeneraron los tipos de Supabase.
- Verificación local completada con lint, TypeScript, compilación, 323 pruebas Vitest (67 de medidas y resolución), 14 archivos SQL sobre PostgreSQL 17 desde cero y siete controles de preparación. [sheet_matching.sql](supabase/tests/sheet_matching.sql) cubre aislamiento, orden de líneas, intentos vencidos, desactivación entre lectura y cierre, rechazo de asignación con discrepancia y escritura atómica.
- Chrome a 360 px con el servidor compilado, PostgreSQL local y servicios externos simulados. Se procesaron un JPEG y un PDF con alias exacto, código, medida incorrecta y texto sin identificar. Se verificaron las ocho líneas, el reintento tras cuota agotada, recuperación de una lectura atascada y dos solicitudes concurrentes con resultados 202 y 409.
- Revisión humana pendiente en Supabase real. Revisar la migración y probar con una manguera de 1/2 activa, una de 3/4 inactiva y un alias conocido. Verificar que al leer 3/4 nunca se asigna la de 1/2 y que el saldo permanece intacto. Faltan hojas reales para medir la calidad y la integración del catálogo local en el evaluador. La pantalla de revisión y las demás validaciones siguen pendientes.

## 6.2 · Dependencias configurables entre materiales

- [Motor puro](src/lib/domain/rules-engine.ts). `evaluateRules` agrupa cantidades válidas por material y categoría una sola vez. Ignora líneas retiradas, sin material y cantidades nulas, no finitas o no positivas. Una línea con material seleccionado cuenta aunque requiera revisión. Suma las cantidades en milésimas y redondea el producto proporcional tras agregar todas las líneas. Usa tolerancia de 0,0005.
- Cada regla activa comprueba su propio mínimo fijo o proporcional sobre los totales de la hoja. Dos reglas que piden el mismo material comparan sus mínimos por separado. El motor no reparte cantidades, agrega líneas ni encadena faltantes. Cada incumplimiento incluye `RULE_MISSING_DEPENDENCY`, regla, severidad, material, unidad, cantidades exigida, presente y faltante, y el mensaje configurado o generado.
- [Formulario y simulación](src/lib/domain/rule-form.ts). Desde Más → Reglas de materiales se accede a [la lista y el editor](<src/app/(app)/rules>). Se puede activar, desactivar, editar o eliminar con confirmación. El nombre se sugiere según los materiales. La vista previa crea una hoja local con un ejemplo editable y llama al mismo motor. Al pulsar Agregar faltante se incorpora una línea de ejemplo con la cantidad exacta. Editar una regla inactiva simula su activación sin cambiar el estado guardado.
- [Migración 15](supabase/migrations/20261219001500_material_rules.sql). Se agregó el mensaje opcional y se regeneraron los tipos. Una misma dependencia se identifica por empresa, disparador, material requerido, modo y valor, incluso si está inactiva. Cambiar el título, el aviso o la severidad no crea otra dependencia. La restricción única cubre el guardado simultáneo. La migración no elimina datos. Si existen duplicados previos o reglas que se exigen a sí mismas, se deben revisar antes de aplicarla.
- Una regla no puede exigir su propio disparador. En el modo por categoría tampoco puede requerir un material incluido en esa categoría, pues se activaría a sí mismo. Si los materiales pertenecen a categorías distintas, la interfaz pide revisar la combinación sin impedir guardarla. Las acciones obtienen la organización de la sesión. El trigger comprueba el catálogo vigente al guardar o reactivar. Se puede desactivar y eliminar una regla cuyo material ya no está activo.
- Pasaron lint, TypeScript, compilación y 367 pruebas Vitest, incluidas 44 de reglas, validación y vista previa. Pasaron los 15 archivos SQL en PostgreSQL 17 desde cero. [Pruebas SQL de reglas](supabase/tests/material_rules.sql) cubre aislamiento, duplicados, cantidades, autorreferencias, cambios de estado y eliminación sin movimientos.
- Verificación en Chrome de 360 y 1260 px con la aplicación compilada, PostgreSQL local y servicios de Supabase simulados. Se creó la regla T de P a P con 1 m de manguera de 1/2, se agregó el faltante, se rechazó el duplicado y se modificó la regla a 1,25 m por unidad de Conexiones. Dos unidades exigieron 2,5 m. Tras recargar se comprobaron el mensaje, la severidad, los cambios de estado, la cancelación y la eliminación confirmada.
- Pendiente revisión humana del motor, de la migración y de esos ejemplos con las unidades y categorías reales del contratista. La activación de estos avisos durante la revisión de hojas corresponde a la integración del motor de validaciones. Esta entrega se limita a la administración y prueba de las reglas.

## Revisión previa a 6.3

### Cambios y garantías

- Graphify permitió seguir las dependencias de sesión, catálogo, extracción y reglas. Los puntos con más conexiones fueron `requireUser`, `createClient` y `AppShell`. El mapa local está en `graphify-out/graph.html` y el informe en `graphify-out/GRAPH_REPORT.md`. Se excluyen de Git, Prettier y Vercel. El grafo agrupa relaciones repetidas y algunos scripts SQL aparecen solo como archivos. Para comprobar su comportamiento se ejecutaron las pruebas.
- [Resolución de materiales](src/lib/domain/matching.ts). Antes, en `PVC20mm` se perdía la medida y en `T1/8` se podía leer solo el denominador. Se conservan las medidas pegadas al nombre y la abreviatura `plg`. Un alias de `T1/8` que apunta a `T3/8` queda sin asignar con `DIMENSION_MISMATCH` y puntaje máximo de 0,60. El código `ABC123` por sí solo no aporta una medida. No se cambió la normalización compartida con SQL.
- [Reglas](src/lib/domain/rules-engine.ts). Las cantidades de entrada siguen limitadas a tres decimales. La comparación del producto se hace en millonésimas antes de redondear. Con 2,001 unidades y factor 0,5 se requieren 1,0005. Si hay 1, la diferencia cae exactamente en la tolerancia de 0,0005 y se evita una falsa alerta. La vista previa y el motor siguen compartiendo el cálculo.
- [Paginación](src/lib/read-pages.ts) y [controles](src/components/domain/pagination.tsx) compartidos por catálogo, inventario, movimientos y hojas. Si una página posterior a la primera queda vacía o recibe HTTP 416 con `PGRST103`, se vuelve a la primera preservando los filtros. Los errores de acceso siguen siendo errores. Hay un único juego de [accesos de inventario](src/components/domain/inventory-actions.tsx) para las dos listas.
- Se mantuvo el diseño de la aplicación. Los enlaces y botones de peligro tienen más contraste en modo oscuro. En móvil la búsqueda queda encima del recuento, los códigos se distinguen de los saldos y los avisos de existencias bajas conservan icono, texto y mínimo. Las tablas usan encabezados en español sin forzar mayúsculas. No se añadieron dependencias al proyecto.

### Comprobaciones

- Pasaron `npm run check` con lint, TypeScript y 394 pruebas en 23 archivos, y `npm run build` con valores ficticios. La clave sintética y el nombre de la variable privada no aparecen en los archivos JavaScript estáticos del navegador.
- [Suite de PostgreSQL en memoria](src/lib/domain/normalize.test.ts). Vitest aplica las migraciones desde cero, verifica la paridad de normalización y ejecuta 14 de los 15 archivos SQL. [sheets.sql](supabase/tests/sheets.sql) comprueba también que un usuario autenticado no puede confirmar ni anular directamente por UPDATE. Los triggers existentes lo impiden. No se editaron migraciones.
- Pasaron los 15 archivos SQL sobre PostgreSQL 17.12 local con Auth y Storage simulados. [ledger.sql](supabase/tests/ledger.sql) requiere dos conexiones y queda fuera de PGlite. Con 5 unidades disponibles y dos solicitudes de 4, se observó que la segunda esperó el bloqueo de la primera y luego falló por saldo insuficiente. Quedó 1 unidad en la bodega principal.
- Chrome con Playwright externo y API simulada. Se comprobaron acceso, inventario, catálogo, instalaciones, reglas y hojas a 360 px, además de inventario oscuro a 1140 px. Se probaron el regreso a login sin sesión, la conservación del filtro de búsqueda y la recuperación de páginas fuera de rango. La demostración de extracción generó su informe privado con ejemplos ficticios.

### Revisión humana pendiente

- Probar en el celular del contratista los calibres sin espacio, la tolerancia y las alertas de stock con sus unidades reales. Revisar las funciones y políticas críticas de la sección 14 de INSTRUCCIONES.md antes de operar con datos reales.
- `npm run mvp:check` indicó cinco pendientes locales. Faltan la URL y la clave pública de Supabase, la clave privada de Gemini, el origen HTTPS de producción y al menos 20 hojas autorizadas con sus transcripciones. Seguir [PUESTA_EN_MARCHA.md](PUESTA_EN_MARCHA.md) para la verificación en Supabase, Gemini y Vercel. La evaluación simulada no permite concluir que la extracción real cumpla los umbrales.

## 6.3 · Alertas de revisión de hojas

[validateSheet](src/lib/domain/validations.ts) devuelve `lineFlags`, `sheetAlerts`, `summary.errors`, `summary.warnings`, `canConfirm` y `requiresAcknowledgement`. El resumen cuenta cada marca y cada alerta una vez. Las líneas eliminadas no participan. Las marcas se ordenan por número de línea, id de desempate, error antes que advertencia y código. Las reglas con igual severidad se ordenan por id.

`canConfirm` siempre es verdadero para este motor. Si hay al menos un error, `requiresAcknowledgement` es verdadero. La interfaz deberá pedir el reconocimiento explícito. La función SQL de confirmación conserva sus propias comprobaciones de estado, líneas y saldo. Consultar una revisión no confirma la hoja, no guarda un snapshot ni autoriza saldos negativos.

### Cobertura de la sección 8.3

| Código                     | Severidad      | Cuándo se activa                                                                                                                                               | Prueba en Vitest                                                                                    |
| -------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `UNMATCHED_ITEM`           | Error          | Sin material asignado, incluso si hay candidatos.                                                                                                              | [Línea sin resolver, corregida o eliminada](src/lib/domain/validations.test.ts#L101)                |
| `LOW_MATCH_SCORE`          | Advertencia    | `match_review_threshold ≤ puntaje < match_auto_threshold`. Por defecto, desde 0,50 hasta antes de 0,85. Un puntaje nulo no se compara.                         | [Ambos extremos y ajustes personalizados](src/lib/domain/validations.test.ts#L110)                  |
| `DIMENSION_MISMATCH`       | Advertencia    | Marca previa del matching o medidas diferentes al comparar el texto y el material. Sin medidas en un lado, no se presume discrepancia.                         | [Calibres distintos, fracciones y códigos](src/lib/domain/validations.test.ts#L131)                 |
| `LOW_MODEL_CONFIDENCE`     | Advertencia    | Confianza inferior a `low_confidence_threshold` (0,70 por defecto) o lectura parcial o ilegible. Una confianza ausente por sí sola no dispara la alerta.       | [Igualdad, confianza baja y legibilidad](src/lib/domain/validations.test.ts#L150)                   |
| `QUANTITY_INVALID`         | Error          | Cantidad nula, no numérica, no finita o ≤ 0.                                                                                                                   | [Texto, valores no finitos, cero y 0,001](src/lib/domain/validations.test.ts#L175)                  |
| `QUANTITY_NOT_INTEGER`     | Advertencia    | Cantidad válida con decimales para `und`, `par`, `caja` o `rollo`, según el catálogo.                                                                          | [Cuatro unidades de conteo y metros](src/lib/domain/validations.test.ts#L188)                       |
| `QUANTITY_OUTLIER`         | Advertencia    | Cantidad > `max_reasonable_qty` o > P90 × `outlier_factor`. Solo el segundo criterio exige `outlier_min_samples` muestras. Por defecto, factor 2 y 5 muestras. | [Interpolación, límite decimal y máximo independiente](src/lib/domain/validations.test.ts#L208)     |
| `UNIT_MISMATCH`            | Advertencia    | Unidad escrita no vacía distinta de la unidad del catálogo después de normalizar. No se convierten cantidades.                                                 | [Unidades distintas, equivalentes y ausentes](src/lib/domain/validations.test.ts#L279)              |
| `DUPLICATE_LINE`           | Advertencia    | Más de una línea no eliminada con el mismo material. Se marca cada aparición, incluso si falta la cantidad.                                                    | [Repetidas, distintas, eliminadas y sin resolver](src/lib/domain/validations.test.ts#L289)          |
| `DUPLICATE_SHEET`          | Advertencia    | Mismo hash, o mismo técnico, instalación y fecha conocida con Jaccard ≥ 0,80 sobre los materiales distintos. Nunca se compara la hoja consigo misma.           | [Hash, 4 de 5, faltantes y conjuntos vacíos](src/lib/domain/validations.test.ts#L360)               |
| `EXCEEDS_TECHNICIAN_STOCK` | Error          | Suma de cantidades válidas del material > saldo actual del técnico. Un material sin movimientos tiene saldo cero. Se marca cada línea del grupo.               | [Suma, igualdad decimal y saldo ausente](src/lib/domain/validations.test.ts#L310)                   |
| `RULE_MISSING_DEPENDENCY`  | Según la regla | Una alerta por regla activa incumplida. El faltante debe superar 0,0005 antes de redondear a tres decimales.                                                   | [Severidad, mensaje, mínimo y categoría](src/lib/domain/validations.test.ts#L470)                   |
| `HEADER_MISMATCH`          | Advertencia    | Nombre leído incompatible con el técnico o referencia distinta del nombre y del código de la instalación seleccionada. Se omiten los campos no leídos.         | [Apellidos omitidos, orden, referencias y encabezado nulo](src/lib/domain/validations.test.ts#L427) |

- Para el percentil 90 se ordenan las cantidades positivas y finitas y se interpola en la posición `0,9 × (n − 1)`, numerando desde cero. Con 1, 1, 1, 1 y 11 el P90 es 7. Si el factor es 2, 14 no genera aviso y 14,001 sí. El máximo del catálogo funciona incluso sin histórico. Superar los dos límites produce una sola marca.
- El encabezado se compara con `normalizeText`. Debe coincidir el primer nombre completo y conservarse el orden de las demás palabras leídas. Así, «Ana María Gómez» puede corresponder a «Ana María Pérez Gómez». No se compara la instalación si no se eligió una. Las discrepancias de ambos campos se agrupan con sus valores leídos y esperados.
- Para duplicados por contenido se divide el tamaño de la intersección por el de la unión. Dos instalaciones nulas se consideran iguales. Sin fecha o sin materiales se requiere el mismo hash. Se conserva una sola alerta con los ids, el motivo y la similitud de las candidatas. No se excluyen estados de hoja por tratarse de un aviso preventivo.
- Una sugerencia entre umbrales puede quedar sin material y generar dos marcas. El usuario debe poder distinguir el parecido bajo de la falta de una selección. [Casos combinados y pureza](src/lib/domain/validations.test.ts#L509) comprueba el orden, la inmutabilidad de las entradas y que el cálculo funciona con el reloj y la red deshabilitados.

### Acceso a los datos y verificación

- [getSheetReview](<src/app/(app)/sheets/[id]/actions.ts>) comprueba la sesión, el UUID, la organización y el contrato de respuesta. Devuelve `{ ok: true, data }` con la hoja, el técnico, la instalación, las líneas, los materiales con saldo y las validaciones. Una hoja ajena o inexistente devuelve `NOT_FOUND`. Los históricos se quedan en el servidor. No se modificó la pantalla de revisión.
- [Migración 16](supabase/migrations/20261219001600_sheet_review.sql). La consulta estable `sheet_review_context` usa los permisos del usuario, RLS y la organización de su perfil. Lee una única instantánea de la hoja, los ajustes, las reglas activas, las candidatas y el saldo de la bodega del técnico desde `stock_balances`. Cada línea positiva no eliminada de otra hoja confirmada de la organización aporta una muestra independiente. Si la hoja consultada ya se confirmó, solo cuentan confirmaciones anteriores. No se usan movimientos agregados para el percentil. Se regeneraron los tipos y se incluyó la función en [verify-mvp.sql](scripts/verify-mvp.sql).
- Pasaron lint, TypeScript, la compilación de producción y 498 pruebas Vitest, incluidas 92 del motor y 11 de la [acción](<src/app/(app)/sheets/[id]/actions.test.ts>). Pasaron los 16 archivos SQL y los siete controles de preparación en PostgreSQL 17.12 local con Auth y Storage simulados.
- [Prueba SQL](supabase/tests/sheet_review.sql) y comprobación de la acción con la respuesta real de PostgreSQL local. De 15 m se consumen 3 m y 4 m. La anulación de otro consumo de 2 m deja 8 m y la muestra histórica contiene 3 y 4. En una hoja nueva, 4 m más 5 m superan los 8 m. Se obtuvieron tres errores (dos de saldo y una regla) y tres advertencias (dos líneas repetidas y una hoja duplicada con dos coincidencias). Otra organización no pudo leer la revisión.
- Revisión humana pendiente antes de producción. Aplicar la migración en Supabase de pruebas, verificar el ejemplo anterior con dos cuentas separadas y confirmar con el contratista las unidades de conteo, los nombres abreviados y los umbrales. La consulta muestra el saldo al revisar. Al confirmar, el libro debe volver a comprobarlo bajo bloqueo.

## Fase 7.1 · Revisión móvil de hojas

Desde «Por revisar» se abre [la revisión](<src/app/(app)/sheets/[id]/review/page.tsx>). El original se obtiene con una URL firmada de cinco minutos y se puede volver a solicitar si falla. El visor usa un lienzo para la foto o la página del PDF. En móvil se puede plegar. Cuando el teclado deja menos de 540 px de altura visible en una pantalla estrecha, se oculta temporalmente para dejar espacio a los campos.

### Qué protege el flujo

- [El editor](<src/app/(app)/sheets/[id]/review/review-editor.tsx>) vuelve a ejecutar `validateSheet` al editar y al restaurar líneas. El servidor envía los límites históricos calculados con la función de la fase 6.3. Al cambiar el encabezado se vuelven a consultar los saldos y las posibles hojas duplicadas. La confirmación queda bloqueada durante esa consulta. «Sin resolver» incluye materiales ausentes o inactivos. Marcar una línea como revisada conserva las alertas.
- [El borrador](<src/app/(app)/sheets/[id]/review/use-draft.ts>) espera 800 ms de inactividad y serializa las escrituras. Si se pierde una respuesta, reintenta con el mismo UUID. El indicador «Guardado» significa que el servidor aceptó los últimos cambios. Cerrar por la fuerza mientras dice «Guardando...» puede perder la última edición. Las cantidades incompletas se conservan como texto y bloquean el consumo.
- [La migración 17](supabase/migrations/20261219001700_sheet_editor.sql) usa los permisos del usuario y RLS. `review_inputs` limita el catálogo, los saldos y las candidatas a la empresa. `save_sheet_review` bloquea la hoja y verifica su versión. Guarda encabezado y líneas juntos, conserva la transcripción y exige que sigan presentes todas las líneas originales. Eliminar es reversible. Una versión antigua obliga a recargar sin sobrescribir el trabajo de otra pestaña. Descartar exige una acción explícita y deja la hoja en solo lectura, sin tocar inventario.
- [La acción de confirmación](<src/app/(app)/sheets/[id]/review/actions.ts>) consulta de nuevo los datos, compara las alertas y exige reconocimiento si hay errores. Excluye las líneas eliminadas y exige al menos una línea válida. `confirm_sheet_review` comprueba la versión bajo bloqueo y envía al libro las líneas guardadas. Si los faltantes reales difieren de los reconocidos, revierte la operación completa. Las hojas confirmadas, anuladas y descartadas se abren en solo lectura.
- **Revisión humana de permisos antes del despliegue.** El reconocimiento de alertas lo comprueba la acción de la aplicación. La función anterior `confirm_sheet` sigue siendo invocable por usuarios autenticados con las comprobaciones del libro. Revisar este acceso directo y los permisos de modificación de hojas antes de exigir el reconocimiento como restricción de base de datos.

### Comprobaciones

- [Playwright](e2e/review.spec.ts) con Chrome a 360 × 800 y una vista de escritorio. La prueba cambia una línea de manguera a una T con 3 unidades y saldo 2. Al bajar a 2 se resuelve el exceso. La regla propone 1 m de manguera. Se guarda, se recarga, se elimina y restaura la línea, se simula un fallo de guardado y se reintenta. Al subir a 5 m con saldo 4 se exige reconocimiento. Se registran dos consumos. Otra prueba usa una foto, doble toque, giro, pellizco con dos contactos simulados, una línea manual con coma decimal, cambio de fecha, altura reducida y descarte. Una segunda pestaña abierta con la versión anterior recibe la indicación de recargar. El transporte de Supabase, la sesión y los archivos se simulan. PGlite ejecuta las migraciones y las funciones SQL.
- [Pruebas de servidor](<src/app/(app)/sheets/[id]/actions.test.ts>) para cambios de saldo, reconocimiento, versión y cantidades manipuladas. [Pruebas SQL](supabase/tests/sheet_editor.sql) para reintentos, concurrencia por versión, aislamiento, descarte y reversión sin movimientos ni alias. Pasaron las 504 pruebas de Vitest, los dos recorridos de Playwright, ESLint, TypeScript y la compilación de producción con configuración local de prueba. Se ejecutaron los 17 archivos SQL y los siete controles de `scripts/verify-mvp.sql` en PostgreSQL 17.12 local con Auth y Storage simulados.
- **Prueba manual pendiente.** En un teléfono real, abrir una foto y un PDF de varias páginas, comprobar el pellizco y el teclado, editar una cantidad, esperar «Guardado» y reabrir. Abrir la misma hoja en dos pestañas y guardar primero en una. La otra debe pedir recargar. Probar el reconocimiento de faltantes y comparar el saldo de la bodega antes y después de confirmar.

## Fase 7.2 · Confirmación y anulación de consumos

### Escenario de cuatro líneas

[Prueba reproducible](supabase/tests/confirmation.sql) para la técnica Luz, instalación F1. Solo se emplean datos ficticios. Las líneas 1 y 2 indican 2,50 y 1,25 m de manguera. Las líneas 3 y 4 indican 2 y 1 unidades de te de gas.

| Material     | Saldo inicial |   Consumo de la hoja | Saldo tras confirmar | Reversión | Saldo tras anular |
| ------------ | ------------: | -------------------: | -------------------: | --------: | ----------------: |
| Manguera 1/2 |          12 m | 2,50 + 1,25 = 3,75 m |   12 − 3,75 = 8,25 m |   +3,75 m |              12 m |
| Te de gas    |         6 und |        2 + 1 = 3 und |        6 − 3 = 3 und |    +3 und |             6 und |

La prueba contrasta estos cálculos con el libro y `stock_balances`. Hay dos consumos y dos reversiones, todos en la bodega del técnico. La segunda confirmación devuelve `SHEET_ALREADY_CONFIRMED` y conserva la hoja y los movimientos. Tras anular con «Doble registro», se conservan el motivo, las alertas y la trazabilidad. La hoja rechaza cualquier reconfirmación.

### Garantías y decisiones

- [Acciones del servidor](<src/app/(app)/sheets/[id]/actions.ts>). `confirmSheet` vuelve a ejecutar `getSheetReview` con la sesión activa. Las líneas, los materiales, los saldos, las reglas y las alertas se obtienen del servidor. La versión y el resumen de alertas que envía la pantalla solo permiten detectar cambios. Con errores se exige `acknowledgedErrors`. Si falta inventario también se exige `forceNegative`, en una casilla independiente. Sin faltante se desactiva esa autorización incluso si el navegador la envía.
- **Aprendizaje.** Se considera sugerencia inicial el primer candidato de la lista ordenada conservada al editar. Solo las líneas activas con `user_edited`, selección manual diferente de la sugerencia y texto útil pueden producir un alias. En el ejemplo, «MÁNG 1/2"» y «mang 1/2 pulg» producen un único alias aprendido, `mang 1/2 in`. Volver a elegir la sugerencia o editar solo la cantidad no añade alias.
- [Migración 18](supabase/migrations/20261219001800_confirm_reviewed_sheet.sql). `public.confirm_sheet` bloquea la hoja, verifica organización, estado, versión y encabezado y reconstruye las líneas y alias desde la base. Una discrepancia anula la operación. La función anterior del libro se conserva en `inventory_private`, sin permiso de ejecución para clientes. Se retira `confirm_sheet_review`. El libro agrupa por material y comprueba el saldo bajo bloqueo. Si el faltante cambia respecto al autorizado, se revierte toda la transacción. Un índice único limita cada material de la hoja a un consumo y una reversión.
- [Resultado y detalle](<src/app/(app)/sheets/[id]/page.tsx>). El consumo se consulta en el libro y el saldo actual en la vista `stock_balances`. El saldo puede cambiar con movimientos posteriores. Las alertas se leen de `validation_snapshot`, incluso tras anular. El enlace de siguiente revisión elige la hoja pendiente más antigua de la empresa. Si no quedan pendientes se informa en pantalla.
- [Anulación](<src/app/(app)/sheets/[id]/void-sheet.tsx>). La interfaz pide un motivo y escribir `ANULAR`. La acción `voidSheet` comprueba el motivo y llama a `void_sheet`. PostgreSQL bloquea la hoja confirmada y registra una reversión por consumo con el usuario y motivo. La anulación conserva los alias aprendidos. Para corregir una hoja anulada hay que volver a subirla.

### Evidencia y revisión humana

- [Concurrencia](supabase/tests/ledger.sql). Dos sesiones de PostgreSQL 17.12 enviaron la misma confirmación. Se observó la espera de la segunda con `pg_blocking_pids`. Al confirmar la transacción de la primera, la segunda recibió `SHEET_ALREADY_CONFIRMED`. Quedó un solo consumo de 1 m. El conjunto de 18 archivos SQL y los ocho controles de [verificación](scripts/verify-mvp.sql) pasaron en local con Auth y Storage simulados.
- Pasaron las 513 pruebas de Vitest, los dos recorridos de Playwright, ESLint, TypeScript y la compilación de producción con configuración de prueba.
- [Pruebas de servidor](<src/app/(app)/sheets/[id]/actions.test.ts>) y [Playwright](e2e/review.spec.ts). A 360 px se reconoció el error, se autorizó por separado el saldo negativo y se confirmó desde dos pestañas. El resultado mostró −1 m y 0 und. La segunda pestaña abrió el detalle ya confirmado. La anulación devolvió 4 m y 2 und y mantuvo visible la alerta original.
- **Antes de producción.** Aplicar la migración con la versión compatible de la aplicación. Revisar en Supabase los permisos de las funciones y probar con dos cuentas de empresas diferentes. La aplicación recalcula las 13 alertas. PostgreSQL verifica líneas, alias y faltantes, pero no vuelve a ejecutar el motor TypeScript. Un usuario autenticado con acceso directo a la RPC pública puede aportar los textos de su propio registro de alertas. Evaluar esa frontera de confianza si se necesita acreditar el origen del registro fuera de la aplicación. Probar en teléfono con una hoja autorizada, repetir el cálculo de cuatro líneas y comprobar los movimientos al anular.

## Fase 7.3 · Estados en vivo y recuperación de fallos

### Actualización y avisos

- Se eligió el sondeo cada cuatro segundos. Así se puede comprobar el umbral de cinco minutos de una hoja atascada aunque no llegue una escritura nueva. Funciona con las políticas existentes de Supabase y evita configurar publicaciones o reconexiones de Realtime.
- [La aplicación](src/components/domain/sheet-activity.tsx) consulta [la ruta de actividad](src/app/api/sheets/activity/route.ts) al entrar o cambiar de pantalla. Sigue consultando en `/sheets` y mientras haya trabajo pendiente. Suspende las consultas con la pestaña oculta y las reanuda al volver o recuperar la red. Espera a terminar una consulta antes de programar otra. Si falla, conserva el último conteo, muestra un aviso y permite reintentar.
- `sheet_activity` lee la organización de la sesión con RLS. La insignia incluye todas las hojas por revisar de la empresa, con independencia de filtros y paginación. La interfaz sigue los identificadores de subidas y reintentos. El aviso de lectura completada enlaza directamente a la revisión. El aviso de fallo lleva al detalle con las acciones disponibles.

### Recuperación

- Las subidas reintentan con espera creciente y conservan su UUID. Si queda un original registrado sin procesar, se puede iniciar la lectura desde el listado o el detalle. Una lectura fallida o atascada permite reintentar o cambiar el archivo. Los mensajes distinguen cuota, tiempo de espera, servicio no disponible y problemas de lectura.
- La revisión muestra las señales de imagen borrosa, recortada o rotada. Si todas las líneas son ilegibles se ofrece corregirlas a mano. Si no hay líneas, se puede agregar la primera manualmente y guardarla como borrador.
- [Volver a subir](<src/app/(app)/sheets/reupload.tsx>) abre el selector y procesa el archivo elegido sin pedir un segundo envío. La [migración 19](supabase/migrations/20261219001900_sheet_activity.sql) bloquea la hoja y verifica versión, organización y estado. Guarda el nuevo registro con el mismo encabezado y descarta el anterior en la misma transacción. Conserva el vínculo `replaced_by` para recuperar una respuesta perdida. Cancelar o fallar antes del registro conserva la hoja original. Un archivo que ya pertenece a otra hoja activa exige una decisión explícita. La operación no genera movimientos.
- La subida binaria a Storage precede a la transacción SQL. Si se abandona el proceso antes de registrar el archivo, puede quedar un objeto sin hoja. Revisar esos objetos antes de definir una política de limpieza. Si el técnico ya no es elegible o la instalación se cerró, se puede usar «Subir hojas» con un encabezado actualizado.

### Evidencia local

- [Playwright](e2e/review.spec.ts) a 360 × 800. Inicio de sesión desde el formulario, catálogo e ingreso mediante dos archivos XLSX, asignación de 6 m de los 10 m ingresados, carga de un PDF, aviso de lectura, revisión y confirmación. La lectura fija indica 2 m y el usuario corrige a 3 m. La pantalla del técnico muestra 3 m. En `stock_balances` se verifican 4 m en la principal y 3 m en la bodega del técnico. La insignia coincide con la consulta de pendientes y baja en uno al confirmar.
- Se verificó que una hoja sin ítems admite una línea manual con coma decimal y la conserva al recargar. En otra hoja se interrumpió la primera subida del reemplazo. La anterior siguió en estado fallido hasta el registro de la nueva. Solo se creó una hoja de reemplazo. Los otros recorridos cubren dos pestañas, reintento de guardado, saldo negativo, anulación, foto y descarte.
- Los selectores de Excel esperan a que React conecte el formulario. Las pantallas del recorrido tienen estados de carga y una pestaña con un conflicto de versión deja de reenviar el borrador al cerrarse. [Pruebas SQL](supabase/tests/sheet_activity.sql) en PostgreSQL 17.12 local para aislamiento, contador, lecturas atascadas y sustitución segura. Pasaron los 19 archivos SQL y los ocho controles de verificación.
- Pasaron los cuatro recorridos de Playwright, las 527 pruebas de Vitest, ESLint, TypeScript y la compilación local de producción. Se ejecutaron por separado para evitar que dos bases temporales compitieran por recursos.
- La variable de prueba de [Playwright](playwright.config.ts) habilita la [respuesta fija](e2e/extraction.json) únicamente fuera de producción y Vercel, con Supabase apuntando a `http://127.0.0.1:54590`. El archivo pasa por Zod, el matching y las validaciones normales. Auth, Storage y el transporte de Supabase se simulan. PGlite ejecuta las migraciones y las funciones SQL reales. Pendiente repetir en teléfono físico con Supabase, red móvil y Gemini reales.

## Fase 8.1 · Panel de inicio

### Qué se cuenta

- [Inicio](<src/app/(app)/dashboard/page.tsx>) obtiene el resumen en el servidor con una llamada a `dashboard_summary()`. Las [funciones SQL](supabase/migrations/20261219002000_dashboard.sql) son de lectura, `STABLE SECURITY INVOKER`, con ruta de búsqueda fija, organización de la sesión, RLS y ejecución restringida a usuarios autenticados. El panel incluye [carga](<src/app/(app)/dashboard/loading.tsx>), [reintento](<src/app/(app)/dashboard/error.tsx>) y acceso a la plantilla de catálogo para una cuenta nueva.
- Hojas por revisar y con error corresponden a `ready_for_review` y `failed`. En [inventario](<src/app/(app)/inventory/page.tsx>), las tarjetas abren las listas filtradas. `low_stock_catalog` considera los materiales con mínimo definido, incluidos los inactivos para mantener el criterio de bodega. Si nunca hubo movimientos, el saldo es cero. La igualdad con el mínimo genera alerta. Un técnico con varios materiales en negativo cuenta una sola vez, aunque esté inactivo.
- Los cinco materiales con mayor consumo se ordenan por cantidad descendente y, en empate, por código. Se usan movimientos de consumo registrados en los últimos 30 días, incluido el límite, de hojas que siguen confirmadas. Una anulación saca el consumo del listado. Cada barra usa la cantidad en su propia unidad y la compara con la primera del listado. No se suman unidades de materiales distintos.
- Los diez movimientos más recientes incluyen las anulaciones. Se ordenan por fecha de registro e identificador descendentes, con hora de Bogotá. Los que provienen de una hoja enlazan a su detalle. La [migración 21](supabase/migrations/20261219002100_dashboard_performance.sql) limita la lectura antes de unir los nombres y consulta una vez los saldos de la principal desde `stock_balances` en `search_catalog`. Los resultados intermedios solo duran la consulta.

### Comprobación local

- [Prueba SQL](supabase/tests/dashboard.sql) con dos empresas, límites de tiempo, hoja anulada, empate, búsqueda, conteos, orden, permisos y cuenta vacía. En PostgreSQL 17.12 pasaron los 20 archivos SQL y los ocho [controles de instalación](scripts/verify-mvp.sql).
- [Playwright](e2e/review.spec.ts) abre primero una cuenta vacía y luego carga [datos ficticios](e2e/dashboard.sql) en una transacción que revierte al terminar. Son 500 ingresos para 500 materiales y 450 hojas con diez consumos cada una. El primero del listado tiene 450 × 10 = 4.500 m. Se esperan dos hojas pendientes, una fallida, tres materiales en el mínimo y una técnica con saldo negativo.
- Para repetir la medición, abrir una sesión de PowerShell en el proyecto con Chrome instalado y los puertos 3348 y 54590 libres. Usar estos valores de prueba únicamente en esa sesión local y cerrarla al finalizar.

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54590"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-public-test"
$env:GEMINI_API_KEY = "local-test-only"
$env:SITE_URL = "http://127.0.0.1:3348"
npm run build
$env:DASHBOARD_PRODUCTION = "1"
npm run test:e2e -- -g "5000 movimientos"
```

Con la compilación local de producción, Chrome a 360 × 800 px tardó **712, 558 y 533 ms** en tres navegaciones, desde el inicio de cada navegación hasta detectar el décimo movimiento visible en la página. El ancho del documento fue de 360 px. La prueba exige menos de 2.000 ms en cada pasada con `DASHBOARD_PRODUCTION=1`. La sesión ya estaba iniciada y la página se había abierto sin catálogo. PGlite ejecutó las migraciones y consultas reales con transporte de Supabase y Auth simulados. Se debe repetir la medición en el despliegue con la red y el teléfono del cliente.

Pasaron los cinco recorridos móviles, 528 pruebas de Vitest, ESLint, TypeScript y la compilación de producción. Para la [comprobación en el entorno del cliente](PUESTA_EN_MARCHA.md), cotejar las cuatro tarjetas con sus listas y verificar que al anular una hoja su consumo sale de las barras y permanece su reversión en el historial.

## Fase 8.2 · Reportes y Excel

El acceso está en [Más](<src/app/(app)/settings/page.tsx>) → [Reportes](<src/app/(app)/reports/page.tsx>). La [migración 22](supabase/migrations/20261219002200_reports.sql) instala `report_data`, una función de lectura `STABLE SECURITY INVOKER`. Identifica la empresa de la sesión y aplica RLS a las consultas. Solo acepta identificadores de filtros, el tipo de reporte y fechas. La [prueba SQL](supabase/tests/reports.sql) comprueba el aislamiento con otra empresa y el rechazo del acceso anónimo.

### Criterios de lectura

- Los consumos usan la fecha del movimiento en Bogotá. El día inicial y el final están incluidos. Solo cuentan los movimientos de consumo de hojas que siguen confirmadas. Una hoja anulada queda fuera aunque se haya anulado después del intervalo. Una hoja con varios materiales cuenta una sola vez.
- Por instalación se agrupan materiales y se cuentan hojas distintas. Por técnico se suma el consumo del periodo y se consulta su saldo **actual** en `stock_balances`. Por material se separan los consumos de cada técnico y obra, incluidos los que no tienen instalación.
- Inventario muestra la bodega principal y las de técnicos, incluso inactivos, con ceros y negativos. Admite filtrar una bodega. Sin fecha usa el saldo actual. Para un cierre histórico descuenta del saldo actual los movimientos posteriores, incluidas las reversiones. Así se conserva el efecto que tenía el consumo antes de anularse. El catálogo y los nombres corresponden a los registros actuales.
- Hojas incluye todos los estados. Usa la fecha de la hoja o, si falta, la de subida en Bogotá. Muestra el conteo de alertas de `sheet_overview`, el nombre de quien confirmó y un enlace al documento. Si todavía no hay marcas guardadas muestra cero.
- La [pantalla](<src/app/(app)/reports/report.tsx>) presenta tarjetas en móvil y tabla en escritorio. Recibe el resultado filtrado completo y muestra páginas de 20 filas. Los filtros pendientes de aplicar deshabilitan la descarga. [SheetJS](src/lib/domain/excel/report.ts) se carga al exportar y utiliza las mismas filas en memoria, sin repetir la consulta. Datos contiene todas las páginas. Resumen conserva filtros, periodo, conteo de filas y, para consumos, cantidad de hojas. Los códigos se guardan como texto, las cantidades como números y las fechas como valores de Excel con formato `dd/mm/yyyy`.
- La memoria del navegador depende del número de filas. El inventario sin filtro contiene una fila por material y bodega. Medir con el catálogo real del cliente y probar el filtro por bodega si el volumen es grande.

### Escenario verificado a mano

El 9 de enero de 2025 hay 20 m de manguera en la principal. Luz tiene 10 m y 4 tes. Leo tiene 1 m. El día 10, en la obra A, Luz consume 2,5 m y 1 te en una hoja. Leo consume 3 m en otra. Luz registra otros 4 m en una tercera hoja que anula el día 11. Ese día también consume 1 m sin instalación.

| Reporte               | Resultado esperado y comprobado                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Instalación A, día 10 | Dos hojas distintas. 2,5 + 3 = 5,5 m y 1 te.                                                                                                                                                           |
| Luz, día 10           | Una hoja, 2,5 m y 1 te. Los saldos actuales son 10 − 2,5 − 1 = 6,5 m y 4 − 1 = 3 tes.                                                                                                                  |
| Manguera, ambos días  | Luz en A 2,5 m, Leo en A 3 m y Luz sin instalación 1 m. Total 6,5 m. El par de −4 y +4 se compensa en el libro.                                                                                        |
| Inventario            | Principal 20 m, Luz 6,5 m y 3 tes, Leo −2 m y 0 tes. Al cierre del día 10, Luz tenía 10 − 2,5 − 4 = 3,5 m.                                                                                             |
| Hojas, día 10         | Tres hojas, incluida la anulada. La hoja de Leo se subió a las 04:59:59 UTC del 11 y corresponde al día 10 en Bogotá. La anulada conserva sus dos alertas y a Ana como responsable de la confirmación. |

### Verificación local

- Pasaron los 21 archivos SQL en PostgreSQL 17.12 y los ocho [controles de instalación](scripts/verify-mvp.sql). Se regeneraron los [tipos de Supabase](src/lib/types/database.ts). Al aplicar todas las migraciones desde cero, la prueba SQL de reportes también pasó en PGlite.
- Las [pruebas de filtros y libros](src/lib/domain/reports.test.ts) cubren fechas inválidas, rango invertido, una fecha bisiesta, números decimales y negativos, alertas en cero, códigos con ceros iniciales y texto que comienza por el signo igual.
- Para repetir la descarga con datos ficticios, ejecutar `npm run test:e2e -- -g "cinco reportes"` con Chrome instalado. La [prueba móvil](e2e/review.spec.ts) crea una organización aislada con [5.000 movimientos](e2e/dashboard.sql). En este ejemplo todos los materiales se miden en metros. Los tres reportes de consumo deben sumar 450 × (10 + 9 + 8 + 7 + 6 + 5 + 4 + 3 + 2 + 1) = 24.750 m. Al restar ese consumo de los 50.000 m ingresados quedan 25.250 m entre las tres bodegas. El reporte de inventario debe exportar 1.500 filas, incluso desde la segunda página. Hojas debe exportar 453 registros.
- Pasaron los seis recorridos de Playwright, incluidas las cinco descargas, el cambio de página, el filtrado sin resultados y la validación del rango. Se comprobó el ancho del documento a 360 px y la tabla a 1.280 px. Se abrió cada archivo con LibreOffice Calc y se verificaron por separado con openpyxl el número de filas, los totales, los formatos de fecha y los tipos numéricos. Falta abrir los archivos en la versión de Excel que usa el cliente.
- Durante la repetición de la suite, la importación y reimportación de 1.000 materiales con alias superó el tiempo predeterminado de cinco segundos de Vitest. Se asignaron 15 segundos solo a esa prueba en el [ejecutor de pruebas SQL](src/lib/domain/normalize.test.ts). Se conservaron las filas, las aserciones y los tiempos de los demás casos. El panel de inicio tardó 866, 650 y 694 ms en la repetición con la compilación de producción local.
- Resultado final de las verificaciones locales. Pasaron ESLint, TypeScript, las 541 pruebas de Vitest y la compilación de producción.

## Fase 9.1 · Auditoría antes de producción

Alcance local de la [migración 23](supabase/migrations/20261219002300_security.sql). Se contrastaron las migraciones con `pg_class`, `pg_proc`, `pg_policies` y privilegios efectivos en PostgreSQL 17.12. [isolation.sql](supabase/tests/isolation.sql) cambia la identidad entre dos organizaciones y un segundo perfil de la primera. Comprueba RLS, separación de consultas y escrituras, permisos de columnas, acceso a funciones, límites y ruta de búsqueda. Las pruebas usan datos ficticios en transacciones reversibles. Los objetos de Auth y Storage del entorno local reproducen las tablas y roles necesarios. El servicio alojado requiere su propia verificación.

En las tablas siguientes, **miembro** significa una sesión `authenticated` con perfil, limitada a su organización por `current_org_id()`. **CRUD** permite consultar, insertar, actualizar y borrar solo filas propias de esa organización, con `USING` y `WITH CHECK`. **Interno** indica que ni `anon` ni `authenticated` tienen acceso directo. Los nombres de pruebas se refieren a archivos de [supabase/tests](supabase/tests/). Los permisos administrativos y el operador de la plataforma quedan fuera de los permisos del cliente.

### Tablas, vistas y Storage

| Objeto                               | Quién puede leer                            | Quién puede escribir                                                                           | Cómo se verificó                                            |
| ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| organizations                        | Miembro, solo su empresa                    | Alta mediante bootstrap. El miembro solo cambia name                                           | isolation, settings                                         |
| profiles                             | Miembro, perfil propio y compañeros         | Alta por bootstrap, solo full_name propio al editar                                            | isolation con tres identidades                              |
| org_settings                         | Miembro                                     | Miembro, CRUD                                                                                  | isolation y settings, comparación de B tras editar A        |
| materials                            | Miembro                                     | Miembro, CRUD sujeto a claves foráneas                                                         | isolation, materials, import_catalog                        |
| material_aliases                     | Miembro                                     | Miembro, CRUD. También importación y confirmación                                              | isolation, materials, confirmation                          |
| technicians                          | Miembro                                     | Miembro, CRUD                                                                                  | isolation y team, renombrado y baja                         |
| installations                        | Miembro                                     | Miembro, CRUD                                                                                  | isolation y team                                            |
| warehouses                           | Miembro                                     | Miembro, CRUD y triggers de alta y renombrado                                                  | isolation, ledger, team                                     |
| inventory_movements                  | Miembro                                     | Solo funciones autorizadas del libro. Sin escritura directa y con bloqueo de edición y borrado | isolation, ledger y prueba de concurrencia                  |
| sheets                               | Miembro                                     | Miembro, CRUD en estados abiertos. Confirmar y anular requieren RPC                            | isolation, sheet_upload, confirmation                       |
| sheet_lines                          | Miembro                                     | Miembro, CRUD con hoja editable y sin reasignar la línea a otra hoja                           | isolation, sheet_editor, confirmation                       |
| material_rules                       | Miembro                                     | Miembro, CRUD con validación de materiales y categoría                                         | isolation, material_rules                                   |
| stock_imports                        | Miembro                                     | Solo import_stock_batch                                                                        | isolation, stock_import                                     |
| transfer_requests                    | Interno                                     | Funciones de traslado                                                                          | isolation, transfers                                        |
| extraction_limits                    | Interno                                     | start_sheet_extraction                                                                         | isolation, sheet_extraction                                 |
| inventory_private.import_limits      | Interno, RLS sin políticas de cliente       | take_import_slot                                                                               | isolation, cuota independiente por usuario                  |
| stock_balances                       | Miembro                                     | Solo lectura                                                                                   | isolation, ledger, inventory                                |
| technician_overview                  | Miembro                                     | Solo lectura                                                                                   | isolation, team                                             |
| movement_history                     | Miembro                                     | Solo lectura                                                                                   | isolation, inventory                                        |
| installation_activity                | Miembro                                     | Solo lectura                                                                                   | isolation, inventory                                        |
| sheet_overview                       | Miembro                                     | Solo lectura                                                                                   | isolation, sheet_activity                                   |
| sheet_consumption_summary            | Miembro                                     | Solo lectura                                                                                   | isolation, confirmation                                     |
| storage.buckets / sheet-files        | Configuración interna del bucket privado    | Administrador en migración                                                                     | isolation y verify-mvp comprueban privacidad, MIME y límite |
| storage.objects / sheet_files_read   | Miembro, SELECT en sheet-files bajo su UUID | Sin escritura por esta política                                                                | isolation lee A y oculta B                                  |
| storage.objects / sheet_files_upload | Sin lectura por esta política               | Miembro, INSERT bajo su UUID                                                                   | isolation rechaza otra carpeta y prefijo parecido           |
| storage.objects / sheet_files_delete | Sin lectura por esta política               | Miembro, DELETE bajo su UUID                                                                   | isolation borra A y conserva B                              |
| storage.objects / UPDATE             | Sin política de lectura adicional           | Nadie desde la aplicación                                                                      | isolation impide renombrar. Subidas sin sobrescritura       |

Las seis vistas usan `security_invoker`. El aislamiento es entre organizaciones. Un miembro autorizado puede operar sobre los datos editables de su empresa mediante la API de Supabase. Las validaciones de interfaz y la autorización de PostgreSQL son controles distintos. Las políticas de archivos permiten a un miembro borrar un original de su propia empresa. Acordar la retención y las copias de seguridad antes de cargar documentos del cliente.

### Funciones SQL

Las 47 funciones de aplicación, incluidas las de triggers y la función privada, fijan `search_path=pg_catalog`. Ninguna da ejecución a `anon`. Las funciones marcadas **D** ejecutan con privilegios del propietario. Las demás usan los del invocador. Se revocaron permisos heredados de PUBLIC sobre los triggers y las funciones de normalización. Las extensiones de PostgreSQL no forman parte de las RPC de la aplicación.

| Objeto                                                      | Quién puede leer o invocar         | Quién puede escribir mediante la función          | Cómo se verificó                                                        |
| ----------------------------------------------------------- | ---------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| current_org_id (D)                                          | Sesión, resuelve auth.uid() o nulo | Nadie                                             | isolation antes y después del alta                                      |
| bootstrap_organization (D)                                  | Sesión sin perfil                  | Crea organización y perfil propio                 | isolation, segunda alta rechazada                                       |
| save_org_settings                                           | Miembro                            | Empresa, nombre propio y ajustes                  | isolation y settings                                                    |
| immutable_unaccent, normalize_text                          | Autenticado, solo texto recibido   | Nadie                                             | isolation y normalize_text                                              |
| search_catalog, low_stock_catalog                           | Miembro                            | Nadie                                             | isolation y dashboard                                                   |
| material_categories, material_balances, alias_owner         | Miembro                            | Nadie                                             | isolation, materials                                                    |
| catalog_existing_codes, stock_import_materials              | Miembro                            | Nadie                                             | isolation, códigos exclusivos de B                                      |
| take_import_slot (D)                                        | Miembro                            | Solo su cuota, nunca el usuario de otro           | isolation, límites 60 y 30                                              |
| import_catalog                                              | Miembro                            | Materiales y alias propios                        | isolation con código coincidente y org ajena en el JSON, import_catalog |
| import_stock_batch (D)                                      | Miembro                            | Recibo y entradas de su empresa                   | isolation, stock_import                                                 |
| post_stock_in (D)                                           | Miembro                            | Ingreso en su principal                           | isolation y ledger                                                      |
| transfer_stock                                              | Miembro                            | Nadie                                             | isolation con técnico de B                                              |
| assign_material, return_material (D)                        | Miembro                            | Traslados emparejados propios                     | isolation, transfers, ledger                                            |
| adjustment_preview                                          | Miembro                            | Nadie                                             | isolation, inventory                                                    |
| adjust_stock (D)                                            | Miembro                            | Ajuste propio con motivo y saldo válido           | isolation, inventory                                                    |
| _write_inventory                                            | Interno                            | Núcleo de las RPC del libro                       | Privilegios en isolation y ledger                                       |
| register_uploaded_sheet, replace_uploaded_sheet             | Miembro                            | Registro propio o sustitución y descarte atómicos | isolation, sheet_upload, sheet_activity                                 |
| start_sheet_extraction (D)                                  | Miembro                            | Su cuota y reserva de una hoja de su organización | isolation, sheet_extraction                                             |
| finish_sheet_extraction                                     | Miembro                            | Hoja y líneas del intento vigente                 | isolation, sheet_extraction y sheet_matching                            |
| sheet_matching_context                                      | Miembro                            | Nadie                                             | isolation y sheet_matching                                              |
| match_materials (D)                                         | Miembro                            | Nadie                                             | isolation, sheets, sheet_matching                                       |
| sheet_activity                                              | Miembro                            | Nadie                                             | isolation, sheet_activity                                               |
| sheet_review_context, review_inputs                         | Miembro                            | Nadie                                             | isolation y sheet_review                                                |
| save_sheet_review                                           | Miembro                            | Borrador o descarte de su organización            | isolation, sheet_editor                                                 |
| confirm_sheet (D)                                           | Miembro                            | Confirmación, consumos y alias de su empresa      | isolation, confirmation y ledger                                        |
| inventory_private.confirm_sheet (D)                         | Interno                            | Solo el núcleo llamado por la RPC de confirmación | Privilegios en confirmation, isolation y verify-mvp                     |
| void_sheet (D)                                              | Miembro                            | Reversiones y anulación de hoja propia            | isolation y confirmation                                                |
| dashboard_summary, report_data                              | Miembro                            | Nadie                                             | isolation, dashboard y reports                                          |
| initialize_organization                                     | Trigger interno                    | Bodega principal y ajustes                        | isolation, alta de dos empresas                                         |
| create_technician_warehouse, sync_technician_warehouse_name | Triggers internos                  | Bodega del técnico                                | team                                                                    |
| normalize_material_name, normalize_material_alias           | Triggers internos                  | Campos normalizados                               | materials y normalize_text                                              |
| set_updated_at                                              | Trigger interno                    | Fecha de actualización                            | Permisos en isolation y actualizaciones de materials                    |
| reject_movement_change                                      | Trigger interno                    | Nadie, rechaza ediciones y borrados               | ledger                                                                  |
| guard_sheet, guard_sheet_line                               | Triggers internos                  | Restringen cambios de hoja y líneas               | sheets, confirmation y sheet_editor                                     |
| validate_material_rule                                      | Trigger interno                    | Valida la dependencia de materiales               | material_rules                                                          |

### Acciones y rutas

Se revisaron las 35 exportaciones de los 12 archivos con `"use server"`. La sesión se obtiene en la acción o en su implementación compartida. El origen de la organización es el perfil de la sesión o `current_org_id()` dentro de PostgreSQL. Se usaron los tipos de entrada y las ramas de error de cada archivo para contrastar el comportamiento. Los errores previstos se traducen a mensajes de aplicación. En traslados se eliminó la concatenación de texto libre de PostgreSQL. Los formularios rechazan entradas incompatibles antes de convertirlas en campos.

| Objeto                                                 | Quién puede leer o invocar            | Quién puede escribir                       | Cómo se verificó                                                                           |
| ------------------------------------------------------ | ------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| [login, register, recover](src/lib/auth/actions.ts)    | requireUser en modo guest             | Auth según configuración                   | Zod de acceso, registro y recuperación. Códigos permitidos de Auth                         |
| resetPassword, onboard, logout                         | requireUser en modo session           | Usuario de la sesión. Alta solo sin perfil | Esquemas de contraseña y alta, cierre sin parámetros, isolation                            |
| saveSettings                                           | Miembro                               | Datos propios de empresa y perfil          | settingsSchema y save_org_settings                                                         |
| saveMaterial, setMaterialActive, addAlias, removeAlias | Miembro                               | Catálogo propio                            | Zod de formulario, UUID, estado y alias. Condiciones de organización                       |
| saveTechnician, saveInstallation, changeStatus         | Miembro                               | Equipo y obras de su organización          | Esquemas de equipo y claves propias                                                        |
| saveRule, changeRule                                   | Miembro                               | Reglas propias                             | Zod y trigger validate_material_rule                                                       |
| checkCatalogCodes, importCatalog                       | Miembro                               | Solo importCatalog                         | Lista acotada, revalidación por fila, pruebas de lote y cuota                              |
| stockMaterials, stockProgress, importStockIn           | Miembro                               | Solo importStockIn                         | Referencia, UUID, hashes y lote con Zod. Consulta del recibo por org                       |
| loadStock, assignMaterial, returnMaterial              | Miembro                               | Traslados mediante RPC                     | Técnico opcional validado en lectura y función común transfer con transferSchema           |
| previewAdjustment, adjustStock                         | Miembro                               | Solo adjustStock                           | Validación compartida de ajuste y confirmación con saldo esperado                          |
| checkDuplicate, registerSheet, registerReplacement     | Miembro                               | Altas y reemplazos                         | UUID y hash. Esquema de registro y verificación del objeto en servidor                     |
| getSheetReview, reviewInputs, originalUrl, saveReview  | Miembro                               | Solo saveReview                            | Zod de identificador, contexto y borrador. Firma de ruta reconstruida y control de versión |
| confirmSheet, voidSheet                                | Miembro                               | Consumo o reversión mediante RPC           | UUID, opciones y motivo con Zod. Relectura de hoja y validaciones antes de confirmar       |
| POST /api/sheets/[id]/process                          | Miembro                               | Reserva y extracción                       | requireUser, origen, UUID, 404/409/429, prueba de doble petición                           |
| POST /api/sheets/activity                              | Miembro                               | Nadie                                      | requireUser y Zod. Hasta 500 identificadores, respuesta validada sin caché                 |
| GET /auth/callback                                     | Público para completar el acceso      | Solo intercambio de código por sesión      | Zod acota el código y el indicador de recuperación. Destinos fijos y sin caché             |
| GET /api/health                                        | Público para comprobar disponibilidad | Nadie                                      | Sin parámetros. Zod comprueba la respuesta de Auth y la ruta oculta las credenciales       |

Las dos rutas GET son públicas por diseño. Exigir una sesión previa en el callback impediría obtener la primera sesión. La comprobación de salud solo devuelve disponibilidad, hora o un error genérico. El cierre de sesión no recibe campos de negocio. La protección de las demás rutas se repite en el servidor aunque el navegador omita la navegación de la aplicación.

### Controles y evidencia

- **Navegador.** [Proxy](src/proxy.ts), [política de contenido](src/lib/security-headers.ts) y [cabeceras](next.config.ts). Un nonce distinto por petición autoriza los scripts de Next. Se desactivó el prerenderizado parcial por su [incompatibilidad con el nonce](https://nextjs.org/docs/app/guides/content-security-policy). Zod usa el modo sin compilación dinámica en el cliente. Solo desarrollo admite evaluación de JavaScript para las herramientas de Next. Se permiten WebAssembly, estilos en línea, workers locales y blob para el visor y la preparación de imágenes. Las conexiones externas del navegador se limitan al origen configurado de Supabase y su WebSocket. Se bloquean marcos, objetos, referencias salientes, micrófono y geolocalización. La cámara se permite en el propio origen.
- **Archivos.** El bucket es privado y limita cada objeto a 15 MiB o al límite anterior si era menor. Recibe JPEG y PDF. El navegador convierte PNG, WebP y HEIC a JPEG. El servidor valida MAX_UPLOAD_MB, comprueba metadatos y descarga el contenido para cotejar ruta, MIME, tamaño, firma del formato y SHA-256 antes del alta o reemplazo. Repite la comprobación antes de enviar los bytes a Gemini. Esto añade una lectura de Storage por alta. La comprobación de formato no es un análisis antivirus.
- **Enlaces firmados.** [Miniaturas](<src/app/(app)/sheets/page.tsx>), [detalle](<src/app/(app)/sheets/[id]/page.tsx>) y [revisión](<src/app/(app)/sheets/[id]/review/actions.ts>) usan 300 segundos. Se verificaron las llamadas del SDK en el transporte local y el visor en Chrome. No hay llamadas a getPublicUrl ni enlaces a object/public en la aplicación. Quien reciba un enlace firmado puede abrirlo durante su vigencia. La caducidad no borra las copias descargadas. Pendiente comprobar el rechazo por el servicio real después de cinco minutos según el [contrato de Supabase](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl).
- **Límites.** La extracción admite 20 solicitudes por usuario en 60 segundos y devuelve HTTP 429 con Retry-After. Las cinco acciones de importación comparten 60 reservas por usuario en 60 segundos. Las dos RPC de escritura admiten además 30 lotes por usuario en 60 segundos, incluidos accesos directos. Los contadores se serializan con bloqueo de transacción. Si la consulta de cuota falla se rechaza la operación. Cada lote admite de 1 a 500 filas. Los archivos de Excel se leen en el navegador con un máximo de 5.000 filas. Una operación de escritura revertida no consume su reserva SQL de escritura. La reserva previa de la acción se mantiene.
- **Repositorio.** La revisión local con detect-secrets en modo sin verificación externa y búsqueda de patrones cubrió 43 commits alcanzables desde las referencias disponibles al iniciar la auditoría, 488 versiones de archivos, mensajes y árbol de trabajo. Los avisos correspondían a integridad de dependencias, referencias a variables de entorno, credenciales simuladas y el hash de una prueba. Los documentos detectados fueron dos PDF ficticios de eval/examples. No se identificaron credenciales utilizables ni documentos reales del cliente. Solo se había versionado un marcador vacío en eval/samples. Se retiró del índice sin borrar archivos locales y se comprobó con git ls-files y git check-ignore. El evaluador crea el directorio si falta. El alcance no incluye referencias remotas sin descargar ni archivos locales ignorados.
- **Dependencias.** npm audit con el archivo de bloqueo actual registró cero avisos en todas las severidades. El resultado corresponde al registro consultado y a la fecha de la revisión. SheetJS se instala desde su CDN. La ausencia de avisos no acredita la cobertura de todos los paquetes externos.

- **Resultados.** Pasaron 21 archivos SQL, once comprobaciones de instalación, 548 pruebas Vitest, ESLint, TypeScript, la compilación y siete recorridos de Playwright. En desarrollo Next informó de una conexión cancelada durante la navegación. La prueba de reportes terminó y se verificaron las descargas. Se repitieron las pruebas de cabeceras y panel con la compilación de producción local. Chrome mostró el PDF sin infracciones de CSP. Con 5.000 movimientos el panel tardó 585, 513 y 498 ms.
- **Cierre local.** No se identificaron hallazgos críticos abiertos en el alcance comprobado. Quedan la revisión humana del SQL crítico, la caducidad en Storage real, la configuración de correo y el ensayo en el dominio final. Los once controles se repiten en el entorno elegido. La validación local no certifica la configuración de una cuenta remota.

### Antes de abrir el acceso al cliente

[Lista de producción](PUESTA_EN_MARCHA.md#puerta-de-seguridad-para-producción). Activar confirmación de correo y SMTP antes del alta. Configurar el origen HTTPS y las dos rutas exactas del callback, crear y verificar la cuenta del cliente, completar la organización y cerrar los registros públicos en Supabase Auth. Comprobar que falla una nueva alta y que funcionan el ingreso y la recuperación del propietario.

## Fase 9.7 · PWA, conectividad, rendimiento e índices

### 9.7.1 · PWA instalable

- **Archivos creados o modificados:**
  - `public/manifest.json` — manifiesto con nombre "Inventario para Contratistas", `display: standalone`, `theme_color: #0f172a`, íconos 192/512/maskable/180.
  - `public/sw.js` — service worker mínimo que guarda solo `/offline.html`. Nunca guarda pantallas ni datos.
  - `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `icon-180.png` — íconos generados (origen SVG en `*.svg`).
  - `scripts/generate-icons.mjs` — generador de PNG a partir de diseño base.
  - `src/app/layout.tsx` — `<link rel="manifest">`, `<link rel="apple-touch-icon">`, meta tags PWA, `<PwaRegistration />`.
  - `src/components/ui/pwa-registration.tsx` — registro del service worker.
  - `public/offline.html` — página "sin conexión" autónoma, sin scripts, con enlace para reintentar.
- **Decisiones:** Service worker sin plugin de PWA (incompatible con Next.js 16/Turbopack). Las páginas van siempre a la red; si falla, se muestra `/offline.html`. No se guarda nada más para no mostrar saldos antiguos.
- **Qué debe probar el humano a mano:** Instalar desde el navegador del celular (prompt "Agregar a pantalla de inicio"); navegar sin red y verificar que aparece "Sin conexión".

### 9.7.2 · Avisos de conexión y reintento de subidas

- **Archivos creados o modificados:**
  - `src/lib/connection.ts` — hook `useOnlineStatus()` que escucha `online`/`offline`.
  - `src/components/ui/offline-banner.tsx` — banner discreto (ámbar, fijo arriba) que aparece solo sin red.
  - `src/components/ui/offline-banner.tsx` integrado en `src/components/ui/app-shell.tsx` (visible en todas las páginas).
  - `src/components/ui/icons.tsx` — se agregó `WifiOffIcon` y `RefreshCwIcon`.
  - `src/app/(app)/sheets/new/upload-form.tsx` — botón de subir deshabilitado sin red con mensaje claro; `useEffect` que reintenta subidas pendientes al recuperar la conexión; `OfflineBanner` en el formulario.
- **Decisiones:** El banner es global vía `AppShell`. Las subidas pendientes se reintentan automáticamente al evento `online` usando refs para evitar problemas de dependencias de React. Los Blobs preparados se mantienen en memoria (no persisten entre recargas de página).
- **Qué debe probar el humano a mano:** Activar modo avión y verificar el banner; intentar subir sin red y ver el mensaje claro; recuperar la conexión y verificar que las subidas se reintentan solas.

### 9.7.3 · Rendimiento (carga diferida y bundle)

- **Archivos creados o modificados:**
  - `src/app/(app)/materials/import/page.tsx` — `CatalogImport` cargado con `next/dynamic` (solo al entrar a importar catálogo).
  - `src/app/(app)/inventory/import/page.tsx` — `StockImport` cargado con `next/dynamic` (solo al entrar a importar ingresos).
  - `src/lib/pdf.ts` — ya usaba `import()` dinámico para `pdfjs-dist` (sin cambios).
  - `src/app/(app)/reports/report.tsx` — ya usaba `await import()` dinámico para `xlsx` al exportar (sin cambios).
- **Decisiones:** `xlsx` y `pdfjs-dist` solo se cargan cuando el usuario las necesita (importar catálogo/ingresos, exportar reportes, abrir PDF). No se instaló `@next/bundle-analyzer` porque es incompatible con Turbopack (Next.js 16). Las rutas principales ya no incluyen `xlsx` en el bundle inicial.
- **Qué debe probar el humano a mano:** Navegar a las rutas principales (`/`, `/dashboard`, `/sheets`, `/materials`, `/inventory`) y verificar que cargan rápido. Abrir importación de catálogo e ingresos y verificar que `xlsx` se carga solo entonces. Abrir un PDF y verificar que `pdfjs-dist` se carga solo entonces.

### 9.7.4 · Índices de base de datos

- **Archivos creados:**
  - `supabase/migrations/20261223000000_performance_indexes.sql` — índices para `inventory_movements(org_id, warehouse_id, material_id)`, `inventory_movements(org_id, created_at)`, `sheets(org_id, status, created_at)`, `sheets(org_id, technician_id)`, `sheet_lines(sheet_id, status)`, `material_rules(org_id, is_active)`, `extraction_limits(org_id)`.
- **Decisiones:** Índices `IF NOT EXISTS` para ser idempotentes. Cubren consultas de saldos (`stock_balances`), listado de hojas, reglas de materiales y límites de extracción. No se pudo ejecutar EXPLAIN contra Supabase real; validar en entorno de pruebas antes de producción.
- **Qué debe probar el humano a mano:** Aplicar la migración en Supabase de pruebas y ejecutar `scripts/verify-mvp.sql` (once controles deben dar true).

### 9.7.5 · Pruebas manuales pendientes (tarea 5)

Los dispositivos físicos (Android, iPhone, tableta, portátil) no estuvieron disponibles para esta sesión. Queda pendiente:

| Prueba | Dispositivo | Estado |
|--------|-------------|---------|
| Instalar PWA desde el navegador del celular | Android / iPhone | Pendiente |
| Navegación con mala señal (4G simulada / modo avión) | Android / iPhone / portátil | Pendiente |
| Banner de conexión y acciones deshabilitadas | Android / iPhone / portátil | Pendiente |
| Reintento de subidas al recuperar internet | Android / iPhone | Pendiente |
| Rutas principales < 3 s en 4G simulada | Portátil (DevTools) | Pendiente |
| Consola sin errores | Todos | Pendiente |

Registrar resultados en esta sección al completar cada prueba.

## Fase 9.8 · Documentación de producción, respaldos y entrega al cliente

### 9.8.1 · Checklist de producción (`docs/PRODUCCION.md`)

- **Archivos creados o modificados:**
  - `docs/PRODUCCION.md` — checklist completo: proyecto Supabase de producción separado, migraciones aplicadas, variables de entorno en Vercel (producción y vista previa), dominio personalizado y HTTPS, URLs de redirección de autenticación, registros públicos deshabilitados, planes de Vercel y Supabase, límites de cuota de Gemini y plan de contingencia, respaldos y restauración, exportación de datos a Excel, monitoreo y alertas, prueba de humo en producción.
  - `README.md` — se agregaron referencias a los nuevos documentos de docs/.
- **Decisiones:** Supabase de producción separado del desarrollo. Las variables secretas (GEMINI_API_KEY) solo en servidor. Nunca subir `.env.local`. Los respaldos de Supabase no incluyen Storage (archivos de hojas).

### 9.8.2 · Respaldos y exportación de datos

- **Archivos creados:**
  - `scripts/export-client-data.mjs` — exporta todas las tablas del cliente a archivos Excel individuales en `export/` (materiales, alias, técnicos, instalaciones, bodegas, movimientos, hojas, líneas de hojas, reglas).
  - `package.json` — script `npm run export:client-data`.
- **Decisiones:** El script usa la clave de servicio de Supabase (SERVICE_ROLE_KEY), que solo existe en el servidor de administración y nunca se sube al repositorio. Los respaldos automáticos de Supabase cubren la base de datos; los archivos de Storage requieren exportación periódica separada.

### 9.8.3 · Manual de usuario (`docs/MANUAL.md`)

- **Archivo creado:**
  - `docs/MANUAL.md` — manual en español sencillo con 15 secciones: primer ingreso, cargar catálogo, cargar ingreso, registrar técnicos e instalaciones, asignar material, fotografiar bien una hoja (consejos de luz, plano, sombras, hoja completa, letra legible), subir y revisar lectura de IA, significado de alertas, confirmar hoja, crear reglas dependientes, anular hoja, reportes y exportación a Excel, consejos de uso diario y preguntas frecuentes.

### 9.8.4 · Documento de entrega al cliente (`docs/ENTREGA.md`)

- **Archivo creado:**
  - `docs/ENTREGA.md` — alcance entregado, límites conocidos (IA puede equivocarse, revisión obligatoria, dependencia de servicios externos, uso de modelo externo con datos de la empresa), tratamiento de datos, datos del despliegue (tabla para completar), pasos de soporte y hoja de aceptación con firmas.

### 9.8.5 · Prueba de humo en producción (pendiente, requiere cuenta real)

| Prueba | Estado |
|--------|--------|
| Crear cuenta del propietario en producción | Pendiente |
| Importar catálogo e ingreso | Pendiente |
| Registrar técnico y asignar material | Pendiente |
| Subir una hoja y confirmar | Pendiente |
| Verificar saldos actualizados | Pendiente |
| Anular una hoja y verificar reversión | Pendiente |

Esta prueba debe ejecutarse con una cuenta real del cliente en el entorno de producción antes de abrir el acceso definitivo.

### 9.8.6 · Verificación de calidad

- `npm run typecheck` ✅
- `npm run lint` ✅ (0 errores, 0 advertencias)
- `npm run test` ✅ (554 pruebas)
- `npm run build` ✅
