// Runs on youtube.com: adds the Read tab button and passes the player's frames to the reader panel.
(() => {
  const home = chrome.runtime.getURL('').replace(/\/$/, ''); let panel, button, enabled = false;
  const el = (tag, css, props = {}) => Object.assign(document.createElement(tag), props, { style: css });
  const player = () => document.querySelector('#movie_player video, video.html5-main-video') || document.querySelector('video');
  const wait = ms => new Promise(r => setTimeout(r, ms)), ad = () => document.querySelector('.html5-video-player.ad-showing');

  async function frame(v, t) {
    for (let i = 0; ad(); i++) { if (i > 240) throw Error('An ad is still playing. Try again when it ends.'); await wait(500); }
    if (Math.abs(v.currentTime - t) > .01) {
      const ok = new Promise(r => v.addEventListener('seeked', () => r(true), { once: true })); v.currentTime = t;
      if (!await Promise.race([ok, wait(20000)])) throw Error('The video stopped loading.');
    }
    for (let i = 0; v.readyState < 2; i++) { if (i > 200) throw Error('The video stopped loading.'); await wait(100); }
    const s = Math.min(1, 1920 / v.videoWidth), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, rgba: x.getImageData(0, 0, c.width, c.height).data.buffer };
  }
  function open() {
    if (panel) return shut();
    const v = player(); if (!v || !isFinite(v.duration)) { button.textContent = 'Start the video first'; setTimeout(() => { if (button) button.textContent = 'Read tab'; }, 3000); return; }
    panel = el('div', 'position:fixed;top:64px;right:12px;bottom:12px;width:min(720px,48vw);z-index:9999;background:Canvas;border:1px solid #8888;border-radius:8px;overflow:hidden;box-shadow:0 4px 24px #0006');
    const f = el('iframe', 'width:100%;height:100%;border:0', { src: home + '/index.html?panel', title: 'YouTube Tab Reader' });
    const x = el('button', 'position:absolute;top:8px;right:20px;font:14px sans-serif;padding:4px 10px;cursor:pointer', { textContent: 'Close', onclick: shut });
    const back = { time: v.currentTime }, page = location.href; let moved = false;
    f.onload = () => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = async ({ data: q }) => {
        try {
          if (location.href !== page) throw Error('The page moved to another video. Close this panel and open it again.');
          if (q.info) return port1.postMessage({ id: q.id, length: v.duration, now: v.currentTime, title: document.title.replace(/^\(\d+\) /, '').replace(/ - YouTube$/, '') });
          if (q.done) { if (moved) v.currentTime = back.time; moved = false; return port1.postMessage({ id: q.id }); }
          if (!moved) { moved = true; back.time = v.currentTime; } v.pause();
          const r = await frame(v, q.at); port1.postMessage({ id: q.id, ...r }, [r.rgba]);
        } catch (e) { port1.postMessage({ id: q.id, error: e.message }); }
      };
      f.contentWindow.postMessage('tab-reader', home, [port2]);
    };
    panel.append(f, x); document.body.append(panel);
  }
  function shut() { panel?.remove(); panel = null; }
  function place() { // YouTube changes pages without reloading
    const on = enabled && location.pathname === '/watch' && player();
    if (on && !button) document.body.append(button = el('button', 'position:fixed;right:20px;bottom:20px;z-index:9998;font:600 14px sans-serif;padding:10px 16px;border:0;border-radius:20px;background:#2563eb;color:#fff;cursor:pointer', { id: 'tab-reader-button', textContent: 'Read tab', onclick: open }));
    if (!on && button) { button.remove(); button = null; shut(); }
  }
  chrome.runtime.onMessage.addListener((m, _, reply) => { if (m !== 'open') return; reply(!!button); if (button && !panel) open(); });
  chrome.storage.onChanged.addListener(c => { if (c.on) { enabled = c.on.newValue; place(); } });     // the switch in the toolbar menu
  chrome.storage.local.get({ on: true }).then(s => { enabled = s.on; place(); }); setInterval(place, 1000);
})();
