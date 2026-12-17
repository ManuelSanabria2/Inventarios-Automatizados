# INSTRUCCIONES.md: Sistema de inventarios para contratistas (nombre en clave: inv-contratista)

Versión 1.0. Este documento es la fuente de verdad del proyecto. El agente lo lee completo al inicio de CADA sesión, antes de escribir código. Si un prompt de PROMPT_CHAIN.md contradice este documento, gana este documento y el agente debe avisarlo antes de continuar.

---

## 1. Contexto del producto

Un contratista recibe de una empresa una cantidad de material y lo distribuye a técnicos que hacen instalaciones. Cada técnico llena a mano una hoja (llamada isométrico) con los ítems que usó, la escanea o fotografía con el celular (PDF o imagen) y se la entrega al contratista. El contratista necesita:

1. Llevar el inventario del material que recibe (carga por Excel).
2. Asignar material a cada técnico (bodega interna por técnico) y a instalaciones concretas.
3. Subir las hojas manuscritas y que el sistema lea los ítems y cantidades con IA.
4. Que el sistema detecte errores de digitación o de lectura antes de descontar nada.
5. Que el sistema aplique reglas de materiales dependientes (ejemplo: si la hoja trae una T de P a P, debe traer también una manguera de cierto calibre y otros ítems asociados).
6. Ver en cualquier momento qué material tiene cada técnico, qué se consumió por instalación y qué queda en la bodega principal.
7. Usarlo desde celular, tableta o portátil, desde la nube.

Usuario principal: el contratista (rol `owner`). Los técnicos NO inician sesión en el MVP; son entidades registradas por el contratista.

Principio de diseño central: la IA propone, el humano confirma. Ninguna lectura de IA modifica el inventario sin una revisión y confirmación explícita del contratista.

## 2. Definición del MVP

Dentro del MVP:

- Autenticación del contratista, una organización por cuenta.
- Catálogo de materiales y alias, con carga masiva por Excel.
- Carga de ingresos de inventario por Excel.
- Técnicos, instalaciones y bodegas (principal y por técnico).
- Asignación, devolución y ajuste de material.
- Subida de hojas (cámara o archivo), extracción con IA, revisión, confirmación y anulación.
- Reglas de materiales dependientes configurables por el contratista.
- Detección de errores (ver sección 8).
- Reportes básicos y exportación a Excel.
- Despliegue en Vercel + Supabase, mobile-first.

Fuera del MVP (no construir, no preparar más allá de lo que se pida):

- Login de técnicos, invitaciones de usuarios adicionales, múltiples organizaciones en la interfaz.
- Modo offline completo, notificaciones push, app nativa.
- Costos, precios, facturación, integración con ERP u otros sistemas.
- Lectura de códigos de barras, varios archivos por hoja.
- Entrenamiento o ajuste fino de modelos.

## 3. Reglas de proceso para el agente

1. Lee INSTRUCCIONES.md y PROGRESO.md completos al iniciar. PROGRESO.md es la bitácora; si no existe, créala.
2. Trabaja SOLO en el alcance del prompt actual. No adelantes fases ni agregues funciones no pedidas.
3. Si algo no está definido, elige la opción más simple coherente con este documento y anótala en PROGRESO.md. Pregunta solo si afecta seguridad o integridad de datos.
4. Antes de dar algo por terminado: lint, typecheck y pruebas deben pasar. No uses `any`, `@ts-ignore` ni desactives reglas para hacer pasar el chequeo, salvo con comentario justificado y registro en PROGRESO.md.
5. Nunca inventes APIs, nombres de funciones de SDK ni opciones de configuración. Para Next.js, Supabase, el SDK de Gemini, SheetJS y Vercel, consulta la documentación vigente antes de usar una API que no conozcas con certeza.
6. Nunca escribas secretos en el código ni en el repositorio. Todo secreto va por variables de entorno.
7. Cambios de base de datos SOLO mediante migraciones en `supabase/migrations`, nunca editando la base a mano. Las migraciones ya aplicadas no se editan: se agrega una nueva.
8. Commits pequeños y descriptivos al final de cada prompt (formato: `fase-X.Y: descripción corta`).
9. Al terminar cada prompt entrega: archivos creados o modificados, decisiones tomadas, deuda pendiente y qué debe probar el humano a mano.

