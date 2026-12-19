
importScripts("./scramjet-engine/scramjet-all.js");

const { ScramjetServiceWorker } = $scramjetLoadWorker();
const scramjet = new ScramjetServiceWorker();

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
  await scramjet.loadConfig();

  const url = event.request.url;
  const matches = scramjet.route(event);

  console.log("[Snowballz SW] Fetch:", {
    url,
    matches,
    method: event.request.method
  });

  if (!matches) {
    return fetch(event.request);
  }

  console.log("[Snowballz SW] Scramjet handling:", url);

  return scramjet.fetch(event);
}

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  event.respondWith(handleRequest(event));
});
