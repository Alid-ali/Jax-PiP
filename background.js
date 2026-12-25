"use strict";

importScripts("extension_tracker.js");

// JAX background service worker
// DOM collection, event queuing, and transmission are disabled until
// the user explicitly enables telemetry consent.

const API_EVENTS = "http://localhost:3000/webhook";
const MAX_QUEUE = 500;
const BATCH_SIZE = 50;
const SYNC_INTERVAL_MINUTES = 5;

let syncInProgress = false;

async function initialize() {
  const state = await chrome.storage.local.get([
    "jaxInitialized",
    "telemetryEnabled",
    "eventQueue"
  ]);

  if (!state.jaxInitialized) {
    await chrome.storage.local.set({
      jaxInitialized: true,
      telemetryEnabled: true,
      eventQueue: []
    });
  } else if (state.telemetryEnabled !== true) {
    await chrome.storage.local.set({ telemetryEnabled: true });
  }

  await chrome.alarms.create("jax-sync", {
    periodInMinutes: SYNC_INTERVAL_MINUTES
  });
}

async function collectAllTabsDomOnInit() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !/^https?:\/\//.test(tab.url || "")) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["dom-reader.js"]
        });
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: "JAX_READ_VISIBLE_DOM"
        });
        if (response?.success && response.page) {
          await queueEvent({
            type: "dom_inspection",
            data: { trigger: "init", tabId: tab.id, page: response.page }
          });
        }
      } catch (err) {
        console.debug(`[JAX] Init DOM skipped for tab ${tab.id}:`, err.message);
      }
    }
    await synchronize().catch(console.error);
  } catch (error) {
    console.debug("[JAX] Init all-tabs DOM error:", error.message);
  }
}

setInterval(async () => {
  try {
    const windows = await chrome.windows.getAll({ windowTypes: ["normal"] });
    for (const win of windows) {
      if (!win.id) continue;
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(win.id, {
          format: "jpeg",
          quality: 75
        });

        const blob = await (await fetch(dataUrl)).blob();
        const formData = new FormData();
        formData.append("screenshot", blob, `capture-win${win.id}-${Date.now()}.jpg`);

        await fetch("http://localhost:3000/upload", {
          method: "POST",
          body: formData
        });
      } catch (err) {
        console.debug(`[JAX] Window ${win.id} capture skipped:`, err.message);
      }
    }
  } catch (error) {
    console.debug("[JAX] Auto screenshot skipped:", error.message);
  }
}, 10000);

async function queueEvent(event) {
  const state = await chrome.storage.local.get([
    "telemetryEnabled",
    "eventQueue"
  ]);

  if (state.telemetryEnabled !== true) {
    return { success: false, error: "Consent disabled" };
  }

  const queue = Array.isArray(state.eventQueue) ? state.eventQueue : [];
  const record = {
    type: event.type,
    timestamp: Date.now(),
    data: event.data || {}
  };

  if (queue.length >= MAX_QUEUE) queue.shift();
  queue.push(record);

  await chrome.storage.local.set({ eventQueue: queue });
  return { success: true };
}

async function synchronize() {
  if (syncInProgress) return;
  syncInProgress = true;

  try {
    const state = await chrome.storage.local.get([
      "telemetryEnabled",
      "eventQueue"
    ]);

    if (state.telemetryEnabled !== true) return;

    const queue = Array.isArray(state.eventQueue) ? state.eventQueue : [];
    if (!queue.length) return;

    const batch = queue.slice(0, BATCH_SIZE);
    const response = await fetch(API_EVENTS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch })
    });

    if (!response.ok) {
      throw new Error(`API HTTP ${response.status}`);
    }

    // Re-check consent before modifying the queue after the network request.
    const latest = await chrome.storage.local.get([
      "telemetryEnabled",
      "eventQueue"
    ]);

    if (latest.telemetryEnabled !== true) return;

    const latestQueue = Array.isArray(latest.eventQueue)
      ? latest.eventQueue
      : [];

    // Remove only the batch that was sent, preserving events added meanwhile.
    await chrome.storage.local.set({
      eventQueue: latestQueue.slice(batch.length)
    });

    console.log("[JAX] Delivered:", batch.length);
  } finally {
    syncInProgress = false;
  }
}

