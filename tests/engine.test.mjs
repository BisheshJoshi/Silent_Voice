import test from 'node:test';
import assert from 'node:assert/strict';
import { Segmenter, train, recognise, selfTest } from '../site/engine/index.js';
import { perform, PHRASES, UNSEEN, seededRandom } from './synthetic.mjs';

const r = seededRandom(3), facing = [0, 0, 1];
const events = (frames, turn = () => facing) => { const s = new Segmenter(); return frames.map((f, i) => s.push(f.t, f.v, turn(i))).filter(Boolean); };
const cut = text => events(perform(text, r)).find(e => e.type === 'phrase').frames;
const taught = ['water', 'help', 'family', 'toilet'].map(id => ({ id, takes: Array.from({ length: 5 }, () => cut(PHRASES[id])) }));
const model = train(taught);

test('finds exactly one phrase in rest, phrase, rest', () => assert.deepEqual(events(perform(PHRASES.water, r)).map(e => e.type), ['start', 'phrase']));
test('stays quiet on a still mouth', () => assert.equal(events(perform('rest rest rest rest', r)).length, 0));
test('throws away a phrase when the head turns', () => assert.ok(events(perform(PHRASES.water, r), i => [Math.sin(i * .03), 0, Math.cos(i * .03)]).every(e => e.type !== 'phrase')));
test('never speaks the wrong taught phrase', () => {
  let right = 0;
  for (const { id } of taught) for (let i = 0; i < 10; i++) { const o = recognise(model, cut(PHRASES[id])); if (o.decision === 'sure') { assert.equal(o.ranked[0].id, id); right++; } }
  assert.ok(right >= 28, `${right} of 40 spoken`);
});
test('mostly stays quiet on phrases it was never taught', () => {
  let spoke = 0, n = 0; for (const p of Object.values(UNSEEN)) for (let i = 0; i < 5; i++) { n++; if (recognise(model, cut(p)).decision === 'sure') spoke++; }
  assert.ok(spoke / n <= .15, `${spoke} of ${n}`);
});
test('self-test needs two phrases', () => { assert.equal(selfTest(taught.slice(0, 1)), null); assert.equal(selfTest(taught).total, 20); });