## 4. Stack y restricciones de despliegue

- Next.js (App Router) con TypeScript estricto. Usar las versiones estables vigentes.
- Tailwind CSS. Componentes con shadcn/ui permitidos.
- Supabase: Postgres, Auth, Storage, RLS. Migraciones con Supabase CLI.
- Validación con Zod en todos los bordes (formularios, rutas, respuestas de IA, filas de Excel).
- IA: SDK oficial de Gemini para TypeScript (`@google/genai`), desde rutas del servidor de Next.js. Modelo configurable por variable de entorno `GEMINI_MODEL` (valor inicial: `gemini-2.5-flash`; verificar disponibilidad vigente). NO hay backend Python separado.
- Excel: SheetJS (`xlsx`) para leer y escribir.
- Pruebas: Vitest para lógica pura y utilidades; Playwright para flujos de extremo a extremo (viewport móvil).
- Despliegue: Vercel (frontend y rutas del servidor) + Supabase en la nube.

Restricciones de Vercel que el diseño debe respetar:

- Las peticiones a funciones tienen un límite de cuerpo de aproximadamente 4,5 MB. Por eso los archivos de hojas NUNCA pasan por una ruta del servidor: se suben directo desde el navegador a Supabase Storage y el servidor solo recibe el identificador de la hoja.
- Las funciones tienen duración máxima. Toda ruta que llame a Gemini declara `export const maxDuration` y maneja el caso de timeout. Verificar los límites del plan vigente.
- Los procesos largos no deben bloquear la interfaz: la hoja queda en estado `processing` y la UI consulta el estado.

## 5. Estructura de carpetas

```
inv-contratista/
  INSTRUCCIONES.md
  PROMPT_CHAIN.md
  PROGRESO.md
  README.md
  supabase/
    migrations/
    tests/            (scripts SQL de verificación)
    seed.sql
  src/
    app/              (rutas: (auth), (app)/dashboard, materials, technicians, installations,
                       warehouses, sheets, rules, reports, settings, api/)
    components/
      ui/             (base reutilizable)
      domain/         (componentes de negocio)
    lib/
      supabase/       (client.ts, server.ts, middleware.ts)
      env.ts          (validación de variables de entorno con Zod)
      domain/         (lógica pura, sin dependencias de React ni de Supabase)
        normalize.ts
        matching.ts
        rules-engine.ts
        validations.ts
        excel/
      ai/             (cliente Gemini, prompts, schemas de respuesta)
      types/          (tipos generados de la base)
  eval/
    samples/          (hojas reales, NO se suben a git)
    ground_truth/
    reports/
  scripts/
  e2e/
```

Regla: la lógica de negocio (normalización, matching, reglas, validaciones, parseo de Excel) vive en `src/lib/domain` como funciones puras, sin acceso a red ni a base de datos, para poder probarla de forma aislada.

## 6. Convenciones de código

- Identificadores de código, tablas y columnas en inglés. Todo texto visible al usuario en español de Colombia.
- Fechas almacenadas como `timestamptz` en UTC y mostradas en `America/Bogota`.
- Cantidades como `numeric(14,3)`. Nunca usar `float` para cantidades. En TypeScript, manejar cantidades como `number` pero redondear a 3 decimales en bordes y comparar con tolerancia (epsilon 0.0005).
- Identificadores `uuid` con `gen_random_uuid()`.
- Server Actions o rutas del servidor para mutaciones; cada una valida con Zod, autentica al usuario y confía en RLS. Las funciones devuelven un resultado tipado `{ ok: true, data } | { ok: false, error: { code, message } }`, no lanzan excepciones para errores esperados.
- Códigos de error en MAYÚSCULAS_CON_GUION_BAJO, con mensaje en español para el usuario.
- Componentes pequeños, sin lógica de negocio dentro de los componentes visuales.
- Sin comentarios que expliquen lo obvio; comentarios solo para decisiones no evidentes.