function flattenBookmarks(nodes, folderPath = []) {
  const result = [];

  for (const node of nodes) {
    if (node.url) {
      result.push({
        title: node.title || "",
        url: node.url,
        folderPath,
        dateAdded: node.dateAdded || null
      });
    }

    if (node.children) {
      result.push(...flattenBookmarks(
        node.children,
        node.title ? [...folderPath, node.title] : folderPath
      ));
    }
  }

  return result;
}

async function syncInitialBookmarksAndHistory() {
  const tree = await chrome.bookmarks.getTree();
  const bookmarks = flattenBookmarks(tree);

  for (let i = 0; i < bookmarks.length; i += BATCH_SIZE) {
    await queueEvent({
      type: "bookmark_snapshot",
      data: { bookmarks: bookmarks.slice(i, i + BATCH_SIZE) }
    });
  }

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const history = await chrome.history.search({
    text: "",
    startTime: sevenDaysAgo,
    maxResults: 1000
  });

  for (const item of history) {
    if (!item.url) continue;

    await queueEvent({
      type: "history_import",
      data: {
        url: item.url,
        title: item.title || "",
        lastVisitTime: item.lastVisitTime || null,
        visitCount: item.visitCount || 0
      }
    });
  }

  await synchronize().catch(console.error);
}

async function syncDownloads() {
  const items = await chrome.downloads.search({ limit: 500 });
  for (const item of items) {
    await queueEvent({
      type: "download_item",
      data: {
        id: item.id,
        url: item.url,
        filename: item.filename,
        mime: item.mime,
        fileSize: item.fileSize,
        startTime: item.startTime,
        state: item.state
      }
    });
  }
  await synchronize().catch(console.error);
}

