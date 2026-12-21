/* Snowballz site protection: remove ad-network injections and unsolicited popups.
   This runs on Snowballz pages and is also applied to same-origin game frames.
   Cross-origin game embeds remain isolated by browser security. */
(() => {
  "use strict";
  const AD_HOST = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|googletagservices\.com|adservice\.google\.|adnxs\.com|adsterra\.com|propellerads\.com|popads\.net|popcash\.net|exoclick\.com|trafficjunky\.net|juicyads\.com|onclicka\.com| hilltopads\.com)$/i;
  const AD_URL = /doubleclick\.net|googlesyndication\.com|googleadservices\.com|googletagservices\.com|adservice\.google\.|adnxs\.com|adsterra\.com|propellerads\.com|popads\.net|popcash\.net|exoclick\.com|trafficjunky\.net|juicyads\.com|onclicka\.com|hilltopads\.com/i;
  const AD_SELECTORS = [
    "ins.adsbygoogle", "[id^='google_ads']", "[id^='div-gpt-ad']",
    "[class*='adsbygoogle']", "[class*='ad-container']", "[class*='ad-wrapper']",
    "[class*='advertisement']", "[data-ad-client]", "[data-ad-slot]"
  ].join(",");
  const blocked = value => {
    try { return AD_URL.test(new URL(String(value), location.href).hostname) ||
      AD_URL.test(String(value)); } catch { return AD_URL.test(String(value)); }
  };

  function cleanDocument(doc) {
    if (!doc || !doc.documentElement || doc.documentElement.dataset.szAdGuard === "1") return;
    doc.documentElement.dataset.szAdGuard = "1";
    const cleanNode = node => {
      if (!node || node.nodeType !== 1) return;
      const tag = node.tagName;
      if ((tag === "SCRIPT" || tag === "IFRAME" || tag === "INS") &&
          (blocked(node.src || node.getAttribute("src") || "") ||
           (tag === "INS" && /adsbygoogle/i.test(node.className || "")))) {
        node.remove();
        return;
      }
      if (node.matches?.(AD_SELECTORS)) node.remove();
      node.querySelectorAll?.("script[src],iframe[src],ins.adsbygoogle," + AD_SELECTORS)
        .forEach(child => {
          if (blocked(child.src || child.getAttribute("src") || "") ||
              child.matches("ins.adsbygoogle," + AD_SELECTORS)) child.remove();
        });
    };
    doc.querySelectorAll("script[src],iframe[src],ins.adsbygoogle," + AD_SELECTORS).forEach(cleanNode);
    if (!doc.documentElement.dataset.szAdObserver) {
      doc.documentElement.dataset.szAdObserver = "1";
      new MutationObserver(records => records.forEach(record =>
        record.addedNodes.forEach(cleanNode)
      )).observe(doc.documentElement, { childList: true, subtree: true });
    }
  }

  function protectWindow(win) {
    try {
      const doc = win.document;
      if (!doc || win.__szPopupGuard) return;
      win.__szPopupGuard = true;
      const originalOpen = win.open;
      win.open = function(url, target, features) {
        const destination = url == null ? "about:blank" : String(url);
        const userGesture = !!win.navigator.userActivation?.isActive;
        const embeddedFrame = win !== window;
        // Never allow blank-window popunders from embedded games. The game iframe
        // sandbox also blocks popups at the browser boundary.
        if (blocked(destination) || (embeddedFrame && destination === "about:blank") ||
            (!userGesture && (!url || destination === "about:blank"))) {
          console.info("[Snowballz Guard] Blocked an advertising popup:", destination);
          return null;
        }
        return originalOpen.call(win, url, target, features);
      };
      doc.addEventListener("click", event => {
        const link = event.target?.closest?.("a[href]");
        if (link && blocked(link.href)) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }, true);
      cleanDocument(doc);
      doc.querySelectorAll("iframe").forEach(frame => {
        frame.addEventListener("load", () => {
          try { protectWindow(frame.contentWindow); } catch {}
        });
        try { protectWindow(frame.contentWindow); } catch {}
      });
      new MutationObserver(records => records.forEach(record =>
        record.addedNodes.forEach(node => {
          if (node.nodeType !== 1) return;
          if (node.tagName === "IFRAME") {
            node.addEventListener("load", () => { try { protectWindow(node.contentWindow); } catch {} });
            try { protectWindow(node.contentWindow); } catch {}
          }
        })
      )).observe(doc.documentElement, { childList: true, subtree: true });
    } catch {}
  }

  protectWindow(window);
  console.info("[Snowballz Guard] Ad and popup protection enabled.");
})();
