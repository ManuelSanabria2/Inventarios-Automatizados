export const readingMessages = {
  AI_TIMEOUT: "Se agotó el tiempo de lectura. Vuelve a intentarlo.",
  AI_INVALID_RESPONSE:
    "No se pudo interpretar la lectura. Reintenta o sube una imagen más clara.",
  AI_QUOTA: "Se agotó la cuota de lectura. Intenta más tarde.",
  AI_UNAVAILABLE:
    "El servicio de lectura no está disponible. Intenta más tarde.",
  DOWNLOAD_FAILED:
    "No se pudo descargar o verificar el archivo original. Reintenta la lectura.",
  MATCH_FAILED:
    "No se pudo consultar el catálogo. Vuelve a intentar la lectura.",
  SAVE_FAILED: "No se pudo guardar la lectura. Vuelve a intentarlo.",
};

// Admitir mensajes de versiones anteriores solo si los conocemos.
export function readingFailure(value: string | null) {
  if (value && Object.hasOwn(readingMessages, value))
    return readingMessages[value as keyof typeof readingMessages];
  return (
    Object.values(readingMessages).find((message) => message === value) ??
    "No se pudo leer esta hoja. Vuelve a intentarlo o sube otra foto."
  );
}
