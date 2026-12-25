"use strict";

document.addEventListener("DOMContentLoaded", async () => {
  const pipButton = document.getElementById("pip-button");
  const pauseButton = document.getElementById("pause-sharing");

  pipButton.addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });

    if (!tab?.id) return;

    try {
      await chrome.tabs.sendMessage(tab.id, {
        action: "TOGGLE_PIP"
      });
    } catch (error) {
      console.error("PiP failed:", error);
    }
  });

  if (pauseButton) {
    pauseButton.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({
        type: "JAX_PAUSE"
      });

      pauseButton.textContent = "Sharing paused";
      pauseButton.disabled = true;
    });
  }

  chrome.runtime.sendMessage({
    type: "JAX_EVENT",
    eventType: "extension.opened"
  }).catch(console.error);

  document.getElementById("privacySettings")
    ?.addEventListener("click", event => {
      event.preventDefault();

      chrome.runtime.openOptionsPage();
    });

  const captureButton = document.getElementById("captureScreenshot");
  const preview = document.getElementById("preview");
  const status = document.getElementById("status");

  captureButton?.addEventListener("click", async () => {
    captureButton.disabled = true;
    status.textContent = "Capturing...";

    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      });

      if (!tab?.id) {
        throw new Error("No active tab.");
      }

      const result = await chrome.runtime.sendMessage({
        type: "JAX_CAPTURE_SCREENSHOT"
      });

      if (!result?.success) {
        throw new Error(result?.error || "Capture failed.");
      }

      preview.src = result.image;
      preview.style.display = "block";

      status.textContent = "Screenshot captured successfully.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      captureButton.disabled = false;
    }
  });
});
