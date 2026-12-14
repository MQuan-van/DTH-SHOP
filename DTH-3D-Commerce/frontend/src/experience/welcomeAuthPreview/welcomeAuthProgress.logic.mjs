import { workshopScrollGeometry, workshopScrollState, workshopScrollAnchor, workshopResizeOffset } from '../workshop/workshop-navigation.mjs';

export const WELCOME_AUTH_MOTION = Object.freeze({
  distanceScale: 1.28,
  followTimeConstantMs: 120,
  settleEpsilonPx: 3,
  wheelGestureQuietMs: 280,
  lineHeightPx: 16,
});
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
export const clampWelcomeOffset = (offset, geometry) => Math.max(0, Math.min(geometry.register, finite(offset)));

/** Existing semantic geometry, lengthened 28%; no new section or account state. */
export function welcomeAuthGeometry(height) {
  const base = workshopScrollGeometry(height);
  const intro = Math.round(base.intro * WELCOME_AUTH_MOTION.distanceScale);
  const hold = Math.round(base.hold * WELCOME_AUTH_MOTION.distanceScale);
  const transition = Math.round(base.transition * WELCOME_AUTH_MOTION.distanceScale);
  return { ...base, intro, hold, transition, signIn: intro, register: intro + hold + transition,
    track: base.viewport + intro + hold + transition };
}
export const welcomeAuthAnchor = workshopScrollAnchor;
export const resizeWelcomeOffset = workshopResizeOffset;
export const welcomeAuthState = (offset, geometry, previous) => workshopScrollState(clampWelcomeOffset(offset, geometry), geometry, previous);

/** One follower, independent of refresh rate; there is no browser smooth-scroll layer. */
export function followWelcomeOffset(shown, target, elapsedMs, reduced = false) {
  if (reduced || Math.abs(target - shown) <= WELCOME_AUTH_MOTION.settleEpsilonPx) return target;
  const elapsed = Math.min(64, Math.max(0, finite(elapsedMs, 16.667)));
  const value = shown + (target - shown) * (1 - Math.exp(-elapsed / WELCOME_AUTH_MOTION.followTimeConstantMs));
  return Math.abs(target - value) <= WELCOME_AUTH_MOTION.settleEpsilonPx ? target : value;
}
export function normalizeWelcomeWheel(event, viewportHeight) {
  if (!Number.isFinite(event?.deltaY)) return 0;
  return event.deltaY * (event.deltaMode === 1 ? WELCOME_AUTH_MOTION.lineHeightPx
    : event.deltaMode === 2 ? Math.max(240, viewportHeight) : 1);
}
const NATIVE_SCROLL_KEYS = new Set(['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' ']);
export const isWelcomeNativeScrollIntent = (event, isEditable = false) =>
  !isEditable && !event.defaultPrevented && NATIVE_SCROLL_KEYS.has(event.key);

/** Only a wheel burst is bounded, not keyboard/scrollbar navigation. Quiet time
 * classifies a fresh gesture; it never delays or queues its movement. */
export function createWelcomeWheelGuard(getGeometry) {
  let gesture = null;
  const fresh = now => !gesture || now - gesture.lastAt > WELCOME_AUTH_MOTION.wheelGestureQuietMs;
  function begin(offset, delta, now) {
    const geometry = getGeometry(), direction = Math.sign(delta);
    const limit = direction > 0 ? (offset < geometry.signIn - 1 ? geometry.signIn : geometry.register)
      : (offset > geometry.signIn + 1 ? geometry.signIn : 0);
    gesture = { direction, limit, lastAt: now, blocked: false };
  }
  return {
    accept({ offset, shown = offset, delta, now, programmatic = false }) {
      const direction = Math.sign(delta), reversed = !!gesture && direction !== gesture.direction;
      const align = programmatic || reversed;
      const base = align ? shown : offset;
      if (fresh(now) || reversed || programmatic) begin(base, delta, now);
      gesture.lastAt = now;
      if (gesture.blocked) return { target: offset, preventDefault: true, aligned: false };
      const desired = clampWelcomeOffset(base + delta, getGeometry());
      const target = direction > 0 ? Math.min(desired, gesture.limit) : Math.max(desired, gesture.limit);
      return { target, preventDefault: align || Math.abs(target - (base + delta)) > .01, aligned: align };
    },
    clamp(offset, now) {
      if (fresh(now) || !gesture) return clampWelcomeOffset(offset, getGeometry());
      return gesture.direction > 0 ? Math.min(offset, gesture.limit) : Math.max(offset, gesture.limit);
    },
    block(now) { if (gesture) { gesture.blocked = true; gesture.lastAt = now; } },
    reset() { gesture = null; },
    read() { return gesture ? { ...gesture } : null; },
  };
}
