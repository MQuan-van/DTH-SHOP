/** Preview-only choreography. Catalog, asset and authorization rules live in
 * their existing modules; this file owns no product or user state. */
export const STUDIO_ENTRY_GREETING_LINES = Object.freeze([
  'Welcome to DTH.',
  'Discover parts for your bike in 3D.',
]);
export const STUDIO_ENTRY_GREETING_WORDS = Object.freeze(STUDIO_ENTRY_GREETING_LINES.join(' ').split(' '));
export const STUDIO_ENTRY_MOTION = Object.freeze({
  scrollScreens: 2,
  followTimeConstantMs: 120,
  settleEpsilonPx: 3,
  revealEnd: 0.30,
  readEnd: 0.40,
  greetingExitEnd: 0.80,
  interactiveAt: 0.995,
  wordSpan: 0.14,
});
const finite = (value, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = value => Math.max(0, Math.min(1, finite(value)));
const range = (value, start, end) => clamp((value - start) / (end - start));
const smooth = value => value * value * (3 - 2 * value);

/** 2H of actual native scrolling plus the H sticky viewport = a 3H track. */
export function studioEntryGeometry(height) {
  const viewport = Math.max(240, finite(height, 768));
  const distance = Math.round(viewport * STUDIO_ENTRY_MOTION.scrollScreens);
  return { viewport, distance, track: viewport + distance };
}
export const clampStudioEntryOffset = (value, geometry) => Math.max(0, Math.min(geometry.distance, finite(value)));
export function resizeStudioEntryOffset(value, previous, next) {
  return clamp(finite(value) / previous.distance) * next.distance;
}

/** Same opacity/blur8px/y20px vocabulary as StatementIntro25. The first line is
 * already readable after Loading; remaining reveal is entirely scroll-driven. */
export function sampleStudioEntry(progress, { reduced = false, wordCount = STUDIO_ENTRY_GREETING_WORDS.length } = {}) {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) throw new TypeError('Invalid Studio entry progress.');
  if (!Number.isSafeInteger(wordCount) || wordCount < 1 || wordCount > 100) throw new TypeError('Invalid greeting word count.');
  const p = clamp(progress), c = STUDIO_ENTRY_MOTION;
  const exit = smooth(range(p, c.readEnd, c.greetingExitEnd));
  const complete = p >= c.interactiveAt;
  const entry = reduced || complete ? 1 : smooth(range(p, c.readEnd, 1));
  const words = Array.from({ length: wordCount }, (_, index) => {
    const start = wordCount === 1 ? 0 : index / (wordCount - 1) * (c.revealEnd - c.wordSpan);
    const initial = index < 3 ? 1 : 0;
    const reveal = reduced ? 1 : initial + (1 - initial) * smooth(range(p, start, start + c.wordSpan));
    return { reveal, opacity: reduced ? 1 : 0.18 + reveal * 0.82,
      blur: reduced ? 0 : (1 - reveal) * 8, y: reduced ? 0 : (1 - reveal) * 20 };
  });
  const reveal = words.reduce((sum, word) => sum + word.reveal, 0) / wordCount;
  return {
    progress: p,
    phase: p < c.revealEnd ? 'greeting-reveal' : p <= c.readEnd ? 'greeting-read'
      : p < c.greetingExitEnd ? 'enter-suspension' : complete ? 'complete' : 'settle-suspension',
    entry,
    scene: smooth(range(p, c.readEnd, 0.69)),
    backdrop: smooth(range(p, c.readEnd, 1)),
    light: 0.35 + entry * 0.65,
    content: {
      title: smooth(range(p, 0.78, 0.88)),
      product: smooth(range(p, 0.84, 0.94)),
      controls: smooth(range(p, 0.90, 1)),
    },
    statement: { opacity: 1 - exit, reveal, fullyRevealed: reveal >= 0.999 && p <= c.readEnd,
      y: reduced ? 0 : -exit * 0.08, scale: reduced ? 1 : 1 - exit * 0.06, words },
    complete,
    interactive: complete,
  };
}

/** A single finite follower, never a queued timeline or a second scroll owner. */
export function followStudioEntryOffset(shown, target, elapsedMs, reduced = false) {
  if (reduced || Math.abs(target - shown) <= STUDIO_ENTRY_MOTION.settleEpsilonPx) return target;
  const elapsed = Math.min(64, Math.max(0, finite(elapsedMs, 16.667)));
  const next = shown + (target - shown) * (1 - Math.exp(-elapsed / STUDIO_ENTRY_MOTION.followTimeConstantMs));
  return Math.abs(target - next) <= STUDIO_ENTRY_MOTION.settleEpsilonPx ? target : next;
}

/** Native wheel/touch scroll reversal aligns with the displayed point rather
 * than chasing an obsolete far-ahead target. Explicit scrollbar/key seeks keep
 * their absolute destination. No wheel event is intercepted or cancelled. */
export function resolveStudioEntryTarget(shown, target, nextNative, lastNative, geometry, absolute = false) {
  const native = clampStudioEntryOffset(nextNative, geometry);
  const delta = native - lastNative;
  const pendingDirection = Math.sign(target - shown), inputDirection = Math.sign(delta);
  if (!absolute && pendingDirection && inputDirection && pendingDirection !== inputDirection) {
    return clampStudioEntryOffset(shown + delta, geometry);
  }
  return native;
}

/** The parent calls this only after validating catalog IDs. A valid product
 * deep link enters the display; an explicit saved visual point wins on return. */
export function studioEntryInitialProgress({ requestedProductId, productIds = [], restoredProgress } = {}) {
  if (typeof restoredProgress === 'number' && Number.isFinite(restoredProgress)) return clamp(restoredProgress);
  return typeof requestedProductId === 'string' && productIds.includes(requestedProductId) ? 1 : 0;
}
