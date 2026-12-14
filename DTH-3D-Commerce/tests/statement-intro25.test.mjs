import test from 'node:test';
import assert from 'node:assert/strict';
import { STATEMENT_TEXT25, STATEMENT_WORDS25, STATEMENT_INTRO25 as config, sampleStatementIntro25 as sample } from '../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

test('statement uses the exact sentence and begins with a short empty black opening', () => {
  assert.equal(STATEMENT_TEXT25, 'This project is a chance to learn, experiment and push my limits.');
  assert.equal(STATEMENT_WORDS25.join(' '), STATEMENT_TEXT25);
  assert.equal(STATEMENT_WORDS25.length, 12);
  for (const p of [0, .02, config.openingEnd]) {
    const state = sample(p);
    assert.equal(state.statement.opacity, 0); assert.equal(state.statement.reveal, 0); assert.equal(state.studio, 0);
  }
  assert.ok(config.scrollScreens * config.openingEnd < .25);
  assert.ok(config.scrollScreens <= 3.5);
});

test('words follow reading order while the statement rises, then become fully readable at center', () => {
  const a = sample(.23), b = sample(.32), center = sample(.48);
  assert.ok(a.statement.y > b.statement.y && b.statement.y > center.statement.y);
  assert.equal(center.statement.y, 0);
  assert.ok(a.statement.words[0].opacity > a.statement.words.at(-1).opacity);
  for (const p of [.2, .28, .36, .44]) {
    const { words } = sample(p).statement;
    for (let i = 1; i < words.length; i++) assert.ok(words[i - 1].reveal >= words[i].reveal);
  }
  for (const word of center.statement.words) { assert.ok(word.opacity > .999999); assert.ok(word.blur < .000001); assert.ok(word.y < .000001); }
});

test('the complete sentence has its own reading budget before exiting above the scene', () => {
  assert.ok((config.read[1] - config.read[0]) * config.scrollScreens > .5);
  for (const p of [.49, .55, .64]) {
    const state = sample(p);
    assert.equal(state.phase, 'statement-read'); assert.equal(state.statement.opacity, 1);
    assert.equal(state.statement.y, 0); assert.equal(state.statement.fullyRevealed, true); assert.equal(state.studio, 0);
  }
  assert.ok(sample(.73).statement.y < 0);
  assert.ok(sample(.73).statement.opacity < 1);
  assert.equal(sample(config.exit[1]).statement.opacity, 0);
});

test('Studio starts only after all text is gone, independent of products and load readiness', () => {
  assert.ok(config.studio[0] > config.exit[1]);
  for (let i = 0; i <= 1000; i++) {
    const state = sample(i / 1000);
    if (state.studio > 0) assert.equal(state.statement.opacity, 0);
    assert.ok(state.studio >= 0 && state.studio <= 1);
  }
  assert.equal(sample(1).studio, 1); assert.equal(sample(1).phase, 'complete');
  assert.equal(sample(1).statement.opacity, 0);
});

test('arbitrary reverse seeks and stopped progress are deterministic, with continuous joins', () => {
  const before = sample(.3);
  for (const p of [1, .9, .66, .4, 0, .9]) sample(p);
  assert.deepEqual(sample(.3), before);
  for (const boundary of [.07, .16, .42, .48, .66, .82, .84, .86, 1]) {
    const a = sample(boundary - 1e-7), b = sample(boundary + 1e-7);
    for (const key of ['opacity', 'y', 'reveal']) assert.ok(Math.abs(a.statement[key] - b.statement[key]) < .0001);
    assert.ok(Math.abs(a.studio - b.studio) < .0001);
  }
});

test('system reduced motion removes displacement and blur without skipping the reading flow', () => {
  for (const p of [0, .2, .3, .5, .7, 1]) {
    const state = sample(p, { reduced: true });
    assert.equal(state.statement.y, 0);
    for (const word of state.statement.words) { assert.equal(word.y, 0); assert.equal(word.blur, 0); }
  }
  assert.equal(sample(.55, { reduced: true }).statement.opacity, 1);
  assert.equal(sample(.55, { reduced: true }).studio, 0);
});

test('invalid progress cannot introduce non-finite transforms', () => {
  for (const p of [NaN, Infinity, -Infinity, '0.5', null]) assert.throws(() => sample(p), TypeError);
  assert.deepEqual(sample(-2), sample(0)); assert.deepEqual(sample(2), sample(1));
});
