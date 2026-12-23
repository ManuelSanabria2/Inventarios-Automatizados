# ENTREGA.md — Documento de entrega al cliente

> inv-contratista · Sistema de control de inventarios para contratistas.
> Este documento se entrega al contratista al poner el sistema en producción. Guárdalo en un lugar privado; no lo subas al repositorio público.

---

## 1. Alcance entregado

El sistema `inv-contratista` incluye las siguientes funciones en su versión de entrega:

| Ámbito | Funcionalidad |
|--------|---------------|
| Acceso | Inicio de sesión del contratista (rol `owner`). Una organización por cuenta. Técnicos no inician sesión. |
| Catálogo | Materiales y alias, carga masiva por Excel. |
| Inventario | Ingresos por Excel a la bodega principal. Técnicos, instalaciones y bodegas (principal y una por técnico). |
| Movimientos | Asignación, devolución y ajuste de material. Libro de movimientos inmutable. |
| Hojas | Subida de fotos y PDF, extracción con IA, revisión, confirmación y anulación. |
| Reglas | Reglas de materiales dependientes configurables por el contratista. |
| Alertas | Detección de errores de lectura, stock insuficiente, duplicados y reglas incumplidas. |
| Reportes | Consumo por instalación, técnico y material. Exportación a Excel. |
| Acceso móvil | Diseño mobile-first. PWA instalable desde el navegador del celular. Funcionamiento con mala señal (avisos de conexión y reintento de subidas). |
| Despliegue | Vercel (frontend y rutas del servidor) + Supabase en la nube (Postgres, Auth, Storage, RLS). |

---

## 2. Límites conocidos

### 2.1 La inteligencia artificial puede equivocarse

La lectura de las hojas manuscritas usa un modelo de lenguaje externo (Gemini de Google). El modelo puede:
- Leer mal una cantidad o un material.
- No reconocer un material que no está en el catálogo.
- Interpretar mal una medida (ej. confundir 1/2 pulgada con 3/4 pulgada).

**Por esto, la revisión humana es obligatoria.** Ninguna lectura de la IA modifica el inventario sin que tú la revises y confirmes explícitamente.

### 2.2 Dependencia de servicios externos

El sistema depende de:
- **Supabase:** base de datos, autenticación y almacenamiento de archivos. Si el servicio de Supabase tiene interrupciones, la aplicación no estará disponible.
- **Vercel:** alojamiento de la aplicación web.
- **Gemini (Google):** lectura asistida de hojas. Si la cuota de Gemini se agota, las nuevas lecturas fallan hasta que se restablezca la cuota o se contrate un plan superior.

### 2.3 Uso de un modelo externo con datos de la empresa

Las imágenes y PDF de las hojas se envían a los servidores de Google para ser leídos por Gemini. Antes de usar el sistema con hojas reales de clientes:
- Confirma que tienes autorización del cliente para enviar sus documentos a un servicio externo.
- Revisa los plazos de conservación y las condiciones de privacidad de Google AI Studio.
- No envíes documentos que contengan información personal sensible que no deba salir de tu organización.

---

## 3. Tratamiento de datos

| Dato | Dónde se guarda | ¿Quién puede verlo? | ¿Se envía a terceros? |
|------|-----------------|---------------------|----------------------|
| Cuenta y perfil del contratista | Supabase Auth + tabla `profiles` | Solo el contratista | No |
| Catálogo de materiales | Supabase (tabla `materials`) | Solo tu organización | No |
| Hojas (fotos y PDF) | Supabase Storage (bucket privado `sheet-files`) | Solo tu organización, mediante URLs firmadas de corta duración | Las imágenes se envían a Gemini para lectura asistida |
| Libro de movimientos | Supabase (tabla `inventory_movements`) | Solo tu organización | No |
| Configuración de reglas y ajustes | Supabase (tablas `material_rules`, `org_settings`) | Solo tu organización | No |

- El almacenamiento de hojas es privado. Cada archivo queda bajo la carpeta de tu organización.
- Las URLs firmadas para ver una hoja expiran a los 5 minutos.
- Los respaldos de Supabase incluyen la base de datos, **pero no los archivos de Storage**. Consulta el plan de respaldo de archivos en el documento de operaciones.

---

## 4. Datos del despliegue

Completa esta tabla al recibir el sistema y guárdala en un lugar privado:

| Campo | Valor |
|-------|-------|
| URL de la aplicación (producción) | |
| Usuario propietario (correo) | |
| Fecha de entrega | |
| Responsable de soporte técnico | |
| Responsable de facturación | |
| Plan de Vercel | |
| Plan de Supabase | |
| Fecha de renovación de planes | |
| Última restauración de respaldo probada | |

---

## 5. Pasos de soporte

Si algo no funciona, sigue este orden:

1. **Revisa el manual de usuario** (`docs/MANUAL.md`). La mayoría de las dudas están respondidas ahí.
2. **Verifica tu conexión a internet.** La aplicación muestra un banner si no hay red.
3. **Revisa el correo de acceso.** Si no puedes iniciar sesión, comprueba que confirmaste tu correo y que los registros públicos no están deshabilitados por error.
4. **Contacta al responsable de soporte técnico** con la siguiente información:
   - Qué estabas tratando de hacer.
   - Qué mensaje de error apareció (si hubo alguno).
   - Cuándo ocurrió (fecha y hora aproximada).
   - Desde qué dispositivo (celular, tablet o computadora) y qué navegador.

No compartas contraseñas ni claves de API por correo, chat ni ningún canal no seguro.

---

## 6. Aceptación del cliente

El sistema se considera entregado cuando:

- [ ] La prueba de humo en producción pasó con éxito (crear cuenta, importar catálogo e ingreso, asignar, subir una hoja, confirmar).
- [ ] El contratista revisó y aceptó el alcance entregado.
- [ ] El contratista recibió las credenciales de acceso y los datos del despliegue (sección 4).
- [ ] Se acordó el plan de soporte y los responsables de facturación.

| Firma del contratista | Fecha |
|-----------------------|-------|
|                       |       |

| Firma del implementador | Fecha |
|-------------------------|-------|
|                         |       |

---

## 7. Documentos relacionados

- `INSTRUCCIONES.md` — especificación funcional y arquitectura (para el equipo técnico).
- `PRODUCCION.md` — checklist de despliegue, variables de entorno, respaldos y monitoreo.
- `MANUAL.md` — manual de usuario en español sencillo.
- `PROGRESO.md` — bitácora de desarrollo y decisiones técnicas.
- `PUESTA_EN_MARCHA.md` — guía de puesta en marcha y prueba de aceptación.