## 7. Modelo de datos

Todas las tablas de negocio llevan `org_id` y RLS activada. `created_at` y `updated_at` (cuando aplique) con trigger.

### 7.1 Tablas

**organizations**: id, name, created_at.

**profiles**: id (= auth.users.id), org_id, full_name, role (`owner`), created_at.

**org_settings**: org_id (pk), match_auto_threshold (0.85), match_review_threshold (0.50), low_confidence_threshold (0.70), outlier_factor (2.0), outlier_min_samples (5).

**materials**: id, org_id, code, name, normalized_name (mantenido por trigger), unit, category (null), min_stock (null), max_reasonable_qty (null), is_active (true), created_at, updated_at. Único (org_id, code). Índice trigram sobre normalized_name.

**material_aliases**: id, org_id, material_id, alias, normalized_alias, source (`manual` | `learned` | `import`), created_at. Único (org_id, normalized_alias). Índice trigram.

**technicians**: id, org_id, full_name, phone (null), is_active, created_at.

**installations**: id, org_id, code, name, address (null), status (`open` | `closed`), created_at. Único (org_id, code).

**warehouses**: id, org_id, kind (`main` | `technician`), technician_id (null, único), name. Una sola bodega `main` por organización (índice único parcial). Al crear un técnico se crea su bodega automáticamente.

**inventory_movements** (libro de movimientos, inmutable): id, org_id, warehouse_id, material_id, quantity (con signo, distinto de cero), movement_type, transfer_group_id (null), installation_id (null), sheet_id (null), reference (null), reason (null), created_by, created_at.

**sheets**: id, org_id, technician_id, installation_id (null), storage_path, original_filename, mime_type, file_size, file_hash, status, extraction_model (null), extraction_started_at, extraction_finished_at, extraction_error (null), header_extracted (jsonb, null), quality_notes (jsonb, null), validation_snapshot (jsonb, null), sheet_date (null), notes (null), created_by, created_at, confirmed_by, confirmed_at, voided_by, voided_at, void_reason.

**sheet_lines**: id, sheet_id, org_id, line_no, page, raw_text, raw_quantity_text, raw_unit (null), model_confidence (null), legibility (null), quantity (null), unit (null), material_id (null), match_score (null), match_method (null), candidates (jsonb), status (`ok` | `needs_review` | `unmatched` | `removed`), flags (text[]), user_edited (bool), created_at, updated_at.

**material_rules**: id, org_id, name, trigger_material_id (null), trigger_category (null), required_material_id, mode (`min_fixed` | `per_trigger_unit`), value, severity (`warning` | `error`), message (null), is_active. Restricción: exactamente uno de trigger_material_id o trigger_category.

### 7.2 Estados de una hoja

`uploaded` -> `processing` -> `ready_for_review` -> `confirmed` -> (`voided`).
Desde `processing` puede ir a `failed` (reintentable, vuelve a `processing`). Desde `uploaded`, `failed` o `ready_for_review` puede pasar a `discarded`. Una hoja `confirmed` no se edita; solo se anula.

### 7.3 Vista de saldos

`stock_balances` (security_invoker): org_id, warehouse_id, material_id, balance = suma de quantity. El saldo NUNCA se guarda ni se edita: siempre se calcula desde el libro.

## 8. Reglas de negocio

### 8.1 Libro de movimientos

Convención de signos y tipos:

| movement_type        | Bodega     | Signo |
| -------------------- | ---------- | ----- |
| stock_in             | principal  | +     |
| transfer_out         | principal  | -     |
| transfer_in          | técnico    | +     |
| return_out           | técnico    | -     |
| return_in            | principal  | +     |
| consumption          | técnico    | -     |
| consumption_reversal | técnico    | +     |
| adjustment           | cualquiera | + o - |

Reglas:

