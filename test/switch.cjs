// The on/off switch in the toolbar menu: node test/switch.cjs VIDEO SHOT.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const [, , file, shot] = process.argv, ext = path.join(__dirname, '../web');
(async () => {
  const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ytr-')), { channel: 'chromium', viewport: { width: 1200, height: 800 }, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext] });
  await c.route('https://www.youtube.com/**', r => r.request().url().endsWith('/clip') ? r.fulfill({ path: file, contentType: 'video/webm' }) : r.fulfill({ contentType: 'text/html', body: '<title>Test solo - YouTube</title><video class="html5-main-video" muted style="width:700px" src="/clip"></video>' }));
  const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker'), id = new URL(sw.url()).host, badge = () => sw.evaluate(() => chrome.action.getBadgeText({}));
  const p = await c.newPage(), m = await c.newPage(); for (const q of [p, m]) q.on('pageerror', e => console.log('PAGE ERROR', e.message));
  await p.goto('https://www.youtube.com/watch?v=test'); await m.setViewportSize({ width: 268, height: 190 }); await m.goto(`chrome-extension://${id}/popup.html`); await p.waitForTimeout(1500);
  const say = async t => { await p.waitForTimeout(700); console.log(t, '| button', await p.locator('#tab-reader-button').count(), '| panel', await p.locator('iframe').count(), '| badge', JSON.stringify(await badge()), '| menu', await m.locator('#state').textContent(), await m.locator('#open').isEnabled(), await m.locator('#note').textContent()); };
  const open = () => m.evaluate(async () => { const [t] = await chrome.tabs.query({ index: 1 }); return chrome.tabs.sendMessage(t.id, 'open'); });
  await say('start'); console.log('open from menu ->', await open()); await say('opened'); if (shot) await m.screenshot({ path: shot.replace('.png', '-on.png') });
  await m.locator('#on').click(); await say('off'); if (shot) await m.screenshot({ path: shot }); await p.reload(); await p.waitForTimeout(1200); await say('off, after refresh');
  await m.locator('#on').click(); await say('on again'); await c.close();
})().catch(e => { console.error(e.message); process.exit(1); });
