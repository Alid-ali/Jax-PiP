"use strict";

const accept = document.getElementById("accept");
const decline = document.getElementById("decline");
const message = document.getElementById("message");

async function decide(accepted) {
  accept.disabled = true;
  decline.disabled = true;

  try {
    const result = await chrome.runtime.sendMessage({
      type: "CONSENT_DECISION",
      accepted
    });

    if (!result?.success) {
      throw new Error(result?.error || "Consent could not be saved.");
    }

    window.close();
  } catch (error) {
    message.textContent = error.message;
    accept.disabled = false;
    decline.disabled = false;
  }
}

accept.addEventListener("click", () => decide(true));
decline.addEventListener("click", () => decide(false));
