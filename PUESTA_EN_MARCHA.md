# Preparar el MVP al terminar las nueve fases

**Estado al cierre de 9.2 · Pendiente de puesta en marcha.** El proyecto funciona en pruebas locales con servicios simulados. Aún no se ha comprobado la lectura de hojas reales ni el despliegue en las cuentas del cliente. Actualizar esta lista al terminar cada fase y repetirla antes de entregar.

**No hace falta una segunda base de datos en Vercel.** Supabase proporciona PostgreSQL, autenticación y almacenamiento privado. Vercel ejecuta Next.js y las rutas del servidor. La ruta de lectura envía el documento a Gemini. GitHub conserva el código. La lectura por sí sola nunca descuenta inventario.

## 1. Lo que tienes que conseguir o decidir

| Pendiente            | Qué debes tener al final                                                                                                                            | Dónde se configura                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Cuenta de Supabase   | Acceso del propietario, proyecto, región, referencia del proyecto, URL, clave publicable y contraseña de PostgreSQL guardada de forma segura        | [Supabase](https://supabase.com/dashboard). La contraseña es para administración, no va en Next.js                                          |
| Cuenta de Google     | Proyecto autorizado para procesar las hojas, clave restringida a la API de Gemini, cuota y presupuesto acordados                                    | [Claves de Gemini](https://aistudio.google.com/apikey). Guardar la clave solo en servidor                                                   |
| Vercel y GitHub      | Permiso para importar el repositorio, plan apto para el uso del contratista y dominio HTTPS definitivo. Puede usarse el subdominio de Vercel        | [Vercel](https://vercel.com/new) y repositorio Inventarios-Automatizados                                                                    |
| Correo de acceso     | Correo del propietario, remitente verificado, proveedor de envío y sus datos SMTP o mecanismo equivalente                                           | Supabase Auth. El [correo predeterminado](https://supabase.com/docs/guides/auth/auth-smtp) está limitado a miembros del equipo del proyecto |
| Privacidad y soporte | Autorización para almacenar y enviar documentos a Gemini, plazos de conservación, quién atiende incidentes y cuánto tiempo o datos se tolera perder | Acuerdo con el cliente. Revisar condiciones del proveedor y permisos de las carpetas                                                        |
| Evidencia de calidad | Al menos 20 hojas variadas, su transcripción manual y aprobación de los criterios de calidad                                                        | [Guía de evaluación](eval/README.md). Hay dos ejemplos ficticios disponibles                                                                |
| Operación inicial    | Nombre de empresa y propietario, catálogo, técnicos, instalaciones, existencias físicas por bodega y fecha de corte                                 | Plantillas descargables en la aplicación y recuento del contratista                                                                         |
| Reglas y alertas     | Ejemplos reales de componentes que van juntos, cantidades, unidades, excepciones y gravedad del aviso                                               | Validar con el contratista al desarrollar las reglas y la revisión                                                                          |

Guarda contraseñas, tokens y claves en un gestor de secretos. Este documento y GitHub son públicos. No incluyas aquí valores privados, fotos, datos de técnicos ni exportaciones. El proyecto está dentro de OneDrive. Comprueba quién puede ver las carpetas sincronizadas o usa una copia fuera de la sincronización. `.gitignore` y `.vercelignore` no controlan OneDrive.

## 2. Lo que queda por desarrollar

La revisión se basa en [la especificación](INSTRUCCIONES.md), [la bitácora](PROGRESO.md) y el código actual. El repositorio no contiene el plan detallado `PROMPT_CHAIN.md`. La distribución de pendientes entre las fases 6 a 9 es orientativa.

| Tramo           | Disponible hoy                                                                                                     | Antes de entregar                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 1 · Datos       | 23 migraciones, 15 tablas públicas y una privada, RLS, libro de movimientos, funciones de confirmación y anulación | Aplicar también las migraciones futuras. Revisión humana de SQL crítico, permisos y políticas en Supabase real |
| 2 · Acceso      | Registro, recuperación, organización, ajustes y sesión                                                             | Verificar correos reales, enlaces y cierre del registro público                                                |
| 3 · Catálogo    | Materiales, alias e importación de catálogo e ingresos por lotes                                                   | Probar con los formatos de la empresa y conciliar duplicados, cantidades y referencias                         |
| 4 · Inventario  | Técnicos, obras, transferencias, ajustes, saldos e historial                                                       | Conciliar conteo inicial y repetir pruebas de concurrencia y rendimiento en el entorno remoto                  |
| 5 · Hojas       | Cámara, almacenamiento, extracción, reintentos e informe de evaluación                                             | Pruebas en teléfono, lectura real y decisión de viabilidad basada en resultados                                |
| 6 · Detección   | Resolución de materiales, reglas configurables, 13 alertas y consulta de revisión por hoja                         | Validar umbrales con el contratista y completar la métrica de catálogo                                         |
| 7 · Revisión    | Estados en vivo, recuperación de fallos, revisión, confirmación, saldo y anulación con motivo                      | Probar en teléfono con Supabase real y revisar los permisos del libro, la confirmación y la anulación          |
| 8 · Seguimiento | Inicio, cinco reportes, filtros, inventario al cierre de un día y exportación completa a Excel                     | Medir en red móvil y contrastar saldos, fechas y archivos de Excel con el contratista                          |
| 9 · Entrega     | Auditoría local, pruebas de regresión, cobertura, accesibilidad y GitHub Actions                                            | Repetir el recorrido móvil en Supabase real, validar permisos, desplegar y obtener aceptación del cliente      |

**Recorrido móvil local.** Ejecutar `npm run test:e2e` con Chrome instalado y los puertos 3348 y 54590 libres. Playwright inicia Next.js, prepara una base temporal con las migraciones y usa datos ficticios. Comprueba inicio de sesión, dos importaciones Excel, asignación, subida, lectura simulada, revisión, confirmación, saldos y recuperación tras fallos. El simulador de Auth y Storage solo escucha en el equipo local. La prueba establece `INVENTORY_TEST_EXTRACTION=playwright` en su propio servidor. Dejar esta variable sin definir en desarrollo normal y en Vercel. No se necesita una clave real para la prueba.

**Panel de inicio.** Aplicar las migraciones [20](supabase/migrations/20261219002000_dashboard.sql) y [21](supabase/migrations/20261219002100_dashboard_performance.sql) después de la 19. Abrir cada tarjeta y comprobar que los conteos coinciden con las listas. Comparar los últimos diez movimientos con el historial. Repetir la medición de carga en el teléfono del contratista conectado a la red habitual. La meta es menos de dos segundos con 5.000 movimientos. Los datos de prueba de Playwright son exclusivos de la base temporal.

**Reportes y Excel.** Aplicar la [migración 22](supabase/migrations/20261219002200_reports.sql) después de la 21. Abrir Más → Reportes con una cuenta de prueba. Confirmar con el contratista que concilia consumos por fecha de registro en Bogotá y que la fecha de corte de inventario significa cierre del día. Comparar una instalación con el historial antes y después de anular una hoja de prueba. Abrir el Excel en el dispositivo de la empresa y comprobar que una suma de cantidades de la misma unidad funciona y que la pestaña Resumen incluye el periodo y los filtros aplicados.

**Ensayo con el cliente.** Aplicar la [migración 19](supabase/migrations/20261219001900_sheet_activity.sql) después de las anteriores. En un teléfono con una hoja de prueba autorizada, comprobar que el aviso abre la hoja correcta y que el contador se actualiza aunque esté seleccionada otra pestaña. Cortar la red al reemplazar un archivo. La hoja anterior debe mantenerse hasta que se registre el nuevo archivo. Revisar los once resultados de [verify-mvp.sql](scripts/verify-mvp.sql).

**Despliegue de la fase 7.2.** Aplicar las migraciones en orden hasta la [18](supabase/migrations/20261219001800_confirm_reviewed_sheet.sql) junto con la nueva versión de la aplicación y recargar las revisiones abiertas. La migración retira `confirm_sheet_review` y cambia el contrato de `confirm_sheet`. Mantener `inventory_private` fuera de los esquemas expuestos por la API. Revisar los once resultados de [verify-mvp.sql](scripts/verify-mvp.sql) y probar el [escenario de cuatro líneas](PROGRESO.md#escenario-de-cuatro-líneas) en una organización de pruebas.

## 3. Configurar el proyecto en orden

### A. Preparar el entorno

Usa Node 24 y npm. Desde la raíz del proyecto en PowerShell, conserva el archivo de configuración si ya existe.

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run mvp:check
```

La comprobación es local y no muestra valores ni consume cuota. Devuelve código 1 si hay pendientes. Al crear esta guía faltaban cinco elementos. Eran las dos variables de Supabase, la clave de Gemini, el origen HTTPS de producción y el conjunto real de evaluación. El chequeo verifica formato y presencia. No comprueba credenciales, pagos, autorizaciones, acceso remoto ni calidad.

| Variable                        | Valor a preparar                                                                                                                             | Visibilidad                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL HTTPS del proyecto sin rutas adicionales                                                                                                 | Navegador y servidor              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | [Clave publicable](https://supabase.com/docs/guides/getting-started/api-keys) del mismo proyecto, normalmente comienza por `sb_publishable_` | Navegador y servidor              |
| `GEMINI_API_KEY`                | Clave de Gemini sin prefijo público                                                                                                          | Solo servidor                     |
| `GEMINI_MODEL`                  | Modelo habilitado. Valor inicial `gemini-3.5-flash-lite`                                                                                     | Solo servidor                     |
| `MAX_UPLOAD_MB`                 | De 1 a 15 MiB. Alinear con Storage y probar el tamaño máximo en Gemini                                                                       | Navegador y servidor              |
| `SITE_URL`                      | En local `http://127.0.0.1:3000`. En producción el origen HTTPS de la aplicación                                                             | Servidor, para enlaces por correo |

Nunca pongas una clave secreta, de administración ni la contraseña de PostgreSQL en variables públicas. No hace falta una clave privilegiada de Supabase. Usa proyectos separados para pruebas y producción. Copia los nombres de variables a [Vercel por entorno](https://vercel.com/docs/environment-variables) y vuelve a desplegar tras cambiarlas. El archivo local no configura Vercel.

### B. Instalar Supabase

1. Crea el proyecto y confirma la referencia de **pruebas**. Si ya tiene datos, prepara una copia de seguridad antes de aplicar cambios. Elige la región y el plan según los requisitos del cliente.
2. Con la CLI incluida en el proyecto, enlaza el destino y revisa la simulación. Sustituye el texto de ejemplo por la referencia correcta.

```powershell
npx supabase login
npx supabase link TU_REFERENCIA_DE_PROYECTO
npx supabase migration list --remote
npx supabase db push --remote --dry-run
```

3. Verifica el destino antes de aplicar las [migraciones](https://supabase.com/docs/guides/deployment/database-migrations). La CLI instalada apunta al entorno local si omites `--remote`.

```powershell
npx supabase db push --remote
npx supabase migration list --remote
```

4. Ejecuta [scripts/verify-mvp.sql](scripts/verify-mvp.sql) en el editor SQL. Sus once controles de solo lectura deben dar `true`. Comprueba además que el bucket `sheet-files` es privado, que admite el tamaño elegido y que un usuario de otra organización no puede abrir el archivo. Estas consultas no sustituyen las pruebas de aislamiento.
5. Reserva `supabase/seed.sql`, las pruebas de `supabase/tests/` y `scripts/inventory-500.sql` para bases desechables de desarrollo. Nunca uses reset, datos de demostración ni `--include-seed` sobre la base del contratista.

### C. Validar la lectura antes de confiar en ella

- [ ] Ejecutar `npm run eval -- --demo` sin clave y revisar el informe simulado.
- [ ] Configurar la clave y usar `npm run eval -- --live-examples` para probar Gemini con los dos PDF ficticios.
- [ ] Con permiso del cliente, colocar muestras y referencias en las carpetas indicadas en [eval/README.md](eval/README.md). Ejecutar `npm run eval -- --real`. El informe privado queda en `eval/reports/`.
- [ ] Confirmar o ajustar la propuesta de **recall y exactitud de cantidad de al menos 90 % cada uno en hojas legibles**. Revisar errores de unidades y medidas. Si falla, comparar prompt, modelo, calidad de foto y mayor revisión humana. No extrapolar porcentajes simulados.

### D. Publicar primero en pruebas

- [ ] Ejecutar `npm run check` y `npm run build`. Revisar que la rama elegida en GitHub incluya las nueve fases y que la base tenga las migraciones de esa versión.
- [ ] Importar la raíz del repositorio en Vercel con Next.js, configurar las variables y verificar que la función de extracción admite 120 segundos con [Fluid Compute](https://vercel.com/docs/functions/configuring-functions/duration). Las cargas van directamente a Storage.
- [ ] Configurar en Supabase Auth el origen de la aplicación como Site URL y las [redirecciones permitidas](https://supabase.com/docs/guides/auth/redirect-urls) del propio dominio para `/auth/callback` y `/auth/callback?recuperar=1`. Probar confirmación de correo y recuperación en el navegador que inició el flujo.
- [ ] Abrir `/api/health`. Debe devolver `ok: true` para [Supabase Auth](https://supabase.com/kb/troubleshooting/how-do-i-check-gotrueapi-version-of-a-supabase-project-lQAnOR). Verificar por separado base, permisos, archivos y Gemini.
- [ ] Repetir la configuración en producción con sus propias credenciales. Crear la única cuenta del propietario, completar su organización y deshabilitar los registros públicos en Supabase Auth. Comprobar que puede iniciar sesión y recuperar su contraseña. Los técnicos no necesitan cuenta.

### Puerta de seguridad para producción

1. Aplicar en orden las migraciones hasta [la 23](supabase/migrations/20261219002300_security.sql). Mantener `inventory_private` fuera de los esquemas expuestos en la API. Ejecutar [verify-mvp.sql](scripts/verify-mvp.sql) en el editor SQL del proyecto y exigir los once resultados en verdadero. Revisar manualmente las políticas si se comparten otros buckets. Ejecutar las pruebas de aislamiento con usuarios ficticios solo en una base de pruebas.
2. Configurar `SITE_URL` en Vercel y **Site URL** en Supabase Auth con el mismo origen HTTPS definitivo. En **Redirect URLs** autorizar las dos rutas exactas `https://DOMINIO/auth/callback` y `https://DOMINIO/auth/callback?recuperar=1`, sustituyendo DOMINIO por el dominio publicado. Evitar comodines, localhost y entornos de prueba en producción. Seguir la [guía de redirecciones](https://supabase.com/docs/guides/auth/redirect-urls).
3. Antes del alta, activar **Confirm Email** en Supabase Auth y verificar remitente y SMTP. Dejar desactivados el acceso anónimo y los proveedores no usados. Con la aplicación aún restringida al equipo de puesta en marcha, crear la cuenta del propietario, recibir el correo, abrirlo en el navegador que inició el registro y completar la organización. Desactivar **Allow new users to sign up** en [la configuración de Auth](https://supabase.com/docs/guides/auth/general-configuration). Probar que una cuenta nueva queda rechazada y que el propietario conserva el acceso, cierre de sesión y recuperación de contraseña.
4. Comprobar que `sheet-files` es privado, acepta JPEG y PDF y tiene un máximo de 15 MiB o el límite inferior acordado. Alinear `MAX_UPLOAD_MB` con ese límite. Verificar en móvil la cámara, una miniatura, una foto y un PDF. Abrir una URL firmada de prueba en privado y, tras más de 300 segundos, repetir la petición a la **misma URL** sin caché. Debe fallar. Reabrir la hoja desde la sesión para obtener una firma nueva. No registrar los enlaces en incidencias o capturas.
5. Revisar en el dominio final las cabeceras y la consola del navegador. Confirmar que un sitio externo no puede enmarcar la aplicación. Repetir el ensayo con dos empresas, comprobar las cuotas de importación y lectura y revisar permisos de Storage antes de autorizar el primer documento real.

## 4. Prueba de aceptación y salida a producción

- [ ] **Calidad de la versión.** Verificar que el último commit de la rama elegida tenga en verde el flujo [Pruebas de inventario](.github/workflows/ci.yml). Comprobar en un teléfono físico el foco, el zoom y los avisos de guardado con TalkBack o VoiceOver. En escritorio recorrer una revisión sin ratón, elegir material con las flechas, cancelar con Escape y comprobar que vuelve el foco. Repetir con tema oscuro. Las [instrucciones locales](README.md#cómo-correr-las-pruebas-y-verificaciones) incluyen los informes.

Haz la prueba con datos ficticios en el entorno de pruebas antes de importar existencias reales.

- [ ] **Cuenta y aislamiento.** Sin sesión, una ruta privada redirige a login. Dos cuentas de prueba no pueden consultar datos, archivos ni ejecutar acciones sobre la otra organización.
- [ ] **Inventario.** Importar un material con 10 m, asignar 4 m y devolver 1 m. Deben quedar 7 m en principal y 3 m con el técnico. Repetir el envío y comprobar que no duplica el movimiento.
- [ ] **Reglas.** Abre Más → Reglas de materiales y crea una regla por material. Si aparece una T de P a P debe haber al menos 1 m de manguera de 1/2 pulgada. Prueba solo la T, comprueba que falta 1 m y pulsa Agregar faltante. Debe indicar que la hoja cumple. Prueba también el modo proporcional con 2 unidades a 1,25 m por unidad. Debe pedir 2,5 m.
- [ ] **Hoja.** Fotografiar una hoja de 2 m. Probar también PDF, HEIC, conexión interrumpida, duplicados y reintento. Revisar texto, coma decimal, confianza y legibilidad. Antes de confirmar deben seguir 7 y 3.
- [ ] **Tras terminar la revisión.** Corregir un error, reconocer alertas y confirmar una vez. Deben quedar 7 y 1. Repetir la confirmación no debe descontar más. Anular con motivo devuelve 7 y 3. Comprobar historial y exportación.
- [ ] **Revisión humana obligatoria.** Revisar las funciones del libro, aislamiento por organización, Storage, confirmación, anulación, reglas y validaciones. Verificar además que los permisos directos sobre hojas no permitan simular una confirmación sin movimientos.
- [ ] **Recuperación.** Programar respaldos y probar una restauración aislada de PostgreSQL y de los archivos. [Los respaldos de la base no incluyen los objetos de Storage](https://supabase.com/docs/guides/platform/backups). Registrar responsable, periodicidad y última restauración correcta.
- [ ] **Carga definitiva.** Importar primero el catálogo, crear técnicos y obras y registrar el inventario inicial con una referencia única. Si el conteo incluye lo que ya tiene cada técnico, ingresar el total y asignar luego su parte una sola vez. Conciliar el saldo por bodega con el conteo físico.
- [ ] **Entrega.** Registrar en un lugar privado la versión desplegada, fecha, responsables de soporte y facturación, acceso de recuperación y aceptación del contratista. Si la conciliación falla, suspender nuevas operaciones y revisar el historial antes de corregir mediante movimientos auditables.

El MVP estará listo cuando las tareas funcionales estén terminadas, los controles remotos se hayan probado y el contratista pueda completar la prueba sin asistencia. Un resultado verde de `mvp:check` solo cubre la preparación local.
