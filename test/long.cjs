// A long downloaded video through the extension's own page: node test/long.cjs VIDEO OUT.gp SHOT.png (LOG=1: what was read as text)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const [, , file, out, shot] = process.argv, ext = path.join(__dirname, '../web');
(async () => {
  const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ytr-')), { channel: 'chromium', viewport: { width: 1000, height: 900 }, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext] });
  const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker'), p = await c.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); if (process.env.LOG) p.on('console', m => /^text/.test(m.text()) && console.log(m.text()));
  await p.goto(`chrome-extension://${new URL(sw.url()).host}/index.html${process.env.LOG ? '#log' : ''}`); await p.setInputFiles('#file', path.resolve(file)); await p.waitForSelector('#opts:not([hidden])', { timeout: 30000 }); const t = Date.now(); await p.click('#go');
  await p.waitForSelector('#go:not([disabled])', { timeout: 1700000 }); console.log('done', Math.round((Date.now() - t) / 1000) + ' s:', await p.textContent('#msg'), '|', await p.textContent('#speed'), '|', await p.textContent('#check'));
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); await d.saveAs(out); if (shot) { await p.waitForTimeout(1500); await p.screenshot({ path: shot, fullPage: true }); } await c.close();
})().catch(e => { console.error('done', e.message); process.exit(1); });
