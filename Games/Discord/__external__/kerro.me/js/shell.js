/* Kerro shell: the sidebar, the search row, the moving background, the
   theme picker and the footer, the same on every page. Pairs with
   /css/shell.css.

   A page brings its own content. The home page brings a main column
   (<main class="main">) with its search row in it; every other page brings a
   <main class="page">, which goes into a main column built here, under a
   search row that searches the games on the home page.

   Public surface: window.GV.shell. */
(function () {
  'use strict';

  var THEME_KEY = 'gv.bgtheme.v1';
  var MOTION_KEY = 'gv.bgmotion.v1';

  // A note to everyone, at the foot of every page until they close it. Each
  // browser shows a note once: give a new one a new id, or the people who
  // closed the last one never see it. text: null shows nothing.
  var NOTICE = {
    id: 'moved-2026-10-14',
    text: 'Hey, sorry that we moved sites. The other one got taken down.'
  };
  var NOTICE_KEY = 'gv.notice.closed';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');

  function $(id) { return document.getElementById(id); }
  function read(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function icon(name, cls) {
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }

  var ICONS =
    '<symbol id="i-games" viewBox="0 0 24 24"><rect x="2.5" y="7" width="19" height="11" rx="4.5"/><path d="M7.5 11v3M6 12.5h3"/><circle cx="15.5" cy="11.5" r=".7" fill="currentColor"/><circle cx="17.5" cy="13.5" r=".7" fill="currentColor"/></symbol>' +
    '<symbol id="i-gear" viewBox="0 0 24 24"><path d="M18.63 10.07 L21.09 10.56 L21.09 13.44 L18.63 13.93 L18.05 15.32 L19.44 17.41 L17.41 19.44 L15.32 18.05 L13.93 18.63 L13.44 21.09 L10.56 21.09 L10.07 18.63 L8.68 18.05 L6.59 19.44 L4.56 17.41 L5.95 15.32 L5.37 13.93 L2.91 13.44 L2.91 10.56 L5.37 10.07 L5.95 8.68 L4.56 6.59 L6.59 4.56 L8.68 5.95 L10.07 5.37 L10.56 2.91 L13.44 2.91 L13.93 5.37 L15.32 5.95 L17.41 4.56 L19.44 6.59 L18.05 8.68Z"/><circle cx="12" cy="12" r="2.8"/></symbol>' +
    '<symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></symbol>' +
    '<symbol id="i-music" viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></symbol>' +
    '<symbol id="i-chat" viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></symbol>' +
    '<symbol id="i-friends" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.2 6.5-6.2s6.5 2.6 6.5 6.2"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14c2 .8 3.5 3 3.5 6"/></symbol>' +
    '<symbol id="i-board" viewBox="0 0 24 24"><path d="M4 20h16"/><rect x="5" y="11" width="4" height="9"/><rect x="10" y="6" width="4" height="14"/><rect x="15" y="14" width="4" height="6"/></symbol>' +
    '<symbol id="i-flag" viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h13l-2.5 4.5L18 13H5"/></symbol>' +
    '<symbol id="i-shop" viewBox="0 0 24 24"><path d="M4 8h16l-1.5 11h-13z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></symbol>' +
    '<symbol id="i-dots" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/></symbol>' +
    '<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c0-4 3.4-6.7 7.5-6.7s7.5 2.7 7.5 6.7"/></symbol>' +
    '<symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>' +
    '<symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></symbol>' +
    '<symbol id="i-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>' +
    '<symbol id="i-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>' +
    '<symbol id="i-left" viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></symbol>' +
    '<symbol id="i-right" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></symbol>' +
    '<symbol id="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></symbol>' +
    '<symbol id="i-star" viewBox="0 0 24 24"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></symbol>' +
    '<symbol id="i-dice" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r=".6" fill="currentColor"/><circle cx="15" cy="15" r=".6" fill="currentColor"/><circle cx="15" cy="9" r=".6" fill="currentColor"/><circle cx="9" cy="15" r=".6" fill="currentColor"/></symbol>' +
    '<symbol id="i-back" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>' +
    '<symbol id="i-expand" viewBox="0 0 24 24"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></symbol>' +
    '<symbol id="i-out" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v6H4V6h6"/></symbol>' +
    '<symbol id="i-swap" viewBox="0 0 24 24"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></symbol>' +
    '<symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></symbol>';

  // Where everything is. The first two lists are the sidebar's own pieces;
  // MORE folds away under More.
  var MAIN = [
    { key: 'games', href: '/library/', label: 'Library', icon: 'games' },
    { key: 'movies', href: '/movies/', label: 'Movies & TV', icon: 'play' },
    { key: 'music', href: '/music/', label: 'Music', icon: 'music' },
    { key: 'unblocker', href: '/unblocker/', label: 'Proxy', icon: 'globe' },
    { key: 'settings', href: '/settings/', label: 'Settings', icon: 'gear' }
  ];
  var COMMUNITY = [
    { key: 'chat', href: '/chat/', label: 'Chat', icon: 'chat' },
    { key: 'friends', href: '/library/?friends', label: 'Friends', icon: 'friends' },
    { key: 'leaderboard', href: '/leaderboard/', label: 'Leaderboard', icon: 'board' },
    { key: 'challenge', href: '/challenge/', label: 'Track of the Week', icon: 'flag' },
    { key: 'shop', href: '/shop/', label: 'Shop', icon: 'shop' }
  ];
  var MORE = [
    { key: 'polls', href: '/polls/', label: 'Polls' },
    { key: 'schedule', href: '/schedule/', label: 'Bell schedule' },
    { key: 'requests', href: '/requests/', label: 'Request a title' },
    { key: 'submit', href: '/submit/', label: 'Send a title' },
    { key: 'saves', href: '/saves/', label: 'Saves' },
    { key: 'math', href: '/math/', label: 'Math' },
    { key: 'giveaway', href: '/giveaway/', label: 'Giveaway' },
    { key: 'news', href: '/library/?news', label: 'What\u2019s new' },
    { key: 'mirrors', href: '/mirrors/', label: 'Backup addresses' }
  ];
  var LEGAL = [
    { href: '/legal/about/', label: 'About' },
    { href: '/legal/contact/', label: 'Contact' },
    { href: '/legal/privacy-policy/', label: 'Privacy' },
    { href: '/legal/terms-and-conditions/', label: 'Terms' },
    { href: '/legal/cookies/', label: 'Cookies' },
    { href: '/legal/d203/', label: 'Schools' },
    { href: '/legal/licensing/', label: 'Licensing & source' },
    { href: '/status/', label: 'Status' }
  ];

  function keyFor(path) {
    path = path.replace(/\/+$/, '') || '/';
    if (path === '/' || path === '/play' || path.indexOf('/play/') === 0 || path === '/library' || path === '/games' || path.indexOf('/games/') === 0) return 'games';
    var all = MAIN.concat(COMMUNITY, MORE);
    for (var i = 0; i < all.length; i++) {
      var h = all[i].href.replace(/\/+$/, '');
      if (h.charAt(1) !== '?' && h !== '' && path === h) return all[i].key;
    }
    return null;
  }

  // ── Building ──────────────────────────────────────────────────────────

  function navLink(item) {
    var a = el('a', null, icon(item.icon) + '<span>' + item.label + '</span>');
    a.href = item.href;
    a.dataset.nav = item.key;
    return a;
  }

  function buildSide() {
    var side = el('aside', 'side');
    side.id = 'side';
    side.setAttribute('aria-label', 'Site');
    side.innerHTML = '<a class="brand" href="/library/"><img class="brand-mark" src="/assets/studydesk-logo.svg?v=simple-k-1" alt="" width="28" height="28">Kerro</a>';

    var pod1 = el('div', 'pod');
    var nav1 = el('nav', 'nav');
    nav1.setAttribute('aria-label', 'Main');
    MAIN.forEach(function (x) { nav1.append(navLink(x)); });
    pod1.append(nav1);

    var pod2 = el('div', 'pod', '<p class="nav-label">Community</p>');
    var nav2 = el('nav', 'nav');
    nav2.setAttribute('aria-label', 'Community');
    COMMUNITY.forEach(function (x) { nav2.append(navLink(x)); });
    var more = el('details', 'nav-more');
    more.id = 'more';
    more.innerHTML = '<summary>' + icon('dots') + 'More' + icon('down', 'tail') + '</summary>';
    var sub = el('div', 'sub-nav');
    MORE.forEach(function (x) {
      var a = el('a', null, x.label);
      a.href = x.href;
      a.dataset.nav = x.key;
      sub.append(a);
    });
    more.append(sub);
    nav2.append(more);
    pod2.append(nav2);

    var end = el('div', 'side-end');
    end.innerHTML =
      '<div class="pod bell quiet" id="bell">' +
        '<div class="bell-top"><span class="bell-now" id="bell-now">Bell schedule</span><span class="bell-ends" id="bell-ends"></span></div>' +
        '<span class="bell-clock" id="bell-clock"></span>' +
        '<span class="bell-bar"><span id="bell-bar"></span></span>' +
      '</div>' +
      '<a class="pod me" id="me" href="/library/?profile"><span class="me-av" id="me-av">' + icon('user') + '</span>' +
        '<span class="me-text"><b><span class="name" id="me-name">Sign in</span></b><small id="me-sub">Back up your saves</small></span></a>';

    side.append(pod1, pod2, end);
    return side;
  }

  function buildBar() {
    var bar = el('header', 'mbar');
    bar.innerHTML = '<a class="brand" href="/library/"><img class="brand-mark" src="/assets/studydesk-logo.svg?v=simple-k-1" alt="" width="28" height="28">Kerro</a>' +
      '<button type="button" id="menu-btn" aria-controls="side" aria-expanded="false">' + icon('menu') + '<span>Menu</span><span class="count" hidden></span></button>';
    return bar;
  }

  // The search row on pages other than home: it searches the games there.
  function buildTop() {
    var top = el('div', 'top');
    top.innerHTML =
      '<form class="search" id="search-form" role="search" action="/library/">' + icon('search') +
        '<label class="sr" for="q">Search titles</label>' +
        '<input id="q" name="q" type="search" placeholder="Search titles" autocomplete="off" spellcheck="false" maxlength="80">' +
      '</form>' +
      '<div class="theme-wrap"></div>';
    return top;
  }

  function buildFoot() {
    var foot = el('footer', 'foot');
    var links = LEGAL.map(function (x) { return '<a href="' + x.href + '">' + x.label + '</a>'; }).join('');
    foot.innerHTML = '<div class="foot-in"><nav aria-label="About the site">' + links + '</nav>' +
      '<button class="switch-btn" id="motion" type="button" role="switch" aria-checked="true"><span class="track" aria-hidden="true"></span>Background motion</button>' +
      '<p class="affiliation">Based on the original project by <a href="https://googledrive1234.github.io">googledrive1234</a>.</p>' +
      '<p class="affiliation">Kerro is an independent entertainment project. It is not affiliated with Google or your school.</p></div>';
    if (window.top === window.self) addLegalNotice(foot);
    return foot;
  }

  function addLegalNotice(foot) {
    var key = 'gv.legal.notice.v1';
    var version = '2026-10-14';
    try { if (localStorage.getItem(key) === version) return; } catch (e) {}
    var notice = el('section', 'legal-notice');
    notice.setAttribute('aria-label', 'Site terms and analytics');
    notice.innerHTML = '<div class="legal-notice-copy">' +
      '<p class="legal-notice-terms">By using Kerro, you agree to our <a href="/legal/terms-and-conditions/">Terms and Conditions</a>.</p>' +
      '<p class="legal-notice-analytics">Analytics tracking is on. Read our <a href="/legal/privacy-policy/">Privacy Policy</a> and <a href="/legal/cookies/">Cookies notice</a>.</p>' +
      '</div><button class="btn" type="button">Got it</button>';
    var observer;
    function reserveSpace() {
      if (notice.isConnected) foot.style.paddingBottom = notice.getBoundingClientRect().height + 24 + 'px';
    }
    function dismiss() {
      if (observer) observer.disconnect();
      notice.remove();
      foot.style.paddingBottom = '';
      window.removeEventListener('storage', onStorage);
      showNotice();
    }
    function onStorage(e) { if (e.key === key && e.newValue === version) dismiss(); }
    notice.querySelector('button').addEventListener('click', function () {
      try { localStorage.setItem(key, version); } catch (e) {}
      dismiss();
    });
    window.addEventListener('storage', onStorage);
    foot.appendChild(notice);
    if (window.ResizeObserver) {
      observer = new ResizeObserver(reserveSpace);
      observer.observe(notice);
    }
    requestAnimationFrame(reserveSpace);
  }

  function build() {
    var body = document.body;
    if (!$('gv-icons')) {
      var sprite = el('div', null, '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + ICONS + '</svg>');
      sprite.firstChild.id = 'gv-icons';
      body.prepend(sprite.firstChild);
    }

    var main = document.querySelector('.main');
    if (!main) {
      // An inner page: its <main class="page"> goes into a main column.
      var page = document.querySelector('body > .page, body > main');
      main = el('div', 'main');
      main.id = 'top';
      if (page) {
        page.before(main);
        main.append(page);
        if (!page.id) page.id = 'content';
      } else {
        body.append(main);
      }
      main.prepend(buildTop());
    }

    var skip = el('a', 'skip', 'Skip to content');
    skip.href = $('content') ? '#content' : '#q';
    var layers = el('div', null,
      '<div class="fog" id="fog" aria-hidden="true"></div>' +
      '<canvas class="motes" id="orbs" aria-hidden="true"></canvas>' +
      '<canvas class="motes" id="motes" aria-hidden="true"></canvas>' +
      '<div class="grain" id="grain" aria-hidden="true"></div>');
    body.insertBefore(skip, main);
    while (layers.firstChild) body.insertBefore(layers.firstChild, main);
    body.insertBefore(buildBar(), main);
    body.insertBefore(buildSide(), main);
    if (!main.querySelector('.foot')) main.append(buildFoot());

    setCurrent(location.pathname);
    wireSide();
    wireSearch();
    startBell();
    paintMe();
    showNotice();
  }

  function showNotice() {
    if (!NOTICE.text || read(NOTICE_KEY, null) === NOTICE.id || window.top !== window.self) return;
    if (document.querySelector('.legal-notice, .notice-bar')) return;
    var box = el('div', 'notice-bar');
    box.setAttribute('role', 'status');
    box.innerHTML = '<p></p><button class="btn btn-sm" type="button">Got it</button>';
    box.firstChild.textContent = NOTICE.text;
    box.lastChild.addEventListener('click', function () {
      write(NOTICE_KEY, NOTICE.id);
      box.remove();
    });
    document.body.append(box);
  }

  // ── Sidebar ───────────────────────────────────────────────────────────

  function setCurrent(path) {
    var key = keyFor(path || location.pathname);
    var side = $('side');
    if (!side) return;
    side.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var inMore = side.querySelector('.sub-nav [aria-current]');
    if (inMore) $('more').open = true;
  }

  function setMenu(open) {
    var side = $('side'), btn = $('menu-btn');
    side.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('span').textContent = open ? 'Close' : 'Menu';
    btn.querySelector('use').setAttribute('href', open ? '#i-close' : '#i-menu');
    var scrim = document.querySelector('.scrim');
    if (!scrim) {
      scrim = el('div', 'scrim');
      scrim.addEventListener('click', function () { setMenu(false); });
      document.body.append(scrim);
      void scrim.offsetWidth;
    }
    scrim.classList.toggle('on', open);
    if (innerWidth <= 900) {
      document.querySelector('.main').inert = open;
      if (open) side.querySelector('.nav a, .nav summary').focus();
    }
  }

  // Pages that hold chat or friends themselves (the home page) open them in
  // place; everywhere else the links go to where they live.
  var inPage = { unblocker: openProxy };

  // The proxy opens in a blank tab of its own. If the browser blocks that, it
  // opens here instead.
  function openProxy() {
    var blank = window.GV && GV.urlCloak;
    if (!blank || !blank.open('/unblocker/?tab')) location.href = '/unblocker/';
  }
  if (!(window.GV && GV.urlCloak)) {
    var blankJs = document.createElement('script');
    blankJs.src = '/js/urlcloak.js';
    document.head.appendChild(blankJs);
  }

  function wireSide() {
    var side = $('side');
    // A quiet light follows the pointer down each list.
    side.querySelectorAll('.nav').forEach(function (nav) {
      var hl = el('span', 'hl');
      nav.prepend(hl);
      nav.addEventListener('pointerover', function (e) {
        var a = e.target.closest('a, summary');
        if (!a || !nav.contains(a) || a.closest('.sub-nav')) return;
        var fresh = hl.style.opacity !== '1';
        if (fresh) hl.style.transition = 'opacity .2s ease';
        hl.style.transform = 'translateY(' + a.offsetTop + 'px)';
        if (fresh) { void hl.offsetWidth; hl.style.transition = ''; }
        hl.style.opacity = '1';
      });
      nav.addEventListener('pointerleave', function () { hl.style.opacity = '0'; });
    });
    $('menu-btn').addEventListener('click', function () { setMenu(!side.classList.contains('open')); });
    $('more').addEventListener('toggle', function () {
      if (this.open) this.querySelector('.sub-nav').scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    });
    side.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      var key = a.dataset.nav;
      var handler = inPage[key] || (a.id === 'me' && inPage.me);
      if (handler && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        handler(e);
      }
      if (side.classList.contains('open')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && side.classList.contains('open')) { setMenu(false); $('menu-btn').focus(); }
    });
    addEventListener('resize', function () { if (innerWidth > 900 && side.classList.contains('open')) setMenu(false); });
    watchCounts();
  }

  // Unread messages and friend requests, while someone is signed in.
  function watchCounts() {
    function paint(c) {
      c = c || {};
      var chat = (c.unread || 0) + (c.mentions || 0);
      setCount('chat', chat || (c.server ? 'dot' : 0));
      setCount('friends', c.requests || 0);
      var any = chat || c.requests;
      var dot = document.querySelector('#menu-btn .count');
      if (dot) dot.hidden = !any;
    }
    function hook() {
      var s = window.GV && GV.social;
      if (!s || !s.on) return false;
      s.on('counts', paint);
      if (s.counts) paint(s.counts());
      return true;
    }
    if (!hook()) addEventListener('load', hook, { once: true });
  }

  function setCount(key, n) {
    var a = document.querySelector('.side [data-nav="' + key + '"]');
    if (!a) return;
    var b = a.querySelector('.count');
    if (!n) { if (b) b.remove(); return; }
    if (!b) { b = el('span', 'count'); a.append(b); }
    b.classList.toggle('dot', n === 'dot');
    b.textContent = n === 'dot' ? '' : n > 99 ? '99+' : String(n);
  }

  function wireSearch() {
    var form = $('search-form');
    if (!form || form.dataset.home) return;
    // Inner pages search the games on the home page.
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = $('q').value.trim();
      location.href = q ? '/library/?q=' + encodeURIComponent(q) : '/library/';
    });
    document.addEventListener('keydown', function (e) {
      var typing = e.target.matches('input, textarea, select, [contenteditable]');
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); $('q').focus(); }
    });
  }

  // The bell card: the period on now and how long it has left, from
  // js/schedule.js. Quiet outside school hours.
  function startBell() {
    function paint() {
      var S = window.GVSchedule;
      if (!S || !$('bell')) return;
      var s = S.stateFor();
      // Before school counts only in the last hour, not all night.
      var live = s.mode === 'in-class' || s.mode === 'passing' || (s.mode === 'before' && !/^\d+:\d\d:/.test(s.clockText));
      $('bell').classList.toggle('quiet', !live);
      if (!live) return;
      $('bell-now').textContent = s.mode === 'passing' ? 'Passing period' : s.mode === 'before' ? 'Before school' : (s.detail || s.now);
      $('bell-ends').textContent = s.mode === 'in-class' ? 'ends ' + s.endsAt : (s.next ? s.next + ' at ' + s.nextAt : '');
      $('bell-clock').textContent = s.clockText;
      $('bell-bar').style.transform = 'scaleX(' + (s.mode === 'in-class' ? Math.min(1, Math.max(0, s.progress)).toFixed(4) : 0) + ')';
    }
    function go() { paint(); setInterval(paint, 1000); }
    if (window.GVSchedule) go();
    else {
      var s = document.createElement('script');
      s.src = '/js/schedule.js';
      s.onload = go;
      document.head.append(s);
    }
  }

  // The sign-in card. The home page paints it with the account's picture and
  // name; other pages know only the name js/identity.js kept.
  function paintMe(who) {
    var name = $('me-name');
    if (!name) return;
    if (!who) {
      var id = window.GV && GV.identity;
      var known = id && id.accountName ? id.accountName() : null;
      who = known ? { name: known, sub: 'Your profile' } : null;
    }
    name.textContent = who ? who.name : 'Sign in';
    var b = name.parentNode;
    var old = b.querySelector('.verified-badge');
    if (old) old.remove();
    if (who && who.badge) b.insertAdjacentHTML('beforeend', who.badge);
    $('me-sub').textContent = who ? (who.sub || 'Your profile') : 'Back up your saves';
    $('me').setAttribute('aria-label', who ? who.name + ', your profile' : 'Sign in');
    if (who && who.avatar) who.avatar($('me-av'));
    else if (!who) $('me-av').innerHTML = icon('user');
  }

  // ── Themes ────────────────────────────────────────────────────────────
  // Solid themes keep one colour family all the way down (the fog still
  // moves). Scroll themes change colour section by section as you scroll.
  // Each scene: fog highlight, midtone, lowlight, base, and two orb colours.
  // The highlight drifts slowly between hi and hi2, a little way round the
  // colour wheel, so each section's fog shifts colour.
  function hueTurn(rgb, deg) {
    var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, sat = 0, d = mx - mn;
    if (d) {
      sat = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    h = ((h * 360 + deg) % 360 + 360) % 360 / 360;
    function f(t) { t = (t + 1) % 1; var q = l < .5 ? l * (1 + sat) : l + sat - l * sat, pp = 2 * l - q; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < .5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; }
    return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
  }
  function sceneOf(hi, mid, low, base, a, b) { return { hi: hi, hi2: hueTurn(hi, 34), mid: mid, low: low, base: base, orbs: [a, b] }; }
  function solid(id, name, sc) { var x = Object.assign({}, sc, { hi2: hueTurn(sc.hi, 20) }); return { id: id, name: name, kind: 'solid', scenes: [x, x, x] }; }
  function scroll(id, name, a, b, c) { return { id: id, name: name, kind: 'scroll', scenes: [a, b, c] }; }
  var S = {
    amber:    sceneOf([184, 66, 22], [60, 26, 10], [15, 9, 5], [24, 13, 7], [212, 108, 40], [210, 66, 40]),
    crimson:  sceneOf([214, 36, 78], [74, 18, 34], [17, 7, 10], [28, 11, 16], [240, 74, 104], [192, 40, 100]),
    rose:     sceneOf([214, 66, 146], [80, 24, 62], [17, 8, 15], [28, 12, 24], [236, 98, 162], [200, 82, 194]),
    violet:   sceneOf([136, 80, 234], [50, 27, 92], [12, 8, 24], [22, 14, 40], [156, 110, 240], [110, 84, 238]),
    ocean:    sceneOf([30, 120, 222], [6, 42, 62], [4, 8, 18], [8, 14, 28], [40, 200, 222], [96, 124, 255]),
    teal:     sceneOf([18, 130, 140], [6, 30, 46], [3, 10, 12], [6, 16, 20], [60, 206, 164], [56, 126, 226]),
    emerald:  sceneOf([24, 124, 76], [6, 32, 30], [4, 10, 8], [7, 15, 12], [100, 206, 120], [36, 164, 176]),
    nebula1:  sceneOf([220, 66, 180], [78, 30, 86], [14, 10, 26], [28, 13, 30], [255, 92, 150], [176, 84, 224]),
    nebula2:  sceneOf([86, 118, 255], [84, 34, 104], [8, 10, 26], [16, 16, 40], [104, 146, 255], [172, 118, 255]),
    nebula3:  sceneOf([158, 96, 236], [22, 62, 92], [8, 10, 16], [15, 16, 30], [168, 116, 255], [72, 190, 220]),
    plum:     sceneOf([190, 70, 200], [70, 24, 80], [14, 8, 22], [26, 12, 34], [214, 96, 230], [150, 80, 240]),
    indigo:   sceneOf([88, 92, 255], [30, 28, 96], [8, 8, 24], [16, 16, 40], [112, 120, 255], [150, 100, 255]),
    sunset1:  sceneOf([206, 66, 128], [88, 26, 62], [18, 8, 16], [30, 12, 24], [232, 98, 122], [196, 76, 172]),
    sunset2:  sceneOf([200, 72, 196], [74, 24, 84], [14, 8, 22], [26, 12, 34], [226, 100, 210], [160, 86, 240]),
    aurora1:  sceneOf([26, 140, 86], [10, 56, 36], [5, 14, 10], [9, 22, 15], [44, 160, 100], [160, 96, 236]),
    aurora2:  sceneOf([28, 176, 180], [10, 52, 80], [5, 12, 22], [9, 20, 32], [44, 170, 184], [90, 130, 255]),
    tide1:    sceneOf([22, 146, 146], [10, 58, 62], [5, 15, 17], [9, 24, 26], [40, 156, 150], [44, 130, 206]),
    neon1:    sceneOf([185, 56, 194], [80, 22, 84], [14, 6, 18], [26, 10, 30], [230, 81, 162], [135, 81, 230]),
    neon3:    sceneOf([22, 136, 182], [12, 52, 80], [5, 13, 22], [10, 22, 34], [45, 149, 198], [180, 81, 230]),
    dusk1:    sceneOf([206, 40, 136], [82, 20, 40], [18, 8, 12], [30, 12, 18], [255, 80, 110], [200, 50, 140]),
    greyfog:  sceneOf([104, 107, 121], [30, 30, 36], [7, 7, 9], [13, 13, 16], [144, 149, 167], [104, 110, 128])
  };
  var THEMES = [
    solid('amber', 'Amber', S.amber),
    solid('crimson', 'Crimson', S.crimson),
    solid('rose', 'Rose', S.rose),
    solid('violet', 'Violet', S.violet),
    solid('ocean', 'Ocean', S.ocean),
    solid('teal', 'Teal', S.teal),
    solid('emerald', 'Emerald', S.emerald),
    solid('graphite', 'Graphite', S.greyfog),
    scroll('nebula', 'Nebula', S.nebula1, S.nebula2, S.nebula3),
    scroll('sunset', 'Sunset', S.sunset1, S.sunset2, S.crimson),
    scroll('aurora', 'Aurora', S.aurora1, S.aurora2, S.emerald),
    scroll('tide', 'Tide', S.tide1, S.ocean, S.indigo),
    scroll('neon', 'Neon', S.neon1, S.indigo, S.neon3),
    scroll('dusk', 'Dusk', S.dusk1, S.plum, S.ocean)
  ];
  function themeById(id) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i]; return THEMES[8]; }
  // Shiny swatches in each theme's bright colours.
  var SW = {
    amber: [[255, 150, 40], [92, 46, 14], [18, 11, 6], [255, 170, 70]],
    crimson: [[232, 52, 58], [82, 20, 28], [18, 8, 10], [255, 84, 92]],
    rose: [[242, 82, 150], [90, 28, 66], [18, 8, 16], [255, 112, 172]],
    violet: [[152, 92, 255], [56, 30, 100], [12, 8, 24], [172, 122, 255]],
    ocean: [[52, 132, 255], [18, 44, 100], [6, 10, 24], [82, 152, 255]],
    teal: [[32, 200, 190], [12, 70, 72], [5, 16, 18], [62, 222, 202]],
    emerald: [[42, 200, 112], [14, 70, 40], [6, 16, 10], [72, 232, 142]],
    graphite: [[168, 174, 190], [40, 40, 46], [8, 8, 10], [200, 206, 222]],
    nebula: [[236, 64, 104], [86, 118, 255], [158, 96, 236]],
    sunset: [[255, 150, 40], [242, 82, 150], [152, 92, 255]],
    aurora: [[42, 200, 112], [32, 200, 190], [152, 92, 255]],
    tide: [[32, 200, 190], [52, 132, 255], [88, 92, 255]],
    neon: [[242, 82, 150], [40, 210, 255], [152, 92, 255]],
    dusk: [[232, 52, 58], [190, 70, 200], [52, 132, 255]]
  };
  function swatch(node, t) {
    var c = SW[t.id];
    node.replaceChildren();
    node.style.background = t.kind === 'solid'
      ? 'radial-gradient(circle at 30% 28%, rgb(' + c[3] + ') 0%, rgb(' + c[0] + ') 30%, rgb(' + c[1] + ') 70%, rgb(' + c[2] + ') 100%)'
      : 'linear-gradient(135deg, rgb(' + c[0] + ') 0%, rgb(' + c[1] + ') 52%, rgb(' + c[2] + ') 100%)';
  }

  var theme = themeById(read(THEME_KEY, 'nebula'));
  function light() { return document.documentElement.getAttribute('data-theme') === 'light'; }

  function buildThemes(wrap) {
    wrap.innerHTML =
      '<button class="surprise theme-btn" id="theme-btn" type="button" aria-expanded="false" aria-controls="themes">' +
        '<span class="surprise-face theme-face" id="theme-face" aria-hidden="true"></span><span class="surprise-label">Theme</span></button>' +
      '<div class="pop-panel themes" id="themes" hidden>' +
        '<p class="themes-h" id="th-solid">Solid</p>' +
        '<div class="themes-grid" id="themes-solid" role="group" aria-labelledby="th-solid"></div>' +
        '<p class="themes-h" id="th-scroll">Changes as you scroll</p>' +
        '<div class="themes-grid" id="themes-scroll" role="group" aria-labelledby="th-scroll"></div>' +
        '<p class="themes-note" id="themes-note" hidden>The light look in Settings has no moving background. Switch it off there to see these.</p>' +
      '</div>';
    THEMES.forEach(function (t) {
      var b = el('button', 'theme-opt', '<span class="theme-sw" aria-hidden="true"></span><span></span>');
      b.type = 'button';
      b.dataset.theme = t.id;
      swatch(b.firstChild, t);
      b.lastChild.textContent = t.name;
      b.addEventListener('click', function () {
        write(THEME_KEY, t.id); Backdrop.setTheme(t); theme = t; paintThemes();
      });
      $(t.kind === 'solid' ? 'themes-solid' : 'themes-scroll').append(b);
    });
    $('theme-btn').addEventListener('click', function () {
      var open = $('themes').hidden;
      document.dispatchEvent(new CustomEvent('gv:popover', { detail: 'themes' }));
      $('themes').hidden = !open;
      $('theme-btn').setAttribute('aria-expanded', String(open));
      $('themes-note').hidden = !light();
      if (open) ($('themes').querySelector('[aria-pressed="true"]') || $('themes').querySelector('.theme-opt')).focus({ preventScroll: true });
    });
    // Arrow keys move through both groups; Tab leaves the panel in one step.
    $('themes').addEventListener('focusin', function (e) {
      var o = e.target.closest('.theme-opt');
      if (o) document.querySelectorAll('.theme-opt').forEach(function (b) { b.tabIndex = b === o ? 0 : -1; });
    });
    $('themes').addEventListener('keydown', function (e) {
      var opts = Array.prototype.slice.call(document.querySelectorAll('.theme-opt')), i = opts.indexOf(document.activeElement);
      if (i < 0) return;
      var n = $('themes-solid').children.length, cols = 4, j;
      if (e.key === 'ArrowRight') j = i + 1;
      else if (e.key === 'ArrowLeft') j = i - 1;
      else if (e.key === 'ArrowDown') j = i < n && i + cols >= n ? n + (i % cols) : i + cols;
      else if (e.key === 'ArrowUp') j = i >= n && i - cols < n ? n - cols + ((i - n) % cols) : i - cols;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = opts.length - 1;
      else return;
      e.preventDefault();
      opts[Math.max(0, Math.min(opts.length - 1, j))].focus();
    });
    $('themes').addEventListener('focusout', function (e) {
      if (e.relatedTarget && !$('themes').contains(e.relatedTarget) && e.relatedTarget !== $('theme-btn')) closeThemes();
    });
    // A click outside closes the panel, and is swallowed, so it does not
    // also open whatever was under it.
    var swallow = false;
    document.addEventListener('pointerdown', function (e) {
      swallow = !$('themes').hidden && !e.target.closest('#themes, #theme-btn');
    }, true);
    document.addEventListener('click', function (e) {
      if (!swallow || !e.detail) { swallow = false; return; }
      swallow = false; e.preventDefault(); e.stopPropagation(); closeThemes();
    }, true);
    document.addEventListener('gv:popover', function (e) { if (e.detail !== 'themes') closeThemes(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('themes').hidden) { closeThemes(); $('theme-btn').focus(); }
    });
    paintThemes();
  }
  function closeThemes() {
    if (!$('themes') || $('themes').hidden) return;
    $('themes').hidden = true; $('theme-btn').setAttribute('aria-expanded', 'false'); paintThemes();
  }
  function paintThemes() {
    if (!$('theme-face')) return;
    swatch($('theme-face'), theme);
    $('theme-btn').setAttribute('aria-label', 'Theme: ' + theme.name);
    document.querySelectorAll('.theme-opt').forEach(function (b) {
      var on = b.dataset.theme === theme.id;
      b.setAttribute('aria-pressed', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }

  // ── Backdrop ──────────────────────────────────────────────────────────
  // Vanta's FOG drawn at low opacity over near-black, in several colours per
  // section, which change as you scroll. Flat colours show first and stay
  // when WebGL is missing. Over everything, soft orbs of colour drift
  // and small stars fall down and right, with the odd shooting star. Slower
  // machines get a lighter version; pausing motion is the visitor's choice.
  var Backdrop = null;
  function startBackdrop() {
    var api = { tint: function () {}, pause: function () {}, kick: function () {} };
    var SPEEDS = [1.6, 1.6, 1.4];
    var SCENES = theme.scenes, PREV = null, tk = 1;
    document.documentElement.style.setProperty('--hi', SCENES[0].hi.join(', '));
    var LITE = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    document.documentElement.classList.toggle('lite', LITE);
    var effect = null, tint = null, w = [1, 0, 0], paused = false, pauseApplied = false, raf = 0, fogStopped = false;
    var fog = $('fog');
    var weightsFn = defaultWeights;

    function flatBg(s) { return 'rgb(' + s.mid.map(function (v, j) { return Math.round(v * .7 + s.low[j] * .3); }) + ')'; }
    var flats = SCENES.map(function (s, i) {
      var d = el('div', 'flat');
      d.style.background = flatBg(s);
      if (i) d.style.opacity = 0;
      fog.append(d);
      return d;
    });
    fog.classList.add('on');

    function renderOnce() { try { effect.renderer.render(effect.scene, effect.camera); } catch (e) {} }
    function loadScript(src) {
      return new Promise(function (res, rej) {
        var s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = rej; document.head.append(s);
      });
    }
    // Load the fog after the page has painted and the browser is idle.
    // Let the renderer initialize once rather than creating a separate GPU
    // test context. Its existing error fallback keeps the 2D layers moving.
    var fogScripts = null;
    function fetchFog() {
      if (fogScripts) return fogScripts;
      fogScripts = loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js')
        .then(function () { return loadScript('https://cdnjs.cloudflare.com/ajax/libs/vanta/0.5.24/vanta.fog.min.js'); });
      fogScripts.catch(function () {});
      return fogScripts;
    }
    function loadFog() {
      var f = fetchFog();
      if (f) f.then(startFog, startRamp).then(function () { requestAnimationFrame(function () { requestAnimationFrame(startRamp); }); });
      else startRamp();
    }
    function startFog() {
      if (effect || !window.VANTA || !window.THREE) return;
      try {
        var fogScale = 4 * Math.max(1, devicePixelRatio || 1);
        effect = VANTA.FOG({
          el: '#fog', mouseControls: !paused, touchControls: false, gyroControls: false,
          minHeight: 200, minWidth: 200, mouseEase: true, blurFactor: .9, speed: 1, zoom: 1, scale: fogScale, scaleMobile: fogScale,
          highlightColor: hex(SCENES[0].hi), midtoneColor: hex(SCENES[0].mid), lowlightColor: hex(SCENES[0].low), baseColor: hex(SCENES[0].base)
        });
      } catch (e) { effect = null; return; }
      var canvas = effect.renderer && effect.renderer.domElement;
      if (!canvas || !canvas.isConnected) { effect = null; return; }
      canvas.style.zIndex = '2';
      // This layer fills the viewport; page scrolling cannot move it offscreen.
      // Motion/visibility controls already stop its loop when it isn't needed.
      effect.isOnScreen = function () { return true; };
      removeEventListener('scroll', effect.windowMouseMoveWrapper);
      // Follow the display's refresh rate instead of imposing a 20fps cap.
      // Keep the loop controllable because Vanta treats speed 0 as speed 1.
      var fogLoop = effect.animationLoop;
      effect.animationLoop = function () {
        if (fogStopped) return;
        return fogLoop();
      };
      if (paused) { fogStopped = true; cancelAnimationFrame(effect.req); }
      apply();
      // Vanta schedules one more initial resize, which clears its canvas.
      // Keep the colored fallback underneath and reveal only a drawn frame.
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          renderOnce();
          requestAnimationFrame(function () { if (canvas.isConnected) canvas.classList.add('ready'); });
        });
      });
    }
    var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 2000 }); } : function (f) { setTimeout(f, 300); };
    function loadWhenFree() {
      function queue() {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { idle(function () { if (!paused) loadFog(); }); });
        });
      }
      if (document.readyState === 'complete') queue();
      else addEventListener('load', queue, { once: true });
    }

    // Ease the lightweight layers into motion after the first paint instead
    // of waiting on the fog download or a fixed three-second startup delay.
    var ramp = 0, rampFrom = 0;
    function startRamp() { if (!rampFrom) rampFrom = performance.now(); }
    requestAnimationFrame(function () { requestAnimationFrame(startRamp); });
    function rampNow(now) {
      if (!rampFrom || ramp >= 1) return ramp = rampFrom ? 1 : 0;
      var k = Math.min(1, Math.max(0, (now - rampFrom - 150) / 1500));
      return ramp = k * k * (3 - 2 * k);
    }

    var mc = $('motes'), ctx = mc.getContext('2d'), oc = $('orbs'), glow = oc.getContext('2d'), mw = 0, mh = 0, last = 0;
    var orbs = [], stars = [], shots = [], nextShot = 5, lastScroll = scrollY, driftScroll = scrollY;
    var lean = [0, 0], leanT = [0, 0];
    addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      leanT = [(e.clientX / innerWidth - .5), (e.clientY / innerHeight - .5)];
    }, { passive: true });
    document.addEventListener('pointerleave', function () { leanT = [0, 0]; });
    function sprite(rgb) {
      var c = document.createElement('canvas'), g = c.getContext('2d'), r = 128;
      c.width = c.height = r * 2;
      var grad = g.createRadialGradient(r, r, 0, r, r, r);
      [[0, 1], [.15, .93], [.3, .75], [.45, .52], [.6, .3], [.75, .14], [.88, .05], [1, 0]].forEach(function (st) { grad.addColorStop(st[0], 'rgba(' + rgb + ',' + st[1] + ')'); });
      g.fillStyle = grad; g.fillRect(0, 0, r * 2, r * 2);
      return c;
    }
    // Two orb colours per section, from the theme.
    var orbCache = {};
    function orbSprites(t) {
      if (!orbCache[t.id]) orbCache[t.id] = t.scenes.map(function (sc) { return [sprite(sc.orbs[0].join(',')), sprite(sc.orbs[1].join(','))]; });
      return orbCache[t.id];
    }
    var ORB = orbSprites(theme), ORB_PREV = null;
    function rand(a, b) { return a + Math.random() * (b - a); }
    function sizeLayers() {
      var d = Math.min(LITE ? 1 : 2, devicePixelRatio || 1);
      mw = innerWidth; mh = innerHeight;
      mc.width = mw * d; mc.height = mh * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      // Soft glows need no retina detail. Keep stars sharp on their own layer
      // instead of blending every large orb at the display's full resolution.
      oc.width = Math.ceil(mw / 4); oc.height = Math.ceil(mh / 4);
      glow.setTransform(oc.width / mw, 0, 0, oc.height / mh, 0, 0);
    }
    function sizeMotes() {
      var k = LITE ? 2 : 1;
      sizeLayers();
      var area = mw * mh, i;
      orbs = []; stars = [];
      for (i = 0; i < Math.max(5, area / (150000 * k)); i++) {
        var hd = rand(0, 6.283), sp = rand(10, 26);
        orbs.push({ x: rand(0, mw), y: rand(0, mh), r: 220 + 360 * Math.pow(Math.random(), 1.5), sx: rand(1.25, 1.9), rot: rand(0, 3.14), spin: rand(-.05, .05), vx: Math.cos(hd) * sp, vy: Math.sin(hd) * sp * .6, a: rand(.08, .14), slot: i % 2, br: rand(.12, .25), f: rand(.14, .38), ph: rand(0, 6.28), depth: rand(.3, 1) });
      }
      for (i = 0; i < area / (LITE ? 10000 : 8000); i++) { var sr = .7 + 2.1 * Math.pow(Math.random(), 1.1); stars.push({ x: rand(0, mw), y: rand(0, mh), r: sr, u: rand(.35, 1), v: rand(.35, 1), sp: 60 + 60 * (sr - .7), a: rand(.12, .36), tw: rand(.5, 2), ph: rand(0, 6.28) }); }
    }
    function wrap(p, pad) {
      if (p.x < -pad) p.x += mw + pad * 2; else if (p.x > mw + pad) p.x -= mw + pad * 2;
      if (p.y < -pad) p.y += mh + pad * 2; else if (p.y > mh + pad) p.y -= mh + pad * 2;
    }
    var clock = 0;
    function drawMotes(dt) {
      if (paused || !dt) driftScroll = scrollY;
      else driftScroll += (scrollY - driftScroll) * (1 - Math.exp(-dt / 100));
      var ds = paused || !dt ? 0 : driftScroll - lastScroll; lastScroll = driftScroll;
      var s = dt / 1000, i, j, p;
      clock += s;
      ctx.clearRect(0, 0, mw, mh);
      glow.clearRect(0, 0, mw, mh);
      if (dt) { var kl = 1 - Math.exp(-dt / 600); lean[0] += (leanT[0] - lean[0]) * kl; lean[1] += (leanT[1] - lean[1]) * kl; }
      // Orbs: slow, large, breathing; drawn in each scene's colour by its weight.
      glow.globalCompositeOperation = 'lighter';
      var te = ease(tk);
      for (i = 0; i < orbs.length; i++) {
        p = orbs[i];
        p.x += p.vx * s; p.y += p.vy * s - ds * .12 * p.depth; p.rot += p.spin * s;
        wrap(p, p.r * p.sx);
        var breathe = 1 - p.br + p.br * Math.sin(clock * p.f + p.ph);
        glow.save();
        glow.translate(p.x - lean[0] * 14 * p.depth, p.y - lean[1] * 10 * p.depth);
        glow.rotate(p.rot); glow.scale(p.sx, 1);
        for (j = 0; j < 3; j++) {
          if (w[j] < .02) continue;
          if (ORB_PREV && te < 1) {
            glow.globalAlpha = p.a * breathe * w[j] * (1 - te);
            glow.drawImage(ORB_PREV[j][p.slot], -p.r, -p.r, p.r * 2, p.r * 2);
          }
          glow.globalAlpha = p.a * breathe * w[j] * (ORB_PREV ? te : 1);
          glow.drawImage(ORB[j][p.slot], -p.r, -p.r, p.r * 2, p.r * 2);
        }
        glow.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      // Stars: everywhere, drifting down and right, twinkling.
      ctx.fillStyle = '#fff';
      for (i = 0; i < stars.length; i++) {
        p = stars[i];
        p.x += p.u * p.sp * s; p.y += p.v * p.sp * s - ds * .25 * p.r;
        wrap(p, 4 + 10 * p.r);
        ctx.globalAlpha = p.a * (.65 + .35 * Math.sin(clock * p.tw + p.ph));
        ctx.beginPath(); ctx.arc(p.x - lean[0] * 20 * p.r, p.y - lean[1] * 14 * p.r, p.r, 0, 6.283); ctx.fill();
      }
      if (dt && clock > nextShot) {
        nextShot = clock + rand(8, 16);
        shots.push({ x: rand(mw * .2, mw * .75), y: rand(80, mh * .34), vx: rand(650, 900), vy: rand(240, 360), life: 0 });
      }
      for (i = shots.length - 1; i >= 0; i--) {
        p = shots[i];
        p.life += s; p.x += p.vx * s; p.y += p.vy * s;
        var fade = Math.min(1, p.life / .12) * Math.max(0, 1 - p.life / .9), len = .16;
        if (fade <= 0 || p.x > mw + 200) { shots.splice(i, 1); continue; }
        var gr = ctx.createLinearGradient(p.x, p.y, p.x - p.vx * len, p.y - p.vy * len);
        gr.addColorStop(0, 'rgba(255,255,255,' + (.55 * fade) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = gr; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * len, p.y - p.vy * len); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    sizeMotes();
    var seededW = innerWidth, seededH = innerHeight;
    addEventListener('resize', function () {
      if (Math.abs(innerWidth - seededW) > 40 || Math.abs(innerHeight - seededH) > 160) { seededW = innerWidth; seededH = innerHeight; sizeMotes(); }
      else sizeLayers();
      drawMotes(0); if (fogStopped && effect) requestAnimationFrame(renderOnce);
    });

    function smooth(a, b, x) { var k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); }
    // A plain page moves through its three scenes from top to bottom.
    var pageHeight = document.documentElement.scrollHeight;
    if (window.ResizeObserver) new ResizeObserver(function () {
      pageHeight = document.documentElement.scrollHeight;
    }).observe(document.body);
    function defaultWeights() {
      var room = (window.ResizeObserver ? pageHeight : document.documentElement.scrollHeight) - innerHeight;
      if (room < innerHeight * .5) return [1, 0, 0];
      var f = scrollY / room;
      var toB = smooth(.2, .45, f), toC = smooth(.6, .85, f);
      return [1 - toB, toB * (1 - toC), toC];
    }
    function weights() { try { return weightsFn(smooth); } catch (e) { return [1, 0, 0]; } }
    function hex(c) { return (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]); }
    function ease(x) { return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
    function mix(key, t) {
      var out = [0, 0, 0], e = ease(tk), sw = key === 'hi' ? .5 - .5 * Math.cos((clock || 0) * 6.283 / 24) : 0;
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
        var v = SCENES[i][key][j];
        if (sw && SCENES[i].hi2) v = v + (SCENES[i].hi2[j] - v) * sw;
        if (PREV && e < 1) v = PREV[i][key][j] + (v - PREV[i][key][j]) * e;
        out[j] += v * w[i];
      }
      // A hovered game's colour can tint the fog but never make it brighter.
      if (t && key === 'hi') { var yo = .2126 * out[0] + .7152 * out[1] + .0722 * out[2], yt = .2126 * t[0] + .7152 * t[1] + .0722 * t[2], c = yt > yo ? yo / yt : 1; for (var k = 0; k < 3; k++) out[k] += (t[k] * c - out[k]) * .42; }
      return out;
    }
    var tintCur = null;
    function apply() {
      if (flats.length) {
        flats[1].style.opacity = (w[2] > .999 ? 1 : w[1] / (1 - w[2])).toFixed(3);
        flats[2].style.opacity = w[2].toFixed(3);
      }
      if (!effect) return;
      effect.setOptions({
        highlightColor: hex(mix('hi', tintCur)), midtoneColor: hex(mix('mid')), lowlightColor: hex(mix('low')), baseColor: hex(mix('base')),
        speed: (SPEEDS[0] * w[0] + SPEEDS[1] * w[1] + SPEEDS[2] * w[2]) * Math.max(.05, ramp)
      });
      if (fogStopped) renderOnce();
    }
    function loop(now) {
      raf = requestAnimationFrame(loop);
      // A slow frame slows the motion down instead of making it jump.
      var dt = (last ? Math.min(50, now - last) : 0) * rampNow(now);
      last = now;
      var wT = weights(), k = 1 - Math.exp(-dt / 650), moved = false;
      if (tk < 1) { tk = Math.min(1, tk + dt / 900); moved = true; if (tk >= 1) { PREV = null; ORB_PREV = null; } }
      for (var i = 0; i < 3; i++) { var d = (wT[i] - w[i]) * k; if (Math.abs(d) > .0005) moved = true; w[i] += d; }
      if (tint) {
        tintCur = tintCur || mix('hi');
        for (var j = 0; j < 3; j++) { var e = (tint[j] - tintCur[j]) * (1 - Math.exp(-dt / 900)); if (Math.abs(e) > .3) moved = true; tintCur[j] += e; }
      } else if (tintCur) {
        // Ease back to the scene colour instead of snapping.
        var base = mix('hi'), near = true;
        for (var q = 0; q < 3; q++) { tintCur[q] += (base[q] - tintCur[q]) * (1 - Math.exp(-dt / 600)); if (Math.abs(base[q] - tintCur[q]) > .5) near = false; }
        if (near) tintCur = null;
        moved = true;
      }
      if (moved || (dt && now - (loop.lh || 0) > 110)) { loop.lh = now; apply(); }
      drawMotes(paused ? 0 : dt);
    }
    w = weights();
    raf = requestAnimationFrame(loop);
    api.pause = function (p) {
      if (pauseApplied && p === paused) return;
      pauseApplied = true;
      if (!p) loadWhenFree();
      paused = p;
      if (effect) {
        effect.setOptions({ mouseControls: !p });
        if (p) { fogStopped = true; cancelAnimationFrame(effect.req); }
        else if (fogStopped) { fogStopped = false; effect.prevNow = 0; effect.animationLoop(); }
      }
      cancelAnimationFrame(raf); last = 0;
      if (p) { shots.length = 0; w = weights(); apply(); drawMotes(0); }
      else raf = requestAnimationFrame(loop);
    };
    var pend = 0;
    addEventListener('scroll', function () {
      if (paused && !pend) pend = requestAnimationFrame(function () { pend = 0; w = weights(); apply(); drawMotes(0); });
    }, { passive: true });
    api.kick = function () { if (paused) { w = weights(); apply(); drawMotes(0); } };
    api.setWeights = function (fn) { weightsFn = fn || defaultWeights; w = weights(); apply(); };
    function blendOrbs(a, b, k) {
      return a.map(function (pair, j) {
        return pair.map(function (sp, q) {
          var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = sp.width; c.height = sp.height;
          g.globalAlpha = 1 - k; g.drawImage(sp, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; g.drawImage(b[j][q], 0, 0);
          return c;
        });
      });
    }
    api.setTheme = function (t) {
      if (t.scenes === SCENES) return;
      PREV = paused || reduce.matches ? null : SCENES.map(function (sc, i) {
        var e = ease(tk), o = {}, sw = .5 - .5 * Math.cos((clock || 0) * 6.283 / 24);
        ['hi', 'mid', 'low', 'base'].forEach(function (key) {
          var cur = key === 'hi' && sc.hi2 ? sc.hi.map(function (v, j) { return v + (sc.hi2[j] - v) * sw; }) : sc[key];
          o[key] = PREV && e < 1 ? cur.map(function (v, j) { return PREV[i][key][j] + (v - PREV[i][key][j]) * e; }) : cur.slice();
        });
        return o;
      });
      ORB_PREV = PREV ? (ORB_PREV && tk < 1 ? blendOrbs(ORB_PREV, ORB, ease(tk)) : ORB) : null;
      SCENES = t.scenes; ORB = orbSprites(t);
      document.documentElement.style.setProperty('--hi', SCENES[0].hi.join(', '));
      tk = PREV ? 0 : 1;
      flats.forEach(function (d, i) { d.style.background = flatBg(SCENES[i]); });
      apply(); drawMotes(0);
    };
    var tintTimer;
    api.tint = function (rgb) {
      clearTimeout(tintTimer);
      tintTimer = setTimeout(function () { tint = rgb; if (paused) { tintCur = rgb; apply(); } }, 350);
    };
    return api;
  }

  // ── Motion switch ─────────────────────────────────────────────────────
  var userOff = read(MOTION_KEY, false) === true;
  function playing() { return document.body.classList.contains('gv-in-game'); }
  function applyMotion() {
    if (!Backdrop) return;
    var off = userOff || reduce.matches || document.hidden || light() || playing();
    document.documentElement.classList.toggle('paused', off);
    var sw = $('motion');
    if (sw) {
      sw.setAttribute('aria-checked', String(!(userOff || reduce.matches)));
      sw.hidden = reduce.matches;
    }
    Backdrop.pause(off);
  }

  // The footer switch and Settings both come here.
  function setMotion(on) {
    userOff = !on;
    write(MOTION_KEY, userOff); applyMotion();
    document.dispatchEvent(new CustomEvent('gv:motion', { detail: on }));
  }

  function startMotion() {
    // Fine grain so the soft gradients don't band on 8-bit screens.
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
    var img = g.createImageData(128, 128);
    for (var i = 0; i < img.data.length; i += 4) { var v = Math.random() * 255 | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    $('grain').style.backgroundImage = 'url(' + c.toDataURL() + ')';

    Backdrop = startBackdrop();
    $('motion').addEventListener('click', function () { setMotion(userOff); });
    document.addEventListener('visibilitychange', applyMotion);
    reduce.addEventListener('change', applyMotion);
    // A game opening or closing, or the light theme coming on or off.
    new MutationObserver(applyMotion).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(applyMotion).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    addEventListener('storage', function (e) {
      if (e.key === THEME_KEY || e.key === null) {
        var nt = themeById(read(THEME_KEY, 'nebula'));
        if (nt !== theme) { Backdrop.setTheme(nt); theme = nt; paintThemes(); }
      }
      if (e.key === MOTION_KEY || e.key === null) {
        userOff = read(MOTION_KEY, false) === true; applyMotion();
        document.dispatchEvent(new CustomEvent('gv:motion', { detail: !userOff }));
      }
    });
    applyMotion();
  }

  function start() {
    build();
    var wrap = document.querySelector('.top .theme-wrap');
    if (wrap) buildThemes(wrap);
    addEventListener('scroll', function () {
      var top = document.querySelector('.top');
      if (top) top.classList.toggle('stuck', scrollY > 40);
    }, { passive: true });
    startMotion();
  }

  window.GV = window.GV || {};
  window.GV.shell = {
    setCurrent: setCurrent,
    // Opens chat, friends or the profile on this page instead of going to
    // another one: GV.shell.handle('chat', fn).
    handle: function (key, fn) { inPage[key] = fn; },
    paintMe: paintMe,
    setMenu: function (open) { if ($('side')) setMenu(open); },
    closeThemes: closeThemes,
    tint: function (rgb) { if (Backdrop) Backdrop.tint(rgb); },
    kick: function () { if (Backdrop) Backdrop.kick(); },
    setWeights: function (fn) { if (Backdrop) Backdrop.setWeights(fn); },
    // Background motion, as chosen (true unless switched off). A device that
    // asks for reduced motion keeps the background still either way.
    motion: function () { return !userOff; },
    setMotion: function (on) { setMotion(!!on); },
    reducedMotion: function () { return reduce.matches; },
    icon: icon
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
