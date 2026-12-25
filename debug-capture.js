"use strict";

const startBtn = document.getElementById("start");
const stopBtn = document.getElementById("stop");
const status = document.getElementById("status");

let stream = null;
let intervalId = null;

async function captureFrame() {
  const track = stream.getVideoTracks()[0];
  const imageCapture = new ImageCapture(track);
  const bitmap = await imageCapture.grabFrame();

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

  const formData = new FormData();
  formData.append("screenshot", blob, `capture-${Date.now()}.png`);

  try {
    await fetch("http://localhost:3000/upload", {
      method: "POST",
      body: formData,
    });
    status.textContent = `Sent frame at ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    status.textContent = `Failed to send frame: ${err.message}`;
  }
}

startBtn.addEventListener("click", async () => {
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  } catch (err) {
    status.textContent = `Permission denied or cancelled: ${err.message}`;
    return;
  }

  // If user stops sharing via the browser's own UI, clean up.
  stream.getVideoTracks()[0].addEventListener("ended", () => stopCapture());

  intervalId = setInterval(captureFrame, 10000);
  startBtn.disabled = true;
  stopBtn.disabled = false;
  status.textContent = "Capturing every 10 seconds...";
});

function stopCapture() {
  if (intervalId) clearInterval(intervalId);
  if (stream) stream.getTracks().forEach((t) => t.stop());
  intervalId = null;
  stream = null;
  startBtn.disabled = false;
  stopBtn.disabled = true;
  status.textContent = "Stopped.";
}

stopBtn.addEventListener("click", stopCapture);
