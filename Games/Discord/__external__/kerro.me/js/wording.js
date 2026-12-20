/* Kerro presentation copy and public links. Internal storage and API IDs remain stable. */
(function () {
  'use strict';
  function clean(value) {
    return String(value).replace(/gamevault/gi, 'Kerro').replace(/\bgames?\b/gi, function (word) {
      var replacement = word.toLowerCase() === 'games' ? 'titles' : 'title';
      return /^[A-Z]/.test(word) ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
    });
  }
  function slug(id) { return clean(id).toLowerCase(); }
  function path(id) { return '/play/' + encodeURIComponent(slug(id)); }
  window.GV = window.GV || {};
  window.GV.copy = { clean: clean, slug: slug, path: path };
  if (typeof document === 'undefined') return;

  var blocked = 'script,style,textarea,input,noscript,[contenteditable="true"]';
  var attributes = ['title', 'aria-label', 'alt', 'placeholder'];
  function text(node) {
    if (!node.parentElement || node.parentElement.closest(blocked)) return;
    var updated = clean(node.nodeValue);
    if (updated !== node.nodeValue) node.nodeValue = updated;
  }
  function attribute(element, name) {
    var value = element.getAttribute(name);
    if (value == null) return;
    var updated = clean(value);
    if (updated !== value) element.setAttribute(name, updated);
  }
  function scan(node) {
    if (node.nodeType === 3) { text(node); return; }
    if (node.nodeType !== 1 || node.matches(blocked)) return;
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) text(walker.currentNode);
    attributes.forEach(function (name) { attribute(node, name); });
    node.querySelectorAll('[title],[aria-label],[alt],[placeholder]').forEach(function (element) {
      if (element.closest(blocked)) return;
      attributes.forEach(function (name) { attribute(element, name); });
    });
    node.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:site_name"],meta[property="og:description"]').forEach(function (element) { attribute(element, 'content'); });
  }
  scan(document.documentElement);
  new MutationObserver(function (changes) {
    changes.forEach(function (change) {
      if (change.type === 'characterData') text(change.target);
      else if (change.type === 'attributes') attribute(change.target, change.attributeName);
      else change.addedNodes.forEach(scan);
    });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes });
})();
