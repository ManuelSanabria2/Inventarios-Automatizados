import { createClient } from "@/lib/supabase/client";
import { getPublicEnv } from "@/lib/env.public";
import { bucket, UploadError } from "@/lib/domain/sheet-files";

export async function uploadObject(
  path: string,
  body: Blob,
  progress: (percent: number) => void
) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } =
    getPublicEnv();
  const {
    data: { session },
  } = await createClient().auth.getSession();
  if (!session)
    throw new UploadError("Inicia sesión de nuevo para subir archivos.");
  // XHR proporciona progreso real de subida. La ruta solo contiene UUID
  // verificados y nombres fijos, nunca el nombre que suministra el teléfono.
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(
      "POST",
      url.replace(/\/$/, "") + "/storage/v1/object/" + bucket + "/" + path
    );
    request.setRequestHeader("Authorization", "Bearer " + session.access_token);
    request.setRequestHeader("apikey", key);
    request.setRequestHeader(
      "Content-Type",
      body.type === "image/jpeg" ? "image/jpeg" : "application/pdf"
    );
    request.setRequestHeader("x-upsert", "false");
    request.timeout = 120000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded * 100) / event.total));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) return resolve();
      // El servidor pudo guardar los bytes antes de perder la respuesta.
      // Nunca se reemplaza el objeto. La acción comprobará la ruta, tamaño y MIME.
      if (
        request.status === 409 ||
        (request.status === 400 &&
          /Duplicate|already exists/i.test(request.responseText))
      )
        return resolve();
      if (request.status === 413)
        return reject(
          new UploadError("El archivo supera el límite de Storage.")
        );
      const retryable =
        request.status === 408 ||
        request.status === 429 ||
        request.status >= 500;
      reject(
        new UploadError(
          retryable
            ? "El almacenamiento no respondió. Inténtalo de nuevo."
            : "No se pudo guardar el archivo. Verifica tu sesión y los permisos.",
          retryable
        )
      );
    };
    request.onerror =
      request.onabort =
      request.ontimeout =
        () =>
          reject(
            new UploadError(
              "Se interrumpió la conexión. Reintenta la subida.",
              true
            )
          );
    request.send(body);
  });
}
