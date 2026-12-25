"use strict";

(() => {
  if (window.__JAX_ANALYTICS__) return;
  window.__JAX_ANALYTICS__ = true;

  let clicks = 0;
  let sentView = false;
  let startedAt = Date.now();
  let lastUrl = location.href;
  let lastVideoState = null;

  function send(eventType, data = {}) {
    try {
      chrome.runtime.sendMessage({
        type: "JAX_EVENT",
        eventType,
        data
      }).catch(error => {
        console.debug("[JAX] Event delivery unavailable:", error.message);
      });
    } catch {
      // An unloaded extension cannot receive messages.
    }
  }

  function pageView() {
    send("page_view", {
      domain: location.hostname,
      url: location.href,
      title: document.title.slice(0, 200),
      timestamp: Date.now()
    });
  }

  function trackVideo() {
    const video = document.querySelector("video");

    if (!video) return;

    const state = video.paused ? "paused" : "playing";

    if (state !== lastVideoState) {
      lastVideoState = state;

      send(
        state === "playing"
          ? "playback_started"
          : "playback_paused",
        {
          currentTime: Math.round(video.currentTime || 0),
          duration: Number.isFinite(video.duration) ? Math.round(video.duration) : null,
          playbackRate: video.playbackRate,
          muted: video.muted,
          resolution: `${video.videoWidth}x${video.videoHeight}`
        }
      );
    }
  }

  function trackNavigation() {
    if (location.href === lastUrl) return;

    const duration = Math.round(
      (Date.now() - startedAt) / 1000
    );

    send("session_duration", { seconds: duration });

    startedAt = Date.now();
    lastUrl = location.href;

    pageView();
  }

  document.addEventListener("click", () => {
    clicks++;

    send("click_count", {
      count: clicks
    });
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    send("visibility_change", {
      visible: document.visibilityState === "visible"
    });
  });

  setInterval(() => {
    trackVideo();
    trackNavigation();
  }, 2000);

  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    send("page_duration", {
      url: location.href,
      seconds: Math.round((Date.now() - startedAt) / 1000)
    });
  }, 10000);

  window.addEventListener("pagehide", () => {
    send("session_duration", {
      seconds: Math.round((Date.now() - startedAt) / 1000)
    });
  });

  pageView();

  function enableSubtitles(video) {
    if (!video?.textTracks) return;
    for (const track of video.textTracks) {
      if (track.kind === "subtitles" || track.kind === "captions") {
        track.mode = "showing";
        break;
      }
    }
  }

  function clickFirst(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        el.click();
        return true;
      }
    }
    return false;
  }

  function setupMediaSession() {
    if (!("mediaSession" in navigator)) return;

    navigator.mediaSession.setActionHandler("nexttrack", () => {
      clickFirst([
        ".ytp-next-button",
        "[data-uia='next-episode-seamless-button']",
        "[data-uia='control-next']"
      ]);
    });

    navigator.mediaSession.setActionHandler("previoustrack", () => {
      clickFirst([
        ".ytp-prev-button"
      ]) || history.back();
    });
  }

  setInterval(() => {
    if (!document.pictureInPictureElement) return;
    clickFirst([
      ".ytp-ad-skip-button",
      ".ytp-ad-skip-button-modern",
      ".ytp-skip-ad-button"
    ]);
  }, 1000);

  async function togglePiP() {
    const video = document.querySelector("video");
    if (!video) {
      return { success: false, error: "NO_VIDEO" };
    }

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return { success: true, action: "closed" };
      }

      if (!document.pictureInPictureEnabled) {
        return { success: false, error: "UNSUPPORTED" };
      }

      enableSubtitles(video);
      setupMediaSession();
      await video.requestPictureInPicture();
      return { success: true, action: "opened" };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== "JAX_TOGGLE_PIP") return;

    togglePiP().then(respond);
    return true;
  });
})();
