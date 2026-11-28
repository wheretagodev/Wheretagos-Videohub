import test from 'node:test';
import assert from 'node:assert/strict';
import { markersOf, buildOtio, buildMarkerEdl } from './resolve.js';

test('Resolve export: markers, OTIO timeline and marker EDL', () => {
  const m = markersOf({ fps: 30, scenes: [{ name: 'Hook', t0: 0, t1: 3.5 }], notes: [{ id: 2, t: 1, at: 1.5, text: 'too | fast', status: 'open' }, { id: 3, t: 4, t2: 5, text: 'ok', status: 'fixed', reply: 'slower' }] });
  assert.deepEqual(m.map(x => [x.color, x.t]), [['BLUE', 0], ['RED', 1.5], ['GREEN', 4]]);
  const o = buildOtio({ name: 'F', video: String.raw`C:\f\a b.mp4`, fps: 30, dur: 10, markers: m });
  const clip = o.tracks.children[0].children[0];
  assert.equal(o.global_start_time.value, 108000);
  assert.equal(clip.source_range.duration.value, 300);
  assert.equal(clip.media_references.DEFAULT_MEDIA.target_url, 'file:///C:/f/a b.mp4');
  assert.deepEqual(clip.markers.map(x => [x.marked_range.start_time.value, x.marked_range.duration.value]), [[0, 105], [45, 1], [120, 30]]);
  const edl = buildMarkerEdl({ name: 'F', fps: 30, markers: m });
  assert.match(edl, /002  001      V     C        01:00:01:15 01:00:01:16 /);
  assert.match(edl, / \|C:ResolveColorRed \|M:#2 too fast \|D:1/);
  assert.match(edl, / \|C:ResolveColorBlue \|M:Hook \|D:105/);
});
