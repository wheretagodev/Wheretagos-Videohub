// The vertical short template: its render.js is the film template's with only the size/length line changed (so the
// encoder and speed fixes reach it), and make-words.js understands the voice timing formats it promises.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);

test('new-short/render.js equals new-film/render.js except the size line', () => {
  const line = /^const FPS = .*$/m;
  assert.match(read('templates/new-short/render.js'), /VW = 1080, VH = 1920;/);
  assert.equal(read('templates/new-short/render.js').replace(line, ''), read('templates/new-film/render.js').replace(line, ''));
});

test('make-words.js: ElevenLabs alignment, speech-to-text and plain lists', () => {
  const { wordsOf, toWordsJs } = require('../templates/new-short/make-words.js');
  const chars = 'Hi you'.split('');
  assert.deepEqual(wordsOf({ alignment: { characters: chars, character_start_times_seconds: [0, .1, .2, .3, .4, .5], character_end_times_seconds: [.1, .2, .3, .4, .5, .6] } }), [[0, .2, 'Hi'], [.3, .6, 'you']]);
  assert.deepEqual(wordsOf({ words: [{ text: 'a', start: 1, end: 2, type: 'word' }, { text: ' ', start: 2, end: 2.1, type: 'spacing' }] }), [[1, 2, 'a']]);
  assert.deepEqual(wordsOf({ segments: [{ words: [{ word: ' b', start: 3, end: 4 }] }] }), [[3, 4, 'b']]);
  assert.match(toWordsJs([[0, 1, 'x']], 0.5), /\[0\.5,1\.5,"x"\]/);
});
