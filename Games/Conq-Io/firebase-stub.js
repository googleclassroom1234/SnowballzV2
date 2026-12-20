/* The game logs in to the developer's Firebase project only to record play-progress analytics.
   Answer Firebase auth and Firestore calls locally so nothing leaves the page and the game carries on. */
(function () {
  var realFetch = window.fetch;
  var HOSTS = /(^|\.)(identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firestore\.googleapis\.com|firebasestorage\.googleapis\.com|firebaseio\.com|cloudfunctions\.net)$/i;
  function json(o, code) {
    return Promise.resolve(new Response(JSON.stringify(o), { status: code || 200, headers: { 'Content-Type': 'application/json' } }));
  }
  function bodyOf(init) {
    try { return init && typeof init.body === 'string' ? JSON.parse(init.body) : {}; } catch (e) { return {}; }
  }
  window.fetch = function (input, init) {
    var s = typeof input === 'string' ? input : (input && input.url) || String(input);
    var u;
    try { u = new URL(s, location.href); } catch (e) { return realFetch.apply(this, arguments); }
    if (!HOSTS.test(u.hostname)) return realFetch.apply(this, arguments);
    var method = ((init && init.method) || 'GET').toUpperCase();
    var b = bodyOf(init);
    var now = new Date().toISOString();
    if (/identitytoolkit/i.test(u.hostname)) {
      var kind = /signUp/.test(u.pathname) ? 'SignupNewUserResponse' : /lookup/.test(u.pathname) ? 'GetAccountInfoResponse' : 'VerifyPasswordResponse';
      return json({ kind: 'identitytoolkit#' + kind, localId: 'local-player', email: b.email || '', displayName: '', registered: true,
        idToken: 'local', refreshToken: 'local', expiresIn: '3600', users: [{ localId: 'local-player', email: b.email || '' }] });
    }
    if (/securetoken/i.test(u.hostname)) {
      return json({ access_token: 'local', expires_in: '3600', token_type: 'Bearer', refresh_token: 'local', id_token: 'local', user_id: 'local-player', project_id: '0' });
    }
    if (/firestore/i.test(u.hostname)) {
      var path = decodeURIComponent(u.pathname.replace(/^\/v1\//, ''));
      var id = u.searchParams.get('documentId');
      if (method === 'GET') return json({ error: { code: 404, message: 'not found', status: 'NOT_FOUND' } }, 404);
      if (method === 'DELETE') return json({});
      var name = method === 'POST' ? path + '/' + (id || ('local' + Date.now())) : path;
      return json({ name: name, fields: b.fields || {}, createTime: now, updateTime: now });
    }
    return json({});
  };
})();
