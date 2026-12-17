# PROGRESO.md

Bitácora del proyecto `inv-contratista`.

## Estado actual

- **Fase actual:** Conexión con Supabase, validación de entorno y preparación para despliegue.
- **Estado:** Validación de variables de entorno con Zod (`env.public.ts` y `env.ts`), clientes Supabase SSR (`client.ts`, `server.ts`, `middleware.ts`), refresco de sesión (`src/proxy.ts`), endpoint `GET /api/health`, Supabase CLI inicializado (`supabase init`) y guía de despliegue en Vercel documentada.

## Decisiones

- **Next.js 16.5.3 + Tailwind CSS v4 + ESLint 10:** se usaron las versiones estables vigentes entregadas por `create-next-app@latest`.
- **Alias `@/*`:** configurado en `tsconfig.json` (`"@/*": ["./src/*"]`) y replicado en `vitest.config.mts` mediante `resolve.alias` con `node:url` para no añadir paquetes adicionales innecesarios.
- **`.gitignore` para `eval/samples` y `eval/reports`:** se ignoran los contenidos (`eval/samples/*` y `eval/reports/*`) manteniendo la excepción `!eval/samples/.gitkeep` y `!eval/reports/.gitkeep` para conservar la estructura de carpetas vacía en git sin exponer muestras ni reportes reales.
- **ESLint estricto en `npm run lint`:** se configuró `eslint --max-warnings=0` para garantizar que `npm run check` falle ante cualquier error o advertencia.
- **`src/app` con grupos vacíos:** se crearon `.gitkeep` en `(auth)` y `(app)` sin crear páginas de negocio ni rutas anticipadas.
- **Separación `src/lib/env.public.ts` vs `src/lib/env.ts`:** `env.ts` usa `import "server-only"` y valida las variables privadas (`GEMINI_API_KEY`, `GEMINI_MODEL`) junto con las públicas; el código de navegador (`src/lib/supabase/client.ts`) y `middleware.ts` importan únicamente `env.public.ts`, impidiendo que los nombres o esquemas de variables de servidor lleguen al bundle del cliente.
- **Validación al arranque en `src/instrumentation.ts`:** se valida `getServerEnv()` dentro de `register()` cuando `NEXT_RUNTIME === "nodejs"` y `NEXT_PHASE !== "phase-production-build"`, de modo que `npm run build` pueda ejecutarse sin `.env.local`, mientras que `next dev` / `next start` fallan al arrancar si falta alguna variable requerida.
- **`src/proxy.ts` en lugar de `src/middleware.ts`:** en Next.js 16.5.3 la convención `middleware.ts` está deprecada y reemplazada por `proxy.ts`. Se mantuvo el helper en `src/lib/supabase/middleware.ts` (según `INSTRUCCIONES.md` sección 5) invocado desde `src/proxy.ts`, usando `setAll(cookiesToSet, headers)` y `supabase.auth.getClaims()` de `@supabase/ssr@0.12.7`.
- **Verificación de conectividad en `/api/health`:** realiza `GET` a `${NEXT_PUBLIC_SUPABASE_URL}/rest/v1/` con cabecera `apikey` (clave pública) y `createClient()` SSR, evitando crear tablas o usar `service_role`, y oculta detalles internos devolviendo un código genérico en caso de fallo.
- **Nombre de clave pública de Supabase:** se mantiene `NEXT_PUBLIC_SUPABASE_ANON_KEY` conforme a `INSTRUCCIONES.md` sección 13 y `.env.example` (compatible también con la clave publicable de Supabase).

## Desviaciones

- En Next.js 16.5.3 se usó `src/proxy.ts` (convención vigente) en lugar de `src/middleware.ts` (deprecada) siguiendo las reglas de `AGENTS.md`.
- Nota documental: `README.md` enlaza a `PROMPT_CHAIN.md` como se solicitó en el prompt inicial, aunque ese archivo aún no existe en la raíz del repositorio.

## Deuda pendiente

- Crear migraciones SQL iniciales y `supabase/seed.sql` cuando corresponda la fase de base de datos.
- Proteger rutas privadas en `src/proxy.ts` / `src/lib/supabase/middleware.ts` cuando exista autenticación y pantallas de negocio.
- Configurar Playwright en `e2e/` cuando corresponda la fase de pruebas extremo a extremo.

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
  3. Enlazar el proyecto remoto con `npx supabase link --project-ref <PROJECT_REF>` y configurar el proyecto en Vercel siguiendo la sección _Despliegue_ de `README.md`.
