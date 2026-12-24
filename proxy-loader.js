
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

    // Community endpoints are tried first. The Snowballz Render server is
    // deliberately last so it remains an emergency fallback, not the primary.
    wispServers: [
      "wss://anura.pro/wisp/",
      "wss://backend.crllect.dev/wisp/",
      "wss://us-east.wisp.q13x.com/",
      "wss://eu-central.wisp.q13x.com/",
      "wss://se-asia.wisp.q13x.com/",
      "wss://wisp.mercurywork.shop/",
      "wss://snowballzv2.onrender.com/"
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
  let activeEngine = (() => {
    try { return localStorage.getItem("snowballz.proxy.engine") === "ultraviolet" ? "ultraviolet" : "scramjet"; }
    catch (_) { return "scramjet"; }
  })();
  let ready = false;
  let initialization = null;
  let loadCallback = null;
  let keepAliveInterval = null;
  let keepAliveBound = false;
  let healthInterval = null;
  let recoveryRunning = false;
  let startupRetryTimer = null;
  let startupRetryDelay = 5000;

  // Scramjet's worker can be terminated by the browser while idle. Its
  // route table is in worker memory, so a 15s message keeps it warm and
  // prevents the next navigation from falling through to GitHub Pages.
  function pingServiceWorker() {
    const worker = navigator.serviceWorker?.controller;
    if (!worker) return false;
    try {
      worker.postMessage({ type: "snowballz-keepalive" });
      return true;
    } catch (error) {
      console.warn("[Snowballz Proxy] Worker keepalive failed:", error);
      return false;
    }
  }

  function startServiceWorkerKeepAlive() {
    if (!("serviceWorker" in navigator)) return;
    if (keepAliveInterval !== null) clearInterval(keepAliveInterval);
    pingServiceWorker();
    keepAliveInterval = setInterval(pingServiceWorker, 15000);
    if (!keepAliveBound) {
      navigator.serviceWorker.addEventListener("controllerchange", pingServiceWorker);
      window.addEventListener("pageshow", pingServiceWorker);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) return;
        pingServiceWorker();
        if (!ready && !recoveryRunning) {
          startWithRetry();
        } else if (ready && activeWisp && !recoveryRunning) {
          probeWisp(activeWisp, 7000).catch(error => {
            console.warn("[Snowballz Proxy] WISP failed after tab became active:", error);
            recoverProxy("tab-resumed").catch(err =>
              console.error("[Snowballz Proxy] Resume recovery failed:", err)
            );
          });
        }
      });
      keepAliveBound = true;
    }
  }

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

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = Array.from(document.scripts).find(script => script.src === url);
      if (existing) {
        if (existing.dataset.loaded === "true") return resolve();
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", () => reject(new Error("Failed to load " + url)), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = url;
      script.async = false;
      script.onload = () => { script.dataset.loaded = "true"; resolve(); };
      script.onerror = () => reject(new Error("Failed to load " + url));
      document.head.appendChild(script);
    });
  }

  async function loadUltraviolet() {
    await loadScript(PATH("ultraviolet/uv.bundle.js"));
    await loadScript(PATH("ultraviolet/uv.config.js"));
    await loadScript(PATH("ultraviolet/uv.client.js"));
    if (!window.Ultraviolet || !window.__uv$config) {
      throw new Error("Ultraviolet assets did not initialize correctly");
    }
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

  // A successful setTransport() only configures Bare-Mux; it does not
  // prove that the remote WISP endpoint accepts WebSocket connections.
  // Probe first so we can skip offline/sleeping servers before declaring ready.
  function probeWisp(server, timeoutMs = 4500) {
    return new Promise((resolve, reject) => {
      let socket;
      let settled = false;
      const finish = (ok, error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (socket) {
          socket.onopen = socket.onerror = socket.onclose = null;
          try { socket.close(); } catch (_) {}
        }
        if (ok) resolve(true);
        else reject(error || new Error("WISP WebSocket connection timed out: " + server));
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      try {
        socket = new WebSocket(server);
        socket.onopen = () => finish(true);
        socket.onerror = () => finish(false, new Error("WISP WebSocket connection failed: " + server));
        socket.onclose = event => {
          if (!settled) finish(false, new Error("WISP closed before connecting (" + event.code + "): " + server));
        };
      } catch (error) {
        finish(false, error);
      }
    });
  }

  async function initialize() {
    if (ready) return window.SnowballzProxy;
    if (initialization) return initialization;

    initialization = (async () => {
      report("initializing");

      document.documentElement.dataset.proxyReady = "false";
      await loadBareMux();

      if (activeEngine === "ultraviolet") {
        await loadUltraviolet();
        controller = null;
      } else {
        await import(CONFIG.engine);
        const { ScramjetController } = window.$scramjetLoadController();
        controller = new ScramjetController({
          prefix: CONFIG.prefix,
          files: CONFIG.files
        });
        // Do not call controller.init() yet: it sends the Scramjet config
        // to the active service worker. Register and gain control first.
      }

      report("registering-service-worker", { engine: activeEngine });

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

      // Start the keepalive only after the page is controlled by our worker.
      startServiceWorkerKeepAlive();

      // The page is now controlled, so Scramjet's init() can deliver its
      // runtime config to this worker. Doing this before registration leaves
      // the worker without a config and makes every proxied request fail.
      if (activeEngine === "scramjet") {
        await controller.init();
      }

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
          await probeWisp(server);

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
      startupRetryDelay = 5000;
      document.documentElement.dataset.proxyReady = "true";

      report("ready", { server: activeWisp, engine: activeEngine });
      startHealthMonitor();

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

    const encoded = activeEngine === "ultraviolet"
      ? window.__uv$config.prefix + window.__uv$config.encodeUrl(url)
      : controller.encodeUrl(url);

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

  async function recoverProxy(reason = "connection-check") {
    if (recoveryRunning) return;
    recoveryRunning = true;
    const previousUrl = activeFrame?.dataset?.proxyUrl || null;
    report("recovering", { reason, previousServer: activeWisp });
    try {
      ready = false;
      document.documentElement.dataset.proxyReady = "false";
      initialization = null;
      activeWisp = null;
      connection = null;
      await initialize();
      if (previousUrl && activeFrame) await navigate(previousUrl);
      report("recovered", { server: activeWisp, reason });
    } catch (error) {
      report("recovery-failed", { reason, message: error.message });
      // Keep trying even when every WISP is temporarily unavailable.
      if (startupRetryTimer !== null) clearTimeout(startupRetryTimer);
      const delay = startupRetryDelay;
      startupRetryDelay = Math.min(startupRetryDelay * 2, 60000);
      startupRetryTimer = setTimeout(startWithRetry, delay);
      throw error;
    } finally {
      recoveryRunning = false;
    }
  }

  function startHealthMonitor() {
    if (healthInterval !== null) clearInterval(healthInterval);
    healthInterval = setInterval(async () => {
      if (!ready || !activeWisp || recoveryRunning || document.hidden) return;
      try {
        await probeWisp(activeWisp, 7000);
      } catch (error) {
        console.warn("[Snowballz Proxy] Active WISP health check failed:", error);
        recoverProxy("active-wisp-unreachable").catch(err =>
          console.error("[Snowballz Proxy] Automatic recovery failed:", err)
        );
      }
    }, 45000);
  }

  async function reconnect() {
    return recoverProxy("manual-reconnect");
  }

  async function setEngine(engineName) {
    if (!["scramjet", "ultraviolet"].includes(engineName)) {
      throw new Error("Unknown proxy engine");
    }
    if (engineName === activeEngine && ready) return getStatus();

    const previousEngine = activeEngine;
    const previousUrl = activeFrame?.dataset?.proxyUrl || null;
    activeEngine = engineName;
    try { localStorage.setItem("snowballz.proxy.engine", engineName); } catch (_) {}
    ready = false;
    initialization = null;
    controller = null;
    connection = null;
    activeWisp = null;

    try {
      const result = await initialize();
      if (previousUrl && activeFrame) await navigate(previousUrl);
      return result;
    } catch (error) {
      // Keep the working engine available if the selected engine cannot start.
      activeEngine = previousEngine;
      try { localStorage.setItem("snowballz.proxy.engine", previousEngine); } catch (_) {}
      ready = false;
      initialization = null;
      controller = null;
      connection = null;
      activeWisp = null;
      try {
        await initialize();
        if (previousUrl && activeFrame) await navigate(previousUrl);
      } catch (fallbackError) {
        console.error("[Snowballz Proxy] Could not restore previous engine:", fallbackError);
      }
      throw error;
    }
  }

  async function setServer(server) {
    if (server === "auto") {
      try { localStorage.setItem("snowballz.proxy.server", "auto"); } catch (_) {}
      return reconnect();
    }
    if (!CONFIG.wispServers.includes(server)) throw new Error("Unknown WISP server");
    if (!ready || !connection) await initialize();
    report("switching-server", { server });
    await probeWisp(server);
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
    getEngine() { return activeEngine; },
    setEngine,
    setActiveContainer,

    getStatus() {
      return {
        ready,
        activeWisp,
        engine: activeEngine,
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
    reload,

    // Keep the compatibility API in sync with the public proxy status API.
    onStatus(callback) {
      return window.SnowballzProxy.onStatus(callback);
    }
  };

  Object.defineProperty(engine, "ready", {
    get() {
      return initialization || Promise.resolve(
        window.SnowballzProxy
      );
    }
  });

  window.snowballzEngine = engine;

  function bindSettingsControls() {
    const engineSelect = document.getElementById("set-proxy-engine");
    const serverSelect = document.getElementById("set-proxy-server");
    const status = document.getElementById("set-proxy-status");

    if (engineSelect) {
      engineSelect.value = activeEngine;
      engineSelect.addEventListener("change", async () => {
        engineSelect.disabled = true;
        if (status) status.textContent = "Switching proxy engine…";
        try {
          await setEngine(engineSelect.value);
          if (status) status.textContent = "Using " + (activeEngine === "ultraviolet" ? "Ultraviolet (legacy)" : "Scramjet") + ".";
        } catch (error) {
          engineSelect.value = activeEngine;
          if (status) status.textContent = "Engine switch failed: " + error.message;
          if (typeof window.snowballzToast === "function") window.snowballzToast("Proxy engine failed to load. See Settings.", "error");
        } finally {
          engineSelect.disabled = false;
        }
      });
    }

    if (serverSelect) {
      const labels = [
        "Anura",
        "Crllect Backend",
        "Q13x US East",
        "Q13x Europe",
        "Q13x Southeast Asia",
        "Mercury Workshop",
        "Snowballz Render"
      ];
      serverSelect.innerHTML = '<option value="auto">Automatic (try servers in order)</option>' +
        CONFIG.wispServers.map((server, index) =>
          '<option value="' + server.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '">' +
          labels[index] + (index === CONFIG.wispServers.length - 1 ? " · own server · last fallback" : " · community") + '</option>'
        ).join("");
      let saved = "auto";
      try { saved = localStorage.getItem("snowballz.proxy.server") || "auto"; } catch (_) {}
      serverSelect.value = CONFIG.wispServers.includes(saved) ? saved : "auto";
      serverSelect.addEventListener("change", async () => {
        serverSelect.disabled = true;
        if (status) status.textContent = "Connecting to selected WISP server…";
        try {
          await setServer(serverSelect.value);
          if (status) status.textContent = "Connected to " + (serverSelect.options[serverSelect.selectedIndex]?.textContent || "selected server") + ".";
        } catch (error) {
          if (status) status.textContent = "Server switch failed; check the server or choose Automatic.";
        } finally {
          serverSelect.disabled = false;
        }
      });
    }

    if (status) {
      status.textContent = "Starting proxy…";
      engine.onStatus(info => {
        if (info.state === "ready") {
          status.textContent =
            (info.detail?.engine || activeEngine) + " · connected to " + (info.activeWisp || "WISP");
        } else if (info.state === "error") {
          status.textContent = "Proxy failed to load. See Settings.";
        } else if (info.state === "connecting" || info.state === "registering-service-worker") {
          status.textContent = "Connecting to proxy…";
        } else if (info.state === "server-failed") {
          status.textContent = "Trying another WISP server…";
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindSettingsControls, { once: true });
  } else {
    bindSettingsControls();
  }

  // Start the proxy and keep retrying if startup fails. Backoff is capped
  // at one minute so a temporarily sleeping or unavailable WISP is retried.
  function startWithRetry() {
    initialize().then(() => {
      startupRetryDelay = 5000;
      if (startupRetryTimer !== null) {
        clearTimeout(startupRetryTimer);
        startupRetryTimer = null;
      }
    }).catch(error => {
      console.error("[Snowballz Proxy] Startup failed; retrying:", error);
      if (startupRetryTimer !== null) clearTimeout(startupRetryTimer);
      const delay = startupRetryDelay;
      startupRetryDelay = Math.min(startupRetryDelay * 2, 60000);
      startupRetryTimer = setTimeout(startWithRetry, delay);
    });
  }

  window.addEventListener("online", () => {
    if (!ready && !recoveryRunning) startWithRetry();
    else if (ready && !recoveryRunning) {
      recoverProxy("network-online").catch(error =>
        console.error("[Snowballz Proxy] Online recovery failed:", error)
      );
    }
  });

  window.addEventListener("pageshow", () => {
    if (!ready && !recoveryRunning) startWithRetry();
  });

  startWithRetry();
})();
