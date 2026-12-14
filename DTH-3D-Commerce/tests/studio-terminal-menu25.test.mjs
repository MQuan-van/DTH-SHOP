import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerminalMenuSession25, isTerminalStudio25 } from '../frontend/src/experience/spatial25/terminalMenu25.logic.mjs';

function events() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(name, listener) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(listener); },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); },
    emit(name, event = {}) { for (const listener of [...listeners.get(name) || []]) listener(event); },
    listenerCount() { return [...listeners.values()].reduce((count, set) => count + set.size, 0); },
  };
}
function style(initial = {}) {
  const values = new Map(Object.entries(initial).map(([name, value]) => [name, [value, '']]));
  return {
    getPropertyValue: name => values.get(name)?.[0] || '', getPropertyPriority: name => values.get(name)?.[1] || '',
    setProperty: (name, value, priority = '') => values.set(name, [value, priority]), removeProperty: name => values.delete(name),
  };
}
function fixture({ reduced = false } = {}) {
  const media = Object.assign(events(), { matches: reduced });
  const timers = new Map();
  const win = { matchMedia: () => media, setTimeout: callback => { const id = timers.size + 1; timers.set(id, callback); return id; }, clearTimeout: id => timers.delete(id) };
  const doc = Object.assign(events(), { defaultView: win, hidden: false, documentElement: { style: style({ overflow: 'auto' }) }, body: { style: style() } });
  doc.documentElement.style.setProperty('overflow-y', 'scroll', 'important');
  const item = () => ({ isConnected: true, getClientRects: () => [1], closest: () => null, focus(options) { doc.activeElement = this; this.lastFocusOptions = options; } });
  const closeButton = item(), link = item(), trigger = item();
  const dialog = Object.assign(events(), {
    ownerDocument: doc, open: false, showModal() { this.open = true; }, close() { this.open = false; this.emit('close'); },
    querySelector: () => closeButton, querySelectorAll: () => [closeButton, link], contains: element => [closeButton, link].includes(element),
  });
  doc.querySelector = () => dialog.open ? dialog : null;
  let closed = 0, animated = 0, disposed = 0, finishAnimation;
  const session = createTerminalMenuSession25(dialog, {
    trigger, onClosed: () => closed++,
    createMotion: () => { animated++; return { close: done => { finishAnimation = done; }, dispose: () => disposed++ }; },
  });
  return { session, dialog, doc, trigger, media, timers, closeButton, link, finish: () => finishAnimation?.(), stats: () => ({ closed, animated, disposed }) };
}

test('terminal shell follows default HomePage only and leaves retained variants and commerce routes alone', () => {
  for (const query of ['', '?vehicle=nvx-v3', '?studio=spatial25', '?studio=unknown']) assert.equal(isTerminalStudio25('/', query), true);
  for (const variant of ['classic', 'precision', 'gallery24']) assert.equal(isTerminalStudio25('/', `?studio=${variant}`), false);
  for (const route of ['/shop', '/story', '/account', '/products/example']) assert.equal(isTerminalStudio25(route), false);
});

test('opening enters native modal immediately, locks both scrolling elements, and places focus inside', () => {
  const f = fixture();
  assert.equal(f.dialog.open, true); assert.equal(f.doc.activeElement, f.closeButton);
  assert.equal(f.doc.documentElement.style.getPropertyValue('overflow'), 'hidden');
  assert.equal(f.doc.body.style.getPropertyValue('overflow'), 'hidden');
  assert.deepEqual(f.closeButton.lastFocusOptions, { preventScroll: true });
  f.session.dispose();
});

test('Escape closes once after finite motion, restores exact styles and focus, and clears listeners', () => {
  const f = fixture(); let prevented = false;
  f.dialog.emit('cancel', { preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true); assert.equal(f.session.closing, true); assert.equal(f.dialog.open, true);
  f.finish();
  assert.equal(f.dialog.open, false); assert.equal(f.doc.activeElement, f.trigger);
  assert.deepEqual(f.trigger.lastFocusOptions, { preventScroll: true });
  assert.equal(f.doc.documentElement.style.getPropertyValue('overflow'), 'auto');
  assert.equal(f.doc.documentElement.style.getPropertyValue('overflow-y'), 'scroll');
  assert.equal(f.doc.documentElement.style.getPropertyPriority('overflow-y'), 'important');
  assert.equal(f.doc.body.style.getPropertyValue('overflow'), '');
  assert.equal(f.dialog.listenerCount() + f.media.listenerCount() + f.doc.listenerCount(), 0);
  assert.equal(f.timers.size, 0); assert.equal(f.stats().closed, 1);
  f.session.dispose(); f.finish(); assert.equal(f.stats().closed, 1);
});

test('navigation can interrupt close immediately and release scroll before the next dialog or route opens', () => {
  const f = fixture(); f.session.close();
  f.session.close({ immediate: true, restoreFocus: false });
  assert.equal(f.dialog.open, false); assert.equal(f.doc.body.style.getPropertyValue('overflow'), '');
  assert.notEqual(f.doc.activeElement, f.trigger); assert.equal(f.stats().closed, 1);
  f.finish(); assert.equal(f.stats().closed, 1);
});

test('unmount cleanup releases modal and locks without firing stale React callbacks', () => {
  const f = fixture(); f.session.dispose(false);
  assert.equal(f.dialog.open, false); assert.equal(f.stats().closed, 0);
  assert.equal(f.doc.body.style.getPropertyValue('overflow'), '');
  assert.equal(f.dialog.listenerCount() + f.media.listenerCount() + f.doc.listenerCount(), 0);
});

test('Tab and Shift+Tab wrap inside the dialog without focusing the page', () => {
  const f = fixture(); let prevented = 0;
  f.link.focus(); f.dialog.emit('keydown', { key: 'Tab', shiftKey: false, preventDefault: () => prevented++ });
  assert.equal(f.doc.activeElement, f.closeButton);
  f.dialog.emit('keydown', { key: 'Tab', shiftKey: true, preventDefault: () => prevented++ });
  assert.equal(f.doc.activeElement, f.link); assert.equal(prevented, 2);
  f.session.dispose();
});

test('reduced motion skips animation and closes immediately; changing preference settles an interrupted close', () => {
  const f = fixture({ reduced: true }); assert.equal(f.stats().animated, 0);
  f.session.close(); assert.equal(f.dialog.open, false); assert.equal(f.timers.size, 0);
  const g = fixture(); g.session.close(); g.media.matches = true; g.media.emit('change');
  assert.equal(g.dialog.open, false); assert.equal(g.stats().closed, 1); assert.equal(g.timers.size, 0);
});

test('hidden tab finishes an interrupted dismissal instead of retaining a body lock', () => {
  const f = fixture(); f.session.close(); f.doc.hidden = true; f.doc.emit('visibilitychange');
  assert.equal(f.dialog.open, false); assert.equal(f.doc.body.style.getPropertyValue('overflow'), '');
  assert.equal(f.stats().closed, 1);
});
