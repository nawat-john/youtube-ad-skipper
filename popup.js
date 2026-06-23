const DEFAULTS = {
  speedupEnabled: true,
  adRate: 16,
  muteAds: true,
  skipEnabled: true,
  resumeEnabled: true,
  showToast: true,
};

const toggles = ['resumeEnabled', 'speedupEnabled', 'muteAds', 'skipEnabled', 'showToast'];
const rate = document.getElementById('adRate');
const rateVal = document.getElementById('rateVal');

// Load current values and display them
chrome.storage.sync.get(DEFAULTS, (s) => {
  toggles.forEach((k) => { document.getElementById(k).checked = !!s[k]; });
  rate.value = s.adRate;
  rateVal.textContent = s.adRate;
});

// Save on change
toggles.forEach((k) => {
  document.getElementById(k).addEventListener('change', (e) => {
    chrome.storage.sync.set({ [k]: e.target.checked });
  });
});

rate.addEventListener('input', (e) => {
  rateVal.textContent = e.target.value;
});
rate.addEventListener('change', (e) => {
  chrome.storage.sync.set({ adRate: parseInt(e.target.value, 10) });
});
