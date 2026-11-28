import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, lengthOf, buildArgs } from './edit.js';

test('edit: clean drops empty clips, clamps numbers, keeps even sizes', () => {
  const e = clean({ w: 1081, h: 1920, video: [{ src: 'a.mp4', in: 2, out: 1 }, { src: 'b.mov', in: 0, out: 3, at: -4, volume: 9 }], titles: [{ text: ' ' }, { text: 'Hi', color: 'red' }] });
  assert.equal(e.w, 1082);
  assert.equal(e.video.length, 1);
  assert.deepEqual([e.video[0].at, e.video[0].volume], [0, 4]);
  assert.deepEqual(e.titles.map(t => [t.text, t.color]), [['Hi', '#ffffff']]);
});

test('edit: length is the end of the last clip or title', () => {
  assert.equal(lengthOf(clean({ video: [{ src: 'a', in: 1, out: 4, at: 2 }], audio: [{ src: 'm', in: 0, out: 3, at: 1 }], titles: [{ text: 'x', at: 6, dur: 0.5 }] })), 6.5);
});

test('edit: ffmpeg graph layers clips, mixes sound and escapes titles', () => {
  const e = clean({ w: 1080, h: 1920, fps: 30, video: [{ src: 'C:/v/a.mov', in: 1, out: 4, at: 0 }, { src: 'C:/v/p.png', in: 0, out: 2, at: 3 }], audio: [{ src: 'C:/v/m.wav', in: 0, out: 5, at: 0.5, volume: 0.3 }], titles: [{ text: '100%', at: 0, dur: 1 }] });
  const { args, dur } = buildArgs(e, { info: s => ({ kind: s.endsWith('.png') ? 'image' : 'video', audio: s.endsWith('.mov') }), fontFile: 'C:/Windows/Fonts/arialbd.ttf', out: 'o.mp4', titleFile: () => 'C:/w/t0.txt' });
  assert.equal(dur, 5.5);
  assert.deepEqual(args.filter(a => a === '-i').length, 3);
  assert.ok(args.includes('-loop'), 'a picture is looped');
  const g = args[args.indexOf('-filter_complex') + 1];
  assert.match(g, /overlay=eof_action=pass:enable='between\(t,3\.000,5\.000\)'/);
  assert.match(g, /amix=inputs=2:normalize=0/);   // the MOV's own sound + the music
  assert.match(g, /adelay=500\|500/);
  assert.match(g, /fontfile='C\\:\/Windows\/Fonts\/arialbd\.ttf':textfile='C\\:\/w\/t0\.txt':expansion=none/);
  assert.throws(() => buildArgs(clean({}), { info: () => ({}), out: 'o' }), /empty/);
});
