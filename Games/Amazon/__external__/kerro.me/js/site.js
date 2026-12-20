/* Kerro inner pages: the scripts every page shares, loaded from here so a
   new page cannot miss one. The sidebar, search row, background and footer
   come from /js/shell.js, which each page loads itself (before this file),
   with /css/shell.css and /css/site.css. */
(function () {
  'use strict';

  function load(src) {
    if (document.querySelector('script[src="' + src + '"]')) return;
    var s = document.createElement('script');
    s.src = src;
    s.defer = true;
    document.head.appendChild(s);
  }

  load('/js/shell.js');
  load('/js/broadcast.js');
  load('/js/status-banner.js');
  load('/js/fun.js');
})();
