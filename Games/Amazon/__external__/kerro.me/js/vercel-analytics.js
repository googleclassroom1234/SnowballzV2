/* Vercel Web Analytics: shared first-party page integration. */
(function () {
  'use strict';
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
  try { if (localStorage.getItem('gv.noanalytics') === '1') return; } catch (_) {}
  if (document.querySelector('script[src="/_vercel/insights/script.js"]')) return;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  var script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.appendChild(script);
})();
