
/*
 * Snowballz Scramjet Proxy Loader
 * Primary: Render
 * Backup: Anura
 */

(() => {
  const BASE = new URL("./", import.meta.url);
  const PATH = value => new URL(value, BASE).href;

  const CONFIG = {
    prefix: PATH("scramjet/"),

    wispServers: [
      "wss://snowballzv2.onrender.com/",
      "wss://anura.pro/wisp/"
    ],

    transport: "libcurl",

    files: {
      wasm: PATH("scramjet-engine/scramjet.wasm"),
      all: PATH("scramjet-engine/scramjet-all.js"),
      sync: PATH("scramjet-engine/scramjet-sync.js")
    },

    engine: PATH("scramjet-engine/scramjet.js"),
    worker: PATH("sw.js"),
    scope: BASE.pathname,
    muxWorker: PATH("bare-mux/bare-mux-worker.js")
  };

  let controller;
  let connection;
  let activeWisp = null;
  let frame = null;
  let ready = false;
  let initialization = null;

  const listeners = new Set();

  function report(state, detail = {}) {
    const status = {
      state,
      detail,
      activeWisp,
      ready
    };

    console.info("[Snowballz Proxy]", status);

    listeners.forEach(callback => {
      try {
        callback(status);
      } catch (error) {
        console.error(error);
      }
    });

    document.documentElement.dataset.proxyState = state;
  }

  async function loadBareMux() {
    if (window._0zzl94?._ak44v7) return;

    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = PATH("bare-mux/bare-mux.js");
      script.onload = resolve;
      script.onerror = () => reject(
        new Error("Bare-Mux failed to load")
      );
      document.head.appendChild(script);
    });

    if (!window._0zzl94?._ak44v7) {
      throw new Error("Bare-Mux constructor unavailable");
    }
  }

  
async function initialize() {
  if (ready) return window.SnowballzProxy;
  if (initialization) return initialization;

  initialization = (async () => {
    report("initializing");

    await loadBareMux();
    await import(CONFIG.engine);

    const { ScramjetController } =
      window.$scramjetLoadController();

    controller = new ScramjetController({
      prefix: CONFIG.prefix,
      files: CONFIG.files
    });

    await controller.init();

    report("registering-service-worker");

    await navigator.serviceWorker.register(
      CONFIG.worker,
      { scope: CONFIG.scope }
    );

    const registration = await navigator.serviceWorker.ready;

    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error(
            "Service worker did not take control. Reload Snowballz."
          ));
        }, 15000);

        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => {
            clearTimeout(timeout);
            resolve();
          },
          { once: true }
        );

        if (navigator.serviceWorker.controller) {
          clearTimeout(timeout);
          resolve();
        }
      });
    }

    if (!navigator.serviceWorker.controller) {
      throw new Error("Page is not controlled by the service worker.");
    }

    console.log(
      "[Snowballz Proxy] Worker controlling page:",
      navigator.serviceWorker.controller.scriptURL
    );

    connection = new window._0zzl94._ak44v7(
      CONFIG.muxWorker
    );

    let lastError;

    for (const server of CONFIG.wispServers) {
      try {
        report("connecting", { server });

        await connection.setTransport(
          PATH("transport/" + CONFIG.transport + ".mjs"),
          [{ wisp: server }]
        );

        activeWisp = server;
        break;
      } catch (error) {
        lastError = error;
        report("server-failed", {
          server,
          error: error.message
        });
      }
    }

    if (!activeWisp) {
      throw lastError || new Error("All WISP servers failed");
    }

    ready = true;
    document.documentElement.dataset.proxyReady = "true";

    report("ready", { server: activeWisp });

    return window.SnowballzProxy;
  })();

  try {
    return await initialization;
  } catch (error) {
    initialization = null;
    ready = false;
    report("error", { message: error.message });
    console.error("[Snowballz Proxy]", error);
    throw error;
  }
}
      await controller.init();

      report("registering-service-worker");

      await navigator.serviceWorker.register(
        CONFIG.worker,
        { scope: CONFIG.scope }
      );

await navigator.serviceWorker.register(
  CONFIG.worker,
  { scope: CONFIG.scope }
);

await navigator.serviceWorker.ready;

if (!navigator.serviceWorker.controller) {
  location.reload();
  await new Promise(() => {});
}

await navigator.serviceWorker.ready;

if (!navigator.serviceWorker.controller) {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(
        "Service worker has not taken control. Reload this page and try again."
      ));
    }, 15000);

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        clearTimeout(timeout);
        resolve();
      },
      { once: true }
    );

    if (navigator.serviceWorker.controller) {
      clearTimeout(timeout);
      resolve();
    }
  });
}
      connection = new window._0zzl94._ak44v7(
        CONFIG.muxWorker
      );

      let lastError;

      for (const server of CONFIG.wispServers) {
        try {
          report("connecting", { server });

          await connection.setTransport(
            PATH("transport/" + CONFIG.transport + ".mjs"),
            [{ wisp: server }]
          );

          activeWisp = server;
          break;
        } catch (error) {
          lastError = error;
          report("server-failed", {
            server,
            error: error.message
          });
        }
      }

      if (!activeWisp) {
        throw lastError || new Error("All WISP servers failed");
      }

      ready = true;

      document.documentElement.dataset.proxyReady = "true";

      report("ready", { server: activeWisp });

      return window.SnowballzProxy;
    })();

    try {
      return await initialization;
    } catch (error) {
      initialization = null;
      ready = false;
      report("error", { message: error.message });
      console.error("[Snowballz Proxy]", error);
      throw error;
    }
  }

  function mount(target) {
    const container = typeof target === "string"
      ? document.querySelector(target)
      : target;

    if (!container) {
      throw new Error("Proxy container was not found");
    }

    if (!frame) {
      frame = document.createElement("iframe");
      frame.id = "ck-proxy-frame";
      frame.title = "Snowballz Browser";

      frame.setAttribute(
        "allow",
        "autoplay; fullscreen; clipboard-read; clipboard-write"
      );

      Object.assign(frame.style, {
        width: "100%",
        height: "100%",
        minHeight: "400px",
        border: "0",
        display: "block",
        background: "#000"
      });
    }

    if (frame.parentElement !== container) {
      container.appendChild(frame);
    }

    return frame;
  }

  function normalizeUrl(input) {
    const value = String(input || "").trim();

    if (!value) return null;

    if (/^https?:\/\//i.test(value)) return value;

    if (value.startsWith("//")) return "https:" + value;

    if (/^[^\s]+\.[^\s]+$/.test(value)) {
      return "https://" + value;
    }

    return "https://duckduckgo.com/?q=" +
      encodeURIComponent(value);
  }

  async function navigate(input, target) {
    await initialize();

    if (target) mount(target);

    if (!frame) {
      throw new Error("Mount the proxy browser before navigating");
    }

    const url = normalizeUrl(input);
    if (!url) return;

    const encoded = controller.encodeUrl(url);

    frame.src = encoded;

    report("navigating", { url });

    return encoded;
  }

  async function reconnect() {
    ready = false;
    initialization = null;
    activeWisp = null;

    return initialize();
  }

  window.SnowballzProxy = {
    init: initialize,
    mount,
    navigate,
    reconnect,

    getStatus() {
      return {
        ready,
        activeWisp,
        frame
      };
    },

    onStatus(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    }
  };

  initialize().catch(error => {
    console.error("[Snowballz Proxy] Startup failed:", error);
  });
})();
