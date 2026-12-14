import test from 'node:test';
import assert from 'node:assert/strict';
import { studioActionsAvailable25, studioLayoutTop25 } from './studioInteraction25.logic.mjs';
import { sampleStatementIntro25 } from '../../../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

test('controls remain inaccessible throughout black opening, statement and early offscreen entry', () => {
  for (const p of [0, .1, .3, .58, .7, .84, .86, .9, .95]) assert.equal(studioActionsAvailable25(sampleStatementIntro25(p)), false);
});
test('visible near-end actions do not depend on reaching exactly p=1', () => {
  for (const p of [.98, .99, 2879 / 2880, 1]) assert.equal(studioActionsAvailable25(sampleStatementIntro25(p)), true);
});
test('reverse scrolling restores the same finite input gate and rejects malformed samples', () => {
  assert.equal(studioActionsAvailable25(sampleStatementIntro25(.99)), true);
  assert.equal(studioActionsAvailable25(sampleStatementIntro25(.58)), false);
  for (const value of [null, {}, { studio: NaN }, { studio: .95, statement: { opacity: .3 } }]) assert.equal(studioActionsAvailable25(value), false);
});

test('layout origin ignores route entrance translation and scale', () => {
  const body = { offsetTop: 0, offsetParent: null };
  const main = { offsetTop: 0, clientTop: 0, offsetParent: body };
  const track = { offsetTop: 0, offsetParent: main, getBoundingClientRect() { throw Error('Transformed viewport geometry must not be used for scroll origin.'); } };
  assert.equal(studioLayoutTop25(track), 0);
  assert.equal(studioLayoutTop25({ offsetTop: 24, offsetParent: { offsetTop: 60, clientTop: 2, offsetParent: body } }), 86);
});
