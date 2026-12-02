// Voice tools for a short: the steps every voiced film needs, so they are not rewritten per film. Needs ffmpeg.
//   node voice-tools.js split <take> <outDir> [minSilence=0.35]   one take holding several lines -> line_01.mp3, line_02.mp3 ...
//   node voice-tools.js cut <take> <start> <end> <out>            one line from a take (short fades, no clicks)
//   node voice-tools.js pitch <in> <out> [semitones=-4] [tempo=1] deeper/higher voice, same speed (tempo 1.2 = 20 % faster)
//   node voice-tools.js check <file...>                           peak level and length; exits 1 when a file is silent
//   node voice-tools.js words <file> "<text>" [offset=0]          word timings from the pauses (no paid transcription),
//                                                                  printed as [[start, end, "word"], ...] for make-words.js
//   node voice-tools.js lines <voice.wav|mix.wav> [voice/words.js] every captioned line has sound; exits 1 when one is silent
// Re-cut a line from its raw take instead of paying for a new one; run `check` after every rebuild of the line files.
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const FF = process.env.FFMPEG || 'ffmpeg', FP = process.env.FFPROBE || 'ffprobe';
const ff = (args) => spawnSync(FF, ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 << 20 });
const dur = f => +spawnSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8', windowsHide: true }).stdout.trim() || 0;
const fail = m => { console.error(m); process.exit(2); };
const out = (args, file) => { const r = ff(['-y', '-loglevel', 'error', ...args, file]); if (r.status !== 0) fail(r.stderr.trim()); return file; };

// voiced stretches [[start, end], ...] between silences (quieter than -40 dB for at least minSilence seconds)
function voiced(file, minSilence = 0.35, floor = -40) {
  const r = ff(['-i', file, '-af', `silencedetect=noise=${floor}dB:d=${minSilence}`, '-f', 'null', '-']);
  const total = dur(file), segs = []; let at = 0;
  for (const line of r.stderr.split('\n')) {
    const s = line.match(/silence_start: ([\d.]+)/), e = line.match(/silence_end: ([\d.]+)/);
    if (s && +s[1] > at + 0.05) segs.push([at, +s[1]]);
    if (e) at = +e[1];
  }
  if (total > at + 0.05) segs.push([at, total]);
  return segs;
}
const peak = f => { const m = ff(['-i', f, '-af', 'volumedetect', '-f', 'null', '-']).stderr.match(/max_volume: (-?[\d.]+|-inf) dB/); return m ? (m[1] === '-inf' ? -Infinity : +m[1]) : -Infinity; };

const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'split') {
  const [take, dir, min = 0.35] = a; if (!take || !dir) fail('split <take> <outDir> [minSilence]');
  fs.mkdirSync(dir, { recursive: true });
  voiced(take, +min).forEach(([s, e], i) => {
    const f = out(['-ss', Math.max(0, s - 0.05).toFixed(3), '-to', (e + 0.08).toFixed(3), '-i', take, '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse'], path.join(dir, `line_${String(i + 1).padStart(2, '0')}.mp3`));
    console.log(`${path.basename(f)}  ${s.toFixed(2)}-${e.toFixed(2)} s`);
  });
} else if (cmd === 'cut') {
  const [take, s, e, f] = a; if (!f) fail('cut <take> <start> <end> <out>');
  out(['-ss', s, '-to', e, '-i', take, '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse'], f); console.log(f);
} else if (cmd === 'pitch') {
  const [i, f, semi = -4, tempo = 1] = a; if (!f) fail('pitch <in> <out> [semitones] [tempo]');
  const ratio = Math.pow(2, +semi / 12), hasRb = /rubberband/.test(ff(['-filters']).stdout);
  // rubberband keeps the voice natural; without it: resample (changes pitch and speed) then atempo back
  const af = hasRb ? `rubberband=pitch=${ratio}:tempo=${+tempo}:formant=preserved` : `asetrate=44100*${ratio},aresample=44100,atempo=${(+tempo / ratio).toFixed(5)}`;
  out(['-i', i, '-af', af], f); console.log(`${f}  ${(+semi > 0 ? '+' : '') + semi} semitones, tempo ${tempo}${hasRb ? '' : ' (no rubberband: simpler pitch shift)'}`);
} else if (cmd === 'check') {
  if (!a.length) fail('check <file...>'); let bad = 0;
  for (const f of a) { const p = peak(f), d = dur(f), silent = !(p > -50) || d < 0.1; if (silent) bad++; console.log(`${silent ? 'SILENT' : 'ok    '}  ${p === -Infinity ? '-inf' : p.toFixed(1)} dB  ${d.toFixed(2)} s  ${f}`); }
  if (bad) { console.error(`${bad} silent file(s): re-cut them from the raw take`); process.exit(1); }
} else if (cmd === 'words') {
  const [f, text, offset = 0] = a; if (!text) fail('words <file> "<text>" [offset]');
  const words = text.split(/\s+/).filter(Boolean), segs = voiced(f, 0.12, -38);
  if (!segs.length) fail('no speech found in ' + f);
  // spread the words over the voiced time in proportion to their length (pauses stay pauses)
  const weight = w => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1, total = words.reduce((s, w) => s + weight(w), 0);
  const speech = segs.reduce((s, [x, y]) => s + y - x, 0), res = []; let k = 0, used = 0;
  const at = p => { let left = p * speech; for (const [x, y] of segs) { if (left <= y - x) return x + left; left -= y - x; } return segs.at(-1)[1]; };
  for (const w of words) { const s = at(used / total); used += weight(w); const e = at(used / total); res.push([+(s + +offset).toFixed(3), +(e + +offset).toFixed(3), w]); k++; }
  console.log(JSON.stringify(res));
} else if (cmd === 'lines') {
  // every captioned line has sound where the captions say: catches a line file cut silent or placed at the wrong time
  const [track, wordsFile = 'voice/words.js'] = a; if (!track) fail('lines <voice.wav|mix.wav> [voice/words.js]');
  const box = { window: {} }; require('vm').runInNewContext(fs.readFileSync(wordsFile, 'utf8'), box, { timeout: 2000 });
  const W = box.window.WORDS || []; if (!W.length) fail('no window.WORDS in ' + wordsFile);
  const lines = []; for (const [s, e, w] of W) { const l = lines.at(-1); if (l && s - l.e < 0.5) { l.e = e; l.text += ' ' + w; } else lines.push({ s, e, text: w }); }
  let bad = 0;
  for (const l of lines) {
    const m = ff(['-ss', String(l.s), '-to', String(Math.max(l.e, l.s + 0.1)), '-i', track, '-af', 'volumedetect', '-f', 'null', '-']).stderr.match(/mean_volume: (-?[\d.]+|-inf) dB/);
    const mean = m && m[1] !== '-inf' ? +m[1] : -Infinity, silent = !(mean > -45); if (silent) bad++;
    console.log(`${silent ? 'SILENT' : 'ok    '}  ${l.s.toFixed(2)}-${l.e.toFixed(2)} s  ${mean === -Infinity ? '-inf' : mean.toFixed(1)} dB  ${l.text.slice(0, 50)}`);
  }
  if (bad) { console.error(`${bad} line(s) without sound (on a full mix, music can hide a missing line: check voice.wav)`); process.exit(1); }
} else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 9).join('\n'));
}
