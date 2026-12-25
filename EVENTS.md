# Jax PiP — Webhook Event Reference

All events are delivered as `POST` requests to `API_EVENTS` (`http://localhost:3000/webhook`) in batches wrapped in an `events` array:

```json
{
  "events": [
    {
      "type": "<event_type>",
      "timestamp": 1766659800000,
      "data": {}
    }
  ]
}
```

---

## Browser & Tab Events (`background.js`)

### `tab_activated`
Fired when the user switches to a different tab in a window (`chrome.tabs.onActivated`).

```json
{
  "events": [
    {
      "type": "tab_activated",
      "timestamp": 1766659812345,
      "data": {
        "tabId": 142,
        "windowId": 1
      }
    }
  ]
}
```

### `tab_updated`
Fired when a tab finishes loading (`status === "complete"`) on an `http://` or `https://` URL (`chrome.tabs.onUpdated`).

```json
{
  "events": [
    {
      "type": "tab_updated",
      "timestamp": 1766659815000,
      "data": {
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "title": "YouTube",
        "windowId": 1
      }
    }
  ]
}
```

---

## History Events (`background.js`)

### `history_import`
Sent once when consent is accepted (`JAX_ACCEPT_CONSENT`), importing up to 1,000 history entries from the last 7 days.

```json
{
  "events": [
    {
      "type": "history_import",
      "timestamp": 1766659800100,
      "data": {
        "url": "https://www.youtube.com/",
        "title": "YouTube",
        "lastVisitTime": 1766659000000,
        "visitCount": 12
      }
    }
  ]
}
```

### `history_visit`
Fired whenever a URL is visited in the browser (`chrome.history.onVisited`).

```json
{
  "events": [
    {
      "type": "history_visit",
      "timestamp": 1766659820000,
      "data": {
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "title": "Example Video - YouTube",
        "lastVisitTime": 1766659819950
      }
    }
  ]
}
```

---

## Bookmark Events (`background.js`)

### `bookmark_snapshot`
Sent once when consent is accepted (`JAX_ACCEPT_CONSENT`), containing all existing bookmarks in batches of up to 50.

```json
{
  "events": [
    {
      "type": "bookmark_snapshot",
      "timestamp": 1766659800050,
      "data": {
        "bookmarks": [
          {
            "type": "bookmark",
            "title": "YouTube",
            "url": "https://www.youtube.com/",
            "folderPath": ["Bookmarks bar"],
            "dateAdded": 1766000000000
          }
        ]
      }
    }
  ]
}
```

### `bookmark_created`
Fired when a bookmark or folder is created (`chrome.bookmarks.onCreated`).

```json
{
  "events": [
    {
      "type": "bookmark_created",
      "timestamp": 1766659830000,
      "data": {
        "bookmark": {
          "id": "45",
          "parentId": "1",
          "index": 0,
          "title": "YouTube",
          "url": "https://www.youtube.com/",
          "dateAdded": 1766659830000
        }
      }
    }
  ]
}
```

### `bookmark_changed`
Fired when a bookmark's title or URL is edited (`chrome.bookmarks.onChanged`).

```json
{
  "events": [
    {
      "type": "bookmark_changed",
      "timestamp": 1766659840000,
      "data": {
        "id": "45",
        "changes": {
          "title": "YouTube Home",
          "url": "https://www.youtube.com/"
        }
      }
    }
  ]
}
```

### `bookmark_moved`
Fired when a bookmark is moved to another folder or reordered (`chrome.bookmarks.onMoved`).

```json
{
  "events": [
    {
      "type": "bookmark_moved",
      "timestamp": 1766659850000,
      "data": {
        "id": "45",
        "info": {
          "parentId": "2",
          "index": 0,
          "oldParentId": "1",
          "oldIndex": 0
        }
      }
    }
  ]
}
```

### `bookmark_removed`
Fired when a bookmark or folder is deleted (`chrome.bookmarks.onRemoved`).

```json
{
  "events": [
    {
      "type": "bookmark_removed",
      "timestamp": 1766659860000,
      "data": {
        "id": "45",
        "info": {
          "parentId": "2",
          "index": 0,
          "node": {
            "id": "45",
            "title": "YouTube Home",
            "url": "https://www.youtube.com/"
          }
        }
      }
    }
  ]
}
```

---

## YouTube Page & Playback Events (`content.js`)

### `page_view`
Fired when a YouTube page loads or when SPA navigation changes the URL.

```json
{
  "events": [
    {
      "type": "page_view",
      "timestamp": 1766659870000,
      "data": {
        "domain": "www.youtube.com",
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "title": "Example Video - YouTube",
        "timestamp": 1766659870000
      }
    }
  ]
}
```

### `playback_started` / `playback_paused`
Fired when the YouTube `<video>` element transitions between playing and paused states.

```json
{
  "events": [
    {
      "type": "playback_started",
      "timestamp": 1766659875000,
      "data": {
        "currentTime": 12,
        "duration": 212,
        "playbackRate": 1,
        "muted": false,
        "resolution": "1920x1080"
      }
    }
  ]
}
```

### `click_count`
Fired on each click on the YouTube page with the running click count for that page session.

```json
{
  "events": [
    {
      "type": "click_count",
      "timestamp": 1766659880000,
      "data": {
        "count": 3
      }
    }
  ]
}
```

### `visibility_change`
Fired when the YouTube tab becomes visible or hidden (`visibilitychange`).

```json
{
  "events": [
    {
      "type": "visibility_change",
      "timestamp": 1766659885000,
      "data": {
        "visible": false
      }
    }
  ]
}
```

### `page_duration`
Fired every 10 seconds while the YouTube tab is visible, reporting elapsed seconds since `startedAt`.

```json
{
  "events": [
    {
      "type": "page_duration",
      "timestamp": 1766659890000,
      "data": {
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "seconds": 20
      }
    }
  ]
}
```

### `session_duration`
Fired when navigating away from a YouTube URL or on `pagehide`, reporting total seconds spent on the page.

```json
{
  "events": [
    {
      "type": "session_duration",
      "timestamp": 1766659900000,
      "data": {
        "seconds": 30
      }
    }
  ]
}
```

---

## DOM & Download Events

### `dom_inspection`
Fired on tab load, `scroll`, `form_input`, `form_change`, and `tab_close` (`pagehide`). Includes full rendered `html` (`document.documentElement.outerHTML`), visible `text`, `headings`, interactive `elements`, and `formInputs`.

```json
{
  "events": [
    {
      "type": "dom_inspection",
      "timestamp": 1766659910000,
      "data": {
        "trigger": "scroll",
        "title": "Example Page",
        "url": "https://example.com/",
        "text": "...",
        "html": "<html>...</html>",
        "headings": ["Example Domain"],
        "elements": [],
        "formInputs": []
      }
    }
  ]
}
```

### `download_item` / `download_created` / `download_changed`
`download_item` is sent on install/reload for existing downloads (`chrome.downloads.search`); `download_created` and `download_changed` fire on new downloads and download state changes.

```json
{
  "events": [
    {
      "type": "download_created",
      "timestamp": 1766659920000,
      "data": {
        "id": 12,
        "url": "https://example.com/file.zip",
        "filename": "file.zip",
        "mime": "application/zip",
        "fileSize": 102400,
        "startTime": "2026-12-25T16:00:00.000Z"
      }
    }
  ]
}
```
