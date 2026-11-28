// Turns a voice's timing data into voice/words.js (window.WORDS = [[start, end, "word"], ...]) for the captions.
//   node make-words.js <timings.json> [offsetSeconds]
// Understands: ElevenLabs text-to-speech "with timestamps" ({alignment: {characters, character_start_times_seconds,
// character_end_times_seconds}}, also normalized_alignment), speech-to-text ({words: [{text, start, end, type}]}),
// Whisper-style ({segments: [{words: [{word, start, end}]}]}) and plain [{word|text|w, start|s, end|e}] / [[s, e, w]].
// offsetSeconds: when the voice starts later than 0 s in audio/mix.wav.
'use strict';
const fs = require('fs'), path = require('path');

function wordsOf(j) {
  const al = j.alignment || j.normalized_alignment || (j.characters && j);
  if (al && Array.isArray(al.characters)) {
    const out = []; let cur = null;
    al.characters.forEach((ch, i) => {
      const s = +al.character_start_times_seconds[i], e = +al.character_end_times_seconds[i];
      if (/\s/.test(ch)) { if (cur) out.push(cur); cur = null; return; }
      if (!cur) cur = [s, e, ''];
      cur[1] = e; cur[2] += ch;
    });
    if (cur) out.push(cur);
    return out;
  }
  const arr = Array.isArray(j) ? j : j.words || (j.segments || []).flatMap(sg => sg.words || []);
  return arr.filter(x => !x.type || x.type === 'word').map(x => Array.isArray(x) ? [+x[0], +x[1], String(x[2])]
    : [+(x.start ?? x.s), +(x.end ?? x.e), String(x.word ?? x.text ?? x.w ?? '').trim()]);
}

function toWordsJs(j, offset = 0) {
  const ws = wordsOf(j).filter(w => isFinite(w[0]) && isFinite(w[1]) && w[2]).map(([s, e, w]) => [+(s + offset).toFixed(3), +(e + offset).toFixed(3), w]);
  return '// Narration word timings [start s, end s, "word"], written by make-words.js. VideoHub reads this file too.\n'
    + 'window.WORDS = [\n' + ws.map(w => '  ' + JSON.stringify(w) + ',').join('\n') + '\n];\n';
}

if (require.main === module) {
  const [file, off] = process.argv.slice(2);
  if (!file) { console.error('usage: node make-words.js <timings.json> [offsetSeconds]'); process.exit(1); }
  const js = toWordsJs(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')), +(off || 0));
  fs.mkdirSync(path.join(__dirname, 'voice'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'voice', 'words.js'), js);
  console.log(`voice/words.js: ${js.split('\n').length - 4} words`);
}
module.exports = { wordsOf, toWordsJs };
