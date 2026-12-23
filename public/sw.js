"use strict";

// Service worker mínimo para inv-contratista PWA.
// Solo precacha recursos estáticos y la página de sin conexión.
// Nunca cachea datos de negocio (/api/*, Storage de Supabase, hojas).

const CACHE_NAME = "inv-contratista-v1";
const STATIC_ASSETS = [
  "/",
  "/offline",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/icon-180.png",
  "/favicon.ico",
];

// Rutas que nunca deben cachearse (datos de negocio)
const BUSINESS_PREFIXES = ["/api/", "/storage/v1/object/"];

function isBusinessRequest(url) {
  return BUSINESS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

// Instalación: precache estáticos
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Activación: limpia caches antiguos
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: estáticos primero, red primero para lo demás, fallback offline
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // No interceptar peticiones de negocio ni de otros orígenes
  if (isBusinessRequest(url) || url.origin !== self.location.origin) {
    return;
  }

  // Navegación (documentos): red primero, fallback offline
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match("/offline").then((response) => response || Response.error())
      )
    );
    return;
  }

  // Recursos estáticos: cache primero
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        // Solo cachear GET exitosos de mismo origen y no-negocio
        if (
          response &&
          response.status === 200 &&
          response.type === "basic" &&
          event.request.method === "GET"
        ) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      });
    })
  );
});
