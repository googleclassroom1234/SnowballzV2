// Kerro: this copy runs offline. Requests to other hosts (Aground Cloud
// login and cloud saves) fail locally instead of leaving the site.
(function () {
  function external(u) {
    try { return new URL(String(u), location.href).origin !== location.origin && !/^(data|blob):/.test(String(u)); } catch (e) { return false; }
  }
  var realFetch = window.fetch;
  if (realFetch) window.fetch = function (input, init) {
    var u = typeof input === 'string' || input instanceof URL ? input : input && input.url;
    if (u && external(u)) return Promise.reject(new TypeError('offline'));
    return realFetch.apply(window, arguments);
  };
  var open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__kerroBlocked = external(u); return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (!this.__kerroBlocked) return send.apply(this, arguments);
    var x = this; setTimeout(function () { x.dispatchEvent(new Event('error')); x.dispatchEvent(new Event('loadend')); }, 0);
  };
  var RealWS = window.WebSocket;
  if (RealWS) window.WebSocket = function (u, p) {
    if (!external(u.replace(/^ws/, 'http'))) return new RealWS(u, p);
    var t = new EventTarget(); t.readyState = 3; t.send = t.close = function () {};
    setTimeout(function () { var e = new Event('error'); t.onerror && t.onerror(e); t.dispatchEvent(e); var c = new CloseEvent('close', { code: 1006 }); t.onclose && t.onclose(c); t.dispatchEvent(c); }, 0);
    return t;
  };
})();
