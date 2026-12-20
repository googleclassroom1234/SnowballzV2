
/*
 * Snowballz Scramjet Proxy Loader
 * Fallback order: public WISP servers first, Anura next, Snowballz Render (own server) last
 * Compatible with Snowballz browser tabs and homepage UI.
 */

(() => {
  const BASE = new URL("./", import.meta.url);
  const PATH = value => new URL(value, BASE).href;

  const CONFIG = {
    prefix: BASE.pathname + "scramjet/",

    // Prefer Snowballz's own WISP endpoint first; it was previously confirmed
    // active in the live site. Public endpoints remain as fallbacks.
    wispServers: [
      "wss://snowballzv2.onrender.com/",
      "wss://anura.pro/wisp/",
      "wss://webmc.xyz/api/wisp",
      "wss://holyunblocker.org/wisp/",
      "wss://fern.best/wisp/",
      "wss://eu-central.wisp.q13x.com/",
      "wss://se-asia.wisp.q13x.com/",
      "wss://us-east.wisp.q13x.com/",
      "wss://wisp.webmc.xyz/"
    ],

    transport: "libcurl",

    files: {
      wasm: BASE.pathname + "scramjet-engine/scramjet.wasm",
      all: BASE.pathname + "scramjet-engine/scramjet-all.js",
      sync: BASE.pathname + "scramjet-engine/scramjet-sync.js"
    },

    engine: PATH("scramjet-engine/scramjet.js"),
    worker: PATH("sw.js"),
    scope: BASE.pathname,
    muxWorker: PATH("bare-mux/bare-mux-worker.js")
  };

  let controller;
  let connection;
  let activeWisp = null;
  let activeFrame = null;
  let ready = false;
  let initialization = null;
  let loadCallback = null;

  const listeners = new Set();
  const frames = new WeakMap();
  const mountedFrames = new Set();

  function report(state, detail = {}) {
    const status = { state, detail, activeWisp, ready };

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
      script.onerror = () =>
        reject(new Error("Bare-Mux failed to load"));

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

      await navigator.serviceWorker.ready;

      if (!navigator.serviceWorker.controller) {
        const controlled = await new Promise(resolve => {
          let settled = false;
          const finish = value => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            navigator.serviceWorker.removeEventListener("controllerchange", onChange);
            resolve(value);
          };
          const onChange = () => { if (navigator.serviceWorker.controller) finish(true); };
          const timeout = setTimeout(() => finish(false), 20000);
          navigator.serviceWorker.addEventListener("controllerchange", onChange);
          onChange();
        });
        if (!controlled) {
          const reloadKey = "snowballz.sw.first-control-reload";
          let alreadyReloaded = false;
          try { alreadyReloaded = sessionStorage.getItem(reloadKey) === "1"; if (!alreadyReloaded) sessionStorage.setItem(reloadKey, "1"); } catch (error) {}
          if (!alreadyReloaded) { location.reload(); return new Promise(() => {}); }
          throw new Error("Service worker still cannot control this page after one reload.");
        }
      }
      try { sessionStorage.removeItem("snowballz.sw.first-control-reload"); } catch (error) {}
      if (!navigator.serviceWorker.controller) throw new Error("Page is not controlled by the service worker.");

      console.log(
        "[Snowballz Proxy] Worker controlling page:",
        navigator.serviceWorker.controller.scriptURL
      );

      connection = new window._0zzl94._ak44v7(
        CONFIG.muxWorker
      );

      let lastError;

      const preferred = (() => { try { return localStorage.getItem("snowballz.proxy.server"); } catch (_) { return null; } })();
      const orderedServers = preferred && preferred !== "auto" && CONFIG.wispServers.includes(preferred)
        ? [preferred, ...CONFIG.wispServers.filter(server => server !== preferred)]
        : CONFIG.wispServers;

      for (const server of orderedServers) {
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

  function getContainer(target) {
    return typeof target === "string"
      ? document.querySelector(target)
      : target;
  }

  // Each Snowballz tab gets its own iframe.
  function mount(target) {
    const container = getContainer(target);

    if (!container) {
      throw new Error("Proxy container was not found");
    }

    let frame = frames.get(container);

    if (!frame) {
      frame = document.createElement("iframe");

      frame.id = "ck-proxy-frame-" + mountedFrames.size;
      frame.title = "Snowballz Browser";

      frame.setAttribute(
        "allow",
        "autoplay; fullscreen; clipboard-read; clipboard-write"
      );

      frame.setAttribute("loading", "eager");

      Object.assign(frame.style, {
        width: "100%",
        height: "100%",
        minHeight: "400px",
        border: "0",
        display: "block",
        background: "#000"
      });

      frame.addEventListener("load", () => {
        const url = frame.dataset.proxyUrl;
        if (!url || !loadCallback) return;

        try {
          loadCallback(url, container);
        } catch (error) {
          console.error("[Snowballz Proxy] Load callback:", error);
        }
      });

      frames.set(container, frame);
      mountedFrames.add(frame);
    }

    if (frame.parentElement !== container) {
      container.appendChild(frame);
    }

    activeFrame = frame;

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

    let frame;

    if (target) {
      frame = mount(target);
    } else {
      frame = activeFrame;
    }

    if (!frame) {
      throw new Error("Mount the proxy browser before navigating");
    }

    const url = normalizeUrl(input);
    if (!url) return;

    const encoded = controller.encodeUrl(url);

    frame.dataset.proxyUrl = url;
    frame.src = encoded;

    report("navigating", { url });

    return encoded;
  }

  function setActiveContainer(target) {
    const container = getContainer(target);
    if (!container) return;

    const frame = frames.get(container);
    if (frame) activeFrame = frame;
  }

  function back() {
    try {
      activeFrame?.contentWindow?.history.back();
    } catch (error) {
      console.warn("[Snowballz Proxy] Back:", error);
    }
  }

  function forward() {
    try {
      activeFrame?.contentWindow?.history.forward();
    } catch (error) {
      console.warn("[Snowballz Proxy] Forward:", error);
    }
  }

  function reload() {
    try {
      activeFrame?.contentWindow?.location.reload();
    } catch (error) {
      console.warn("[Snowballz Proxy] Reload:", error);
    }
  }

  async function reconnect() {
    ready = false;
    initialization = null;
    activeWisp = null;

    return initialize();
  }

  async function setServer(server) {
    if (server === "auto") {
      try { localStorage.setItem("snowballz.proxy.server", "auto"); } catch (_) {}
      return reconnect();
    }
    if (!CONFIG.wispServers.includes(server)) throw new Error("Unknown WISP server");
    if (!ready || !connection) await initialize();
    report("switching-server", { server });
    await connection.setTransport(PATH("transport/" + CONFIG.transport + ".mjs"), [{ wisp: server }]);
    activeWisp = server;
    try { localStorage.setItem("snowballz.proxy.server", server); } catch (_) {}
    report("ready", { server });
    return getStatus();
  }

  // Public Scramjet API.
  window.SnowballzProxy = {
    init: initialize,
    mount,
    navigate,
    reconnect,
    setServer,
    getServers() { return CONFIG.wispServers.slice(); },
    setActiveContainer,

    getStatus() {
      return {
        ready,
        activeWisp,
        frame: activeFrame
      };
    },

    onStatus(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    }
  };

  // Compatibility API expected by the existing Snowballz homepage.
  const engine = {
    ensureReady: initialize,

    open(url, container) {
      return navigate(url, container);
    },

    setActiveContainer,

    onload(callback) {
      loadCallback = callback;
    },

    back,
    forward,
    reload
  };

  Object.defineProperty(engine, "ready", {
    get() {
      return initialization || Promise.resolve(
        window.SnowballzProxy
      );
    }
  });

  window.snowballzEngine = engine;

  // Start the proxy.
  initialize().catch(error => {
    console.error("[Snowballz Proxy] Startup failed:", error);
  });
})();
