// The Edit page's timeline (ui/edit.js): real videos, AI-generated clips, pictures and sound cut together, saved in
// <project>/.videohub/edit.json, exported by the render queue (mode "edit") with one ffmpeg run.
//   edit = { w, h, fps, video: [clip], audio: [clip], titles: [title] }
//   clip  = { id, src, in, out, at, fadeIn, fadeOut, volume, mute }   src: path relative to the project (or absolute
//           inside a watched folder); in/out: seconds of the source; at: start on the timeline. Later video clips lie on top.
//   title = { id, text, at, dur, y (0..1 of the height), size (px at the edit's height), color }
// Imported files go to <project>/media/ (never overwritten: name_2.mp4).
import fs from 'node:fs';
import path from 'node:path';
import { readJson, writeJson, probe } from './util.js';
import { vhDir } from './notes.js';

export const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm', '.avi']);
export const AUDIO_EXT = new Set(['.wav', '.mp3', '.m4a', '.aac', '.flac', '.ogg']);
export const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MEDIA_EXT = new Set([...VIDEO_EXT, ...AUDIO_EXT, ...IMAGE_EXT]);
const SKIP = new Set(['node_modules', '.videohub', 'render', 'chunks', 'snaps', 'profiles', 'tmp', 'export', 'vhaudio', 'vh2d']);
const num = (v, d = 0, lo = -Infinity, hi = Infinity) => { const x = +v; return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
const kindOf = f => { const e = path.extname(f).toLowerCase(); return VIDEO_EXT.has(e) ? 'video' : AUDIO_EXT.has(e) ? 'audio' : IMAGE_EXT.has(e) ? 'image' : null; };

export const editFile = p => path.join(vhDir(p), 'edit.json');
export const mediaDir = p => path.join(p.path, 'media');

// the edit as saved, cleaned: unknown keys dropped, numbers clamped, empty clips removed
export function clean(e = {}, defaults = {}) {
  const clip = c => ({ id: String(c.id || Math.random().toString(36).slice(2, 9)), src: String(c.src || ''), in: num(c.in, 0, 0), out: num(c.out, 0, 0), at: num(c.at, 0, 0),
    fadeIn: num(c.fadeIn, 0, 0, 10), fadeOut: num(c.fadeOut, 0, 0, 10), volume: num(c.volume, 1, 0, 4), mute: !!c.mute });
  const ok = c => c.src && c.out > c.in;
  return {
    w: Math.round(num(e.w, defaults.w || 1080, 16, 7680) / 2) * 2, h: Math.round(num(e.h, defaults.h || 1920, 16, 7680) / 2) * 2, fps: num(e.fps, defaults.fps || 30, 1, 120),
    video: (e.video || []).map(clip).filter(ok), audio: (e.audio || []).map(clip).filter(ok),
    titles: (e.titles || []).map(t => ({ id: String(t.id || Math.random().toString(36).slice(2, 9)), text: String(t.text || '').slice(0, 300), at: num(t.at, 0, 0), dur: num(t.dur, 2, 0.05),
      y: num(t.y, 0.5, 0, 1), size: num(t.size, 90, 8, 600), color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#ffffff' })).filter(t => t.text.trim()),
  };
}
export const lengthOf = e => Math.max(0, ...e.video.map(c => c.at + c.out - c.in), ...e.audio.map(c => c.at + c.out - c.in), ...e.titles.map(t => t.at + t.dur));

export function read(p) {
  const rc = p.render || {};
  return clean(readJson(editFile(p), {}), { w: rc.w || 1080, h: rc.h || 1920, fps: rc.fps || 30 });
}
export function save(p, e) { const c = clean(e); writeJson(editFile(p), c); return c; }

// the project's media for the bin: imported files (media/), its videos and sound files, with their length and size
export async function media(p) {
  const found = new Map();
  (function walk(d, depth) {
    let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const x of es) {
      const f = path.join(d, x.name);
      if (x.isDirectory()) { if (depth < 2 && !SKIP.has(x.name) && !x.name.startsWith('chunks') && !x.name.startsWith('.')) walk(f, depth + 1); continue; }
      if (MEDIA_EXT.has(path.extname(x.name).toLowerCase()) && !/\.part\.|\.tmp\./i.test(x.name)) found.set(f, kindOf(f));
    }
  })(p.path, 0);
  const out = [];
  for (const [f, kind] of found) {
    const st = fs.statSync(f), info = kind === 'image' ? {} : await probe(f, { size: st.size, mtimeMs: st.mtimeMs }).catch(() => ({}));
    out.push({ path: f, rel: path.relative(p.path, f).split(path.sep).join('/'), name: path.basename(f), kind, size: st.size, mtime: st.mtimeMs,
      dur: info.dur || (kind === 'image' ? 3 : 0), w: info.w || null, h: info.h || null, fps: info.fps || null, audio: kind === 'audio' || !!info.audio, imported: f.startsWith(mediaDir(p) + path.sep) });
  }
  return out.sort((a, b) => (b.imported - a.imported) || b.mtime - a.mtime);
}

export const srcPath = (p, src) => path.resolve(p.path, src);
// a free file name in media/ for an upload; only media extensions, no folders in the name
export function uploadTarget(p, name) {
  const base = path.basename(String(name || '')).replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').slice(0, 120);
  if (!base || !MEDIA_EXT.has(path.extname(base).toLowerCase())) throw Object.assign(new Error('Only videos (mp4, mov, mkv, webm), sound and pictures can be imported.'), { code: 400 });
  fs.mkdirSync(mediaDir(p), { recursive: true });
  const ext = path.extname(base), stem = base.slice(0, -ext.length);
  let f = path.join(mediaDir(p), base); for (let i = 2; fs.existsSync(f); i++) f = path.join(mediaDir(p), `${stem}_${i}${ext}`);
  return f;
}

// ffmpeg arguments for the whole edit. info(src) → {kind, audio}; fontFile: for titles. Pure, so it is tested without ffmpeg.
const esc = s => String(s).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
const t3 = x => (+x).toFixed(3);
export function buildArgs(e, { info, fontFile, out, titleFile }) {
  const D = lengthOf(e); if (!D) throw Object.assign(new Error('The timeline is empty: add a clip first.'), { code: 400 });
  const args = ['-v', 'error', '-y'], f = [], inputs = [];
  const input = (src, kind, dur) => { const k = inputs.length; inputs.push(src); if (kind === 'image') args.push('-loop', '1', '-t', t3(dur + 0.5), '-i', src); else args.push('-i', src); return k; };
  f.push(`color=c=black:s=${e.w}x${e.h}:r=${e.fps}:d=${t3(D)},format=yuv420p[base]`);
  let last = 'base';
  const aud = [];
  e.video.forEach((c, i) => {
    const inf = info(c.src), d = c.out - c.in, k = input(c.src, inf.kind, d);
    const fades = (c.fadeIn ? `,fade=t=in:st=0:d=${t3(c.fadeIn)}:alpha=1` : '') + (c.fadeOut ? `,fade=t=out:st=${t3(d - c.fadeOut)}:d=${t3(c.fadeOut)}:alpha=1` : '');
    f.push(`[${k}:v]trim=start=${t3(c.in)}:duration=${t3(d)},setpts=PTS-STARTPTS,fps=${e.fps},scale=${e.w}:${e.h}:force_original_aspect_ratio=decrease,pad=${e.w}:${e.h}:(ow-iw)/2:(oh-ih)/2:color=black,format=yuva420p${fades},setpts=PTS+${t3(c.at)}/TB[v${i}]`);
    f.push(`[${last}][v${i}]overlay=eof_action=pass:enable='between(t,${t3(c.at)},${t3(c.at + d)})'[o${i}]`); last = `o${i}`;
    if (inf.audio && !c.mute && c.volume > 0) aud.push({ k, c });
  });
  e.audio.forEach(c => { const k = input(c.src, 'audio'); aud.push({ k, c }); });
  e.titles.forEach((t, i) => {
    f.push(`[${last}]drawtext=fontfile='${esc(fontFile)}':textfile='${esc(titleFile(t, i))}':expansion=none:fontsize=${Math.round(t.size)}:fontcolor=${t.color}:borderw=${Math.max(2, Math.round(t.size / 12))}:bordercolor=black:x=(w-text_w)/2:y=${t3(t.y)}*h-text_h/2:enable='between(t,${t3(t.at)},${t3(t.at + t.dur)})'[t${i}]`);
    last = `t${i}`;
  });
  aud.forEach(({ k, c }, i) => {
    const d = c.out - c.in, ms = Math.round(c.at * 1000);
    f.push(`[${k}:a]atrim=start=${t3(c.in)}:duration=${t3(d)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=${c.volume}` +
      (c.fadeIn ? `,afade=t=in:st=0:d=${t3(c.fadeIn)}` : '') + (c.fadeOut ? `,afade=t=out:st=${t3(d - c.fadeOut)}:d=${t3(c.fadeOut)}` : '') + `,adelay=${ms}|${ms}[a${i}]`);
  });
  if (aud.length) f.push(`${aud.map((_, i) => `[a${i}]`).join('')}amix=inputs=${aud.length}:normalize=0:dropout_transition=0,apad,atrim=duration=${t3(D)}[aout]`);
  else f.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${t3(D)}[aout]`);
  args.push('-filter_complex', f.join(';'), '-map', `[${last}]`, '-map', '[aout]', '-t', t3(D),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(e.fps), '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out);
  return { args, dur: D, inputs };
}

// render the edit (called by the queue): returns the output file
export async function exportEdit(p, out, spawnLogged) {
  const e = read(p), work = path.join(p.path, 'render', 'edit');
  fs.mkdirSync(work, { recursive: true });
  const infos = new Map();
  for (const c of [...e.video, ...e.audio]) {
    const f = srcPath(p, c.src);
    if (!fs.existsSync(f)) throw new Error(`A clip's file is missing: ${c.src}`);
    if (!infos.has(c.src)) { const kind = kindOf(f); infos.set(c.src, { kind, audio: kind === 'audio' || (kind === 'video' && !!(await probe(f).catch(() => ({}))).audio) }); }
  }
  const fontFile = [process.env.VIDEOHUB_FONT, 'C:/Windows/Fonts/segoeuib.ttf', 'C:/Windows/Fonts/arialbd.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'].find(x => x && fs.existsSync(x));
  if (e.titles.length && !fontFile) throw new Error('No font for the titles was found (set VIDEOHUB_FONT to a .ttf file).');
  const titleFile = (t, i) => { const f = path.join(work, `title_${i}.txt`); fs.writeFileSync(f, t.text); return f; };
  const { args } = buildArgs({ ...e, video: e.video.map(c => ({ ...c, src: srcPath(p, c.src) })), audio: e.audio.map(c => ({ ...c, src: srcPath(p, c.src) })) },
    { info: src => infos.get(path.relative(p.path, src).split(path.sep).join('/')) || infos.get(src) || { kind: kindOf(src), audio: false }, fontFile, out, titleFile });
  const r = await spawnLogged(args);
  if (r.code !== 0) throw new Error('The edit export failed: ' + String(r.stderr || '').slice(0, 400));
  return out;
}

export function routes(route, readBody, { project, allowed }) {
  const need = id => { const p = project(id); if (!p) throw Object.assign(new Error('Project not found'), { code: 404 }); return p; };
  route('GET', '/api/project/:id/edit', async (req, url, { id }) => { const p = need(id); return { edit: read(p), media: await media(p), dur: lengthOf(read(p)) }; });
  route('PUT', '/api/project/:id/edit', async (req, url, { id }) => {
    const p = need(id), b = await readBody(req), e = clean(b.edit || b);
    for (const c of [...e.video, ...e.audio]) if (!allowed(srcPath(p, c.src))) throw Object.assign(new Error('A clip points outside VideoHub\'s folders: ' + c.src), { code: 403 });
    return { edit: save(p, e), dur: lengthOf(e) };
  });
  // a file dropped on the Edit page: the raw bytes stream into media/ (no size limit of the JSON reader)
  route('POST', '/api/project/:id/edit/import', async (req, url, { id }) => {
    const p = need(id), f = uploadTarget(p, url.searchParams.get('name')), tmp = f + '.part';
    await new Promise((resolve, reject) => { const w = fs.createWriteStream(tmp); req.pipe(w); w.on('finish', resolve); w.on('error', reject); req.on('error', reject); });
    fs.renameSync(tmp, f);
    return { ok: true, path: f, rel: path.relative(p.path, f).split(path.sep).join('/') };
  });
}