1. Las filas son inmutables: un trigger rechaza UPDATE y DELETE. Los errores se corrigen con movimientos nuevos (ajuste o reversión).
2. Una transferencia o devolución genera dos filas con el mismo `transfer_group_id` que suman cero.
3. Los clientes NO insertan en `inventory_movements`. Toda escritura pasa por funciones SQL `SECURITY DEFINER` con `search_path` fijo, que filtran siempre por `current_org_id()` y nunca confían en un `org_id` recibido por parámetro.
4. Asignaciones, devoluciones y ajustes se rechazan si dejarían saldo negativo (error `INSUFFICIENT_STOCK`).
5. El consumo (confirmación de hoja) PUEDE dejar saldo negativo en la bodega del técnico solo si el usuario lo reconoce explícitamente; queda marcado en la alerta `EXCEEDS_TECHNICIAN_STOCK` dentro del snapshot de validación.
6. Las operaciones que tocan varias filas ocurren en una sola transacción, con bloqueo (`pg_advisory_xact_lock` por org y material) para evitar condiciones de carrera.
7. Confirmar una hoja es idempotente: confirmar dos veces la misma hoja no duplica movimientos (la segunda llamada devuelve `SHEET_ALREADY_CONFIRMED`).
8. Anular una hoja confirmada crea movimientos `consumption_reversal` por cada consumo original y marca la hoja `voided`.

### 8.2 Resolución de ítems (matching)

Orden de intentos para cada línea leída:

1. Código exacto: si el texto contiene un token que coincide con `materials.code`.
2. Alias o nombre normalizado exacto.
3. Similitud por trigramas (`pg_trgm`) contra nombre y alias, devolviendo los 3 mejores candidatos con puntaje.

Umbrales (por organización en `org_settings`): puntaje >= 0.85 se asigna automáticamente con estado `ok`; entre 0.50 y 0.85 estado `needs_review` con candidatos; menor a 0.50 estado `unmatched`.

Tokens críticos: se extraen del texto las medidas (fracciones como `1/2`, números con unidad como `50m`, `20mm`, `3/4"`) y se normalizan. Si el conjunto de medidas del texto leído y del material candidato difiere, el puntaje se limita a 0.60 como máximo y se agrega la marca `DIMENSION_MISMATCH`. Esto evita confundir calibres distintos de un mismo ítem.

Una asignación automática nunca salta la pantalla de revisión: solo reduce el trabajo del usuario.

Aprendizaje: cuando el usuario corrige o elige manualmente un material para un texto leído y confirma la hoja, el texto normalizado se guarda como alias (`source = learned`) del material elegido, si no existe ya.

### 8.3 Códigos de validación

Cada validación produce una marca (`flag`) con código, severidad y mensaje en español.

| Código                   | Severidad      | Cuándo                                                                                                                                                           |
| ------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UNMATCHED_ITEM           | error          | Línea sin material asignado                                                                                                                                      |
| LOW_MATCH_SCORE          | warning        | Asignación con puntaje entre umbrales                                                                                                                            |
| DIMENSION_MISMATCH       | warning        | Medidas del texto distintas a las del material                                                                                                                   |
| LOW_MODEL_CONFIDENCE     | warning        | Confianza del modelo menor al umbral o legibilidad parcial o ilegible                                                                                            |
| QUANTITY_INVALID         | error          | Cantidad nula, no numérica, cero o negativa                                                                                                                      |
| QUANTITY_NOT_INTEGER     | warning        | Cantidad decimal en un material cuya unidad es de conteo (und, par, caja, rollo)                                                                                 |
| QUANTITY_OUTLIER         | warning        | Mayor a `max_reasonable_qty` del material, o mayor a `outlier_factor` veces el percentil 90 histórico (solo con al menos `outlier_min_samples` consumos previos) |
| UNIT_MISMATCH            | warning        | Unidad escrita distinta a la unidad del material                                                                                                                 |
| DUPLICATE_LINE           | warning        | El mismo material aparece más de una vez en la hoja                                                                                                              |
| DUPLICATE_SHEET          | warning        | Mismo `file_hash`, o mismo técnico + instalación + fecha con contenido casi idéntico                                                                             |
| EXCEEDS_TECHNICIAN_STOCK | error          | La cantidad supera el saldo del técnico (considerando el total del material en la hoja)                                                                          |
| RULE_MISSING_DEPENDENCY  | según la regla | Se incumple una regla de materiales                                                                                                                              |
| HEADER_MISMATCH          | warning        | Técnico o instalación leídos en el encabezado no coinciden con los elegidos al subir                                                                             |

