// A downloaded video, from the toolbar menu to a saved .gp: node test/file.cjs VIDEO OUT.gp SHOT.png
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const [, , file, out, shot] = process.argv, ext = path.join(__dirname, '../web');
(async () => {
  const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'ytr-')), { channel: 'chromium', viewport: { width: 1000, height: 900 }, args: ['--disable-extensions-except=' + ext, '--load-extension=' + ext] });
  const sw = c.serviceWorkers()[0] || await c.waitForEvent('serviceworker'), m = await c.newPage(); await m.setViewportSize({ width: 268, height: 190 }); await m.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  if (shot) await m.screenshot({ path: shot.replace('.png', '-menu.png') });
  const [p] = await Promise.all([c.waitForEvent('page'), m.click('#file')]); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); await p.waitForLoadState(); await p.setViewportSize({ width: 1000, height: 900 }); console.log('opened', new URL(p.url()).pathname); await p.waitForTimeout(500);
  if (shot) await p.screenshot({ path: shot.replace('.png', '-empty.png') });
  const drop = (name, type, b64) => p.evaluate(([name, type, b64]) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type })); for (const k of ['dragover', 'drop']) document.querySelector('h1').dispatchEvent(new DragEvent(k, { dataTransfer: d, bubbles: true, cancelable: true })); }, [name, type, b64]);
  await drop('notes.pdf', 'application/pdf', ''); console.log('pdf ->', await p.textContent('#msg')); await drop('bad.mp4', 'video/mp4', 'AAAA'); await p.waitForTimeout(800); console.log('broken ->', await p.textContent('#msg'));
  await drop('My solo.webm', 'video/webm', fs.readFileSync(file).toString('base64')); await p.waitForSelector('#opts:not([hidden])'); console.log('dropped ->', await p.textContent('#pickText'), '| end', await p.inputValue('#to'), '| title', await p.inputValue('#title'));
  await p.setInputFiles('#file', file); await p.waitForTimeout(1500); console.log('chosen ->', await p.textContent('#pickText'), '| message', JSON.stringify(await p.textContent('#msg')));
  await p.click('#go'); await drop('My solo.webm', 'video/webm', ''); console.log('while reading ->', await p.textContent('#msg')); await p.waitForSelector('#go:not([disabled])', { timeout: 100000 }); console.log(await p.textContent('#msg'));
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); await d.saveAs(out); console.log('saved', d.suggestedFilename(), fs.statSync(out).size); if (shot) await p.screenshot({ path: shot }); await c.close();
})().catch(e => { console.error(e.message); process.exit(1); });
