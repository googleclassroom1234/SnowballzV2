/* Serves files that were split into <name>.part0..N (to stay under the 95 MB file limit) to fetch() and XHR as one file. */
(function () {
  var SPLIT = window.__SPLIT_FILES || {};
  function match(u) {
    if (!u) return null;
    try {
      var a = new URL(u, location.href);
      for (var k in SPLIT) {
        var b = new URL(k, location.href);
        if (a.pathname === b.pathname) return [b.href, SPLIT[k]];
      }
    } catch (e) {}
    return null;
  }
  function getAll(base, n, onprog) {
    var loaded = [], ps = [];
    for (var i = 0; i < n; i++) (function (i) {
      loaded[i] = 0;
      ps.push(fetch(base + '.part' + i).then(function (r) {
        if (!r.ok) throw new Error(base + '.part' + i + ' ' + r.status);
        return r.arrayBuffer();
      }).then(function (b) {
        loaded[i] = b.byteLength;
        if (onprog) onprog(loaded.reduce(function (x, y) { return x + y; }, 0));
        return b;
      }));
    })(i);
    return Promise.all(ps).then(function (bs) {
      var t = 0; bs.forEach(function (b) { t += b.byteLength; });
      var o = new Uint8Array(t), at = 0;
      bs.forEach(function (b) { o.set(new Uint8Array(b), at); at += b.byteLength; });
      return o.buffer;
    });
  }
  var of = window.fetch;
  if (of) window.fetch = function (input, init) {
    var m = match(typeof input === 'string' ? input : input && input.url);
    if (m) return getAll(m[0], m[1]).then(function (buf) {
      return new Response(buf, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(buf.byteLength) } });
    });
    return of.apply(this, arguments);
  };
  var X = window.XMLHttpRequest, open = X.prototype.open, send = X.prototype.send;
  X.prototype.open = function (method, url) { this.__split = match(url); return open.apply(this, arguments); };
  X.prototype.send = function () {
    var xhr = this, m = this.__split;
    if (!m) return send.apply(this, arguments);
    function set(k, v) { Object.defineProperty(xhr, k, { value: v, configurable: true }); }
    function ev(t, n) { return new ProgressEvent(t, { lengthComputable: true, loaded: n, total: n }); }
    getAll(m[0], m[1], function (n) { try { xhr.dispatchEvent(new ProgressEvent('progress', { lengthComputable: false, loaded: n })); } catch (e) {} })
      .then(function (buf) {
        var rt = xhr.responseType, body = buf;
        if (rt === 'blob') body = new Blob([buf]);
        else if (rt === '' || rt === 'text') body = new TextDecoder().decode(buf);
        else if (rt === 'json') body = JSON.parse(new TextDecoder().decode(buf));
        set('readyState', 4); set('status', 200); set('statusText', 'OK'); set('response', body); set('responseURL', m[0]);
        if (rt === '' || rt === 'text') set('responseText', body);
        xhr.getResponseHeader = function (h) { return /content-length/i.test(h) ? String(buf.byteLength) : null; };
        xhr.getAllResponseHeaders = function () { return 'content-length: ' + buf.byteLength + '\r\n'; };
        xhr.dispatchEvent(ev('progress', buf.byteLength));
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(ev('load', buf.byteLength));
        xhr.dispatchEvent(ev('loadend', buf.byteLength));
      }, function () {
        set('readyState', 4); set('status', 0);
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new ProgressEvent('error'));
        xhr.dispatchEvent(new ProgressEvent('loadend'));
      });
  };
})();
