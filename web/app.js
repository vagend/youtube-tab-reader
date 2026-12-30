const $ = id => document.getElementById(id), v = $('v'), pic = $('pic');
const w = new Worker('worker.js', { type: 'module' }), wait = new Map(); let ids = 0, stop = false, api, score;
w.onmessage = e => { const p = wait.get(e.data.id); wait.delete(e.data.id); e.data.error ? p[1](Error(e.data.error)) : p[0](e.data.ok); };
w.onerror = () => say('The reader could not start in this browser.');
const ask = (job, data = {}, move = []) => new Promise((a, b) => { wait.set(++ids, [a, b]); w.postMessage({ id: ids, job, ...data }, move); });
const say = t => $('msg').textContent = t;
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
let url, video;

$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); video = !f.type.startsWith('image/');
  $('opts').hidden = true; $('done').hidden = $('sheet').hidden = true; $('check').textContent = ''; v.hidden = !video; pic.hidden = video; $('title').value = f.name.replace(/\.[^.]+$/, ''); say('');
  const el = video ? v : pic; el.src = url;
  try { await new Promise((a, b) => { el[video ? 'onloadeddata' : 'onload'] = a; el.onerror = b; }); }
  catch { return say('This browser can’t open that file. An MP4 (H.264) video usually works.'); }
  $('to').value = video ? Math.floor(v.duration * 10) / 10 : 0; for (const k of ['from', 'to']) $(k).parentElement.hidden = !video; $('opts').hidden = false;
};
async function grab(t) {
  const el = video ? v : pic;
  if (video && Math.abs(v.currentTime - t) > .001) await new Promise((a, b) => { v.onseeked = a; v.onerror = b; v.currentTime = t; });
  const W = video ? v.videoWidth : pic.naturalWidth, H = video ? v.videoHeight : pic.naturalHeight, s = Math.min(1, 1920 / W);
  cv.width = Math.round(W * s); cv.height = Math.round(H * s); cx.drawImage(el, 0, 0, cv.width, cv.height);
  return cx.getImageData(0, 0, cv.width, cv.height).data.buffer;
}
$('stop').onclick = () => stop = true;
$('go').onclick = async () => {
  stop = false; $('go').disabled = true; $('stop').hidden = $('bar').hidden = false; $('done').hidden = $('sheet').hidden = true; $('check').textContent = '';
  try {
    const a = video ? Math.max(0, +$('from').value || 0) : 0, b = video ? Math.max(a, Math.min(+$('to').value || v.duration, v.duration - .05)) : 0;
    say('Finding the strings…'); if (video) v.pause(); const frames = [];
    for (let i = 0; i < (video ? 12 : 1); i++) frames.push(await grab(a + (b - a) * (i + .5) / 12));
    if (!await ask('geometry', { frames, w: cv.width, h: cv.height }, frames)) return say('No six-string tab found. Try setting Start and End around the part where the tab shows.');
    const times = []; for (let t = a; t <= b; t += 1) times.push(t); if (video && b - times.at(-1) > .3) times.push(b); let read = 0;
    for (let i = 0; i < times.length && !stop; i++) {
      say(`Reading the tab: ${Math.round(times[i])} of ${Math.round(b)} seconds`); $('bar').value = i / times.length;
      const rgba = await grab(times[i]); if ((await ask('frame', { rgba, w: cv.width, h: cv.height }, [rgba])).read) read++;
    }
    const r = await ask('result', { title: $('title').value, tempo: Math.min(400, Math.max(20, +$('tempo').value || 120)), beatsPerBar: Math.min(16, Math.max(1, Math.round(+$('beats').value) || 4)) });
    if (!r.tex) return say('The strings were found, but no notes with stems. Tabs that show only numbers aren’t supported yet.');
    show(r);
  } catch (e) { say('Something went wrong: ' + e.message); }
  finally { $('go').disabled = false; $('stop').hidden = $('bar').hidden = true; }
};
function show(r) {
  const set = new alphaTab.Settings(), imp = new alphaTab.importer.AlphaTexImporter(); imp.initFromString(r.tex, set); score = imp.readScore();
  $('sheet').hidden = $('done').hidden = false;
  api ??= new alphaTab.AlphaTabApi($('sheet'), { core: { fontDirectory: new URL('vendor/alphatab/font/', location).href, useWorkers: false }, player: { enablePlayer: false }, display: { staveProfile: alphaTab.StaveProfile.Tab }, notation: { rhythmMode: alphaTab.TabRhythmMode.ShowWithBars } });
  api.renderScore(score, [0]);
  const need = +$('beats').value || 4, bad = r.bars.flatMap((b, i) => (b.full && Math.abs(b.length - need) > .01) || b.unsure ? [i + 1] : []);
  say(`Read ${r.bars.reduce((a, b) => a + b.n, 0)} notes and chords in ${r.bars.length} bars.`);
  $('check').textContent = (bad.length ? `Check these bars, where the count is off or a number was hard to read: ${bad.join(', ')}. ` : '') + (r.jumps ? `The tab jumped ${r.jumps} time${r.jumps > 1 ? 's' : ''} with nothing in common before and after, so notes may be missing there.` : '');
}
$('save').onclick = () => {
  const b = new alphaTab.exporter.Gp7Exporter().export(score, new alphaTab.Settings()), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([b], { type: 'application/octet-stream' })); a.download = ($('title').value.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'tab') + '.gp'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
};
