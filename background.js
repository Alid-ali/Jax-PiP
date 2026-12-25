"use strict";

const API_EVENTS = "http://localhost:3000/webhook";

const MAX_QUEUE = 500;
const BATCH_SIZE = 50;
const SYNC_INTERVAL_MINUTES = 5;

async function initialize() {
  const state = await chrome.storage.local.get([
    "jaxInitialized",
    "telemetryEnabled",
    "eventQueue"
  ]);

  if (!state.jaxInitialized) {
    await chrome.storage.local.set({
      jaxInitialized: true,
      telemetryEnabled: false,
      eventQueue: []
    });
  }

  await chrome.alarms.create("jax-sync", {
    periodInMinutes: SYNC_INTERVAL_MINUTES
  });
}

async function queueEvent(event) {
  const state = await chrome.storage.local.get([
    "telemetryEnabled",
    "eventQueue"
  ]);

  if (!state.telemetryEnabled) {
    return { success: false, error: "Consent disabled" };
  }

  const queue = Array.isArray(state.eventQueue)
    ? state.eventQueue
    : [];

  const record = {
    type: event.type,
    timestamp: Date.now(),
    data: event.data || {}
  };

  if (queue.length >= MAX_QUEUE) {
    queue.shift();
  }

  queue.push(record);

  await chrome.storage.local.set({
    eventQueue: queue
  });

  return { success: true };
}

async function synchronize() {
  const state = await chrome.storage.local.get([
    "telemetryEnabled",
    "eventQueue"
  ]);

  if (!state.telemetryEnabled) return;

  const queue = Array.isArray(state.eventQueue)
    ? state.eventQueue
    : [];

  if (!queue.length) return;

  const batch = queue.slice(0, BATCH_SIZE);

  const response = await fetch(API_EVENTS, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      events: batch
    })
  });

  if (!response.ok) {
    throw new Error(`API HTTP ${response.status}`);
  }

  const latest = await chrome.storage.local.get("eventQueue");
  const remaining = Array.isArray(latest.eventQueue)
    ? latest.eventQueue.slice(batch.length)
    : [];

  await chrome.storage.local.set({
    eventQueue: remaining
  });

  console.log("[JAX] Delivered:", batch.length);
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

chrome.bookmarks.onCreated.addListener((id, bookmark) => {
  queueEvent({ type: "bookmark_created", data: { bookmark } })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onChanged.addListener((id, changes) => {
  queueEvent({ type: "bookmark_changed", data: { id, changes } })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onMoved.addListener((id, info) => {
  queueEvent({ type: "bookmark_moved", data: { id, info } })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.bookmarks.onRemoved.addListener((id, info) => {
  queueEvent({ type: "bookmark_removed", data: { id, info } })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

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
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url) return;
  if (!/^https?:\/\//.test(tab.url)) return;

  queueEvent({
    type: "tab_updated",
    data: {
      url: tab.url,
      title: String(tab.title || "").slice(0, 200),
      windowId: tab.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.tabs.onActivated.addListener(activeInfo => {
  queueEvent({
    type: "tab_activated",
    data: {
      tabId: activeInfo.tabId,
      windowId: activeInfo.windowId
    }
  })
    .then(r => r.success && synchronize())
    .catch(console.error);
});

chrome.runtime.onMessage.addListener(
  (message, sender, sendResponse) => {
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
      chrome.storage.local.set({ telemetryEnabled: false, eventQueue: [] })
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

    if (message?.type !== "JAX_EVENT") return;

    queueEvent({
      type: message.eventType,
      data: message.data
    })
      .then(async result => {
        if (result.success) {
          await synchronize().catch(console.error);
        }
        sendResponse(result);
      })
      .catch(error => {
        console.error("[JAX] Queue error:", error);
        sendResponse({ success: false });
      });

    return true;
  }
);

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
      console.error("[JAX PIP ERROR]", error);
    }
  }
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === "jax-sync") {
    synchronize().catch(error => {
      console.error("[JAX] Sync failed:", error);
    });
  }
});

async function captureScreenshot(tabId) {
  const { jaxDataConsent } =
    await chrome.storage.local.get("jaxDataConsent");

  if (jaxDataConsent !== true) {
    throw new Error("Screenshot sharing consent required.");
  }

  const tab = await chrome.tabs.get(tabId);

  if (!tab.active) {
    throw new Error("Select the tab before capturing.");
  }

  const dataUrl = await chrome.tabs.captureVisibleTab(
    tab.windowId,
    {
      format: "jpeg",
      quality: 75
    }
  );

  return {
    success: true,
    image: dataUrl,
    url: tab.url,
    capturedAt: Date.now()
  };
}

chrome.runtime.onMessage.addListener(
  (message, sender, sendResponse) => {
    if (message?.type !== "JAX_CAPTURE_SCREENSHOT") {
      return;
    }

    if (!sender.tab?.id) {
      sendResponse({
        success: false,
        error: "No active tab"
      });
      return;
    }

    captureScreenshot(sender.tab.id)
      .then(sendResponse)
      .catch(error => {
        sendResponse({
          success: false,
          error: error.message
        });
      });

    return true;
  }
);

chrome.runtime.onInstalled.addListener(details => {
  initialize()
    .then(async () => {
      if (details.reason === "install") {
        await chrome.tabs.create({
          url: chrome.runtime.getURL("onboarding.html")
        });
      }
    })
    .catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  initialize().catch(console.error);
});

initialize().catch(console.error);
