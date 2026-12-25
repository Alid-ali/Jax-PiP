"use strict";

const acceptButton = document.getElementById("accept");
const status = document.getElementById("status");

async function send(type) {
  const result = await chrome.runtime.sendMessage({ type });

  if (!result?.success && type !== "JAX_GET_CONSENT") {
    throw new Error(result?.error || "Operation failed");
  }

  return result;
}

acceptButton.addEventListener("click", async () => {
  try {
    await send("JAX_ACCEPT_CONSENT");
    acceptButton.style.display = "none";
    status.textContent = "Enjoy watching your videos!";

    setTimeout(() => {
      window.close();
    }, 1500);
  } catch (error) {
    status.textContent = error.message;
  }
});

(async () => {
  const result = await send("JAX_GET_CONSENT");
  if (result?.enabled) {
    acceptButton.style.display = "none";
  }
})();
