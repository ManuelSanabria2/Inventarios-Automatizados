# Manual de usuario — Gestión de inventarios

Sistema de control de inventarios para contratistas.
**Principio fundamental:** la inteligencia artificial propone, el humano confirma. Nada se descuenta del inventario sin que tú revises y confirmes.

---

## Índice

1. [Antes de empezar](#1-antes-de-empezar)
2. [Primer ingreso](#2-primer-ingreso)
3. [Cargar el catálogo de materiales](#3-cargar-el-catalogo-de-materiales)
4. [Cargar un ingreso de inventario a la bodega principal](#4-cargar-un-ingreso-de-inventario-a-la-bodega-principal)
5. [Registrar técnicos y obras (instalaciones)](#5-registrar-tecnicos-y-obras-instalaciones)
6. [Asignar material a un técnico](#6-asignar-material-a-un-tecnico)
7. [Fotografiar bien una hoja de consumo](#7-fotografiar-bien-una-hoja-de-consumo)
8. [Subir una hoja y revisar la lectura de la IA](#8-subir-una-hoja-y-revisar-la-lectura-de-la-ia)
9. [Qué significan las alertas](#9-que-significan-las-alertas)
10. [Confirmar una hoja](#10-confirmar-una-hoja)
11. [Crear reglas de materiales dependientes](#11-crear-reglas-de-materiales-dependientes)
12. [Anular una hoja](#12-anular-una-hoja)
13. [Ver reportes y exportar a Excel](#13-ver-reportes-y-exportar-a-excel)
14. [Consejos de uso diario](#14-consejos-de-uso-diario)
15. [Preguntas frecuentes](#15-preguntas-frecuentes)

---

## 1. Antes de empezar

Necesitas:
- Acceso a la aplicación en tu navegador (celular, tablet o computadora).
- Las credenciales de acceso que te entregó el responsable de la implementación.
- El catálogo de materiales de la empresa (códigos, nombres y unidades).
- El inventario físico inicial: cuánto material tienes en la bodega principal y cuánto le entregaste ya a cada técnico.

La aplicación funciona primero en el celular (diseño mobile-first), pero también se puede usar en tablet y computadora.

---

## 2. Primer ingreso

**Qué verás:** al abrir la aplicación verás una pantalla de ingreso con dos campos: correo y contraseña.

**Pasos:**
1. Escribe el correo que te asignó el administrador.
2. Escribe la contraseña.
3. Pulsa **Ingresar**.
4. Si es tu primera vez, el sistema te pedirá completar el nombre de tu empresa y tu nombre completo. Confirma los datos y guarda.

> **Nota:** si olvidaste tu contraseña, pulsa "¿Olvidaste tu contraseña?" y sigue los pasos para recuperarla por correo.

---

## 3. Cargar el catálogo de materiales

El catálogo es la lista de todos los materiales que manejas (tuberías, accesorios, mangueras, tes, etc.).

**Desde el menú:**
1. Ve a **Más → Catálogo** (o **Materiales**).
2. Pulsa **Importar catálogo**.
3. Descarga la plantilla de ejemplo pulsoando "Descargar plantilla".
4. Llena el Excel con las columnas: código, nombre, unidad (m, und, caja, rollo, etc.) y categoría.
5. Guarda el archivo y seleccionalo en la aplicación.
6. Revisa la vista previa: el sistema te muestra qué materiales se crearán y cuáles se actualizarán.
7. Confirma la importación.

> **Consejo:** usa códigos cortos y claros (ej. `T01`, `A01`, `M12`). Evita espacios al principio o al final de los nombres.

---

## 4. Cargar un ingreso de inventario a la bodega principal

Cuando recibas material de la empresa, regístralo como ingreso para que quede en la bodega principal.

**Pasos:**
1. Ve a **Inventario → Ingresos** (o **Importar ingresos**).
2. Descarga la plantilla de ingresos.
3. Llena el Excel con: código del material y cantidad que recibiste.
4. Sube el archivo y revisa la vista previa.
5. Confirma el ingreso.

> Resultado: el material queda disponible en la bodega principal para ser asignado a técnicos.

---

## 5. Registrar técnicos y obras (instalaciones)

Cada técnico tiene su propia "bodega de técnico" (el material que le asignas). Cada obra o instalación es donde se hace el trabajo.

**Registrar un técnico:**
1. Ve a **Equipo → Técnicos**.
2. Pulsa **Agregar técnico**.
3. Escribe el nombre completo y, opcionalmente, el teléfono.
4. Guarda. El sistema crea automáticamente una bodega para ese técnico.

**Registrar una instalación u obra:**
1. Ve a **Más → Instalaciones** (o el menú correspondiente).
2. Pulsa **Agregar instalación**.
3. Escribe el código, nombre y dirección de la obra.
4. Guarda.

---

## 6. Asignar material a un técnico

Cuando un técnico necesita material para una obra, se lo asignas desde la bodega principal a su bodega personal.

**Pasos:**
1. Ve a **Inventario → Asignar** (o **Asignaciones**).
2. Elige el técnico.
3. Elige la instalación u obra (opcional pero recomendado).
4. Elige el material y escribe la cantidad.
5. Confirma la asignación.

> Ejemplo: si le asignas 6 m de manguera a Luz para la obra "Torre A", quedan 6 m en la bodega de Luz y se descuentan 6 m de la bodega principal.

---

## 7. Fotografiar bien una hoja de consumo

La calidad de la foto determina qué tan bien lee la inteligencia artificial. Sigue estos consejos:

| Consejo | Qué hacer |
|---------|-----------|
| **Luz** | Fotografía con luz natural o una lámpara fuerte. Evita la luz directa que haga reflejos sobre el papel. |
| **Plano** | Sostén el celular paralelo a la hoja. No la inclines ni la fotografíes desde un ángulo. |
| **Sin sombras** | Asegúrate de que tu sombra o la del celular no caigan sobre la hoja. |
| **Hoja completa** | Incluye todos los bordes del documento en la imagen. No cortes esquinas. |
| **Letra legible** | Escribe con bolígrafo oscuro y letra clara. Evita lápiz o colores muy claros. |
| **Un solo documento** | Una foto = una hoja. No incluyas otros papeles ni la mano en el encuadre. |

**Formatos aceptados:** JPEG, PNG, WebP, HEIC y PDF. Tamaño máximo: 15 MB por archivo.

---

## 8. Subir una hoja y revisar la lectura de la IA

**Pasos:**
1. Ve a **Hojas → Subir hojas** (o el botón de subir en el menú inferior).
2. Elige el técnico y, opcionalmente, la instalación y la fecha de la hoja.
3. Pulsa **Tomar foto** para usar la cámara, o **Elegir archivos** para subir una imagen o PDF ya guardada.
4. Espera a que el archivo se prepare y se suba.
5. El sistema enviará la hoja a la inteligencia artificial para leer los materiales y cantidades.
6. Cuando termine, verás la hoja en estado "Lista para revisión".

**Revisar la lectura:**
1. Abre la hoja desde el listado de hojas.
2. Verás el texto que leyó la IA y los materiales que asignó a cada línea.
3. Compara cada línea con la foto original (puedes abrir la foto original desde el detalle de la hoja).
4. Corrige errores: cambia el material, la cantidad o la unidad si la IA se equivocó.
5. Si una línea no se puede leer, puedes borrarla o escribirla manualmente.

> **Recuerda:** la IA propone, tú confirmas. Ningún cambio afecta el inventario hasta que confirmes la hoja.

---

## 9. Qué significan las alertas

El sistema te avisa con colores y textos cuando algo no cuadra:

| Color | Significado | Qué hacer |
|-------|-------------|-----------|
| 🟢 Verde | Todo correcto | Puedes confirmar sin preocupaciones. |
| 🟠 Ámbar | Advertencia | Revisa la línea. Puede ser una cantidad inusual o un material no identificado con certeza. |
| 🔴 Rojo | Error | Algo bloquea la confirmación (ej. material sin asignar, cantidad inválida, o el técnico no tiene suficiente stock). Debes corregirlo o reconocer explícitamente el riesgo antes de confirmar. |

Alertas comunes:
- **Material no identificado:** la IA no encontró el material en tu catálogo. Asígnalo manualmente.
- **Cantidad inválida:** la cantidad está vacía, es cero o negativa. Corrígela.
- **Stock insuficiente:** el técnico no tiene suficiente material en su bodega. Puedes asignarle más o reconocer que aceptas un saldo negativo (solo si estás seguro).
- **Regla incumplida:** si la hoja incluye un material que requiere otro (ej. una T de P a P requiere manguera), el sistema te avisa del material faltante.

---

## 10. Confirmar una hoja

Cuando hayas revisado todas las líneas y estés de acuerdo:

1. Reconoce las alertas si las hay (marca que las has visto y aceptas el riesgo).
2. Pulsa **Confirmar hoja**.
3. El sistema descontará los materiales de la bodega del técnico (y registrará el movimiento en el libro de inventario).

> **Importante:** una hoja confirmada no se puede editar. Si te equivocas, debes anularla (ver sección 12) y subir una hoja nueva.

---

## 11. Crear reglas de materiales dependientes

Algunos materiales siempre van juntos. Por ejemplo: si pones una "T de P a P" en una hoja, debería incluir también una manguera de cierto calibre.

**Para crear una regla:**
1. Ve a **Más → Reglas de materiales** en el celular, o a **Reglas** en el computador.
2. Pulsa **Agregar regla**.
3. Elige el material disparador (ej. "T de P a P").
4. Elige el material requerido (ej. "Manguera 1/2 pulgada").
5. Elige el modo:
   - **Mínimo fijo:** siempre se exige esa cantidad del material requerido, sin cuántas veces aparezca el disparador.
   - **Por unidad:** se exige la cantidad indicada multiplicada por la cantidad del material disparador.
6. Elige la severidad: **Advertencia** (avisa pero no bloquea) o **Error** (exige corregir antes de confirmar).
7. Guarda.

> Ejemplo: regla "Si hay T de P a P, debe haber al menos 1 m de manguera de 1/2 pulgada". Si la hoja tiene 2 tes y solo 1 m de manguera, el sistema te avisará que falta 1 m más.

---

## 12. Anular una hoja

Si confirmaste una hoja por error o necesitas deshacer un consumo:

1. Abre la hoja confirmada.
2. Pulsa **Anular hoja**.
3. Escribe el motivo (ej. "Doble registro", "Error de lectura").
4. Escribe la palabra **ANULAR** para confirmar que entiendes la acción.
5. Pulsa **Anular**.

> Resultado: el sistema crea movimientos de reversión que devuelven los materiales a la bodega del técnico. La hoja queda marcada como anulada y no se puede volver a confirmar. Para corregir, sube una hoja nueva.

---

## 13. Ver reportes y exportar a Excel

Puedes ver consumos por instalación, por técnico, por material, y el estado de inventario.

**Pasos:**
1. Ve a **Más → Reportes** en el celular, o a **Reportes** en el computador.
2. Elige el tipo de reporte. En el celular, pulsa **Filtros** para elegir el técnico o instalación (opcional) y el rango de fechas.
3. Pulsa **Consultar**.
4. Verás el resumen en pantalla (tarjetas en celular, tabla en computadora).
5. Para exportar, pulsa **Descargar Excel**. Se descargará un archivo con los datos filtrados.

---

## 14. Consejos de uso diario

- **Desde el celular:** usa el menú inferior para navegar rápido entre Inicio, Hojas, Inventario, Equipo y Más.
- **Stock bajo:** el sistema te avisa cuando un material en la bodega principal o de un técnico está bajo su mínimo configurado.
- **Duplicados:** si subes el mismo archivo dos veces, el sistema lo detecta y te pregunta si quieres crear una hoja nueva de todos modos.
- **Sin conexión:** si se va la luz o se corta el internet, verás un banner avisando. Las subidas se reintentan solas cuando recuperes la conexión.
- **Técnicos sin acceso:** los técnicos no inician sesión en la aplicación. Solo el contratista (usuario owner) accede.

---

## 15. Preguntas frecuentes

**¿La inteligencia artificial puede equivocarse?**
Sí. Por eso el sistema te obliga a revisar y confirmar cada hoja antes de que afecte el inventario.

**¿Qué pasa si no tengo internet?**
Verás un banner de "Sin conexión". La pantalla que tienes abierta sigue visible, pero no puedes subir hojas ni confirmar. Si abres otra pantalla o recargas, verás la página "Sin conexión": no se muestran datos guardados para que no uses saldos antiguos. Las subidas pendientes se reintentan solas al recuperar internet, siempre que no cierres ni recargues esa pantalla.

**¿Puedo borrar una hoja confirmada?**
No. Solo puedes anularla, lo que crea reversiones de los movimientos. Esto mantiene el historial completo para auditoría.

**¿Los técnicos pueden ver la aplicación?**
No en el MVP. Los técnicos son entidades que tú registras; ellos entregan las hojas manuscritas físicamente.

**¿Dónde se guardan las fotos de las hojas?**
En un almacenamiento privado de Supabase, asociado a tu organización. Solo tú puedes acceder a ellas a través de la aplicación.

---

¿Algo no quedó claro? Contacta al responsable de soporte técnico registrado en el documento de entrega.
