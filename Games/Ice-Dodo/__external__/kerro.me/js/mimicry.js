/** Shared Kerro identity, theme, analytics and player navigation.
 * The existing script URL is retained for game wrappers.
 */
try {
  if (localStorage.getItem('gv.theme') === 'light') document.documentElement.setAttribute('data-theme', 'light');
  // Accent palette from Settings (GV.layout.ACCENTS). Red, the default, has no attribute.
  if (/^(blue|green|violet|pink)$/.test(localStorage.getItem('gv.accent') || '')) document.documentElement.setAttribute('data-accent', localStorage.getItem('gv.accent'));
} catch (e) {}
(function () {
  'use strict';
  var GA_MEASUREMENT_ID = 'G-2HD2HVDM0Z';
  function read(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) {} }

  // Remove only retired appearance settings; preserve saves and accounts.
  ['gv.cloak.v1', 'gv.cloak.asked.v1', 'gv.cloak.consent.v1',
   'pageMimicType', 'pageMimicTitle', 'pageMimicIcon', 'emailUsername', 'emailDomain'].forEach(drop);

  var appearances = {
    kerro: 'Kerro',
    docs: 'Docs',
    drive: 'Drive',
    sheets: 'Sheets',
    slides: 'Slides',
    gmail: 'Gmail',
    classroom: 'Classroom',
    google: 'Google',
    khan: 'Khan Academy',
    canvas: 'Canvas',
    schoology: 'Schoology',
    desmos: 'Desmos',
    campus: 'Campus',
    formative: 'Formative',
    clever: 'Clever',
    d203: 'District 203'
  };

  var APPEARANCE_KEY = 'gv.cloak.appearance';
  var tabTitles = {
    docs: 'Untitled document - Google Docs',
    drive: 'My Drive - Google Drive',
    sheets: 'Untitled spreadsheet - Google Sheets',
    slides: 'Untitled presentation - Google Slides',
    gmail: 'Inbox - Gmail',
    classroom: 'Home - Google Classroom',
    khan: 'Khan Academy | Free Online Courses, Lessons & Practice',
    canvas: 'Dashboard | Canvas',
    schoology: 'Log in to Schoology',
    desmos: 'Desmos | Graphing Calculator',
    campus: 'Infinite Campus',
    formative: 'Formative | Real-Time Instruction',
    clever: 'Clever | Portal',
    d203: 'Home - Naperville Community Unit School District 203'
  };

  function validAppearance(id) {
    return Object.prototype.hasOwnProperty.call(appearances, id);
  }

  var selected = new URLSearchParams(location.search).get('app');
  var fromSettings = location.pathname === '/settings/' && validAppearance(selected);
  if (fromSettings) {
    write(APPEARANCE_KEY, selected);
  }

  function currentAppearance() {
    if (fromSettings) return selected;
    var id = read(APPEARANCE_KEY, 'kerro');
    return validAppearance(id) ? id : 'kerro';
  }

  function appearanceIcon(id) {
    return id === 'kerro' ? '/icons/kerro-192.png?v=simple-k-1' : '/icons/' + id + '-192.png?v=official-202611';
  }

  function applyIdentity() {
    var id = currentAppearance();
    if (id !== 'kerro') document.title = tabTitles[id] || appearances[id];
    else if (!/Kerro/.test(document.title)) document.title = 'Kerro';
    var icons = document.querySelectorAll("link[rel~='icon']");
    for (var i = 0; i < icons.length; i++) icons[i].remove();
    var icon = document.createElement('link');
    icon.rel = 'icon';
    icon.href = location.origin + (id === 'kerro' ? '/favicon.svg?v=simple-k-1' : appearanceIcon(id));
    (document.head || document.documentElement).appendChild(icon);
  }

  // ── Panic key and close confirmation ────────────────────────────────────

  function panicUrl() {
    var saved = (read('panicRedirectUrl', '') || '').trim();
    if (!saved) return 'https://classroom.google.com';
    return /^https?:\/\//i.test(saved) ? saved : 'https://' + saved;
  }

  function onPanicKey(e) {
    // Never fire while someone is typing — otherwise "[" in a search box bails.
    var t = e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || ''))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key !== read('panicKey', '[')) return;
    // Tell the close-confirmation to stand down for this navigation.
    try { sessionStorage.setItem('panicActivation', 'true'); } catch (err) {}
    // In an about:blank tab Kerro sits in a frame; leave with the whole tab.
    var tab = window;
    try { if (window.top.document) tab = window.top; } catch (err) {}
    tab.location.replace(panicUrl());
  }

  function initPanicKey() {
    document.removeEventListener('keydown', onPanicKey);
    if (read('panicEnabled', 'true') !== 'false') {
      document.addEventListener('keydown', onPanicKey);
    }
  }

  function initClosePrevention() {
    window.onbeforeunload = null;
    if (read('verificationEnabled', 'false') !== 'true') return;
    window.onbeforeunload = function () {
      var panicking = false;
      try { panicking = sessionStorage.getItem('panicActivation') === 'true'; } catch (e) {}
      if (panicking) {
        try { sessionStorage.removeItem('panicActivation'); } catch (e) {}
        return undefined;
      }
      return 'Are you sure you want to leave this page?';
    };
  }

  function initSecurity() {
    initPanicKey();
    initClosePrevention();
  }

  var security = {
    init: initSecurity,
    key: function () { return read('panicKey', '['); },
    setKey: function (k) { if (k) { write('panicKey', k.slice(0, 1)); initPanicKey(); } },
    url: panicUrl,
    setUrl: function (u) {
      u = (u || '').trim();
      if (u) write('panicRedirectUrl', /^https?:\/\//i.test(u) ? u : 'https://' + u);
      else drop('panicRedirectUrl');
    },
    enabled: function () { return read('panicEnabled', 'true') !== 'false'; },
    setEnabled: function (on) { write('panicEnabled', on ? 'true' : 'false'); initPanicKey(); },
    confirmClose: function () { return read('verificationEnabled', 'false') === 'true'; },
    setConfirmClose: function (on) { write('verificationEnabled', on ? 'true' : 'false'); initClosePrevention(); }
  };

  function initGoogleAnalytics() {
    if (window.__gvGaLoaded) return;
    window.__gvGaLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_MEASUREMENT_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_MEASUREMENT_ID, { page_path: window.location.pathname });
  }

  // ── Player ──────────────────────────────────────────────────────────────

  /* Every game has a real page at /games/<id>/ or /vault<N>/<id>/, and a
     New Tab, a shared link, or Chrome bringing back a tab it put to sleep can
     land on it with no player around it and no Back bar. A game page with
     nothing around it hands its address to index.html, which opens it in the
     player the same way it opens any deep link.
     Some game pages throw themselves out of any frame they are put in. One
     of those comes straight back here after it was sent into the player, and
     sending it in again would loop until the tab is closed. The second time,
     it stays and runs on its own. */
  var INTO_LOOP_MS = 20000;

  function intoPlayer() {
    if (window.top !== window.self) return false;
    var match = /^\/(?:games|vault\d+)\/([^\/]+)\/(index\.html)?$/.exec(location.pathname);
    if (!match) return false;
    // New Tab (?solo) and the dashboard's creator tab (#gv-creator-wait) open
    // a game on its own on purpose.
    if (location.search || location.hash) return false;
    try {
      var last = JSON.parse(sessionStorage.getItem('gv.into') || 'null');
      if (last && last.path === location.pathname && Date.now() - last.at < INTO_LOOP_MS) {
        sessionStorage.removeItem('gv.into');
        return false;
      }
      sessionStorage.setItem('gv.into', JSON.stringify({ path: location.pathname, at: Date.now() }));
      sessionStorage.setItem('gv.redirect', window.GV.copy ? window.GV.copy.path(match[1]) : '/play/' + match[1]);
      // So index.html can send a page it has no catalog entry for back here,
      // to this exact address (it may be in any vault).
      sessionStorage.setItem('gv.bounce', location.pathname);
    } catch (e) { return false; }
    location.replace('/library/');
    return true;
  }

  window.GV = window.GV || {};
  window.GV.security = security;
  window.GV.appearance = {
    presets: appearances,
    valid: validAppearance,
    icon: appearanceIcon,
    current: currentAppearance
  };
  applyIdentity();
  if (intoPlayer()) return;
  function ready() {
    applyIdentity();
    initGoogleAnalytics();
    initSecurity();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  } else ready();
})();
