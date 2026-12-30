// Runs the real page in Chromium on a video or picture: node test/page.cjs FILE [OUT.gp] [SCREENSHOT.png]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../web'), [, , file, out = file + '.gp', shot] = process.argv, type = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const p = path.join(root, path.normalize(decodeURI(q.url.split('?')[0]))); fs.readFile(p.endsWith(path.sep) ? p + 'index.html' : p, (e, d) => { r.statusCode = e ? 404 : 200; r.setHeader('content-type', type[path.extname(p)] || (q.url === '/' ? 'text/html' : 'application/octet-stream')); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 1100 } }); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); p.on('console', m => m.type() === 'error' && console.log('console:', m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.setInputFiles('#file', file); await p.waitForSelector('#opts:not([hidden])', { timeout: 15000 }).catch(async () => console.log('did not load:', await p.textContent('#msg')));
  const t = Date.now(); await p.click('#go'); await p.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: +(process.env.LIMIT || 100) * 1000 });
  console.log(path.basename(file), Math.round((Date.now() - t) / 1000) + ' s:', await p.textContent('#msg'), '|', await p.textContent('#check'));
  if (await p.isVisible('#save')) { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); await d.saveAs(out); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.print = () => window.printed = true; }); await p.click('#pdf'); await p.waitForFunction(() => window.printed); await p.pdf({ path: out.replace(/\.gp$/, '') + '.pdf', format: 'Letter' }); }
  if (shot) await p.screenshot({ path: shot, fullPage: true }); await b.close(); srv.close();
});