Las alertas de severidad `error` exigen que el usuario las reconozca con un control explícito antes de confirmar. Ninguna alerta bloquea de forma absoluta: el contratista decide.

### 8.4 Reglas de materiales dependientes

Para cada regla activa, sobre las líneas no eliminadas y resueltas de la hoja:

1. `trigger_total` = suma de cantidades de las líneas cuyo material es `trigger_material_id`, o cuya categoría es `trigger_category`.
2. Si `trigger_total` > 0: `required` = `value` si el modo es `min_fixed`; `trigger_total * value` si el modo es `per_trigger_unit`.
3. `present` = suma de cantidades del material `required_material_id` en la hoja.
4. Si `present` < `required` (con tolerancia): se genera `RULE_MISSING_DEPENDENCY` indicando el material faltante y la cantidad que falta (`required - present`).

El motor es una función pura. La interfaz permite agregar la línea faltante con un clic, prellenada.

## 9. Pipeline de extracción

1. El navegador comprime la imagen (lado mayor máx. 2000 px, JPEG calidad 0.8; los PDF no se comprimen), calcula SHA-256 y sube directo a Storage en `{org_id}/{sheet_id}/original.{ext}`.
2. Se crea el registro `sheets` con estado `uploaded`.
3. El cliente llama `POST /api/sheets/{id}/process`. La ruta toma la hoja pasándola de `uploaded` o `failed` a `processing` con un UPDATE condicional (evita doble proceso), descarga el archivo, llama a Gemini y valida la respuesta con Zod.
4. Si el JSON es inválido, un único reintento pidiendo reparar el formato. Si vuelve a fallar: estado `failed` con mensaje claro.
5. Se guardan encabezado y líneas crudas, se ejecuta el matching y las validaciones, y la hoja pasa a `ready_for_review`.
6. Una hoja en `processing` por más de 5 minutos se muestra como atascada y se ofrece reintentar.

Contrato de la respuesta del modelo (salida estructurada con `responseSchema`, temperatura 0):

```
{
  header: {
    technician_name: string | null,
    installation_reference: string | null,
    date_text: string | null,
    notes: string | null
  },
  lines: [{
    page: number,
    row: number,
    description: string,
    quantity_text: string,
    quantity: number | null,
    unit: string | null,
    confidence: number,          // 0 a 1
    legibility: "clear" | "partial" | "illegible"
  }],
  sheet_quality: {
    blurry: boolean,
    cropped: boolean,
    rotated: boolean,
    comments: string | null
  }
}
```

Reglas del prompt de extracción: transcribir literalmente lo escrito; NO corregir ortografía ni nombres; NO inferir ni inventar ítems que no estén escritos; si algo es ilegible, transcribir lo que se pueda, marcar `legibility` y bajar `confidence`; cantidades con coma decimal se convierten a número con punto en `quantity` pero se conserva el texto original en `quantity_text`; si hay tachones o enmendaduras, reportar la lectura más probable y bajar la confianza; ignorar membretes, firmas y sellos que no sean ítems.

## 10. Seguridad

- RLS activa en TODAS las tablas y en Storage. Política base: `org_id = current_org_id()`.
- `current_org_id()` es una función `SECURITY DEFINER` estable que lee `profiles` por `auth.uid()`.
- Bucket de Storage privado; las rutas deben comenzar con el `org_id` del usuario; las políticas lo verifican. El visor de la hoja usa URLs firmadas de corta duración.
- La clave `service_role` NO se usa en el MVP. Si alguna vez hiciera falta, vive solo en un módulo del servidor marcado como `server-only` y se documenta en PROGRESO.md.
- `GEMINI_API_KEY` solo se lee en el servidor. Nunca con prefijo `NEXT_PUBLIC_`.
- Validar tipo MIME y tamaño de archivo en cliente y en servidor (tipos permitidos: jpeg, png, webp, heic, pdf; tamaño máximo configurable, 15 MB por defecto).
- Limitar la frecuencia de llamadas a `/api/sheets/{id}/process` por usuario.
- Al entregar al cliente: deshabilitar registros públicos en Supabase una vez creada la cuenta del contratista.
- Los datos de las hojas son información de una empresa real: no subir hojas reales a git (`eval/samples` en `.gitignore`).

