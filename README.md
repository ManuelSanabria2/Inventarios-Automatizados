# inv-contratista

Sistema de control de inventarios para contratistas. Permite llevar el inventario en bodega principal, asignar material a bodegas por técnico y a instalaciones, y digitalizar hojas manuscritas de consumo (isométricos) mediante lectura asistida por IA bajo el principio **la IA propone, el humano confirma**.

## Documentación de referencia

- [INSTRUCCIONES.md](./INSTRUCCIONES.md): especificación funcional, arquitectura, modelo de datos, reglas de negocio y convenciones.
- [Preparar el MVP al terminar las nueve fases](./PUESTA_EN_MARCHA.md)
- [Evaluar las lecturas con hojas de referencia](./eval/README.md)
- [PROGRESO.md](./PROGRESO.md): bitácora de decisiones, desviaciones, deuda pendiente y avances por prompt.
- [docs/FALTANTES_PARA_PRODUCCION.md](./docs/FALTANTES_PARA_PRODUCCION.md): checklist directo de lo que te falta hacer de tu lado (Supabase, Vercel, Gemini, cuenta del cliente, prueba de humo, respaldos, entrega).
- [docs/PRODUCCION.md](./docs/PRODUCCION.md): checklist técnico completo de despliegue, variables de entorno, respaldos y monitoreo en producción.
- [docs/MANUAL.md](./docs/MANUAL.md): manual de usuario en español sencillo.
- [docs/ENTREGA.md](./docs/ENTREGA.md): documento de entrega al cliente (alcance, límites, tratamiento de datos, soporte).

## Requisitos previos

- Node.js 24 y npm, versión utilizada en las pruebas.
- Cuenta y proyecto en [Supabase](https://supabase.com) (o Supabase CLI para enlazar y aplicar migraciones).

## Cómo correr el proyecto

1. Copia el archivo de variables de entorno de ejemplo:

   ```bash
   cp .env.example .env.local
   ```

2. Completa todas las variables en `.env.local` (ver sección 13 de [INSTRUCCIONES.md](./INSTRUCCIONES.md)). Si falta una variable obligatoria, el servidor fallará al arrancar indicando su nombre.

3. Instala las dependencias:

   ```bash
   npm ci
   ```

4. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

   Abre [http://127.0.0.1:3000](http://127.0.0.1:3000) en el navegador y verifica `GET /api/health` en [http://127.0.0.1:3000/api/health](http://127.0.0.1:3000/api/health).

## Supabase (enlace y migraciones)

La configuración de Supabase CLI vive en `supabase/`. Para enlazar el repositorio con tu proyecto en la nube y aplicar migraciones:

1. Inicia sesión en la CLI de Supabase:

   ```bash
   npx supabase login
   ```

2. Enlaza este directorio con tu proyecto remoto (reemplaza `<PROJECT_REF>` por el ID de tu proyecto en el dashboard de Supabase):

   ```bash
   npx supabase link <PROJECT_REF>
   ```

3. Aplica las migraciones locales en `supabase/migrations/` sobre la base remota:

   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

## Despliegue

El proyecto está preparado para desplegarse en **Vercel** conectado a **Supabase** en la nube:

1. **Crear el proyecto en Vercel:**
   - Inicia sesión en [Vercel](https://vercel.com), selecciona **Add New... -> Project** e importa el repositorio Git del proyecto (`ManuelSanabria2/Inventarios-Automatizados`).
   - Deja el preset **Next.js** y el directorio raíz por defecto.

2. **Configurar las variables de entorno en Vercel:**
   - En **Project Settings -> Environment Variables**, configura los nombres de `.env.example` con valores independientes para cada entorno. Usa proyectos de prueba en Preview y Development.
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SITE_URL` (origen HTTPS del entorno para los enlaces de correo)
     - `MAX_UPLOAD_MB` (por ejemplo `15`)
     - `GEMINI_API_KEY` (solo servidor; nunca usar prefijo `NEXT_PUBLIC_`)
     - `GEMINI_MODEL` (por ejemplo `gemini-3.5-flash-lite`)

3. **Conectar el repositorio para vistas previas por rama:**
   - Al importar el repositorio desde GitHub/GitLab/Bitbucket en Vercel, la integración Git queda activa automáticamente: cada push a la rama principal (`main`/`master`) genera un despliegue de producción y cada push o Pull Request en otra rama genera una URL de **Preview Deployment** aislada para probar cambios antes de fusionar.

## Cómo correr las pruebas y verificaciones

- Pruebas unitarias (Vitest):

  ```bash
  npm test
  ```

- Verificación de tipos (TypeScript):

  ```bash
  npm run typecheck
  ```

- Linter (ESLint):

  ```bash
  npm run lint
  ```

- `npm run check` ejecuta ESLint, TypeScript y Vitest con cobertura. Falla si las líneas cubiertas de `src/lib/domain` bajan del 90 %. Para repetir solo las pruebas con cobertura, usa `npm run coverage` y abre `coverage/index.html`.
- `npm run test:e2e` ejecuta Playwright en móvil y escritorio con Chrome. La base de datos de prueba se crea en memoria. Los puertos locales 3348 y 54590 deben estar libres. Las pruebas usan datos ficticios y una respuesta de extracción fija. No requieren cuentas externas.
- `npm run test:a11y` genera una compilación de producción con los valores locales de prueba y mide con Lighthouse cinco pantallas en móvil. Los informes HTML quedan en `test-results/lighthouse/`. Antes de desplegar vuelve a compilar con las variables del entorno de destino.
- [GitHub Actions](.github/workflows/ci.yml) ejecuta estos controles en cada push y solicitud de cambios. Instala Chromium con `npx playwright install --with-deps chromium` y usa `PLAYWRIGHT_CHANNEL=chromium`. En GitHub, abre **Actions → Pruebas de inventario → Artifacts** para descargar los informes durante siete días.

- Compilación de producción:

  ```bash
  npm run build
  ```

- Formateo con Prettier:

  ```bash
  npm run format
  ```

## Estructura de carpetas

```text
inv-contratista/
  INSTRUCCIONES.md
  PUESTA_EN_MARCHA.md
  PROGRESO.md
  README.md
  supabase/
    config.jsonc
    migrations/
    tests/            # Scripts SQL de verificación
  src/
    instrumentation.ts # Validación de entorno al iniciar el servidor
    proxy.ts           # Refresco de sesión Supabase por petición (Next.js 16)
    app/              # Rutas App Router ((auth), (app), api/health)
    components/
      ui/             # Componentes base reutilizables
      domain/         # Componentes de negocio
    lib/
      env.public.ts   # Validación Zod de variables públicas (cliente y servidor)
      env.ts          # Validación Zod completa (solo servidor con server-only)
      supabase/       # client.ts, server.ts y middleware.ts
      domain/         # Lógica pura sin dependencias de React ni Supabase
        excel/
      ai/             # Cliente Gemini, prompts y esquemas de respuesta
      types/          # Tipos generados de la base de datos
  eval/
    examples/         # Dos PDF ficticios y lecturas simuladas
    samples/          # Hojas reales (excluidas de git)
    ground_truth/
    reports/
  scripts/
  e2e/
```
