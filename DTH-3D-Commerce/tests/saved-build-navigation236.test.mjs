import test from 'node:test';
import assert from 'node:assert/strict';
import { savedBuildReviewTarget236, withSavedBuildIdentity236 } from '../frontend/src/shop/discovery174/savedBuildNavigation236.mjs';

const first = 'eebd3891-ff6a-450c-8bb4-67ac7bdd2f49';
const second = 'eebd3891-ff6a-450c-8bb4-67ac7bdd2f48';
const query = id => new URLSearchParams(`mode=build&category=suspension&savedBuild=${id}`);

test('successful save/adoption keeps exact cloud identity and filters available after reload', () => {
  const before = new URLSearchParams('mode=build&category=suspension&spotlight=shock');
  const saved = withSavedBuildIdentity236(before, first);
  assert.equal(saved.get('savedBuild'), first);
  assert.equal(saved.get('category'), 'suspension');
  assert.equal(saved.get('spotlight'), 'shock');
  assert.equal(before.has('savedBuild'), false);
  // After a reload there is no active in-memory record: re-fetch and review it.
  assert.equal(savedBuildReviewTarget236(saved, 'build', null), first);
});

test('the retained identity does not reopen a load panel over the current edited draft', () => {
  assert.equal(savedBuildReviewTarget236(query(first), 'build', first), null);
  assert.equal(savedBuildReviewTarget236(query(first), 'build', first, first), first);
  assert.equal(savedBuildReviewTarget236(query(second), 'build', first), second);
});

test('dismissing another review restores current identity, or clears it for an unsaved build', () => {
  assert.equal(withSavedBuildIdentity236(query(second), first).get('savedBuild'), first);
  assert.equal(withSavedBuildIdentity236(query(second), null).has('savedBuild'), false);
});

test('duplicates and malformed identities remain explicit invalid-load states, never guessed', () => {
  const duplicates = query(first); duplicates.append('savedBuild', first);
  assert.equal(savedBuildReviewTarget236(duplicates, 'build', first), '');
  assert.equal(savedBuildReviewTarget236(query('invalid'), 'build', null), 'invalid');
  assert.equal(savedBuildReviewTarget236(query(first), 'shop', null), null);
  assert.equal(withSavedBuildIdentity236(query(first), 'invalid').has('savedBuild'), false);
  assert.equal(withSavedBuildIdentity236(duplicates, second).getAll('savedBuild').length, 1);
});
