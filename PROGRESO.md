# PROGRESO.md

Bitácora del proyecto `inv-contratista`.

## Estado actual

- **Fase actual:** Fase base / configuración inicial del repositorio.
- **Estado:** Proyecto Next.js (App Router) inicializado con TypeScript estricto, Tailwind CSS, ESLint, Prettier, Vitest, estructura de carpetas base, `.env.example`, `.gitignore` y `README.md`.

## Decisiones

- **Next.js 16.5.3 + Tailwind CSS v4 + ESLint 10:** se usaron las versiones estables vigentes entregadas por `create-next-app@latest`.
- **Alias `@/*`:** configurado en `tsconfig.json` (`"@/*": ["./src/*"]`) y replicado en `vitest.config.mts` mediante `resolve.alias` con `node:url` para no añadir paquetes adicionales innecesarios.
- **`.gitignore` para `eval/samples` y `eval/reports`:** se ignoran los contenidos (`eval/samples/*` y `eval/reports/*`) manteniendo la excepción `!eval/samples/.gitkeep` y `!eval/reports/.gitkeep` para conservar la estructura de carpetas vacía en git sin exponer muestras ni reportes reales.
- **ESLint estricto en `npm run lint`:** se configuró `eslint --max-warnings=0` para garantizar que `npm run check` falle ante cualquier error o advertencia.
- **`src/app` con grupos vacíos:** se crearon `.gitkeep` en `(auth)`, `(app)` y `api` sin crear páginas de negocio ni rutas anticipadas.

## Desviaciones

- Ninguna respecto a `INSTRUCCIONES.md`.
- Nota documental: `README.md` enlaza a `PROMPT_CHAIN.md` como se solicitó en el prompt inicial, aunque ese archivo aún no existe en la raíz del repositorio.

## Deuda pendiente

- Instalar y configurar `@supabase/supabase-js` y `@supabase/ssr`, más `zod` y `src/lib/env.ts` en las siguientes fases.
- Crear `supabase/seed.sql` cuando corresponda la fase de base de datos.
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