## 11. Reglas de interfaz (mobile-first)

1. Se diseña primero para 360 px de ancho; luego se adapta a tableta y escritorio.
2. Navegación: barra inferior en móvil, barra lateral en escritorio.
3. Tablas anchas se muestran como tarjetas en pantallas pequeñas.
4. Objetivos táctiles de al menos 44 px. Botones principales al alcance del pulgar.
5. Formularios con tipos de input correctos (`inputmode="decimal"` para cantidades, `type="search"`, etc.).
6. Todo listado tiene estado de carga (skeleton), estado vacío con acción sugerida y estado de error con reintento.
7. Todo texto de la interfaz en español de Colombia, claro y sin jerga técnica.
8. Colores de severidad: error rojo, warning ámbar, ok verde; nunca solo color: también ícono y texto.
9. Soporte de modo claro y oscuro respetando la preferencia del sistema.
10. Subidas con barra de progreso y reintento ante cortes de conexión; el trabajo de revisión se guarda como borrador automáticamente.

## 12. Pruebas

- Obligatorias (Vitest) para `src/lib/domain`: normalización, matching y tokens críticos, motor de reglas, cada código de validación, parseo y validación de Excel, paridad de normalización con SQL.
- Obligatorias para la base de datos (scripts en `supabase/tests`): inmutabilidad del libro, signos y suma cero de transferencias, rechazo de saldo negativo, idempotencia de `confirm_sheet`, reversión al anular, aislamiento entre organizaciones.
- Obligatorias (Playwright, viewport móvil): flujo login, importar catálogo, asignar material, subir hoja (con extracción simulada), revisar, confirmar y ver el saldo actualizado.
- Las pruebas de IA usan respuestas simuladas (mocks). La calidad real de la extracción se mide con el banco de evaluación (`eval/`), no con pruebas unitarias.

## 13. Variables de entorno

| Variable                      | Alcance            | Uso                                                                         |
| ----------------------------- | ------------------ | --------------------------------------------------------------------------- |
| NEXT_PUBLIC_SUPABASE_URL      | cliente y servidor | URL del proyecto                                                            |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | cliente y servidor | Clave pública (verificar el nombre vigente en la documentación de Supabase) |
| GEMINI_API_KEY                | solo servidor      | Clave de Gemini                                                             |
| GEMINI_MODEL                  | solo servidor      | Modelo, por defecto `gemini-2.5-flash`                                      |
| MAX_UPLOAD_MB                 | servidor y cliente | Tamaño máximo de archivo (15)                                               |

`src/lib/env.ts` valida todas con Zod al arrancar y falla con un mensaje claro si falta alguna. Mantener `.env.example` actualizado sin valores reales.

## 14. Zonas críticas (revisión humana obligatoria)

El código generado por agentes en estas zonas DEBE ser revisado línea por línea por el humano, porque un error silencioso daña los datos del cliente:

1. Funciones SQL del libro de movimientos (`assign_material`, `return_material`, `adjust_stock`, `confirm_sheet`, `void_sheet`).
2. Políticas RLS y políticas de Storage.
3. Motor de validaciones y motor de reglas.
4. Confirmación de hojas y anulación.

Para cada una el agente debe entregar pruebas que demuestren las invariantes y explicar en PROGRESO.md qué garantiza cada una.

## 15. Glosario

- Isométrico u hoja: documento manuscrito del técnico con los materiales usados.
- Contratista: usuario principal; recibe material de la empresa y lo distribuye.
- Bodega principal: material en poder del contratista sin asignar.
- Bodega de técnico: material asignado a un técnico.
- Libro de movimientos: registro inmutable de todo cambio de inventario.
- Regla de material: dependencia entre ítems (si hay X debe haber Y).
- Alias: otra forma de escribir el nombre de un material, usada para reconocerlo.
