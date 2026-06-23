# YT Ad Tools — Resume & Speed-Up

A Chrome extension (Manifest V3) for YouTube that bundles three client-side features:

1. **Ad speed-up + mute** — When an ad plays, it forces the playback rate to `adRate` (default 16x, the HTML5 ceiling) and mutes the audio. When the ad ends, your original rate and mute state are restored.
2. **Auto-skip ads** — Clicks the Skip button the moment it appears (since the ad is sped up, it reaches the skippable point almost instantly).
3. **Resume + start-time from URL** — Remembers where you left off, and supports a start time from the URL (`?t=90`, `?t=1m30s`, `?start=...`).

> Note: This is entirely client-side (speed up / mute / click the Skip button in the DOM). It does **not** bypass server-side ads. Unskippable ads still play to the end, but in their sped-up (16x) and muted state.

## Installation (load unpacked)

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right)
3. Click **Load unpacked** and select this project folder
4. Open YouTube — after changing settings for the first time, refresh the page once

Works on Chromium-based browsers (Chrome, Edge, Brave, etc.).

## Settings

Click the extension icon to open the settings popup. All values are stored in `chrome.storage.sync` (synced across devices signed into the same account).

| Option | Default | Description |
|--------|---------|-------------|
| Resume + start-time from URL (`resumeEnabled`) | on | Remembers the last position + supports `?t=` / `?start=` |
| Speed up ads (`speedupEnabled`) | on | Increases playback rate only during ads |
| Mute during ads (`muteAds`) | on | Mutes ads, then restores your previous state |
| Auto-skip ads (`skipEnabled`) | on | Clicks the Skip button as soon as it appears |
| Show notifications (`showToast`) | on | Toast messages for status (start at…, resume…, skipped ad) |
| Ad speed (`adRate`) | 16 | Slider, 2–16x |

## File structure

```
manifest.json   — MV3 config, storage permission, injects content script on *.youtube.com
content.js      — All core logic (a single loop running every 250ms)
popup.html      — Settings UI (dark theme, toggles + slider)
popup.js        — Loads/saves settings to chrome.storage.sync
icons/          — 16/48/128 px icons
```

## How it works

`content.js` runs a single `setInterval` loop every 250ms:

- **During an ad** (player has the `ad-showing` class): sets `playbackRate = adRate`, mutes, and tries to click the Skip button every tick until it appears.
- **When the ad ends**: restores the user's original `playbackRate` and mute state (captured during normal playback).
- **During the real clip**: applies the start time (from the URL or a saved position) and saves the current position roughly once per second to `localStorage` (key `ytResume:<videoId>`, 7-day expiry).

## Limitations

- Does not block or bypass server-side ads — unskippable ads play to the end (but sped up + muted).
- The skipper relies on YouTube's Skip button. If YouTube renames the button's class, the selector in `clickSkip()` may need updating.
- The HTML5 video speed ceiling is 16x.

## Permissions

- `storage` — stores the popup settings
- host `*://*.youtube.com/*` — injects the content script (runs only on YouTube)
