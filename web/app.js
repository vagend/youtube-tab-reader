const $ = id => document.getElementById(id), v = $('v'), pic = $('pic');
const w = new Worker('worker.js', { type: 'module' }), wait = new Map(); let ids = 0, stop = false, api, score;
w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); e.data.error ? p[1](Error(e.data.error)) : p[0](e.data.ok); };
w.onerror = () => say('The reader could not start in this browser.');
const ask = (job, data = {}, move = []) => new Promise((a, b) => { wait.set(++ids, [a, b]); w.postMessage({ id: ids, job, ...data }, move); });
const say = t => $('msg').textContent = t;
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
// Times look like YouTube's: 1:23 or 1:02:03
const clock = t => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, z = n => String(n).padStart(2, '0'); return (h ? h + ':' + z(m) : m) + ':' + z(t % 60); };
const seconds = s => { s = s.trim(); if (!/^\d+(:[0-5]?\d){0,2}(\.\d+)?$/.test(s)) return NaN; return s.split(':').reduce((a, b) => a * 60 + +b, 0); };
const canSave = on => { $('exists').hidden = true; $('save').disabled = $('pdf').disabled = !on; $('where').textContent = on ? 'The Guitar Pro file goes to your Downloads folder. For the PDF, choose “Save as PDF” in the print window and pick a folder.' : 'These turn on when the tab has been read. The Guitar Pro file goes to your Downloads folder.'; };
for (const k of ['from', 'to']) $(k + 'Now').onclick = async () => { try { $(k).value = clock(tube ? (await tube.ask({ info: true })).now : v.currentTime); } catch (e) { say(e.message); } };
let url, video, tube; // tube: the YouTube page this panel sits on, when run as an extension

