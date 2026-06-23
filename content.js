/* YT Ad Tools — content script
 * Three DOM-based features:
 *   1) Resume + start-time : set the start time from the URL (?t=...) and remember where you left off
 *   2) Ad speed-up         : speed up + mute only during ads (client-side), then restore your settings
 *   3) Auto-skip ads       : click the Skip button as soon as it appears
 * All values are configurable from the popup (stored in chrome.storage.sync).
 */
(function () {
  'use strict';

  // ---------- defaults ----------
  const DEFAULTS = {
    speedupEnabled: true,
    adRate:         16,     // playback rate during ads (HTML5 ceiling = 16)
    muteAds:        true,
    skipEnabled:    true,   // click the Skip button as soon as it appears (ads are sped up so it shows quickly)
    resumeEnabled:  true,
    showToast:      true,
  };
  let settings = Object.assign({}, DEFAULTS);

  chrome.storage.sync.get(DEFAULTS, (s) => { settings = s; });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    for (const k in changes) settings[k] = changes[k].newValue;
  });

  // ---------- resume constants ----------
  const KEY_PREFIX    = 'ytResume:';
  const MIN_SAVE_SEC  = 3;
  const RESUME_MARGIN = 2;
  const EXPIRY_MS     = 1000 * 60 * 60 * 24 * 7; // 7 days
  const TICK_MS       = 250;

  // ---------- helpers ----------
  function getVideo() {
    return document.querySelector('video.html5-main-video') ||
           document.querySelector('video');
  }
  function isAdShowing() {
    const p = document.querySelector('.html5-video-player');
    return !!(p && p.classList.contains('ad-showing'));
  }
  // Click the Skip button if present — returns true when clicked
  function clickSkip() {
    const btn = document.querySelector(
      '.ytp-ad-skip-button-modern, .ytp-ad-skip-button, .ytp-skip-ad-button, ' +
      '.ytp-ad-skip-button-container button, button[class*="skip-button"]'
    );
    if (btn && btn.offsetParent !== null) { btn.click(); return true; }
    return false;
  }
  function getVideoId() {
    return new URLSearchParams(location.search).get('v');
  }
  function getUrlStartTime() {
    const p = new URLSearchParams(location.search);
    const raw = p.get('t') || p.get('start');
    if (!raw) return null;
    if (/^\d+$/.test(raw)) return parseInt(raw, 10);
    const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    if (!m) return null;
    const total = (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
    return total > 0 ? total : null;
  }
  function loadSaved(id) {
    try {
      const raw = localStorage.getItem(KEY_PREFIX + id);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (Date.now() - d.ts > EXPIRY_MS) { localStorage.removeItem(KEY_PREFIX + id); return null; }
      return d.time;
    } catch (e) { return null; }
  }
  function save(id, time) {
    try { localStorage.setItem(KEY_PREFIX + id, JSON.stringify({ time, ts: Date.now() })); } catch (e) {}
  }
  function fmt(sec) {
    sec = Math.floor(sec);
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function toast(msg) {
    if (!settings.showToast || !document.body) return;
    let el = document.getElementById('yt-adtools-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'yt-adtools-toast';
      el.style.cssText =
        'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);' +
        'background:rgba(0,0,0,.85);color:#fff;padding:8px 14px;border-radius:8px;' +
        'font:13px/1.4 system-ui,sans-serif;z-index:2147483647;pointer-events:none;' +
        'opacity:0;transition:opacity .25s;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = '0'; }, 2500);
  }

  // ---------- state ----------
  let currentId = null, seekedForId = null;   // resume
  let inAd = false, userRate = 1, userMuted = false; // speed-up
  let lastSaveTs = 0;

  function applySeek(id, video) {
    if (seekedForId === id) return;
    if (isNaN(video.duration) || video.duration === 0) return; // not ready yet

    const urlTime = getUrlStartTime();
    const saved   = loadSaved(id);
    let target = null, fromUrl = false;

    if (urlTime != null) { target = urlTime; fromUrl = true; }
    else if (saved != null && saved > MIN_SAVE_SEC) { target = Math.max(0, saved - RESUME_MARGIN); }

    if (target != null && target < video.duration - 1 && Math.abs(video.currentTime - target) > 1) {
      video.currentTime = target;
      toast((fromUrl ? '▶ เริ่มที่ ' : '↩ เล่นต่อจาก ') + fmt(target));
    }
    seekedForId = id;
  }

  // ---------- single loop handles everything ----------
  setInterval(() => {
    const video = getVideo();
    if (!video) return;

    // ===== during an ad =====
    if (isAdShowing()) {
      if (settings.speedupEnabled) {
        if (video.playbackRate !== settings.adRate) {
          try { video.playbackRate = settings.adRate; } catch (e) {}
        }
        if (settings.muteAds && !video.muted) video.muted = true;
      }
      // Click Skip as soon as the button appears (ads are sped up so it becomes skippable quickly)
      if (settings.skipEnabled && clickSkip()) toast('⏭ ข้ามโฆษณา');
      inAd = true;
      return; // don't resume during an ad (currentTime is the ad's time)
    }

    // ===== ad just ended: restore original settings =====
    if (inAd) {
      if (settings.speedupEnabled) {
        try { video.playbackRate = userRate; } catch (e) {}
        video.muted = userMuted;
      }
      inAd = false;
    }

    // ===== real clip: record the user's values to restore later =====
    if (video.playbackRate !== settings.adRate) userRate = video.playbackRate;
    userMuted = video.muted;

    // ===== resume / start-time =====
    if (settings.resumeEnabled) {
      const id = getVideoId();
      if (id) {
        if (id !== currentId) { currentId = id; seekedForId = null; }
        applySeek(id, video);
        const now = Date.now();
        if (!video.paused && video.currentTime > MIN_SAVE_SEC && now - lastSaveTs > 1000) {
          save(id, video.currentTime);
          lastSaveTs = now;
        }
      }
    }
  }, TICK_MS);
})();
