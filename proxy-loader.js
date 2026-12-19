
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


  let bootScreen, bootTitle, bootDetail, bootBar, bootPercent, bootRetry;
  const bootStages = {
    initializing: ["Preparing the proxy", "Loading the Snowballz browser engine…", 18],
    "registering-service-worker": ["Securing your connection", "Starting the browser service worker…", 42],
    connecting: ["Finding a live route", "Testing a proxy connection…", 66],
    "server-failed": ["Switching routes", "That server didn't respond. Trying another…", 73],
    "switching-server": ["Changing connection", "Moving to your selected server…", 78],
    navigating: ["Opening your destination", "The proxy is ready. Loading the page…", 92],
    ready: ["You're all set", "Snowballz Proxy is connected and ready.", 100],
    error: ["Connection needs attention", "The proxy couldn't finish starting. You can retry.", 100]
  };

  function buildBootScreen() {
    if (bootScreen || !document.body) return;
    const style = document.createElement("style");
    style.textContent = `
      #sz-proxy-boot{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;overflow:hidden;
        padding:28px;background:radial-gradient(ellipse at 50% 112%,rgba(194,67,79,.22),transparent 42%),
        radial-gradient(ellipse at 15% 10%,rgba(45,103,167,.26),transparent 48%),linear-gradient(145deg,#061225,#0b1b34 58%,#101b31);
        color:#f5f7fc;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;opacity:1;visibility:visible;
        transition:opacity .55s ease,visibility .55s ease}
      #sz-proxy-boot:before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.45;
        background-image:radial-gradient(#e5efff 1px,transparent 1.5px),radial-gradient(#e5efff .7px,transparent 1px);
        background-size:79px 79px,131px 131px;background-position:0 0,38px 54px}
      #sz-proxy-boot.sz-done{opacity:0;visibility:hidden;pointer-events:none}
      #sz-proxy-boot .sz-bunting{position:absolute;left:0;right:0;top:0;height:54px;opacity:.9}
      #sz-proxy-boot .sz-card{position:relative;width:min(460px,100%);padding:38px 34px 30px;text-align:center;
        border:1px solid rgba(193,215,245,.2);border-radius:26px;background:linear-gradient(145deg,rgba(13,31,56,.9),rgba(7,20,39,.88));
        box-shadow:0 28px 90px rgba(0,0,0,.42),inset 0 1px rgba(255,255,255,.06);backdrop-filter:blur(18px)}
      #sz-proxy-boot .sz-mark{display:grid;place-items:center;width:68px;height:68px;margin:0 auto 19px;border-radius:21px;
        color:#fff;background:linear-gradient(145deg,#bd394d,#e16a67 56%,#f0bd76);box-shadow:0 12px 32px rgba(195,57,76,.3);
        font-size:31px;font-weight:850;letter-spacing:-3px}
      #sz-proxy-boot .sz-kicker{font-size:10px;letter-spacing:.24em;font-weight:800;color:#f0c77e;text-transform:uppercase}
      #sz-proxy-boot h1{font-size:clamp(25px,5vw,34px);line-height:1.12;letter-spacing:-.045em;margin:10px 0 9px}
      #sz-proxy-boot .sz-detail{min-height:24px;color:#b8c8dd;font-size:13px;line-height:1.6}
      #sz-proxy-boot .sz-progress{height:7px;margin:25px 0 10px;border-radius:99px;background:rgba(221,234,252,.1);overflow:hidden}
      #sz-proxy-boot .sz-fill{height:100%;width:12%;border-radius:inherit;background:linear-gradient(90deg,#c83e51,#f0bd76,#a9d4ff);
        box-shadow:0 0 18px rgba(227,153,114,.35);transition:width .45s ease}
      #sz-proxy-boot .sz-meta{display:flex;justify-content:space-between;gap:12px;color:#91a6c2;font:10px ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
      #sz-proxy-boot .sz-status{display:inline-flex;align-items:center;gap:8px;margin-top:24px;padding:8px 12px;border-radius:99px;
        color:#c8d9ef;background:rgba(143,181,227,.09);border:1px solid rgba(169,201,238,.14);font-size:11px}
      #sz-proxy-boot .sz-dot{width:7px;height:7px;border-radius:50%;background:#e9bd78;box-shadow:0 0 12px #e9bd78;animation:szPulse 1.3s infinite}
      #sz-proxy-boot .sz-retry{display:none;margin-top:18px;border:1px solid rgba(239,194,128,.45);border-radius:11px;padding:10px 17px;
        color:#fff;background:linear-gradient(135deg,#b93449,#d75a60);font-weight:700;cursor:pointer}
      #sz-proxy-boot.sz-error .sz-retry{display:inline-flex}
      #sz-proxy-boot .sz-foot{margin-top:23px;color:#7086a3;font-size:10px;letter-spacing:.13em;text-transform:uppercase}
      @keyframes szPulse{50%{opacity:.35;transform:scale(.75)}}
      @media(prefers-reduced-motion:reduce){#sz-proxy-boot *,#sz-proxy-boot:before{animation:none!important;transition:none!important}}
    `;
    document.head.appendChild(style);
    bootScreen = document.createElement("div");
    bootScreen.id = "sz-proxy-boot";
    bootScreen.setAttribute("role","status");
    bootScreen.setAttribute("aria-live","polite");
    bootScreen.innerHTML = `
      <svg class="sz-bunting" viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-10 3 Q360 66 720 8 T1450 3" fill="none" stroke="#dce7f5" stroke-opacity=".55" stroke-width="2"/>
        ${Array.from({length:22},(_,i)=>{const x=-8+i*68;const color=i%3===0?"#c83d4e":i%3===1?"#f2eee5":"#234f86";return `<path d="M${x} 7 Q${x+30} 13 ${x+61} 9 L${x+51} 44 Q${x+30} 60 ${x+10} 44Z" fill="${color}"/>`}).join("")}
      </svg>
      <section class="sz-card">
        <div class="sz-mark">S</div>
        <div class="sz-kicker">America 250 · Snowballz</div>
        <h1 class="sz-title">Getting things ready.</h1>
        <p class="sz-detail">Starting your secure browser connection…</p>
        <div class="sz-progress"><div class="sz-fill"></div></div>
        <div class="sz-meta"><span>Proxy startup</span><span class="sz-percent">12%</span></div>
        <div class="sz-status"><i class="sz-dot"></i><span class="sz-status-text">Preparing connection</span></div>
        <button class="sz-retry" type="button">Retry connection</button>
        <div class="sz-foot">A little patience. Then you're everywhere.</div>
      </section>`;
    document.body.appendChild(bootScreen);
    bootTitle=bootScreen.querySelector(".sz-title");
    bootDetail=bootScreen.querySelector(".sz-detail");
    bootBar=bootScreen.querySelector(".sz-fill");
    bootPercent=bootScreen.querySelector(".sz-percent");
    bootRetry=bootScreen.querySelector(".sz-retry");
    bootScreen.querySelector(".sz-status-text").textContent="Preparing connection";
    bootRetry.addEventListener("click",()=>{bootScreen.classList.remove("sz-error");updateBoot("initializing");initialize().catch(()=>{});});
  }

  function updateBoot(state, detail) {
    if (!bootScreen) return;
    const stage=bootStages[state]||bootStages.initializing;
    bootTitle.textContent=stage[0];
    bootDetail.textContent=detail&&detail.message?detail.message:stage[1];
    bootBar.style.width=stage[2]+"%";
    bootPercent.textContent=stage[2]+"%";
    bootScreen.querySelector(".sz-status-text").textContent=state==="error"?"Unable to connect":state==="ready"?"Connected":state==="server-failed"?"Trying backup server":"Working";
    bootScreen.classList.toggle("sz-error",state==="error");
    if(state==="ready"){
      bootScreen.classList.add("sz-done");
      setTimeout(()=>{if(bootScreen&&bootScreen.parentNode)bootScreen.remove();},750);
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
