"use strict";

const acceptButton = document.getElementById("accept");
const declineButton = document.getElementById("decline");
const revokeButton = document.getElementById("revoke");
const status = document.getElementById("status");

function showEnabled(enabled) {
  acceptButton.style.display = enabled ? "none" : "block";
  declineButton.style.display = enabled ? "none" : "block";
  revokeButton.style.display = enabled ? "block" : "none";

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
  acceptButton.disabled = true;
  status.textContent = "Enabling synchronization...";

  try {
    await send("JAX_ACCEPT_CONSENT");
    showEnabled(true);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    acceptButton.disabled = false;
  }
});

declineButton.addEventListener("click", async () => {
  status.textContent = "Synchronization remains disabled.";
});

revokeButton.addEventListener("click", async () => {
  revokeButton.disabled = true;

  try {
    await send("JAX_REVOKE_CONSENT");
    showEnabled(false);
  } catch (error) {
    status.textContent = error.message;
  } finally {
    revokeButton.disabled = false;
  }
});

(async () => {
  const result = await send("JAX_GET_CONSENT");
  showEnabled(result.enabled);
})();