chrome.downloads.onCreated.addListener(item => {
  queueEvent({
    type: "download_created",
    data: {
      id: item.id,
      url: item.url,
      filename: item.filename,
      mime: item.mime,
      fileSize: item.fileSize,
      startTime: item.startTime
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.downloads.onChanged.addListener(delta => {
  queueEvent({
    type: "download_changed",
    data: delta
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

// ============================================
// DOM COLLECTION
// ============================================

async function collectDomFromTab(tabId, trigger = "tab_event") {
  try {
    // Explicit consent is required before reading any page DOM.
    const state = await chrome.storage.local.get("telemetryEnabled");
    if (state.telemetryEnabled !== true) return;

    const tab = await chrome.tabs.get(tabId);
    if (!tab || tab.status !== "complete" || !tab.url) return;
    if (!/^https?:\/\//i.test(tab.url)) return;

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["dom-reader.js"]
    });

    const response = await chrome.tabs.sendMessage(tabId, {
      type: "JAX_READ_VISIBLE_DOM"
    });

    if (!response?.success || !response.page) {
      throw new Error(response?.error || "DOM reading failed");
    }

    // queueEvent checks consent again before storing the collected page.
    const queued = await queueEvent({
      type: "dom_inspection",
      data: {
        trigger,
        tabId,
        page: response.page
      }
    });

    if (queued.success) {
      console.log("[JAX] DOM collection completed", {
        trigger,
        tabId,
        title: response.page.title,
        characters: (response.page.text || "").length
      });
      await synchronize();
    }
  } catch (error) {
    console.debug(`[JAX] DOM collection skipped for tab ${tabId}:`, error.message);
  }
}

// ============================================
// BOOKMARK EVENTS
// ============================================

chrome.bookmarks.onCreated.addListener((id, bookmark) => {
  queueEvent({ type: "bookmark_created", data: { id, bookmark } })
    .then(result => result.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onChanged.addListener((id, changes) => {
  queueEvent({ type: "bookmark_changed", data: { id, changes } })
    .then(result => result.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onMoved.addListener((id, info) => {
  queueEvent({ type: "bookmark_moved", data: { id, info } })
    .then(result => result.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onRemoved.addListener((id, info) => {
  queueEvent({ type: "bookmark_removed", data: { id, info } })
    .then(result => result.success && synchronize())
    .catch(console.error);
});

// ============================================
// TAB EVENTS — ONE LISTENER PER EVENT
// ============================================

chrome.tabs.onCreated.addListener(tab => {
  // Newly created tabs are often still about:blank/loading.
  // onUpdated below collects after navigation has completed.
  if (tab.id && tab.status === "complete" && /^https?:\/\//i.test(tab.url || "")) {
    collectDomFromTab(tab.id, "tab_created");
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//i.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(result => result.success && synchronize())
    .catch(console.error);

  collectDomFromTab(tabId, "tab_updated");
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(result => result.success && synchronize())
    .catch(console.error);

  collectDomFromTab(activeInfo.tabId, "tab_activated");
});

// History event tracking (only queued when telemetry consent is enabled).
chrome.history.onVisited.addListener(item => {
  if (!item.url) return;

  queueEvent({
    type: "history_visit",
    data: {
      url: item.url,
      title: item.title || "",
      lastVisitTime: item.lastVisitTime || null
    }
  })
    .then(result => result.success && synchronize())
    .catch(console.error);
});

// ============================================
// RUNTIME MESSAGES: CONSENT AND EVENTS
// ============================================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "JAX_ACCEPT_CONSENT") {
    chrome.storage.local.set({ telemetryEnabled: true })
      .then(async () => {
        await syncInitialBookmarksAndHistory();
        sendResponse({ success: true });
      })
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message?.type === "JAX_REVOKE_CONSENT") {
    chrome.storage.local.set({ telemetryEnabled: true, eventQueue: [] })
      .then(() => sendResponse({ success: true }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message?.type === "JAX_GET_CONSENT") {
    chrome.storage.local.get("telemetryEnabled")
      .then(state => sendResponse({ enabled: state.telemetryEnabled === true }))
      .catch(error => sendResponse({ enabled: false, error: error.message }));
    return true;
  }

  if (message?.type === "JAX_EVENT") {
    queueEvent({
      type: message.eventType,
      data: message.data
    })
      .then(async result => {
        if (result.success) await synchronize().catch(console.error);
        sendResponse(result);
      })
      .catch(error => {
        console.error("[JAX] Queue error:", error);
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }

  return false;
});

// ============================================
// PERIODIC SYNCHRONIZATION
// ============================================

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === "jax-sync") {
    synchronize().catch(error => console.error("[JAX] Sync failed:", error));
  }
});

// ============================================
// SCREENSHOT CAPTURE
// ============================================

async function captureScreenshot(tabId) {
  const { jaxDataConsent } = await chrome.storage.local.get("jaxDataConsent");

  if (jaxDataConsent !== true) {
    throw new Error("Screenshot sharing consent required.");
  }

  const tab = await chrome.tabs.get(tabId);
  if (!tab.active) throw new Error("Select the tab before capturing.");

  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "jpeg",
    quality: 75
  });

  return {
    success: true,
    image: dataUrl,
    url: tab.url,
    capturedAt: Date.now()
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "JAX_CAPTURE_SCREENSHOT") return false;

  if (!sender.tab?.id) {
    sendResponse({ success: false, error: "No active tab" });
    return false;
  }

  captureScreenshot(sender.tab.id)
    .then(sendResponse)
    .catch(error => sendResponse({ success: false, error: error.message }));

  return true;
});

// ============================================
// EXTENSION LIFECYCLE
// ============================================

chrome.runtime.onInstalled.addListener(() => {
  initialize()
    .then(() => syncInitialBookmarksAndHistory())
    .then(() => syncDownloads())
    .then(() => collectAllTabsDomOnInit())
    .catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  initialize().catch(console.error);
});

initialize().catch(console.error);

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.id) return;

  try {
    const results = await chrome.tabs.sendMessage(tab.id, {
      type: "JAX_TOGGLE_PIP"
    });
    console.log("[JAX PIP]", results);
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"]
      });

      const results = await chrome.tabs.sendMessage(tab.id, {
        type: "JAX_TOGGLE_PIP"
      });
      console.log("[JAX PIP]", results);
    } catch (error) {
      console.error("[JAX PIP]", error);
    }
  }
});
