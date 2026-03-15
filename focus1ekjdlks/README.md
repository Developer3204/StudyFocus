# FocusLens v2 — Chrome Extension

Tracks **web behaviour metrics** during a focus session and saves them as JSON.
Camera-based focus detection is handled by your website — the extension just opens it and records everything else.

---

## What it tracks

| Metric | Detail |
|---|---|
| Tab switches | Count + full log with timestamps, from/to URL |
| Domain time | Seconds spent + visit count per domain |
| Active time | Time window was focused and user wasn't idle |
| Idle time | System idle > 30s (no mouse/keyboard) |
| Window blurs | Times Chrome lost focus + duration each time |

---

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select the `focus-extension` folder
4. Pin the extension

No setup script needed — no local ML model, no dependencies.

---

## Usage

1. Click the extension icon
2. Click **Start Session** — opens your website in a new tab
3. Work normally — the extension tracks everything in the background
4. Click **End & Save** to save the session JSON

---

## Session JSON shape

```json
{
  "sessionId": "uuid",
  "startedAt": "2026-03-14T10:00:00.000Z",
  "endedAt":   "2026-03-14T10:45:00.000Z",

  "totalSeconds":     2700,
  "activeSeconds":    2100,
  "idleSeconds":      600,

  "tabSwitchCount":   34,
  "tabSwitchEvents":  [
    {
      "timestamp": "10:04:22",
      "fromUrl":   "https://github.com/...",
      "fromTitle": "Pull Request #42",
      "toUrl":     "https://twitter.com/home",
      "toTitle":   "Twitter / Home"
    }
  ],

  "domainTime": {
    "github.com":  { "seconds": 1200, "visits": 8 },
    "twitter.com": { "seconds": 300,  "visits": 6 },
    "youtube.com": { "seconds": 180,  "visits": 2 }
  },

  "windowBlurCount":  3,
  "windowBlurEvents": [
    { "timestamp": "10:12:05", "durationSeconds": 45 }
  ],

  "idleEvents": [
    { "timestamp": "10:28:00", "durationSeconds": 180 }
  ]
}
```

---

## Connect to your website

Change `WEBSITE_URL` at the top of both `background.js` and `popup.js`:

```js
const WEBSITE_URL = 'https://yoursite.com/focus';
```

Sessions are stored in `chrome.storage.local` under `focusSessions[]`.
Your website can read them via the extension messaging API or you can export them from DevTools:

```js
// In the extension's background service worker console:
chrome.storage.local.get('focusSessions', console.log)
```
