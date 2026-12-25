# Jax PiP

YouTube Picture-in-Picture Chrome/Edge Manifest V3 extension with consent-based usage analytics.

## Features

- **Direct PiP Toggle:** Click the extension icon on any YouTube video to open/close native Picture-in-Picture.
- **Consent-Based Telemetry:** First-install onboarding (`onboarding.html`) gates all analytics and synchronization.
- **Event Pipeline:** Batches and delivers tab, history (last 7 days), bookmark, and YouTube playback events to a configurable webhook endpoint. See [EVENTS.md](EVENTS.md) for payload schemas.

## Setup

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Update `API_EVENTS` in `background.js` and `host_permissions` in `manifest.json` to your webhook URL (defaults to `http://localhost:3000/webhook`).
