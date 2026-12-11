// The tools agents use (through mcp.js, or `node server/cli.js <tool> '<json>'` without MCP).
// They talk to the hub over http://127.0.0.1:7788 and start it when it is not running.
// Status inputs accept the English values and, as aliases, the Turkish words older versions used.
import { z } from 'zod';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { HUB_DIR, DATA_DIR, readJson, run, TOOLS as BIN } from './util.js';
import { NOTE_STATUSES, NOTE_STATUS_ALIASES, PROJECT_STATUSES, PROJECT_STATUS_ALIASES, noteStatus, projectStatus, isOpenNote, normalizeNote } from '../ui/values.js';

// The user's house guides: the Obsidian vault <workspace>/Style Vault (or the older <workspace>/guides), any .md in it
// or its folders (not .obsidian). Only the names and first lines are listed, so the agent reads just the guides a task
// needs instead of all of them.
export function guideLines(workspace) {
  if (!workspace) return '';
  const dir = ['Style Vault', 'guides'].map(d => path.join(workspace, d)).find(d => fs.existsSync(d)) || path.join(workspace, 'Style Vault');
  let files = []; try { files = fs.readdirSync(dir, { recursive: true }).filter(f => /\.md$/i.test(f) && !f.split(/[\\/]/).some(p => p.startsWith('.'))).sort(); } catch { }
  if (!files.length) return `House guides: none yet (the user can keep .md guides in ${dir}).`;
  const first = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).find(l => l.trim())?.replace(/^#+\s*/, '').slice(0, 120) || ''; } catch { return ''; } };
  return [`House guides in ${dir}: read the ones that apply before building or fixing a film:`, ...files.map(f => `  - ${f}: ${first(f)}`)].join('\n');
}

// renders and versions made through these tools are labelled "Claude"; the tools never look at which chat called them
const BY_AGENT = { title: (readJson(path.join(DATA_DIR, 'config.json'), {}) || {}).agentName || 'Claude' };
const PORT = +process.env.VIDEOHUB_PORT || (readJson(path.join(DATA_DIR, 'config.json'), {}) || {}).port || 7788;   // env: talk to a test hub
const BASE = `http://127.0.0.1:${PORT}`;

