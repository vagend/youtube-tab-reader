// The toolbar icon opens the panel too.
chrome.action.onClicked.addListener(t => chrome.tabs.sendMessage(t.id, 'open').catch(() => {}));