$('file').onchange = () => { load($('file').files[0]); $('file').value = ''; };   // cleared, so the same file can be chosen again
// a file can be dropped anywhere on the page
const dragging = e => !tube && [...e.dataTransfer.types].includes('Files');
addEventListener('dragover', e => { if (dragging(e)) { e.preventDefault(); $('pick').classList.add('over'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('pick').classList.remove('over'); });
addEventListener('drop', e => { if (dragging(e)) { e.preventDefault(); $('pick').classList.remove('over'); load(e.dataTransfer.files[0]); } });
async function load(f) {
  if (!f) return; if ($('go').disabled) return say('Still reading. Click Stop here first to open another file.');
  if (f.type && !/^(video|image)\//.test(f.type)) return say(`“${f.name}” isn’t a video or a picture.`);
  $('pickText').textContent = f.name; $('pick').classList.add('small'); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); video = !f.type.startsWith('image/');
  $('opts').hidden = true; canSave(false); $('sheet').hidden = true; $('check').textContent = ''; v.hidden = !video; pic.hidden = video; $('title').value = f.name.replace(/\.[^.]+$/, ''); say('');
  const el = video ? v : pic; el.src = url;
  try { await new Promise((a, b) => { el[video ? 'onloadeddata' : 'onload'] = a; el.onerror = b; }); }
  catch { return say('This browser can’t open that file. An MP4 (H.264) video usually works.'); }
  $('from').value = '0:00'; $('to').value = video ? clock(v.duration) : '0:00'; for (const k of ['from', 'to']) $(k).parentElement.hidden = !video; $('opts').hidden = $('done').hidden = false;
}
async function grab(t) {
  if (tube) { const f = await tube.ask({ at: t }); cv.width = f.w; cv.height = f.h; return f.rgba; }
  const el = video ? v : pic;
  if (video && Math.abs(v.currentTime - t) > .001) await new Promise((a, b) => { v.onseeked = a; v.onerror = b; v.currentTime = t; });
  const W = video ? v.videoWidth : pic.naturalWidth, H = video ? v.videoHeight : pic.naturalHeight, s = Math.min(1, 1920 / W);
  cv.width = Math.round(W * s); cv.height = Math.round(H * s); cx.drawImage(el, 0, 0, cv.width, cv.height);
  return cx.getImageData(0, 0, cv.width, cv.height).data.buffer;
}
$('stop').onclick = () => stop = true;
$('go').onclick = async () => {
  const length = tube ? tube.length : v.duration, first = video ? seconds($('from').value) : 0, end = video ? seconds($('to').value) : 0;
  if (Number.isNaN(first) || Number.isNaN(end)) return say('Type the times as minutes:seconds, like 1:23.');
  if (video && end <= first) return say('End has to be later than Start.');
  if (video && first >= length) return say(`Start is past the end of the video (${clock(length)}).`);
  stop = false; $('go').disabled = true; $('stop').hidden = $('bar').hidden = false; canSave(false); $('sheet').hidden = true; $('check').textContent = '';
  try {
    const a = first, b = video ? Math.min(end + 1, length) - .05 : 0;   // include the whole last second
    say('Finding the strings…'); if (video && !tube) v.pause(); const frames = [];
    for (let i = 0; i < (video ? 12 : 1); i++) frames.push(await grab(a + (b - a) * (i + .5) / 12));
    const found = await ask('geometry', { frames, w: cv.width, h: cv.height }, frames); if (!found) return say('No six-string tab found. Try setting Start and End around the part where the tab shows.');
    const times = []; for (let t = a; t <= b; t += 1) times.push(t); if (video && b - times.at(-1) > .3) times.push(b); let read = 0;
    for (let i = 0; i < times.length && !stop; i++) {
      say(`Reading the tab: at ${clock(times[i])}, stopping at ${clock(b)}`); $('bar').value = i / times.length;
      const rgba = await grab(times[i]); if ((await ask('frame', { rgba, w: cv.width, h: cv.height, t: video ? times[i] : undefined }, [rgba])).read) read++;
    }
    say('Reading section names and tempo…'); const texts = await words(), numbers = await words('numbers');
    const r = await ask('result', { texts, numbers, title: $('title').value, tempo: +$('tempo').value ? Math.min(400, Math.max(20, +$('tempo').value)) : 0, beatsPerBar: Math.min(16, Math.max(1, Math.round(+$('beats').value) || 4)) });
    if (!r.tex || !r.stems) return say('The strings were found, but no note stems it can read. Tabs that show only numbers, or have short stems, aren’t supported yet.');
    show(r);
  } catch (e) { say('Something went wrong: ' + e.message); }
  finally { tube?.ask({ done: true }).catch(() => {}); $('go').disabled = false; $('stop').hidden = $('bar').hidden = true; }
};
// Words over the staff (section names, tempo) are read by Tesseract, also on this computer.
let ocr;
async function words(what = 'words') {
  const list = await ask(what), out = [], digits = what === 'numbers'; if (!list.length) return out;
  try {
    const at = f => new URL('vendor/tesseract/' + f, location).href;
    ocr ??= await Tesseract.createWorker('eng', 1, { workerPath: at('worker.min.js'), corePath: at('tesseract-core-simd-lstm.wasm.js'), langPath: at('').replace(/\/$/, ''), workerBlobURL: false, cacheMethod: 'none' });
    await ocr.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: digits ? '0123456789' : '' });
    for (const t of list.slice(0, 2000)) {
      const a = document.createElement('canvas'), k = 4, b = document.createElement('canvas'), d = new ImageData(t.w, t.h); a.width = t.w; a.height = t.h;
      t.px.forEach((v, i) => { d.data.set([v, v, v, 255], i * 4); }); a.getContext('2d').putImageData(d, 0, 0);
      b.width = t.w * k + 40; b.height = t.h * k + 40; const x = b.getContext('2d'); x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, b.width, b.height); x.imageSmoothingQuality = 'high'; x.drawImage(a, 20, 20, t.w * k, t.h * k);
      const { data } = await ocr.recognize(b); if (window.logText || location.hash === '#log') console.error('text', data.confidence, data.text.trim()); out.push(data.confidence > (digits ? 30 : 55) ? data.text.trim() : '');
    }
  } catch (e) { console.error('Reading text failed', e); }
  return out;
}
function show(r) {
  const set = new alphaTab.Settings(), imp = new alphaTab.importer.AlphaTexImporter(); imp.initFromString(r.tex, set); try { score = imp.readScore(); } catch (e) { console.error('text of the tab', r.tex); throw e; }
  $('sheet').hidden = false; canSave(true);
  api ??= new alphaTab.AlphaTabApi($('sheet'), { core: { fontDirectory: new URL('vendor/alphatab/font/', location).href, useWorkers: false }, player: { enablePlayer: false }, display: { staveProfile: alphaTab.StaveProfile.Tab }, notation: { rhythmMode: alphaTab.TabRhythmMode.ShowWithBars } });
  api.renderScore(score, score.tracks.map((_, i) => i));
  const bad = r.bars.flatMap((b, i) => (b.full && Math.abs(b.length - b.need) > .01) || b.unsure ? [i + 1] : []);
  say(`Read ${r.bars.reduce((a, b) => a + b.n, 0)} notes and chords in ${r.bars.length} bars${r.guitars > 1 ? `, for ${r.guitars} guitars` : ''}.`);
  const t = r.tempo.all.filter((v, i, a) => v !== a[i - 1]), list = t.length > 6 ? `${Math.min(...t)} to ${Math.max(...t)}, changing ${t.length - 1} times` : t.join(', then ');
  $('speed').textContent = r.tempo.from === 'line' ? `Tempo: ${list}, worked out from the moving playback line and any tempo printed in the video.` : r.tempo.from === 'printed' ? `Tempo: ${list}, as printed in the video.` : r.tempo.from === 'typed' ? `Tempo: ${list}.` : 'Tempo: 120. The video shows no tempo and no moving playback line, so this is a guess. Type the right one above and read it again.';
  $('check').textContent = (r.partly ? `The video shows one tab at some times and ${r.guitars} at others. Guitar 1 is always the top tab; the others are left empty where they aren’t shown. ` : '') + (r.tabs > r.guitars ? 'The video shows more than one tab, but their bar lines don’t line up, so only one was read. ' : '') + (r.skipped.length ? `Left out a different tab, shown at ${r.skipped.map(clock).join(', ')}, that doesn’t connect to this one. ` : '') + (r.gaps ? `${r.gaps} bar${r.gaps > 1 ? 's were' : ' was'} never shown, going by the bar numbers, and left empty. ` : '') + (bad.length ? `Check these bars, where the count is off or a number was hard to read: ${bad.join(', ')}. ` : '') + (r.jumps ? `The tab jumped ${r.jumps} time${r.jumps > 1 ? 's' : ''} with nothing in common before and after, so notes may be missing there.` : '');
}
// The PDF comes from the browser's print window. Lay the tab out at paper width first, one line per block so pages break between lines.
$('pdf').onclick = async () => {
  $('pdf').disabled = true; $('paper').textContent = '';
  try {
    const a = new alphaTab.AlphaTabApi($('paper'), { core: { fontDirectory: new URL('vendor/alphatab/font/', location).href, useWorkers: false, enableLazyLoading: false }, player: { enablePlayer: false }, display: { scale: .9, staveProfile: alphaTab.StaveProfile.Tab }, notation: { rhythmMode: alphaTab.TabRhythmMode.ShowWithBars } });
    await new Promise((ok, no) => { a.postRenderFinished.on(ok); a.error.on(no); a.renderScore(score, [0]); });
    await document.fonts.ready; document.title = $('title').value || 'Tab'; print();
  } catch (e) { say('Could not make the PDF: ' + (e.message || e)); }
  finally { document.title = 'YouTube Tab Reader'; $('pdf').disabled = false; }
};
$('save').onclick = async () => {
  const b = new alphaTab.exporter.Gp7Exporter().export(score, new alphaTab.Settings());
  gp = new Blob([b], { type: 'application/octet-stream' }); const name = clean($('title').value) || 'tab';
  say(''); if (chrome_ && await onDisk(name)) return askName(name);
  await store(name, 'prompt');
};

