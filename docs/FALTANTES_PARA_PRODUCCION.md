# FALTANTES_PARA_PRODUCCION.md — Qué te falta hacer de tu lado

> inv-contratista · Sistema de control de inventarios para contratistas.
> Este documento resume, de forma directa y accionable, todo lo que **tú** debes hacer antes de que el sistema esté listo para usarse con datos reales del cliente. Marca cada ítem cuando lo completes.

---

## 1. Supabase (base de datos, autenticación y archivos)

Estos pasos los haces en el dashboard de [Supabase](https://supabase.com) y con la CLI de Supabase.

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 1.1 | Crear proyecto de Supabase **separado para producción** | No reutilices el proyecto de desarrollo ni de pruebas. Elige la región más cercana al contratista. | [ ] |
| 1.2 | Anotar credenciales del proyecto | Project Ref, URL del proyecto, clave pública (anon key) y contraseña de PostgreSQL (solo para administración, **nunca** en Next.js). | [ ] |
| 1.3 | Aplicar todas las migraciones | Enlaza el proyecto y aplica las migraciones en orden: `npx supabase link <PROJECT_REF>` y `npx supabase db push --remote`. | [ ] |
| 1.4 | Ejecutar verificación de MVP | Corre `scripts/verify-mvp.sql` en el editor SQL de Supabase. Los 11 controles deben devolver `true`. | [ ] |
| 1.5 | Configurar Auth: Site URL | En Authentication → URL Configuration, pon como Site URL el origen HTTPS definitivo (ej. `https://inventario.tuempresa.com`). | [ ] |
| 1.6 | Configurar Auth: Redirect URLs | Autoriza exactamente: `https://DOMINIO/auth/callback` y `https://DOMINIO/auth/callback?recuperar=1`. Sin comodines, sin localhost. | [ ] |
| 1.7 | Activar confirmación de correo | En Supabase Auth, activa **Confirm Email** y verifica remitente/SMTP. | [ ] |
| 1.8 | Desactivar registros públicos | Una vez creada la cuenta del propietario, desactiva **Allow new users to sign up**. | [ ] |
| 1.9 | Configurar bucket Storage | El bucket `sheet-files` debe ser privado, aceptar JPEG y PDF, con límite de 15 MB (o el acordado). | [ ] |
| 1.10 | Verificar plan comercial | Revisa los términos vigentes de Supabase y elige un plan apto para uso comercial (base de datos, Storage, solicitudes API). Anota plan y fecha de renovación. | [ ] |

---

## 2. Vercel (alojamiento de la aplicación)

Estos pasos los haces en [Vercel](https://vercel.com).

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 2.1 | Crear cuenta de Vercel | Si no tienes una, créala y verifica tu correo. | [ ] |
| 2.2 | Importar el repositorio | Importa `ManuelSanabria2/Inventarios-Automatizados`. Preset Next.js, directorio raíz por defecto. | [ ] |
| 2.3 | Configurar variables de entorno | En Project Settings → Environment Variables, agrega para **Producción** y **Vista previa** por separado: <br>• `NEXT_PUBLIC_SUPABASE_URL` <br>• `NEXT_PUBLIC_SUPABASE_ANON_KEY` <br>• `GEMINI_API_KEY` (solo servidor, **sin** prefijo `NEXT_PUBLIC_`) <br>• `GEMINI_MODEL` (solo servidor) <br>• `MAX_UPLOAD_MB` (ej. `15`) <br>• `SITE_URL` (origen HTTPS de la app) | [ ] |
| 2.4 | Desplegar | Después de configurar las variables, vuelve a desplegar en Vercel. | [ ] |
| 2.5 | Agregar dominio personalizado | En Settings → Domains, agrega tu dominio. Vercel gestiona el certificado SSL automáticamente (HTTPS). | [ ] |
| 2.6 | Verificar plan comercial | Revisa los términos vigentes de Vercel y elige un plan apto para uso comercial (funciones, duración, banda ancha). Anota plan y fecha de renovación. | [ ] |

---

## 3. Gemini / Google AI Studio (lectura asistida de hojas)

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 3.1 | Crear proyecto en Google AI Studio | Ve a [aistudio.google.com](https://aistudio.google.com/apikey) y crea un proyecto. | [ ] |
| 3.2 | Obtener API key de Gemini | Genera la clave y guárdala de forma segura. Nunca la subas al repositorio. | [ ] |
| 3.3 | Verificar cuota y límites | Revisa el plan y la cuota diaria/mensual. Anota el límite y qué hacer si se agota (esperar al restablecimiento o contratar plan superior). | [ ] |
| 3.4 | Configurar `GEMINI_API_KEY` en Vercel | Agrega la clave como variable de entorno de **solo servidor** en Vercel. | [ ] |

---

## 4. Variables de entorno locales (solo para desarrollo/pruebas)

Si vas a correr el proyecto localmente antes de desplegar:

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 4.1 | Copiar archivo de ejemplo | `cp .env.example .env.local` | [ ] |
| 4.2 | Completar todas las variables | Rellena `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `MAX_UPLOAD_MB`, `SITE_URL`. | [ ] |
| 4.3 | Nunca subir `.env.local` | Está en `.gitignore`. No lo confirmes en Git. | [ ] |

---

## 5. Cuenta del contratista y datos iniciales en producción

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 5.1 | Crear cuenta del propietario | En la aplicación de producción, crea la cuenta del contratista (rol `owner`). | [ ] |
| 5.2 | Completar la organización | Nombre de empresa y propietario. | [ ] |
| 5.3 | Importar catálogo de materiales | Carga los materiales con código, nombre, unidad y categoría (Excel). | [ ] |
| 5.4 | Importar ingreso de inventario inicial | Registra cuánto material tienes en la bodega principal (referencia única). | [ ] |
| 5.5 | Registrar técnicos e instalaciones | Crea los técnicos y las obras/instalaciones. Cada técnico crea automáticamente su bodega. | [ ] |
| 5.6 | Conciliar con conteo físico | Si el conteo incluye lo que ya tiene cada técnico, ingresa el total y asigna luego su parte una sola vez. | [ ] |

---

## 6. Prueba de humo en producción (obligatorio antes de abrir acceso al cliente)

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 6.1 | Crear cuenta de prueba | Crea una cuenta real del cliente en producción. | [ ] |
| 6.2 | Importar catálogo e ingreso | Carga un material y un ingreso a la bodega principal. | [ ] |
| 6.3 | Registrar técnico y asignar material | Crea un técnico y asígnale material. | [ ] |
| 6.4 | Subir una hoja y confirmar | Sube una foto o PDF, revisa la lectura de la IA y confirma. | [ ] |
| 6.5 | Verificar saldos | Comprueba que el saldo del técnico y de la bodega principal se actualizó correctamente. | [ ] |
| 6.6 | Anular una hoja de prueba | Anula con motivo y verifica que los saldos se revierten. | [ ] |

Si algún paso falla, **no abras el acceso al cliente** hasta corregirlo.

---

## 7. Respaldos y recuperación

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 7.1 | Designar responsable de respaldos | Anota quién se encarga, con qué frecuencia y cuándo se probó la última restauración. | [ ] |
| 7.2 | Probar restauración de base de datos | Restaura un respaldo de Supabase en un entorno de prueba y ejecuta `scripts/verify-mvp.sql`. | [ ] |
| 7.3 | Política de conservación de archivos | Decide cuánto tiempo conservar los archivos de hojas en Storage (bucket privado). | [ ] |
| 7.4 | Exportar datos del cliente | Ejecuta `npm run export:client-data` para exportar todas las tablas a Excel (requiere clave de servicio de Supabase). | [ ] |

---

## 8. Documentación y entrega al cliente

| # | Acción | Detalle | Estado |
|---|--------|---------|--------|
| 8.1 | Completar datos del despliegue | En `docs/ENTREGA.md`, llena la tabla: URL de producción, correo del propietario, fecha de entrega, responsables, planes de Vercel y Supabase, fecha de renovación, última restauración probada. | [ ] |
| 8.2 | Registrar responsables | Soporte técnico y facturación (Vercel / Supabase / Gemini). | [ ] |
| 8.3 | Firmar hoja de aceptación | El contratista firma la aceptación del alcance entregado. | [ ] |

---

## Resumen rápido de lo que necesitas contratar/configurar

| Servicio | Qué necesitas | Dónde |
|----------|---------------|-------|
| Supabase | Proyecto de producción, plan comercial | supabase.com |
| Vercel | Cuenta, proyecto, dominio, plan comercial | vercel.com |
| Gemini / Google AI Studio | API key, plan con cuota suficiente | aistudio.google.com |
| Dominio | Dominio personalizado con HTTPS | Tu proveedor de dominios o Vercel |
| Correo SMTP | Para confirmación de cuentas y recuperación | Supabase Auth o proveedor propio |

---

## Dónde está cada documento

- `docs/PRODUCCION.md` — checklist técnico completo de producción.
- `docs/MANUAL.md` — manual de usuario en español sencillo.
- `docs/ENTREGA.md` — documento de entrega al cliente (alcance, límites, tratamiento de datos, soporte).
- `INSTRUCCIONES.md` — especificación funcional y arquitectura (para el equipo técnico).
- `PUESTA_EN_MARCHA.md` — guía de puesta en marcha y prueba de aceptación.
- `PROGRESO.md` — bitácora de desarrollo y decisiones técnicas.

---

**Última actualización:** `{{FECHA}}`  
**Responsable de completar este checklist:** `______________________`
