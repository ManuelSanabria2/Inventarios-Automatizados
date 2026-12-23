export function contentPolicy(
  supabaseUrl: string,
  nonce: string,
  development: boolean
) {
  const endpoint = new URL(supabaseUrl);
  if (!["https:", "http:"].includes(endpoint.protocol))
    throw new Error("URL de Supabase inválida.");
  const origin = endpoint.origin;
  const socket = origin.replace(/^http/, "ws");
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'nonce-" +
      nonce +
      "' 'strict-dynamic' 'wasm-unsafe-eval'" +
      (development ? " 'unsafe-eval'" : ""),
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: " + origin,
    "font-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "connect-src 'self' blob: " +
      origin +
      " " +
      socket +
      (development ? " ws://localhost:* ws://127.0.0.1:*" : ""),
  ].join("; ");
}
