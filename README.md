# inv-contratista

Sistema de control de inventarios para contratistas. Permite llevar el inventario en bodega principal, asignar material a bodegas por técnico y a instalaciones, y digitalizar hojas manuscritas de consumo (isométricos) mediante lectura asistida por IA bajo el principio **la IA propone, el humano confirma**.

## Documentación de referencia

- [INSTRUCCIONES.md](./INSTRUCCIONES.md): especificación funcional, arquitectura, modelo de datos, reglas de negocio y convenciones.
- [PROMPT_CHAIN.md](./PROMPT_CHAIN.md): cadena de prompts y fases de implementación del proyecto.
- [PROGRESO.md](./PROGRESO.md): bitácora de decisiones, desviaciones, deuda pendiente y avances por prompt.

## Requisitos previos

- Node.js 20+ y npm.

## Cómo correr el proyecto

1. Copia el archivo de variables de entorno de ejemplo:

   ```bash
   cp .env.example .env.local
   ```

2. Instala las dependencias:

   ```bash
   npm install
   ```

3. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

   Abre [http://localhost:3000](http://localhost:3000) en el navegador.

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

- Verificación completa (lint + typecheck + test):

  ```bash
  npm run check
  ```

- Formateo con Prettier:

  ```bash
  npm run format
  ```

## Estructura de carpetas

```text
inv-contratista/
  INSTRUCCIONES.md
  PROMPT_CHAIN.md
  PROGRESO.md
  README.md
  supabase/
    migrations/
    tests/            # Scripts SQL de verificación
  src/
    app/              # Rutas App Router ((auth), (app), api)
    components/
      ui/             # Componentes base reutilizables
      domain/         # Componentes de negocio
    lib/
      supabase/       # Cliente, servidor y middleware de Supabase
      domain/         # Lógica pura sin dependencias de React ni Supabase
        excel/
      ai/             # Cliente Gemini, prompts y esquemas de respuesta
      types/          # Tipos generados de la base de datos
  eval/
    samples/          # Hojas reales (excluidas de git)
    ground_truth/
    reports/
  scripts/
  e2e/
```
