# Evaluación de la lectura de hojas

La evaluación compara líneas de consumo. Funciona sin Supabase. No crea hojas ni modifica existencias.

## Probar ahora sin credenciales

Desde la raíz, con Node 24 y las dependencias instaladas con `npm ci`, ejecuta `npm run eval`. Si `eval/samples/` está vacío se usan dos PDF ficticios de [examples](./examples) y las lecturas simuladas `*.mock.json`, validadas con el mismo Zod que en producción. Para forzar esta prueba sin enviar nada usa `npm run eval -- --demo`.

La primera hoja tiene tres aciertos. La segunda contiene cuatro errores preparados para probar el informe. Entre las dos se encuentran 5 de 6 líneas, con 4 de 5 cantidades correctas. Esto prueba la aritmética. **No es una medida del modelo.**

## Preparar una medición real

1. Consigue autorización para procesar los documentos con Gemini. Quita nombres, firmas y otros datos innecesarios antes de preparar los archivos. Las carpetas locales pueden sincronizarse con OneDrive aunque estén ignoradas por Git. Usa un espacio autorizado.
2. Reúne al menos 20 hojas distintas. Incluye varios técnicos, caligrafías, cámaras, escaneos multipágina, fracciones, tachones, decimales con coma, materiales repetidos y fotos oscuras, movidas, recortadas o inclinadas. Conserva también las difíciles. Reserva parte del conjunto para verificar cambios sin ajustarlos sobre esas mismas hojas.
3. Guarda copias en `eval/samples/` como PDF, JPG, JPEG o PNG. Usa nombres neutros únicos, por ejemplo `obra-01.jpg`. No pongas muestras reales en `examples/`. La aplicación comprime las fotos. Para comparar el mismo caso usa el archivo ya preparado para Storage.
4. Antes de consultar a Gemini, transcribe cada hoja a mano en UTF-8 en `eval/ground_truth/obra-01.json`. Se admite también `obra-01.jpg.json` con preferencia cuando hay dos extensiones para el mismo nombre. El script comprueba todas las referencias antes de enviar el primer archivo.
5. Marca `legible` según lo que puede leer una persona sin adivinar materiales o cantidades. La marca es opcional. Solo el valor explícito `true` entra en el subtotal de legibles. Pide a otra persona que compruebe las cantidades dudosas.
6. Conserva cada línea en su orden original y repite las duplicadas. Escribe la cantidad numérica con punto. Usa `null` para cantidad o unidad desconocida. El encabezado sirve para referencia y no recibe puntuación.

### Plantilla de referencia

```json
{
  "legible": true,
  "header": {
    "technician_name": null,
    "installation_reference": "OB-01",
    "date_text": "18/12",
    "notes": null
  },
  "lines": [
    { "description": "Tubería PVC 1/2\"", "quantity": 2, "unit": "m" },
    { "description": "Manguera azul", "quantity": 1.5, "unit": "m" }
  ]
}
```

## Ejecutar con Gemini

Configura `GEMINI_API_KEY` y opcionalmente `GEMINI_MODEL` en `.env.local` o en el entorno. Este proceso no necesita las variables de Supabase. Las peticiones reales consumen cuota y pueden generar costos.

- `npm run eval -- --live-examples` envía solo los dos PDF ficticios a Gemini.
- `npm run eval -- --real` exige muestras propias y evita confundir un directorio vacío con una evaluación real.
- `npm run eval` con muestras propias usa Gemini automáticamente. Se llama a `extractSheet` con los bytes originales, máximo dos hojas en paralelo y cuatro segundos entre inicios. Ante cuota agotada se suspenden las nuevas llamadas. La única reparación posible de formato es interna a cada extracción.
- `npm run eval -- --real --catalog catalog.xlsx` acepta el parámetro. La aplicación ya resuelve líneas con el catálogo de Supabase. La evaluación local aún no abre el Excel ni calcula la tasa de material correcto. Queda pendiente suministrar candidatos equivalentes a `match_materials` y el código esperado para cada línea.

## Leer el informe

Abre el Markdown más reciente de `eval/reports/`, nombrado por fecha y hora UTC. Contiene texto sensible. No lo publiques ni lo envíes por Git. Si aparece **ejecución incompleta**, resuelve la causa y repite la corrida. Se cuentan las líneas esperadas de una hoja fallida como omitidas para no inflar los resultados.

| Indicador   | Cálculo                                          | Pregunta                     |
| ----------- | ------------------------------------------------ | ---------------------------- |
| Recall      | Encontradas / reales                             | ¿Cuánto dejó por fuera?      |
| Precisión   | Encontradas / leídas                             | ¿Cuánto agregó de más?       |
| Cantidad    | Cantidades correctas / encontradas               | ¿Leyó bien el número?        |
| Descripción | Descripciones normalizadas iguales / encontradas | ¿Transcribió bien el nombre? |

Cada línea se usa una sola vez. Se aplica la versión local de `normalize_text`, contrastada con los ejemplos SQL. Se priorizan descripciones exactas y luego las de similitud de edición de al menos 0,80 con los mismos números y medidas. La similitud es uno menos la distancia de Levenshtein dividida por la longitud mayor. Con más de 512 caracteres se exige igualdad. Los empates siguen el orden de la hoja. Las cantidades no ayudan al emparejamiento. Esto evita premiar por anticipado una cantidad acertada. Revisa los pares dudosos, sobre todo descripciones casi idénticas y repeticiones desordenadas.

Las cantidades se comparan con tolerancia inferior a 0,0005. Dos cantidades desconocidas cuentan como iguales. Una unidad discrepante se informa por separado. Los totales suman las líneas de todas las hojas antes de dividir. El guion indica que no hay denominador. Las omisiones, extras y discrepancias muestran lo esperado y lo leído.

## Decisión propuesta, pendiente de tu confirmación

En las **hojas reales legibles**, exigir simultáneamente **recall ≥ 90 %** y **exactitud de cantidad ≥ 90 %**. Revisar también precisión, errores de unidad, medidas confundidas y resultados de las fotos malas. Estos umbrales son para evaluar el enfoque y no cambian los ajustes de la organización.

Si alguno queda por debajo del umbral, revisar los errores concretos, ajustar el prompt, comparar otro `GEMINI_MODEL` sobre las mismas hojas, exigir mejores fotos o aumentar la revisión humana. Modificar una variable por corrida. Verificar el cambio en las hojas reservadas y conservar el informe de cada versión. Toda salida sigue requiriendo confirmación humana antes de descontar material.
