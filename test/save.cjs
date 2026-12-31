// Saves for real, three times, into a scratch Downloads folder: new file, overwrite, new name. node test/save.cjs VIDEO SHOT.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const [, , file, shot] = process.argv, ext = path.join(__dirname, '../web'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytr-')), dl = path.join(dir, 'dl'); fs.mkdirSync(dl); fs.mkdirSync(path.join(dir, 'Default'));
fs.writeFileSync(path.join(dir, 'Default/Preferences'), JSON.stringify({ download: { default_directory: dl, prompt_for_download: false }, savefile: { default_directory: dl } }));
const list = () => fs.readdirSync(dl).map(f => `${f} ${fs.statSync(path.join(dl, f)).size}b #${fs.statSync(path.join(dl, f)).mtimeMs}`);
(async () => {
  const c = await chromium.launchPersistentContext(dir, { channel: 'chromium', viewport: { width: 1500, height: 900 }, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext] });
  await c.route('https://www.youtube.com/**', r => r.request().url().endsWith('/clip') ? r.fulfill({ path: file, contentType: 'video/webm' }) : r.fulfill({ contentType: 'text/html',
    body: '<title>Test solo - YouTube</title><body style="background:#111"><div id="movie_player" class="html5-video-player"><video class="html5-main-video" muted style="width:700px"></video></div><script>fetch("/clip").then(r=>r.blob()).then(b=>document.querySelector("video").src=URL.createObjectURL(b))</script>' }));
  const p = await c.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  const s = await c.browser()?.newBrowserCDPSession() ?? await c.newCDPSession(p); await s.send('Browser.setDownloadBehavior', { behavior: 'default' }).catch(e => console.log('CDP', e.message));
  await p.goto('https://www.youtube.com/watch?v=test'); await p.waitForFunction(() => document.querySelector('video').readyState > 1); await p.click('#tab-reader-button');
  const f = p.frameLocator('iframe'), say = async t => { await p.waitForTimeout(1500); console.log(t, '|', await f.locator('#msg').textContent(), '| asks:', await f.locator('#exists').isVisible(), '|', list().join('; ')); };
  await f.locator('#go').waitFor(); await p.waitForTimeout(500); await f.locator('#to').fill('0:02'); await f.locator('#go').click(); await f.locator('#save:not([disabled])').waitFor({ timeout: 60000 });
  await f.locator('#save').click(); await say('first save');
  await f.locator('#save').click(); await say('same name'); console.log(await f.locator('#existsMsg').textContent(), '->', await f.locator('#newName').inputValue()); if (shot) await p.screenshot({ path: shot });
  await f.locator('#overwrite').click(); await say('overwrite');
  await f.locator('#save').click(); await say('again'); await f.locator('#rename').click(); await say('new name');
  await f.locator('#save').click(); await say('again'); await f.locator('#newName').fill('Test solo (2)'); await f.locator('#rename').click(); await say('taken name'); await f.locator('#cancelSave').click(); await say('cancel');
  for (const n of fs.readdirSync(dl)) fs.unlinkSync(path.join(dl, n)); await p.waitForTimeout(12000); await f.locator('#save').click(); await say('after deleting the files');
  await c.close();
})().catch(e => { console.error(e.message); process.exit(1); });
