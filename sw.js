// Keep the active Scramjet worker lightweight. Ultraviolet is loaded only
// if a request actually targets its legacy /service/ route.
importScripts("./scramjet-engine/scramjet-all.js");

const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker();
let ultraviolet = null;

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

async function handleRequest(event) {
  const url = event.request.url;

  const requestUrl = new URL(url);
  const uvPrefix = new URL("./ultraviolet/service/", self.location.href).pathname;
  if (requestUrl.pathname.startsWith(uvPrefix)) {
    const uv = getUltraviolet();
    console.log("[Snowballz SW] Ultraviolet handling:", url);
    return uv.fetch(event);
  }

  await scramjet.loadConfig();
  const matches = scramjet.route(event);

  console.log("[Snowballz SW] Fetch:", {
    url,
    matches,
    method: event.request.method
  });

  if (!matches) return fetch(event.request);

  console.log("[Snowballz SW] Scramjet handling:", url);
  return scramjet.fetch(event);
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith("/__sw_test__")) {
    event.respondWith(new Response("SNOWBALLZ_SERVICE_WORKER_WORKS", {
      headers: { "Content-Type": "text/plain" }
    }));
    return;
  }

  event.respondWith(handleRequest(event));
});
