
/*
 * Snowballz Scramjet Proxy Loader
 * Primary WISP: Render
 * Backup WISP: Anura
 *
 * Load with:
 * <script type="module" src="./proxy-loader.js"></script>
 */

(() => {
  const BASE = new URL("./", import.meta.url);
  const PATH = (value) => new URL(value, BASE).href;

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
    serviceWorker: PATH("sw.js"),
    serviceWorkerScope: BASE.pathname,
    bareMuxScript: PATH("bare-mux/bare-mux.js"),
    bareMuxWorker: PATH("bare-mux/bare-mux-worker.js")
  };

  let controller = null;
  let connection = null;
  let activeWisp = null;
  let activeTransport = CONFIG.transport;
  let isReady = false;
  let frame = null;
  let initialization = null;

  const listeners = new Set();

  function report(state, detail = {}) {
    const event = {
      state,
      detail,
      activeWisp,
      activeTransport,
      ready: isReady
    };

    console.info("[Snowballz Proxy]", state, detail);

    for (const callback of listeners) {
      try {
        callback(event);
      } catch (error) {
        console.warn("[Snowballz Proxy] Listener error:", error);
      }
    }
  }

  function loadClassicScript(src) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        script => script.src === src
      );

      if (existing) {
        if (existing.dataset.loaded === "true") {
          resolve();
          return;
        }

        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error("Could not load " + src)),
          { once: true }
        );
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.async = true;

      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };

      script.onerror = () => {
        reject(new Error("Could not load " + src));
      };

      document.head.appendChild(script);
    });
  }

  async function loadBareMux() {
    if (
      window.BareMux?.BareMuxConnection ||
      window._0zzl94?._ak44v7
    ) {
      return;
    }

    await loadClassicScript(CONFIG.bareMuxScript);

    if (
      !window.BareMux?.BareMuxConnection &&
      !window._0zzl94?._ak44v7
    ) {
      throw new Error(
        "Bare-Mux loaded, but its connection constructor was not found."
      );
    }
  }

  function createConnection() {
    if (window.BareMux?.BareMuxConnection) {
      return new window.BareMux.BareMuxConnection(
        CONFIG.bareMuxWorker
      );
    }

    // Compatibility with the constructor used by the supplied
    // Scramjet STATIC build.
    if (window._0zzl94?._ak44v7) {
      return new window._0zzl94._ak44v7(
        CONFIG.bareMuxWorker
      );
    }

    throw new Error("Bare-Mux connection constructor is unavailable.");
  }

  function transportPath(method) {
    return PATH("transport/" + method + ".mjs");
  }

  async function setWisp(url) {
    report("connecting", { server: url });

    await connection.setTransport(
      transportPath(activeTransport),
      [{ wisp: url }]
    );

    activeWisp = url;

    document.documentElement.dataset.activeWisp = url;
    document.documentElement.dataset.activeTransport = activeTransport;

    report("connected", { server: url });
  }

  async function connectWithFallback() {
    let lastError = null;

    for (const server of CONFIG.wispServers) {
      try {
        await setWisp(server);
        return server;
      } catch (error) {
        lastError = error;

        report("server-failed", {
          server,
          error: error?.message || String(error)
        });

        console.warn(
          "[Snowballz Proxy] WISP failed; trying next server:",
          server,
          error
        );
      }
    }

    throw new Error(
      "All WISP servers failed. " +
      (lastError?.message || "No connection could be established.")
    );
  }

  async function initialize() {
    if (isReady) return window.SnowballzProxy;
    if (initialization) return initialization;

    initialization = (async () => {
      report("initializing");

      if (!("serviceWorker" in navigator)) {
        throw new Error("This browser does not support service workers.");
      }

      await loadBareMux();

      report("loading-engine");
      await import(CONFIG.engine);

      if (typeof window.$scramjetLoadController !== "function") {
        throw new Error(
          "Scramjet controller loader was not found. Check scramjet-engine files."
        );
      }

      const { ScramjetController } =
        window.$scramjetLoadController();

      if (!ScramjetController) {
        throw new Error("ScramjetController is unavailable.");
      }

      controller = new ScramjetController({
        prefix: CONFIG.prefix,
        files: CONFIG.files
      });

      report("initializing-engine");
      await controller.init();

      report("registering-service-worker");

      await navigator.serviceWorker.register(
        CONFIG.serviceWorker,
        { scope: CONFIG.serviceWorkerScope }
      );

      await navigator.serviceWorker.ready;

      report("initializing-transport");

      connection = createConnection();

      await connectWithFallback();

      isReady = true;

      document.documentElement.dataset.proxyReady = "true";

      report("ready", {
        server: activeWisp,
        transport: activeTransport
      });

      return window.SnowballzProxy;
    })();

    try {
      return await initialization;
    } catch (error) {
      isReady = false;
      initialization = null;

      document.documentElement.dataset.proxyReady = "false";

      report("error", {
        message: error?.message || String(error)
      });

      console.error("[Snowballz Proxy] Initialization failed:", error);
      throw error;
    }
  }

  function normalizeUrl(input) {
    const value = String(input || "").trim();

    if (!value) return null;

    if (/^https?:\/\//i.test(value)) return value;

    if (value.startsWith("//")) {
      return "https:" + value;
    }

    if (/^[^\s]+\.[^\s]+$/.test(value)) {
      return "https://" + value;
    }

    return "https://duckduckgo.com/?q=" +
      encodeURIComponent(value);
  }

  function mount(target) {
    const container = typeof target === "string"
      ? document.querySelector(target)
      : target;

    if (!container) {
      throw new Error(
        "Proxy container not found. Check the selector passed to mount()."
      );
    }

    if (!frame) {
      frame = document.createElement("iframe");
      frame.id = "snowballz-proxy-frame";
      frame.title = "Snowballz Proxy";
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
      );
      frame.setAttribute("allow", "autoplay; fullscreen");

      Object.assign(frame.style, {
        display: "block",
        width: "100%",
        height: "100%",
        minHeight: "100%",
        border: "0",
        background: "#000"
      });

      container.appendChild(frame);
    } else if (frame.parentElement !== container) {
      container.appendChild(frame);
    }

    return frame;
  }

  async function navigate(input, target) {
    await initialize();

    if (target) mount(target);

    if (!frame) {
      throw new Error(
        "No proxy iframe exists. Call SnowballzProxy.mount(container) first."
      );
    }

    const url = normalizeUrl(input);
    if (!url) return;

    const encoded = controller.encodeUrl(url);

    frame.src = encoded;

    report("navigating", { url });

    return encoded;
  }

  async function changeWisp(url) {
    await initialize();

    if (!url) {
      throw new Error("A WISP URL is required.");
    }

    const normalized = String(url).trim();

    await setWisp(normalized);

    return activeWisp;
  }

  async function reconnect() {
    await initialize();

    report("reconnecting");

    return connectWithFallback();
  }

  function getStatus() {
    return {
      ready: isReady,
      activeWisp,
      activeTransport,
      frame,
      servers: [...CONFIG.wispServers]
    };
  }

  window.SnowballzProxy = {
    init: initialize,
    mount,
    navigate,
    changeWisp,
    reconnect,
    getStatus,

    onStatus(callback) {
      if (typeof callback !== "function") return () => {};
      listeners.add(callback);
      return () => listeners.delete(callback);
    }
  };

  // Start engine and transport initialization automatically.
  initialize().catch(error => {
    console.error("[Snowballz Proxy] Startup error:", error);
  });
})();
