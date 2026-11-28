// The Edit page: cut real videos (MP4, MOV …), AI-generated clips, pictures, music and titles on a timeline and export
// them through the render queue (mode "edit", server/edit.js). Preview plays VideoHub's review copies (proxies), so
// ProRes / HEVC MOVs play too; until a copy is ready the file itself is tried.
//   Video row: later clips lie on top · Audio row: music and sounds · Titles row: text over the picture
//   Keys: Space play · S split at the playhead · Delete remove · ← → one frame · Ctrl+Z / Ctrl+Y undo / redo
import { h, api, toast, TC, onHubEvent } from './app.js';

const SIZES = [['1080x1920', '9:16 vertical'], ['1920x1080', '16:9'], ['1080x1080', '1:1'], ['1080x1350', '4:5']];
const len = c => c.out - c.in;
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export async function editPage(page, id) {
  page.classList.add('ed-page');
  const appEl = document.querySelector('.app'), mainEl = document.querySelector('#main');
  appEl?.classList.add('app-editor'); mainEl?.classList.add('main-editor');
  const proj = await api('/api/project/' + id + '?lite=1');
  let { edit: E, media } = await api(`/api/project/${id}/edit`);
  const S = { t: 0, playing: false, sel: null, pps: 60, t0: 0, w0: 0, undo: [], redo: [] };
  const sep = proj.path.includes('\\') ? '\\' : '/';
  const abs = src => media.find(m => m.rel === src)?.path || (/^([a-z]:|\/)/i.test(src) ? src : proj.path + sep + src.split('/').join(sep));
  const info = src => media.find(m => m.rel === src) || { kind: /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(src) ? 'audio' : /\.(png|jpe?g|webp)$/i.test(src) ? 'image' : 'video', dur: 0, name: src.split('/').pop() };
  const dur = () => Math.max(0, ...E.video.map(c => c.at + len(c)), ...E.audio.map(c => c.at + len(c)), ...E.titles.map(t => t.at + t.dur));
  const fps = () => E.fps || 30;

  // ---------- saving + undo
  let saveTimer = null;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => api(`/api/project/${id}/edit`, { method: 'PUT', body: { edit: E } }).catch(e => toast(e.message, true)), 350); };
  const change = fn => { S.undo.push(JSON.stringify(E)); if (S.undo.length > 100) S.undo.shift(); S.redo = []; fn(); save(); draw(); };
  const undo = () => { if (!S.undo.length) return; S.redo.push(JSON.stringify(E)); E = JSON.parse(S.undo.pop()); save(); draw(); };
  const redo = () => { if (!S.redo.length) return; S.undo.push(JSON.stringify(E)); E = JSON.parse(S.redo.pop()); save(); draw(); };

  // ---------- review copies (proxies): smooth seeking, and MOV/ProRes that the browser cannot decode
  const proxies = new Map();   // abs path -> url
  const urlOf = src => { const a = abs(src); if (proxies.has(a)) return proxies.get(a); proxies.set(a, '/media?p=' + encodeURIComponent(a)); if (info(src).kind === 'video') askProxy(a); return proxies.get(a); };
  const askProxy = a => api('/api/media/proxy?p=' + encodeURIComponent(a)).then(r => { if (r.url) { proxies.set(a, r.url); sync(true); } }).catch(() => { });
  const offProxy = onHubEvent('proxy', ev => { if (ev.state === 'ready' && proxies.has(ev.file)) askProxy(ev.file); });

  // ---------- layout
  const sizeSel = h('select', { title: 'Picture size of the export', onchange: e => change(() => { const [w, hh] = e.target.value.split('x').map(Number); E.w = w; E.h = hh; }) },
    SIZES.map(([v, l]) => h('option', { value: v, selected: `${E.w}x${E.h}` === v }, l)));
  const timeEl = h('span', { class: 'ed-time' });
  const fileIn = h('input', { type: 'file', multiple: true, accept: 'video/*,audio/*,image/*,.mov,.mkv', hidden: true, onchange: e => importFiles([...e.target.files]) });
  const head = h('div', { class: 'ed-head' },
    h('a', { href: `#/p/${id}`, class: 'ed-back' }, '←'), h('span', { class: 'ed-title' }, proj.title || proj.name), h('span', { class: 'ed-tag' }, 'Edit'),
    h('span', { class: 'spacer' }), timeEl, sizeSel,
    h('button', { onclick: () => fileIn.click(), title: 'Add videos, sound or pictures to this project (or drop files on the media list)' }, 'Import'), fileIn,
    h('button', { onclick: () => addTitle(), title: 'A text title at the playhead' }, 'Title'),
    h('button', { class: 'primary', onclick: () => exportEdit(), title: 'Render the timeline to an MP4 through the render queue' }, 'Export'));
  const bin = h('div', { class: 'ed-bin' });
  const vid = h('video', { playsinline: true, preload: 'auto' }), img = h('img', { hidden: true });
  const titlesBox = h('div', { class: 'ed-titles' });
  const stage = h('div', { class: 'ed-stage' }, vid, img, titlesBox);
  const viewer = h('div', { class: 'ed-viewer' }, stage);
  const insp = h('div', { class: 'ed-insp' });
  const ruler = h('canvas', { class: 'ed-ruler', height: 22 });
  const rows = { video: h('div', { class: 'ed-row', 'data-row': 'video' }), audio: h('div', { class: 'ed-row', 'data-row': 'audio' }), titles: h('div', { class: 'ed-row', 'data-row': 'titles' }) };
  const head2 = h('div', { class: 'ed-lanes' }, h('div', {}, ''), h('div', {}, 'Video'), h('div', {}, 'Audio'), h('div', {}, 'Titles'));
  const playhead = h('div', { class: 'ed-playhead' });
  const tracks = h('div', { class: 'ed-tracks' }, ruler, rows.video, rows.audio, rows.titles, playhead);
  const scroller = h('div', { class: 'ed-scroll' }, tracks);
  const tl = h('div', { class: 'ed-tl' }, head2, scroller);
  page.append(h('div', { class: 'ed' }, head, h('div', { class: 'ed-mid' }, bin, viewer, insp), tl));

  // ---------- media bin
  function drawBin() {
    bin.innerHTML = '';
    bin.append(h('div', { class: 'ed-binhead' }, 'Media', h('small', {}, ' drop files here')));
    if (!media.length) bin.append(h('div', { class: 'ed-empty' }, 'No media yet. Import videos (MP4, MOV), sound or pictures, or drop them here. AI clips saved into this project\'s media folder show up too.'));
    for (const m of media) {
      bin.append(h('div', { class: 'ed-item', draggable: 'true', title: m.rel + ' · double-click to add',
        ondragstart: e => e.dataTransfer.setData('text/vh-media', m.rel), ondblclick: () => addMedia(m) },
        h('span', { class: 'ed-kind k-' + m.kind }, m.kind === 'video' ? '▶' : m.kind === 'audio' ? '♪' : '▣'),
        h('span', { class: 'ed-name' }, m.name), h('span', { class: 'ed-dur' }, m.dur ? TC(m.dur) : '')));
    }
  }
  bin.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); bin.classList.add('drop'); } });
  bin.addEventListener('dragleave', () => bin.classList.remove('drop'));
  bin.addEventListener('drop', e => { bin.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); importFiles([...e.dataTransfer.files]); } });
  async function importFiles(files) {
    for (const f of files) {
      toast(`Importing ${f.name}…`);
      try {
        const r = await fetch(`/api/project/${id}/edit/import?name=${encodeURIComponent(f.name)}`, { method: 'POST', body: f });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
      } catch (e) { toast(`${f.name}: ${e.message}`, true); }
    }
    media = (await api(`/api/project/${id}/edit`)).media; drawBin();
  }
  function addMedia(m, at = null, row = null) {
    const r = row || (m.kind === 'audio' ? 'audio' : 'video');
    if ((r === 'audio') !== (m.kind === 'audio') && !(r === 'audio' && m.audio)) return toast(r === 'audio' ? 'Pictures have no sound.' : 'Sound files go on the Audio row.', true);
    const end = Math.max(0, ...E[r].map(c => c.at + len(c)));
    const c = { id: uid(), src: m.rel, in: 0, out: m.dur || 3, at: at ?? end, fadeIn: 0, fadeOut: 0, volume: 1, mute: false };
    change(() => E[r].push(c)); select(r, c.id);
  }
  for (const r of ['video', 'audio']) {
    rows[r].addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/vh-media')) e.preventDefault(); });
    rows[r].addEventListener('drop', e => { const rel = e.dataTransfer.getData('text/vh-media'), m = media.find(x => x.rel === rel); if (!m) return; e.preventDefault(); addMedia(m, Math.max(0, xToT(e.clientX)), r); });
  }
  function addTitle() { const t = { id: uid(), text: 'Your title', at: S.t, dur: 2, y: 0.3, size: Math.round(E.h / 18), color: '#ffffff' }; change(() => E.titles.push(t)); select('titles', t.id); }

  // ---------- timeline
  const xToT = cx => (cx - tracks.getBoundingClientRect().left) / S.pps;
  function snap(t, skipId) {
    const pts = [0, S.t, ...['video', 'audio'].flatMap(r => E[r].filter(c => c.id !== skipId).flatMap(c => [c.at, c.at + len(c)])), ...E.titles.filter(x => x.id !== skipId).flatMap(x => [x.at, x.at + x.dur])];
    const best = pts.reduce((b, p) => Math.abs(p - t) < Math.abs(b - t) ? p : b, Infinity);
    return Math.abs(best - t) * S.pps < 8 ? best : t;
  }
  function draw() {
    const W = Math.max(scroller.clientWidth, (dur() + 10) * S.pps);
    tracks.style.width = W + 'px'; ruler.width = W;
    const g = ruler.getContext('2d'); g.clearRect(0, 0, W, 22); g.fillStyle = '#8b8577'; g.font = '10px Segoe UI'; g.textBaseline = 'top';
    const step = [0.5, 1, 2, 5, 10, 30, 60].find(s => s * S.pps >= 60) || 120;
    for (let t = 0; t * S.pps < W; t += step) { const x = Math.round(t * S.pps) + 0.5; g.fillRect(x, 14, 1, 8); g.fillText(TC(t).replace(/\.\d+$/, ''), x + 3, 2); }
    for (const r of ['video', 'audio']) {
      rows[r].innerHTML = '';
      E[r].forEach(c => rows[r].append(clipEl(r, c, info(c.src).name, c.at, len(c))));
    }
    rows.titles.innerHTML = '';
    E.titles.forEach(t => rows.titles.append(clipEl('titles', t, t.text, t.at, t.dur)));
    drawInsp(); sync(true);
  }
  function clipEl(r, c, label, at, d) {
    const el = h('div', { class: 'ed-clip r-' + r + (S.sel?.id === c.id ? ' on' : ''), style: { left: at * S.pps + 'px', width: Math.max(4, d * S.pps) + 'px' }, title: label },
      h('span', {}, label), c.fadeIn ? h('i', { class: 'fi', style: { width: c.fadeIn * S.pps + 'px' } }) : null, c.fadeOut ? h('i', { class: 'fo', style: { width: c.fadeOut * S.pps + 'px' } }) : null);
    el.addEventListener('pointerdown', e => dragClip(e, r, c, el));
    return el;
  }
  function dragClip(e, r, c, el) {
    e.preventDefault(); e.stopPropagation(); select(r, c.id, false);
    const box = el.getBoundingClientRect(), edge = e.clientX - box.left < 7 ? 'l' : box.right - e.clientX < 7 ? 'r' : 'm';
    const x0 = e.clientX, o = { ...c }, before = JSON.stringify(E), srcDur = r === 'titles' ? Infinity : (info(c.src).kind === 'image' ? Infinity : info(c.src).dur || Infinity);
    let moved = false;
    const mv = ev => {
      const dt = (ev.clientX - x0) / S.pps; if (!moved && Math.abs(ev.clientX - x0) < 3) return; moved = true;
      if (r === 'titles') {
        if (edge === 'm') c.at = Math.max(0, snap(o.at + dt, c.id));
        else if (edge === 'r') c.dur = Math.max(0.1, snap(o.at + o.dur + dt, c.id) - o.at);
        else { const na = clamp(snap(o.at + dt, c.id), 0, o.at + o.dur - 0.1); c.dur = o.dur + o.at - na; c.at = na; }
      } else if (edge === 'm') { const na = Math.max(0, snap(o.at + dt, c.id)); const e2 = snap(na + len(o), c.id) - len(o); c.at = Math.max(0, Math.abs(e2 - na) * S.pps < 8 ? e2 : na); }
      else if (edge === 'r') c.out = clamp(o.in + snap(o.at + len(o) + dt, c.id) - o.at, o.in + 0.1, srcDur);
      else { const d2 = clamp(dt, -Math.min(o.in, o.at), len(o) - 0.1), na = snap(o.at + d2, c.id), d3 = clamp(na - o.at, -Math.min(o.in, o.at), len(o) - 0.1); c.in = o.in + d3; c.at = o.at + d3; }
      draw();
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { S.undo.push(before); S.redo = []; save(); } draw(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }
  tracks.addEventListener('pointerdown', e => { if (e.target.closest('.ed-clip')) return; seek(Math.max(0, xToT(e.clientX))); S.sel = null; draw();
    const mv = ev => seek(Math.max(0, xToT(ev.clientX))), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  scroller.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); S.pps = clamp(S.pps * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 5, 600); draw(); }, { passive: false });

  // ---------- selection + inspector
  const selected = () => S.sel && (S.sel.row === 'titles' ? E.titles : E[S.sel.row]).find(c => c.id === S.sel.id);
  function select(row, cid, redraw = true) { S.sel = { row, id: cid }; if (redraw) draw(); else { drawInsp(); tracks.querySelectorAll('.ed-clip').forEach(x => x.classList.remove('on')); } }
  const num = (label, val, step, set, min = 0) => h('label', { class: 'ed-f' }, h('span', {}, label), h('input', { type: 'number', step, min, value: +(+val).toFixed(2), onchange: e => change(() => set(+e.target.value)) }));
  function drawInsp() {
    insp.innerHTML = '';
    const c = selected();
    if (!c) { insp.append(h('div', { class: 'ed-binhead' }, 'Inspector'), h('div', { class: 'ed-empty' }, 'Select a clip. Drag its body to move it, its edges to trim. S splits at the playhead, Ctrl + wheel zooms the timeline.')); return; }
    const r = S.sel.row;
    insp.append(h('div', { class: 'ed-binhead' }, r === 'titles' ? 'Title' : info(c.src).name));
    if (r === 'titles') {
      insp.append(h('label', { class: 'ed-f col' }, h('span', {}, 'Text'), h('textarea', { rows: 3, onchange: e => change(() => { c.text = e.target.value; }) }, c.text)),
        num('Start (s)', c.at, 0.1, v => { c.at = Math.max(0, v); }), num('Length (s)', c.dur, 0.1, v => { c.dur = Math.max(0.1, v); }),
        num('Size (px)', c.size, 2, v => { c.size = v; }, 8), num('Height (0 top – 1 bottom)', c.y, 0.05, v => { c.y = clamp(v, 0, 1); }),
        h('label', { class: 'ed-f' }, h('span', {}, 'Colour'), h('input', { type: 'color', value: c.color, onchange: e => change(() => { c.color = e.target.value; }) })));
    } else {
      insp.append(h('div', { class: 'ed-meta' }, `Source ${TC(c.in)} – ${TC(c.out)} · on the timeline at ${TC(c.at)}`),
        num('Start (s)', c.at, 0.1, v => { c.at = Math.max(0, v); }),
        num('Fade in (s)', c.fadeIn, 0.1, v => { c.fadeIn = clamp(v, 0, len(c)); }), num('Fade out (s)', c.fadeOut, 0.1, v => { c.fadeOut = clamp(v, 0, len(c)); }),
        h('label', { class: 'ed-f' }, h('span', {}, `Volume ${Math.round(c.volume * 100)}%`), h('input', { type: 'range', min: 0, max: 2, step: 0.05, value: c.volume, onchange: e => change(() => { c.volume = +e.target.value; }) })),
        r === 'video' && info(c.src).kind !== 'image' ? h('label', { class: 'ed-f' }, h('span', {}, 'Mute its sound'), h('input', { type: 'checkbox', checked: c.mute, onchange: e => change(() => { c.mute = e.target.checked; }) })) : null);
    }
    insp.append(h('div', { class: 'row', style: { marginTop: '12px' } },
      r !== 'titles' ? h('button', { onclick: () => split(), title: 'Split at the playhead (S)' }, 'Split') : null,
      h('button', { class: 'danger', onclick: () => remove(), title: 'Delete' }, 'Delete')));
  }
  function split() {
    const c = selected(); if (!c || S.sel.row === 'titles') return;
    const cut = c.in + (S.t - c.at); if (cut <= c.in + 0.05 || cut >= c.out - 0.05) return toast('Put the playhead inside the selected clip to split it.', true);
    change(() => { const b = { ...c, id: uid(), in: cut, at: S.t, fadeIn: 0 }; c.out = cut; c.fadeOut = 0; const arr = E[S.sel.row]; arr.splice(arr.indexOf(c) + 1, 0, b); });
  }
  function remove() { const c = selected(); if (!c) return; change(() => { const arr = S.sel.row === 'titles' ? E.titles : E[S.sel.row]; arr.splice(arr.indexOf(c), 1); S.sel = null; }); }

  // ---------- playback: a clock of its own; the video/audio elements follow it
  const audios = new Map();   // clip id -> <audio>
  function seek(t) { S.t = clamp(t, 0, Math.max(dur(), 0)); if (S.playing) { S.t0 = S.t; S.w0 = performance.now(); } sync(true); }
  function togglePlay() { if (!S.playing && S.t >= dur() - 0.01) S.t = 0; S.playing = !S.playing; S.t0 = S.t; S.w0 = performance.now(); sync(true); }
  const activeVideo = t => [...E.video].reverse().find(c => t >= c.at && t < c.at + len(c));
  function sync(hard = false) {
    const t = S.t, c = activeVideo(t);
    timeEl.textContent = `${TC(t)} / ${TC(dur())}`;
    playhead.style.left = t * S.pps + 'px';
    if (!c) { vid.pause(); vid.hidden = true; img.hidden = true; }
    else if (info(c.src).kind === 'image') { vid.pause(); vid.hidden = true; img.hidden = false; const u = '/media?p=' + encodeURIComponent(abs(c.src)); if (img.dataset.u !== u) { img.src = u; img.dataset.u = u; } img.style.opacity = fadeAt(c, t); }
    else {
      img.hidden = true; vid.hidden = false;
      const u = urlOf(c.src), want = c.in + t - c.at;
      if (vid.dataset.u !== u) { vid.dataset.u = u; vid.src = u; vid.currentTime = want; }
      else if (hard || Math.abs(vid.currentTime - want) > 0.25) { try { vid.currentTime = want; } catch { } }
      vid.muted = c.mute; vid.volume = clamp(c.volume * fadeAt(c, t), 0, 1); vid.style.opacity = fadeAt(c, t);
      if (S.playing && vid.paused) vid.play().catch(() => { }); if (!S.playing && !vid.paused) vid.pause();
    }
    for (const a of E.audio) {
      let el = audios.get(a.id); const on = t >= a.at && t < a.at + len(a);
      if (!on) { if (el && !el.paused) el.pause(); continue; }
      if (!el) { el = new Audio(); el.preload = 'auto'; audios.set(a.id, el); }
      const u = urlOf(a.src), want = a.in + t - a.at;
      if (el.dataset.u !== u) { el.dataset.u = u; el.src = u; el.currentTime = want; }
      else if (hard || Math.abs(el.currentTime - want) > 0.25) { try { el.currentTime = want; } catch { } }
      el.volume = clamp(a.volume * fadeAt(a, t), 0, 1);
      if (S.playing && el.paused) el.play().catch(() => { }); if (!S.playing && !el.paused) el.pause();
    }
    for (const [cid, el] of audios) if (!E.audio.some(a => a.id === cid)) { el.pause(); audios.delete(cid); }
    titlesBox.innerHTML = '';
    const k = stage.clientHeight / E.h;
    for (const ti of E.titles) if (t >= ti.at && t < ti.at + ti.dur) titlesBox.append(h('div', { class: 'ed-title-ov', style: { top: ti.y * 100 + '%', fontSize: ti.size * k + 'px', color: ti.color, WebkitTextStroke: Math.max(1, ti.size * k / 14) + 'px #000' } }, ti.text));
  }
  const fadeAt = (c, t) => { const x = t - c.at, d = len(c); return Math.min(c.fadeIn ? clamp(x / c.fadeIn, 0, 1) : 1, c.fadeOut ? clamp((d - x) / c.fadeOut, 0, 1) : 1); };
  let raf = 0;
  const step = () => { if (S.playing) { S.t = S.t0 + (performance.now() - S.w0) / 1000; if (S.t >= dur()) { S.t = dur(); S.playing = false; } sync(); } };
  let lastFrame = 0;
  const tick = () => { lastFrame = performance.now(); step(); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
  // a window in the background gets no animation frames; the sound must still switch clips on time
  const bg = setInterval(() => { if (performance.now() - lastFrame > 250) step(); }, 200);
  function fit() { const W = viewer.clientWidth - 24, H = viewer.clientHeight - 24, s = Math.min(W / E.w, H / E.h); stage.style.width = Math.floor(E.w * s) + 'px'; stage.style.height = Math.floor(E.h * s) + 'px'; sync(true); }
  const ro = new ResizeObserver(() => { fit(); draw(); }); ro.observe(viewer);

  // ---------- export
  async function exportEdit() {
    clearTimeout(saveTimer); await api(`/api/project/${id}/edit`, { method: 'PUT', body: { edit: E } });
    try { const j = await api('/api/jobs', { method: 'POST', body: { project: id, mode: 'edit' } }); toast(`Export queued${j.position > 1 ? ` (#${j.position})` : ''}: watch it on the Renders page.`); }
    catch (e) { toast(e.message, true); }
  }

  // ---------- keys
  const onKey = e => {
    if (e.target.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 's' && !e.ctrlKey) split();
    else if (k === 'delete' || k === 'backspace') remove();
    else if (k === 'arrowleft' || k === 'arrowright') { e.preventDefault(); seek(S.t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / fps())); }
    else if (k === 'home') seek(0);
    else if (e.ctrlKey && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (e.ctrlKey && k === 'y') { e.preventDefault(); redo(); }
  };
  addEventListener('keydown', onKey);

  drawBin(); fit(); draw();
  return () => { appEl?.classList.remove('app-editor', 'side-peek'); mainEl?.classList.remove('main-editor'); cancelAnimationFrame(raf); clearInterval(bg); ro.disconnect(); offProxy?.(); removeEventListener('keydown', onKey); vid.pause(); for (const el of audios.values()) el.pause(); clearTimeout(saveTimer); };
}
