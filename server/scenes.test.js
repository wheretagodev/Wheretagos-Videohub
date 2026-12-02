import test from 'node:test';
import assert from 'node:assert/strict';
import { clean } from './scenes.js';

test('a scene keeps its code file only as a safe path inside the film', () => {
  const out = clean([
    { name: 'trap', t0: 0, t1: 1, file: 'scenes/trap.js' }, { name: 'up', t0: 1, t1: 2, file: '../x.js' },
    { name: 'abs', t0: 2, t1: 3, file: 'C:/x.js' }, { name: 'root', t0: 3, t1: 4, file: '/etc/x' }, { name: 'none', t0: 4, t1: 5 },
  ]);
  assert.deepEqual(out.map(s => s.file ?? null), ['scenes/trap.js', null, null, null, null]);
});
