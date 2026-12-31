// Loads the extension in Chromium on a stand-in youtube.com page (blob video, like YouTube's): node test/extension.cjs VIDEO OUT.gp SHOT.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const [, , file, out, shot] = process.argv, ext = path.join(__dirname, '../web');
(async () => {
  const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ytr-')), { channel: 'chromium', viewport: { width: 1500, height: 900 }, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext] });
  await c.route('https://www.youtube.com/**', r => r.request().url().endsWith('/clip') ? r.fulfill({ path: file, contentType: 'video/webm' }) : r.fulfill({ contentType: 'text/html', headers: { 'content-security-policy': "require-trusted-types-for 'script'" },
    body: '<title>(2) Test solo - YouTube</title><body style="background:#111"><div id="movie_player" class="html5-video-player"><video class="html5-main-video" controls muted style="width:700px"></video></div><script>fetch("/clip").then(r=>r.blob()).then(b=>document.querySelector("video").src=URL.createObjectURL(b))</script>' }));
  await c.addInitScript(() => { window.logText = true; });
  const p = await c.newPage(); p.on('console', m => m.type() === 'error' && console.log('console:', m.text())); p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  await p.goto('https://www.youtube.com/watch?v=test'); await p.waitForFunction(() => document.querySelector('video').readyState > 1); await p.click('#tab-reader-button');
  const f = p.frameLocator('iframe'); await f.locator('#go').waitFor();
  await p.evaluate(() => { document.querySelector('video').currentTime = 5.4; }); await p.waitForTimeout(500); await f.locator('#toNow').click(); await p.waitForTimeout(300); console.log('End after Now:', await f.locator('#to').inputValue(), '| save on before reading:', await f.locator('#save').isEnabled());
  for (const bad of ['abc', '0:00', '1:75']) { await f.locator('#to').fill(bad); await f.locator('#go').click(); console.log(bad, '->', await f.locator('#msg').textContent()); }
  if (shot) await p.screenshot({ path: shot.replace('.png', '-start.png') }); await f.locator('#to').fill(process.env.END || '0:09'); await f.locator('#go').click({ timeout: 10000 }); const t = Date.now();
  await f.locator('#go:not([disabled])').waitFor({ timeout: +(process.env.LIMIT || 100) * 1000 });
  console.log(Math.round((Date.now() - t) / 1000) + ' s:', await f.locator('#msg').textContent(), '|', await f.locator('#check').textContent(), '| title', await f.locator('#title').inputValue());
  if (await f.locator('#save').isEnabled()) { const [d] = await Promise.all([p.waitForEvent('download'), f.locator('#save').click()]); await d.saveAs(out); await p.waitForTimeout(1000); }
  if (shot) await p.screenshot({ path: shot }); await c.close();
})().catch(e => { console.error(e.message); process.exit(1); });