async function ping() { try { const r = await fetch(BASE + '/api/ping', { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }
async function ensureHub() {
  if (await ping()) return;
  const child = spawn(process.execPath, [path.join(HUB_DIR, 'server', 'hub.js')], { cwd: HUB_DIR, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 500)); if (await ping()) return; }
  throw new Error('Could not start the VideoHub server (' + BASE + ').');
}
async function call(method, p, body, timeoutMs = 120e3) {
  await ensureHub();
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

const TC = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(2).padStart(5, '0')}`; };
const GB = b => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB';
async function resolve(projectArg) {
  const q = projectArg || process.cwd();
  const p = await call('GET', '/api/find?q=' + encodeURIComponent(q));
  if (Array.isArray(p.notes)) p.notes.forEach(normalizeNote);
  return p;
}
const FAM = { A: 'chunked (partial re-renders available)', B: 'worker parts', C: 'segments', studio: '3D studio scene', otomasyon: 'text-to-video pipeline', snipp: 'Snipp', media: 'video folder', code: 'code (no chunked render script)', other: 'other' };
const isOpen = n => isOpenNote({ status: noteStatus(n.status) });

// a thumbnail by project + id, or by its id alone (then the hub searches every project)
async function thumbLoc(a) {
  if (!a.id) throw new Error('id is required (the thumbnail id, e.g. 20261104-k3f9)');
  if (a.project && a.project !== '_') {
    const p = await resolve(a.project);
    const list = await call('GET', '/api/thumbstudio/list?project=' + encodeURIComponent(p.id));
    const t = (list || []).find(x => x.id === a.id);
    if (!t) throw new Error(`Project "${p.title}" has no thumbnail ${a.id}.`);
    return { pid: p.id, dir: t.dir };
  }
  const t = await call('GET', '/api/thumbstudio/find/' + encodeURIComponent(a.id));
  return { pid: t.pid, dir: t.dir };
}

export const TOOLS = {
  hub_live: {
    description: 'Open the film in VideoHub\'s live preview WITHOUT RENDERING: it plays straight from its code, the user watches and leaves notes, and the preview reloads itself when the code changes. Call this as soon as a new film (or a big change) plays, BEFORE any render; then stop and wait for the user\'s notes. Render only when the user asks. If the page lacks window.renderOut(t) + window.READY, it says why.',
    schema: {
      project: z.string().optional().describe('Project folder, name or id. Default: the working folder.'),
      open: z.boolean().optional().describe('false = only check, do not open a window'),
    },
    run: async a => {
      const p = await resolve(a.project);
      const li = await call('GET', `/api/project/${p.id}/live`);   // also starts watching the code for changes
      if (!li.ok) return `The live preview could not open: ${li.reason}\nWhat it needs (docs/PROJECT-CONTRACT.md): the page defines window.renderOut(t), which draws second t synchronously on fixed-size canvases, and sets window.READY = true when ready; the sound in audio/mix.wav. Anything different goes in .videohub/project.json → live: {page, audio, dur, fps}.`;
      let how = 'none';
      if (a.open !== false) how = (await call('POST', '/api/show', { hash: `#/review/${p.id}/~live` })).how;
      return [
        `Live preview ready: "${p.title}" · ${li.page} · ${li.fps} fps · ${TC(li.dur)} (length from: ${li.durFrom}) · sound: ${li.audioName || 'none'}`,
        how === 'window' ? 'The open VideoHub window switched to this film.' : how === 'opened' ? 'A VideoHub window opened.' : '',
        'Now STOP, do not render. Tell the user (in their language): watch it in VideoHub, leave notes on the frames, then press "Send to agent" and paste the message here. Get the notes with hub_notes, fix the code (the preview reloads itself), mark each with hub_note_update. Render with hub_render only when the user asks for a render.',
        li.durFrom === 'default' ? 'The film length is unknown (60 s assumed): save it with hub_project({set:{render:{env:{DUR:"…"}}}}).' : '',
      ].filter(Boolean).join('\n');
    },
  },
  hub_workspace: {
    description: 'Where this PC keeps its video work: the workspace folder and, inside it, the films folder (make every new film there, one folder per film), the outputs folder (finished renders are collected there by VideoHub; never write there yourself) and the other watched folders. Call it before creating a new film.',
    schema: {},
    run: async () => {
      const c = await call('GET', '/api/config');
      const roots = (c.roots || []).filter(r => r.enabled !== false);
      const films = (roots.find(r => r.type === 'container') || {}).path;
      return [
        `Workspace: ${c.workspace}`,
        films ? `New films go in: ${films}\\<film-name>  (one folder per film; copy templates\\new-film from the VideoHub folder, or templates\\new-short for a 9:16 TikTok/Reels/Shorts video)` : 'No films folder is set: ask the user to add one in VideoHub > Settings > Folders.',
        guideLines(c.workspace),
        `Finished renders are collected in: ${c.outputsDir}  (VideoHub links every render there by day; do not write there)`,
        `Sounds: ${c.soundLibDir}  ·  Thumbnails: ${c.thumbstudio?.globalDir}  ·  Archive: ${c.archiveDir}`,
        roots.length > 1 ? 'Other watched folders: ' + roots.filter(r => r.path !== films).map(r => `${r.path} (${r.type})`).join(', ') : '',
        'Keep each film self-contained in its own folder (code, audio, render/); never put one film\'s files into another film\'s folder.',
      ].filter(Boolean).join('\n');
    },
  },
  hub_export_resolve: {
    description: 'Export the film\'s newest rendered video for DaVinci Resolve: an OpenTimelineIO timeline (.otio, File > Import > Timeline) with the scenes and review notes as markers, plus a marker EDL (Timeline > Import > Timeline Markers from EDL), in <project>/export. Only when the user wants to finish the film in Resolve.',
    schema: { project: z.string().optional().describe('project folder, name or id (default: the working folder)') },
    run: async a => {
      const p = await resolve(a.project);
      const r = await call('POST', `/api/project/${p.id}/export-resolve`, {});
      return `Exported for Resolve (${r.markers} markers):\n  timeline: ${r.otio}\n  markers:  ${r.edl}\n  video:    ${r.video}`;
    },
  },
  hub_project: {
    description: 'Find this project in VideoHub (project folder, name or id). Gives its status, versions, open notes and render recipe (DUR, chunk length). `set` saves title / status / render recipe; render.mux is an ffmpeg argument array with {video} and {out} placeholders.',
    schema: {
      project: z.string().optional().describe('Project folder, name or id. Default: the working folder.'),
      set: z.object({ title: z.string().optional(), status: z.enum([...PROJECT_STATUSES, ...PROJECT_STATUS_ALIASES]).optional().describe('in-progress | review | revision | approved | published | archived | done'), render: z.object({ script: z.string().optional(), workers: z.number().optional(), env: z.record(z.string(), z.string()).optional(), mux: z.array(z.string()).optional(), loudness: z.number().optional().describe('target loudness in LUFS for the sound VideoHub adds, e.g. -14 for TikTok/Reels/Shorts') }).optional() }).optional(),
    },
    run: async a => {
      let p = await resolve(a.project);
      if (a.set) { const set = { ...a.set }; if (set.status) set.status = projectStatus(set.status); await call('POST', `/api/project/${p.id}/meta`, set); p = await resolve(p.id); }
      const rc = await call('GET', `/api/project/${p.id}/recipe`).catch(() => null);
      const vs = (p.versionsLog || []).slice(-5);
      const open = (p.notes || []).filter(isOpen);
      return [
        `Project: ${p.title} (id ${p.id})  ·  ${p.path}`,
        `Kind: ${FAM[p.family] || p.family}  ·  status: ${projectStatus(p.status)}${p.statusAuto ? ' (automatic)' : ''}`,
        rc ? `Render: ${rc.script || 'make.mjs'}, ${rc.fps} fps${rc.chunkSec ? `, ${rc.chunkSec} s chunks (${rc.chunks ?? '?'} chunks)` : ''}${rc.env?.DUR ? `, DUR=${rc.env.DUR}${rc.durInferred ? ' (worked out from the chunks)' : ''}` : ''}${rc.mux ? ', own sound recipe (render.mux)' : ', sound: the previous final\'s track, else the film\'s own audio file'}` : '',
        `Latest video: ${p.latest || '—'}  ·  folder ${GB(p.sizes?.total || 0)}`,
        vs.length ? 'Latest versions: ' + vs.map(v => `v${v.v} ${v.file}${v.changedRanges ? ` (changed: ${v.changedRanges.map(([x, y]) => TC(x) + '–' + TC(y)).join(', ')})` : ''}`).join(' | ') : '',
        `Notes: ${open.length} open / ${(p.notes || []).length} total${open.length ? ' → get them with hub_notes' : ''}`,
      ].filter(Boolean).join('\n');
    },
  },

  hub_notes: {
    description: 'The notes the user left on frames in VideoHub\'s review: time, frame, the render chunks it touches, text, and the paths of the annotated pictures. Open the pictures with Read (the crop first, the annotated frame if needed). Default: open + reopened notes; they are marked "claude" (taken).',
    schema: {
      project: z.string().optional(),
      status: z.enum(['all', ...NOTE_STATUSES, ...NOTE_STATUS_ALIASES]).optional().describe('open = open + reopened (default)'),
      take: z.boolean().optional().describe('Mark the returned open notes "claude" (default true)'),
    },
    run: async a => {
      const p = await resolve(a.project);
      const st = a.status ? (a.status === 'all' ? 'all' : noteStatus(a.status)) : 'open';
      const notes = (p.notes || []).filter(n => st === 'all' || (st === 'open' ? isOpen(n) : n.status === st)).sort((x, y) => x.t - y.t);
      if (!notes.length) return `No ${st === 'open' ? 'open ' : ''}notes on "${p.title}".`;
      if (a.take !== false) for (const n of notes) if (isOpen(n)) await call('POST', `/api/project/${p.id}/note/${n.id}`, { status: 'claude', by: 'claude' });
      const lines = [`"${p.title}" (${p.path}) — ${notes.length} note${notes.length === 1 ? '' : 's'}:`];
      // the scene a note is in: the agent opens that scene's code instead of reading the whole film
      const scenes = (await call('GET', `/api/project/${p.id}/scenes`).catch(() => null))?.scenes || [];
      // with its code file when the film says which (VH_SCENES / SHOTS { file })
      const sceneAt = t => { const s = scenes.find(s => t >= s.t0 && t < s.t1); return s && (s.file ? `${s.name}  (code: ${s.file})` : s.name); };
      for (const n of notes) {
        const fr = n.frames || (n.t2 != null && n.fps ? [Math.floor(n.t * n.fps + 1e-6), Math.floor(n.t2 * n.fps + 1e-6)] : null);
        lines.push(`#${n.id} [${n.status === 'reopened' ? 'STILL THERE (the previous fix did not work)' : n.status}] ${TC(n.t)}${n.t2 != null ? '–' + TC(n.t2) : ''}  ${fr ? `RANGE frames ${fr[0]}–${fr[1]}${n.frame != null && n.frame !== fr[0] ? ` (drawing on frame ${n.frame})` : ''}` : `frame ${n.frame ?? '?'}`}${n.chunks ? `  chunks ${n.chunks.join(',')}` : ''}  ${n.kind}${n.layer ? '  layer: ' + n.layer : ''}  ${n.file === '~live' ? 'LIVE PREVIEW (no render — fix the code, do not render)' : 'file: ' + (n.file || '?')}`);
        const sc = sceneAt(n.at ?? n.t); if (sc) lines.push(`   scene: ${sc}`);
        if (n.text) lines.push(`   "${n.text}"`);
        if (n.say) lines.push(`   narration at that moment: «${n.say}»`);
        if (n.images?.crop) lines.push(`   close-up: ${n.images.crop}`);
        if (n.images?.annotated) lines.push(`   full frame + drawing: ${n.images.annotated}`);
        if (n.images?.start) lines.push(`   first frame of the range: ${n.images.start}`);
        if (n.images?.end) lines.push(`   last frame of the range: ${n.images.end}`);
        if (n.reply) lines.push(`   your previous reply: ${n.reply}`);
      }
      const liveN = notes.filter(n => n.file === '~live').length;
      if (liveN) lines.push('', `LIVE PREVIEW notes (${liveN}): fix the code, do NOT render — the user's open preview reloads itself when the code changes and shows the fix at once. Then for each note hub_note_update(status:"fixed", reply:"what you did, 1 sentence"). The user asks for the render at the end.`);
      if (liveN < notes.length) lines.push('', 'Notes on a rendered video: after fixing, mark each with hub_note_update(status:"fixed", reply:"what you did, 1 sentence"). Render only when the user asks; then hub_render({mode:"partial", notes:[...]}) re-renders just those chunks. Do not re-review the whole film yourself — the user checks the changed ranges in VideoHub.');
      return lines.join('\n');
    },
  },

  hub_note_update: {
    description: 'Save a note\'s status and a short reply (the user sees it in VideoHub). After fixing: status "fixed" + reply. Several notes at once: `many: [{id, reply}]` (one call instead of one per note).',
    schema: { project: z.string().optional(), id: z.number().optional(), status: z.enum(['claude', 'fixed', 'open', ...NOTE_STATUS_ALIASES]).optional(), reply: z.string().optional(), many: z.array(z.object({ id: z.number(), status: z.enum(['claude', 'fixed', 'open', ...NOTE_STATUS_ALIASES]).optional(), reply: z.string().optional() })).optional().describe('several notes; each takes the top-level status when it has none (default "fixed")') },
    run: async a => {
      const p = await resolve(a.project);
      const list = a.many?.length ? a.many.map(x => ({ ...x, status: x.status || a.status || 'fixed' })) : a.id != null ? [a] : [];
      if (!list.length) throw new Error('Give id (one note) or many: [{id, reply}]');
      const out = [];
      for (const x of list) { const n = await call('POST', `/api/project/${p.id}/note/${x.id}`, { status: x.status ? noteStatus(x.status) : undefined, reply: x.reply, by: 'claude' }); out.push(`#${n.id} → ${n.status}${n.reply ? ' · ' + n.reply : ''}`); }
      return out.join('\n');
    },
  },

  hub_render: {
    description: 'Put a render in VideoHub\'s queue (one render at a time on this computer; CPU/RAM protection on when the agent is installed). Only when the user asked for a render. mode "partial": only the chunks the notes/seconds/chunks touch are rendered again, the film is joined, the previous final\'s sound is put back, and a new version (…_vN.mp4) is saved with the changed ranges. "full": the whole film. "preview": PREVIEW=1 (projects that support it). "command": your own command (cmd) + output file; the user has to approve it in VideoHub before it runs. wait=true waits until it ends (at most ~9 min). Options: workers (parallel workers / Chrome copies for 3D), env.FPS (if the script reads FPS, full only), env.CODEC (3D: x264|nvenc|amf); what a project supports: GET /api/project/<id>/render-options.',
    schema: {
      project: z.string().optional(),
      mode: z.enum(['partial', 'full', 'preview', 'command', 'edit']).optional().describe('edit: export the Edit page timeline'),
      notes: z.array(z.number()).optional().describe('Note numbers (partial)'),
      seconds: z.array(z.tuple([z.number(), z.number()])).optional().describe('[[start,end]] in seconds (partial)'),
      chunks: z.array(z.number()).optional().describe('Chunk numbers (partial)'),
      env: z.record(z.string(), z.string()).optional(),
      copyTo: z.string().optional().describe('Also copy the result into this folder when done (full path); the original stays in the project'),
      small: z.boolean().optional().describe('Also make a small MP4 for uploading ("… small.mp4" beside the video in the outputs folder)'),
      workers: z.number().optional(),
      cmd: z.string().optional().describe('mode command: the command line (runs in the project folder)'),
      output: z.string().optional().describe('mode command: the video it makes (relative to the project folder)'),
      note: z.string().optional().describe('Version description'),
      wait: z.boolean().optional(),
    },
    run: async a => {
      const p = await resolve(a.project);
      const j = await call('POST', '/api/jobs', { project: p.id, mode: a.mode || 'partial', notes: a.notes, seconds: a.seconds, chunks: a.chunks, env: a.env, workers: a.workers, cmd: a.cmd, output: a.output, note: a.note, copyTo: a.copyTo, small: a.small, session: BY_AGENT });
      const head = `Job ${j.id} queued (position ${j.position}) · ${j.mode}${j.chunks ? ` · ${j.chunks.length} chunk${j.chunks.length === 1 ? '' : 's'} (${j.chunks.join(',')}) = ${j.changedRanges.map(([x, y]) => TC(x) + '–' + TC(y)).join(', ')}` : ''}` +
        (j.ramNote ? `\n${j.ramNote} → Tell the user this in one sentence; never close the program yourself.` : '');
      if (j.needsApproval) return head + '\nThis is a custom command, so it does NOT run until the user approves it in VideoHub (Renders page: it shows the command with Approve / Cancel). Tell the user that now, in one sentence, then check with hub_job({id:"' + j.id + '", wait:true}).';
      if (!a.wait) return head + '\nWait with hub_job({id:"' + j.id + '", wait:true}).';
      return head + '\n' + await TOOLS.hub_job.run({ id: j.id, wait: true });
    },
  },

  hub_job: {
    description: 'The state of a render job. wait=true waits until it ends (at most ~9 min); call again if it has not ended.',
    schema: { id: z.string(), wait: z.boolean().optional() },
    run: async a => {
      const j = await call('GET', `/api/jobs/${a.id}` + (a.wait ? '?wait=540' : ''), null, 600e3);
      const parts = [`Job ${j.id}: ${j.state}${j.state === 'running' ? ` ${Math.round((j.progress || 0) * 100)}%` : ''}${j.state === 'queued' && j.waiting ? ` (waiting: ${j.waiting})` : ''}`];
      if (j.output) parts.push(`Output: ${j.output} (v${j.version})${j.changedRanges ? ` · changed: ${j.changedRanges.map(([x, y]) => TC(x) + '–' + TC(y)).join(', ')}` : ''}${j.durationSec ? ` · took ${j.durationSec} s` : ''}`);
      if (j.ramNote && j.state !== 'done') parts.push(j.ramNote);
      if (j.error) parts.push('Error: ' + j.error);
      if (j.log) parts.push('Log: ' + j.log);
      if (j.state === 'done') parts.push('The user checks the new version in VideoHub with "Watch only the changes"; do not re-review the whole film.');
      if (j.state === 'done' && j.outputPath) parts.push(`Full path: ${j.outputPath}${j.copiedTo ? ` (copy: ${j.copiedTo})` : ''}${j.linkedTo ? `\nIn the outputs folder: ${j.linkedTo}` : ''}${j.smallPath ? `\nSmall copy for uploading: ${j.smallPath}` : ''}${j.smallError ? `\n${j.smallError}` : ''}\nIt is listed in VideoHub > Renders > "Recent renders" (▶ Watch / 📂 Show in folder); no need to show the video in the chat, the path is enough.`);
      return parts.join('\n');
    },
  },

  hub_register_version: {
    description: 'Register a video made outside VideoHub\'s queue as this project\'s new version (with the seconds that changed).',
    schema: { project: z.string().optional(), file: z.string(), note: z.string().optional(), changedRanges: z.array(z.tuple([z.number(), z.number()])).optional(), notes: z.array(z.number()).optional(), kind: z.enum(['final', 'preview']).optional() },
    run: async a => { const p = await resolve(a.project); const r = await call('POST', `/api/project/${p.id}/version`, { ...a, session: BY_AGENT }); return `Registered: v${r.v} ${r.file}`; },
  },

  hub_cleanup: {
    description: 'List the files of this project that can safely be removed (a list only; the user decides on VideoHub\'s Disk page).',
    schema: { project: z.string().optional() },
    run: async a => {
      const p = await resolve(a.project); const d = await call('GET', `/api/project/${p.id}`);
      if (!d.cleanup.length) return 'Nothing to clean up.';
      return [`"${p.title}" — ${GB(d.cleanup.reduce((s, c) => s + c.size, 0))} can be cleaned up:`, ...d.cleanup.map(c => `- ${GB(c.size)} ${c.path} — ${c.reason}`), 'Tell the user to approve it on VideoHub\'s Disk page (Recycle Bin / archive). Never delete these yourself.'].join('\n');
    },
  },
  hub_snap: {
    description: 'Check a code film cheaply: draws stills at the given seconds with the film\'s own render.js (no render, no video) and tiles them into ONE contact sheet image (read that instead of every still). Also returns the film\'s own checks (window.VH_QA) per still. Default: 6 moments spread over the film; `every: 2` takes one still every 2 s. Up to 24 stills (smaller tiles past 12). For a detail: `at` (seconds) + `zoom: [x, y, w, h]` (fractions of the frame) gives ONE enlarged crop instead of more stills.',
    schema: { project: z.string().optional(), times: z.array(z.number()).optional(), every: z.number().positive().optional(), at: z.number().optional(), zoom: z.array(z.number().min(0).max(1)).length(4).optional() },
    run: async a => {
      const p = await resolve(a.project), dir = p.path;
      if (!fs.existsSync(path.join(dir, 'render.js'))) return `"${p.title}" has no render.js: hub_snap works on code films.`;
      // the saved length (render recipe); the scan's own project info has no env, which spread `every` over 10 s
      const rc = await call('GET', `/api/project/${p.id}/recipe`).catch(() => null);
      const dur = +(rc?.env?.DUR || p.render?.env?.DUR || p.live?.dur || 10);
      const MAX = 24, spread = a.every ? Array.from({ length: Math.min(MAX, Math.floor(dur / a.every)) }, (_, i) => +((i + 0.5) * a.every).toFixed(2)) : null;
      const times = a.zoom ? [a.at ?? a.times?.[0] ?? 0] : (a.times?.length ? a.times : spread?.length ? spread : [0.08, 0.25, 0.42, 0.58, 0.75, 0.92].map(f => +(f * dur).toFixed(2))).slice(0, MAX);
      const env = { ...process.env, NODE_PATH: [path.join(HUB_DIR, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter) };
      try { fs.rmSync(path.join(dir, 'snaps', 'qa.json'), { force: true }); } catch { }
      const r = await run(process.execPath, ['render.js', 'snap', ...times.map(String)], { cwd: dir, env, timeout: 240e3 });
      const shots = times.map(t => path.join(dir, 'snaps', `${t}.jpg`)).filter(f => fs.existsSync(f));
      if (!shots.length) return 'No stills were made:\n' + (r.stderr || r.stdout).slice(-1500);
      if (a.zoom) {   // one enlarged crop of one still: a detail check without reading the whole frame
        const [x, y, w, hh] = a.zoom, out = path.join(dir, 'snaps', 'zoom.jpg');
        const z = await run(BIN.ffmpeg, ['-v', 'error', '-y', '-i', shots[0], '-vf', `crop=iw*${w}:ih*${hh}:iw*${x}:ih*${y},scale='min(1024,iw*4)':-2:flags=lanczos`, '-frames:v', '1', '-q:v', '3', out]);
        return z.code === 0 ? `Zoomed still: ${out}  (${times[0]} s, region ${a.zoom.join(', ')})` : `Could not crop (${z.stderr.trim().slice(0, 300)}); the still is ${shots[0]}`;
      }
      // one sheet (the order is the list below): up to 12 stills 3 across at 640 px, more 6 across at 320 px
      const many = shots.length > 12, cols = Math.min(many ? 6 : 3, shots.length), rows = Math.ceil(shots.length / cols), sheet = path.join(dir, 'snaps', 'sheet.jpg');
      const fc = shots.map((_, i) => `[${i}:v]scale=${many ? 320 : 640}:-2,setsar=1[s${i}]`).join(';') + ';' + shots.map((_, i) => `[s${i}]`).join('')
        + `concat=n=${shots.length}:v=1:a=0,tile=${cols}x${rows}:padding=4:color=black`;
      const f = await run(BIN.ffmpeg, ['-v', 'error', '-y', ...shots.flatMap(s => ['-i', s]), '-filter_complex', fc, '-frames:v', '1', '-q:v', '4', sheet]);
      let qa = {}; try { qa = JSON.parse(fs.readFileSync(path.join(dir, 'snaps', 'qa.json'), 'utf8')); } catch { }
      const order = shots.map((s, i) => `${i + 1}. ${path.basename(s, '.jpg')} s${(qa[path.basename(s, '.jpg')] || []).length ? '  ⚠ ' + qa[path.basename(s, '.jpg')].join('; ') : ''}`);
      return [f.code === 0 ? `Contact sheet: ${sheet}  (left to right, top to bottom)` : `Could not tile the sheet (${f.stderr.trim().slice(0, 300)}); stills are in ${path.join(dir, 'snaps')}`, ...order,
        Object.keys(qa).length ? '' : '(the film has no window.VH_QA checks)'].filter(Boolean).join('\n');
    },
  },
  hub_sounds: {
    description: 'The user\'s shared sound-effects library (their sound folder, used by every project) plus the ready-made effects: names and file paths, optionally filtered by a search word. Pick effects for a film from here; copy the file into the film (e.g. its audio/ folder) rather than referencing the library path.',
    schema: { q: z.string().optional() },
    run: async a => {
      const lib = await call('GET', '/api/sound-library'), q = (a.q || '').toLowerCase();
      const pick = xs => (xs || []).filter(x => !q || `${x.name} ${x.group}`.toLowerCase().includes(q));
      const user = pick(lib.user), sfx = pick(lib.sfx);
      if (!user.length && !sfx.length) return q ? `No sounds match "${a.q}".` : `No sounds yet. The user adds them in VideoHub (Sounds tab > Add to folder) or into ${lib.libDir}.`;
      return [`Sound folder: ${lib.libDir}`,
        ...user.slice(0, 200).map(x => `- ${x.group ? x.group + ' / ' : ''}${x.name}  ${x.file}`),
        sfx.length ? `Ready-made effects (${sfx.length}):` : '', ...sfx.slice(0, 100).map(x => `- ${x.name}  ${x.file}`)].filter(Boolean).join('\n');
    },
  },

  hub_thumbs: {
    description: 'List the thumbnails of a project or of the shared area: id, title, status, number of variants and folder.',
    schema: {
      project: z.string().optional().describe('Project folder, name or id. Empty: every thumbnail (projects + shared).'),
    },
    run: async a => {
      let pId = null;
      if (a.project && a.project !== '_') {
        const p = await resolve(a.project);
        pId = p.id;
      } else if (a.project === '_') {
        pId = '_';
      }
      const list = await call('GET', '/api/thumbstudio/list' + (pId ? '?project=' + encodeURIComponent(pId) : ''));
      if (!list || !list.length) return 'No thumbnails found.';
      const lines = [`${list.length} thumbnail${list.length === 1 ? '' : 's'}:`, ''];
      for (const t of list) {
        lines.push(`- [${t.id}] "${t.title}" (${t.format}) · Status: ${t.status} · Variants: ${t.variantCount || 0} · Project: ${t.projectName || 'Shared'}\n  Folder: ${t.dir}`);
      }
      return lines.join('\n');
    },
  },

  hub_thumb_brief: {
    description: 'The thumbnail brief for the agent in one text: goal, camera, light, style, the layers in words, an English prompt draft, references (role and full paths), the paths of layout.png / sketch.png / depth.png and open variant notes. Includes what to do.',
    schema: {
      project: z.string().optional().describe('Project folder, name or id. For a shared thumbnail "_" or leave empty.'),
      id: z.string().describe('Thumbnail id (e.g. 20261104-k3f9)'),
    },
    run: async a => {
      const { pid: pId } = await thumbLoc(a);
      const brief = await call('GET', `/api/thumbstudio/${pId}/${a.id}`);
      const folder = (await thumbLoc(a)).dir;

      const layoutPath = path.join(folder, 'layout.png');
      const sketchPath = path.join(folder, 'sketch.png');
      const depthPath = path.join(folder, 'depth.png');
      const hasLayout = fs.existsSync(layoutPath);
      const hasSketch = fs.existsSync(sketchPath);

      // open notes on the variants
      const openNotes = [];
      for (const v of brief.variants || []) {
        for (const n of v.notes || []) {
          if (noteStatus(n.status) === 'open') openNotes.push({ vid: v.id, ...n });
        }
      }

      const { generatePrompt } = await import('./thumbstudio/prompt.js');
      const gp = generatePrompt(brief), prompt = gp.prompt, summary = gp.summary || gp.summaryTr;
      const mark = f => fs.existsSync(f) ? '✓ (exists)' : '✗ (not exported yet)';

      const parts = [
        `=== VIDEOHUB THUMBNAIL BRIEF: "${brief.title || 'Untitled'}" (${brief.format || '16:9'}) ===`,
        `Id: ${brief.id}`,
        `Folder: ${folder}`,
        '',
        summary,
        '',
        '--- Pictures ---',
        `- layout.png: ${layoutPath} ${mark(layoutPath)}`,
        `- sketch.png: ${sketchPath} ${mark(sketchPath)}`,
        `- depth.png: ${depthPath} ${mark(depthPath)}`,
      ];

      if (openNotes.length > 0) {
        parts.push('\n--- Open variant notes (fix requests) ---');
        for (const n of openNotes) {
          const loc = n.x !== undefined ? (n.y < 0.38 ? 'top' : n.y > 0.62 ? 'bottom' : 'middle') + ' ' + (n.x < 0.38 ? 'left' : n.x > 0.62 ? 'right' : 'centre') : '';
          parts.push(`- Variant ${n.vid} [note #${n.id}]: "${n.text}" (${loc})`);
        }
      }

      const refs = (brief.refs || []).filter(r => r.file);
      if (refs.length) {
        parts.push('\n--- Reference files (full paths) ---');
        for (const r of refs) parts.push(`- [${r.role}] ${path.join(folder, r.file)}${r.note ? ' — ' + r.note : ''}`);
      }
      if ((brief.variants || []).length) {
        parts.push('\n--- Variants ---');
        for (const v of brief.variants) parts.push(`- ${v.id}${v.id === brief.chosen ? ' (CHOSEN)' : ''}: ${path.join(folder, v.file)} · ${v.by}${v.parent ? ' · fix of ' + v.parent : ''}`);
      }
      parts.push('\n--- English image prompt draft ---');
      parts.push(prompt);

      parts.push('\n--- What to do ---');
      if (!hasLayout) {
        parts.push('NOTE: layout.png has not been exported yet. Ask the user to press "💬 Send to agent" (or Ctrl+S) in VideoHub\'s editor; do not generate anything until then.');
      } else {
        parts.push('1. Open `sketch.png` and `layout.png` with Read and study the composition.' + (hasSketch ? '' : ' (sketch.png is missing: use layout.png.)'));
        if (openNotes.length > 0) {
          parts.push(`2. There are open variant notes: take variant ${openNotes[0].vid} as the reference together with layout.png and change only what the notes ask for.`);
        } else {
          parts.push('2. Generate the image with whatever image tool you have; the first reference image must be ' + layoutPath + '.');
        }
        parts.push('3. Register the result with `hub_thumb_variant({id:"' + a.id + '", file:"<path of the generated file>"' + (openNotes.length ? ', parent:"' + openNotes[0].vid + '", fixes:[' + openNotes.filter(n => n.vid === openNotes[0].vid).map(n => n.id).join(',') + ']' : '') + '})`.');
        parts.push('4. Do NOT draw the title text into the image (text policy: overlay; the user adds the text in VideoHub).');
      }

      return parts.join('\n');
    },
  },

  hub_thumb_variant: {
    description: 'Register an image made by the agent or another tool as a VideoHub thumbnail variant. The file is copied into variants/ and shows up in the open editor at once.',
    schema: {
      project: z.string().optional().describe('Project folder or id. Shared: "_" or leave empty.'),
      id: z.string().describe('Thumbnail id'),
      file: z.string().describe('Full path of the generated image'),
      prompt: z.string().optional().describe('The English prompt used'),
      parent: z.string().optional().describe('The variant id this fixes (e.g. v1_2)'),
      fixes: z.array(z.number()).optional().describe('Ids of the variant notes this answers (e.g. [1, 2])'),
    },
    run: async a => {
      const { pid: pId } = await thumbLoc(a);
      const res = await call('POST', `/api/thumbstudio/${pId}/${a.id}/variant`, {
        file: a.file,
        prompt: a.prompt,
        parent: a.parent,
        fixes: a.fixes,
        by: 'claude',
      });
      return `Variant saved: ${res.variant.id} (${res.variant.file})\nIf the editor is open it shows up at once. Tell the user to look at it in VideoHub → Thumbnail.`;
    },
  },
};

// What the agent is doing, for the review page's cursor and feed: one short fire-and-forget note per tool call to a hub
// that is already running. It never starts the hub, never waits for it and adds nothing to the agent's tokens.
for (const [name, t] of Object.entries(TOOLS)) {
  const run = t.run;
  t.run = async a => {
    const notes = /note/.test(name) ? (a?.many ? a.many.map(x => x.id) : a?.id != null ? [a.id] : undefined) : Array.isArray(a?.notes) ? a.notes : undefined;
    fetch(BASE + '/api/agent/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: name, project: a?.project || process.cwd(), notes, mode: a?.mode }), signal: AbortSignal.timeout(800) }).catch(() => { });
    return run(a);
  };
}
