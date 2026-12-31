// Shows OFF on the toolbar icon while the reader is switched off (popup.js has the switch).
const badge = on => { chrome.action.setBadgeBackgroundColor({ color: '#666' }); chrome.action.setBadgeText({ text: on ? '' : 'OFF' }); };
const start = () => chrome.storage.local.get({ on: true }).then(s => badge(s.on));
chrome.runtime.onStartup.addListener(start); chrome.runtime.onInstalled.addListener(start);
chrome.storage.onChanged.addListener(c => { if (c.on) badge(c.on.newValue); });
