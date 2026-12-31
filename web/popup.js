// The toolbar icon's menu: the on/off switch, and another way to open the reader.
const $ = i => document.getElementById(i);
const draw = on => { $('on').checked = on; $('state').textContent = on ? 'On' : 'Off'; $('open').disabled = !on; $('note').textContent = on ? '' : 'The Read tab button is hidden on YouTube.'; };
chrome.storage.local.get({ on: true }).then(s => draw(s.on));
$('on').onchange = () => { chrome.storage.local.set({ on: $('on').checked }); draw($('on').checked); };
$('open').onclick = async () => {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (await chrome.tabs.sendMessage(t.id, 'open').catch(() => false)) close(); else $('note').textContent = 'Open a YouTube video first. If one is open, refresh the page.';
};
$('file').onclick = () => { chrome.tabs.create({ url: 'index.html' }); close(); };
