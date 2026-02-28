// content.js
(() => {
  const api = window.__PII_SNIFFER__;
  if (!api) return;

  const state = api.emptyResult();

  function bumpSource(name) {
    state.meta.sources[name] = (state.meta.sources[name] || 0) + 1;
    state.meta.lastUpdated = Date.now();
  }

  // Persist per-tab via chrome.storage.session not available in MV3 content easily across all browsers,
  // so we store per-tab in chrome.storage.local using tabId from runtime message requests.
  // We'll update storage with "current page" key based on location.href (stable enough).
  const key = () => `pii:${location.origin}:${location.pathname}`;

  function save() {
    try {
      chrome.storage.local.set({ [key()]: state });
    } catch (e) {
      // ignore
    }
  }

  // DOM scan (lightweight)
  function scanDOM() {
    try {
      const txt = document.body?.innerText;
      if (txt) {
        api.scanText(txt, state);
        bumpSource("dom");
        save();
      }
    } catch (e) {}
  }

  // Initial + debounced DOM scan
  let domTimer = null;
  function scheduleDOMScan() {
    clearTimeout(domTimer);
    domTimer = setTimeout(scanDOM, 800);
  }

  // Observe DOM changes (don’t go crazy)
  const mo = new MutationObserver(() => scheduleDOMScan());
  document.addEventListener("DOMContentLoaded", () => {
    scheduleDOMScan();
    try {
      mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  });

  // Hook fetch
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);

    try {
      const ct = res.headers.get("content-type") || "";
      // Only scan likely text/json
      if (ct.includes("application/json") || ct.includes("text/") || ct.includes("application/javascript")) {
        const clone = res.clone();
        const text = await clone.text();
        if (text && text.length <= 2_000_000) { // 2MB cap
          api.scanText(text, state);
          bumpSource("fetch");
          save();
        }
      }
    } catch (e) {}

    return res;
  };

  // Hook XHR
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__pii_url = url;
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", function () {
      try {
        const ct = this.getResponseHeader("content-type") || "";
        if (ct.includes("application/json") || ct.includes("text/") || ct.includes("application/javascript")) {
          const text = typeof this.responseText === "string" ? this.responseText : "";
          if (text && text.length <= 2_000_000) {
            api.scanText(text, state);
            bumpSource("xhr");
            save();
          }
        }
      } catch (e) {}
    });

    return origSend.apply(this, args);
  };

  // Expose debug handle in page (optional)
  window.__piiSnifferState = state;
})();
