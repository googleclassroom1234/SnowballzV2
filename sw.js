// Snowballz proxy worker schema refresh: 2026-12-22-v3
// Keep normal Snowballz pages and game assets completely independent
// from proxy initialization. Only requests under /scramjet/ use Scramjet.
// Ultraviolet's legacy /service/ route is loaded only when requested.
importScripts("./scramjet-engine/scramjet-all.js");

const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker();
let ultraviolet = null;

const scramjetPrefix = new URL("./scramjet/", self.location.href).pathname;
const ultravioletPrefix = new URL("./ultraviolet/service/", self.location.href).pathname;

function getUltraviolet() {
  if (ultraviolet) return ultraviolet;
  importScripts(
    "./ultraviolet/uv.bundle.js",
    "./ultraviolet/uv.config.js",
    "./ultraviolet/uv.sw.js"
  );
  if (typeof UVServiceWorker !== "function") {
    throw new Error("Ultraviolet service worker failed to initialize");
  }
  ultraviolet = new UVServiceWorker();
  return ultraviolet;
}

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    console.log("[Snowballz SW] Activated and claimed clients");
  })());
});

async function handleProxyRequest(event) {
  const requestUrl = new URL(event.request.url);

  if (requestUrl.pathname.startsWith(ultravioletPrefix)) {
    const uv = getUltraviolet();
    console.log("[Snowballz SW] Ultraviolet handling:", event.request.url);
    return uv.fetch(event);
  }

  await scramjet.loadConfig();
  if (!scramjet.route(event)) {
    return fetch(event.request);
  }

  console.log("[Snowballz SW] Scramjet handling:", event.request.url);
  return scramjet.fetch(event);
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  // Never intercept third-party requests.
  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/__sw_test__")) {
    event.respondWith(new Response("SNOWBALLZ_SERVICE_WORKER_WORKS", {
      headers: { "Content-Type": "text/plain" }
    }));
    return;
  }

  // Game pages, game assets, catalog files, images, and all other ordinary
  // same-origin requests must not depend on the proxy engine being ready.
  if (!url.pathname.startsWith(scramjetPrefix) &&
      !url.pathname.startsWith(ultravioletPrefix)) {
    return;
  }

  event.respondWith(handleProxyRequest(event));
});
