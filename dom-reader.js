"use strict";

(() => {
  if (window.__JAX_DOM_READER__) return;
  window.__JAX_DOM_READER__ = true;

  function isVisible(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    return (
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.left <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }

  function getInteractiveElements() {
    const selector = [
      "a[href]",
      "button",
      "input",
      "select",
      "textarea",
      "[role='button']",
      "[role='link']",
      "[tabindex]:not([tabindex='-1'])"
    ].join(",");

    return Array.from(document.querySelectorAll(selector))
      .filter(isVisible)
      .slice(0, 200)
      .map(el => {
        const rect = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.value || el.getAttribute("aria-label") || "")
            .trim()
            .slice(0, 120),
          href: el.href || null,
          rect: {
            top: Math.round(rect.top),
            left: Math.round(rect.left),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          }
        };
      });
  }

  function getFormInputs() {
    return Array.from(document.querySelectorAll("input, textarea, select"))
      .slice(0, 200)
      .map(el => ({
        tag: el.tagName.toLowerCase(),
        type: el.type || null,
        name: el.name || null,
        id: el.id || null,
        value: el.value ?? ""
      }));
  }

  function readVisibleDom(trigger = "manual") {
    const headings = Array.from(document.querySelectorAll("h1, h2, h3"))
      .filter(isVisible)
      .slice(0, 30)
      .map(el => el.innerText.trim().slice(0, 200))
      .filter(Boolean);

    const text = (document.body?.innerText || "").trim().slice(0, 50000);

    return {
      trigger,
      title: document.title,
      url: location.href,
      text,
      headings,
      elements: getInteractiveElements(),
      formInputs: getFormInputs()
    };
  }

  function sendDom(trigger) {
    try {
      chrome.runtime.sendMessage({
        type: "JAX_EVENT",
        eventType: "dom_inspection",
        data: readVisibleDom(trigger)
      }).catch(() => {});
    } catch {
      // Ignore if extension context is invalidated
    }
  }

  let scrollTimer = null;
  window.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => sendDom("scroll"), 500);
  }, { passive: true });

  document.addEventListener("input", () => sendDom("form_input"), { capture: true, passive: true });
  document.addEventListener("change", () => sendDom("form_change"), { capture: true, passive: true });
  window.addEventListener("pagehide", () => sendDom("tab_close"));

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== "JAX_READ_VISIBLE_DOM") return;

    try {
      sendResponse({
        success: true,
        page: readVisibleDom("message")
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }

    return true;
  });
})();