// A .gp with this name already saved: overwrite it, or pick another name. Chrome only tells us about files it downloaded
// itself; for any other file 'prompt' makes it show its own save window. Opened as a plain page, the browser picks a free name.
const chrome_ = window.chrome?.downloads, clean = t => t.replace(/[\\/:*?"<>|~\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, ''); let gp;
async function onDisk(name) {
  const q = { filenameRegex: '[\\\\/]' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\.gp$', state: 'complete' };
  await chrome_.search(q); await new Promise(r => setTimeout(r, 300));     // the first search makes Chrome check whether the files are still there
  return (await chrome_.search(q)).some(d => d.exists);
}
async function askName(name) {
  let n = 2; const base = name.replace(/ \(\d+\)$/, ''); while (await onDisk(`${base} (${n})`)) n++;
  $('existsMsg').textContent = `“${name}.gp” is already in your Downloads folder.`; $('exists').dataset.name = name; $('newName').value = `${base} (${n})`; $('exists').hidden = false; $('newName').focus(); $('newName').select();
}
async function store(name, clash) {
  const url = URL.createObjectURL(gp); setTimeout(() => URL.revokeObjectURL(url), 6e4); $('exists').hidden = true;
  if (!chrome_) { const a = document.createElement('a'); a.href = url; a.download = name + '.gp'; a.click(); return; }
  try { await chrome_.download({ url, filename: name + '.gp', conflictAction: clash }); say(`Saved “${name}.gp”.`); }
  catch (e) { say(/cancel/i.test(e.message) ? 'Not saved.' : 'Could not save the file: ' + e.message); }
}
$('overwrite').onclick = () => store($('exists').dataset.name, 'overwrite');
$('rename').onclick = async () => { const n = clean($('newName').value); if (!n) return $('newName').focus(); if (await onDisk(n)) return askName(n); await store(n, 'prompt'); };
$('newName').onkeydown = e => { if (e.key === 'Enter') $('rename').click(); };
$('cancelSave').onclick = () => { $('exists').hidden = true; };

// As an extension this page is a panel on youtube.com; youtube.js hands it the video's frames.
if (new URLSearchParams(location.search).has('panel')) {
  document.body.classList.add('panel'); say('Connecting to the video…');
  addEventListener('message', e => {
    if (tube || e.source !== parent || e.origin !== 'https://www.youtube.com' || e.data !== 'tab-reader' || !e.ports[0]) return;
    const port = e.ports[0], open = new Map(); let n = 0;
    tube = { ask: q => new Promise((a, b) => { open.set(++n, [a, b]); port.postMessage({ ...q, id: n }); }) };
    port.onmessage = m => { const p = open.get(m.data.id); open.delete(m.data.id); m.data.error ? p?.[1](Error(m.data.error)) : p?.[0](m.data); };
    tube.ask({ info: true }).then(i => { video = true; tube.length = i.length; $('title').value = i.title; $('from').value = '0:00'; $('to').value = clock(i.length); canSave(false); $('done').hidden = false; $('opts').hidden = false;
      say('Set Start and End around the part where the tab shows. Move the video there and click Now, or type the times.'); }).catch(x => say(x.message));
  });
}
