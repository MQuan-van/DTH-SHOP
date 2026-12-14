const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const clamp = value => Math.max(0, Math.min(1, finite(value, 0)));

/** Native document distances. Extra scene height becomes reachable after sticky release. */
export function workshopScrollGeometry(viewportHeight, contentHeight = viewportHeight) {
  const viewport = Math.max(240, finite(viewportHeight, 720));
  const scene = Math.max(viewport, finite(contentHeight, viewport));
  const intro = Math.round(Math.max(640, viewport * 1.35));
  const hold = Math.round(Math.max(180, viewport * 0.4));
  const transition = Math.round(Math.max(360, viewport * 0.8));
  return { viewport, scene, intro, hold, transition, signIn: intro,
    register: intro + hold + transition, track: scene + intro + hold + transition };
}

/** One scroll coordinate drives the intro, mode blend and active form. */
export function workshopScrollState(offset, geometry, previous = {}) {
  const local = Math.max(0, finite(offset, 0));
  const intro = clamp(local / geometry.intro);
  const auth = clamp((local - geometry.signIn - geometry.hold) / geometry.transition);
  // A spatial dead band prevents trackpad subpixel jitter at a form boundary.
  const mode = auth >= 0.58 ? 'register' : auth <= 0.42 ? 'signIn'
    : previous.mode === 'register' ? 'register' : 'signIn';
  const phase = intro >= 0.995 ? 'auth' : intro <= 0.975 ? 'welcome'
    : previous.phase === 'auth' ? 'auth' : 'welcome';
  return { intro, auth, progress: intro + auth, phase, mode };
}

export function workshopScrollAnchor(destination, geometry) {
  if (destination === 'welcome') return 0;
  if (destination === 'signIn') return geometry.signIn;
  if (destination === 'register') return geometry.register;
  throw new TypeError('Unknown Workshop section.');
}

/** Preserve semantic position on resize, without a second input controller. */
export function workshopResizeOffset(offset, previous, next) {
  const local = Math.max(0, finite(offset, 0));
  if (local < previous.signIn) return clamp(local / previous.intro) * next.intro;
  if (local < previous.signIn + previous.hold) {
    return next.signIn + clamp((local - previous.signIn) / previous.hold) * next.hold;
  }
  if (local < previous.register) {
    return next.signIn + next.hold + clamp((local - previous.signIn - previous.hold) / previous.transition) * next.transition;
  }
  return next.register + Math.min(Math.max(0, next.scene - next.viewport), local - previous.register);
}
