import test from 'node:test';
import assert from 'node:assert/strict';
import { terminalViewport25 } from '../frontend/src/experience/spatial25/terminal-scroll25.logic.mjs';

test('the native document end equals the Studio endpoint with no extra pin runway', () => {
  for (const height of [320, 390, 650, 667, 768, 844, 900, 1080]) for (const screens of [3.2, 2.1]) {
    const g = terminalViewport25({ layoutHeight: height, screens });
    assert.equal(g.runwayHeight - height, g.distance);
    assert.ok(Number.isInteger(g.distance) && Number.isInteger(g.runwayHeight));
    assert.equal(g.sceneHeight, height);
    assert.equal((g.runwayHeight - height) / g.distance, 1);
  }
});

test('browser chrome changes visible height without placing controls below the visible scene', () => {
  const g = terminalViewport25({ layoutHeight: 844, visualHeight: 773.4, screens: 3.2 });
  assert.equal(g.sceneHeight, 773);
  assert.equal(g.runwayHeight - 844, g.distance);
  assert.ok(g.runwayHeight - g.sceneHeight >= g.distance, 'At document end the shorter visible scene is still pinned.');
  const zoom = terminalViewport25({ layoutHeight: 844, visualHeight: 422, visualScale: 2, screens: 3.2 });
  assert.equal(zoom.sceneHeight, 844, 'Pinch zoom remains a browser pan rather than shrinking the application layout.');
});

test('missing visualViewport uses the layout height and malformed geometry fails closed', () => {
  assert.equal(terminalViewport25({ layoutHeight: 667, visualHeight: NaN, screens: 3.2 }).sceneHeight, 667);
  for (const args of [{ layoutHeight: 0, screens: 3.2 }, { layoutHeight: Infinity, screens: 3.2 }, { layoutHeight: 844, screens: 0 }]) assert.throws(() => terminalViewport25(args), TypeError);
});
