"use strict";

function isExtensionContextValid() {
  try {
    return Boolean(
      chrome?.runtime?.id &&
      chrome.runtime.getURL
    );
  } catch {
    return false;
  }
}

async function sendJaxMessage(message) {
  if (!isExtensionContextValid()) {
    return {
      success: false,
      error: "Extension context invalidated"
    };
  }

  try {
    return await chrome.runtime.sendMessage(message);
  } catch (error) {
    if (
      error.message?.includes("Extension context invalidated") ||
      error.message?.includes("message port closed")
    ) {
      return {
        success: false,
        error: "Extension was reloaded"
      };
    }

    throw error;
  }
}
