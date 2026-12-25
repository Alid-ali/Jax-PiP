"use strict";

const acceptButton = document.getElementById("accept");
const status = document.getElementById("status");

function showEnabled(enabled) {
  status.textContent = enabled
    ? "Bookmark synchronization is enabled."
    : "Synchronization is disabled.";
}

async function send(type) {
  const result = await chrome.runtime.sendMessage({ type });

  if (!result?.success && type !== "JAX_GET_CONSENT") {
    throw new Error(result?.error || "Operation failed");
  }

  return result;
}

acceptButton.addEventListener("click", async () => {
  status.textContent = "Enabling synchronization...";

  try {
    await send("JAX_ACCEPT_CONSENT");
    showEnabled(true);
  } catch (error) {
    status.textContent = error.message;
  }
});

(async () => {
  const result = await send("JAX_GET_CONSENT");
  showEnabled(result.enabled);
})();