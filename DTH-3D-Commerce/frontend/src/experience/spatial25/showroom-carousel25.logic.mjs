/** Display-only carousel policy; independent of the scroll-directed intro. */
export const SHOWROOM_CAROUSEL25 = Object.freeze({
  transitionMs: 1400, restMs: 2000, ease: Object.freeze([.51, 0, 0, .98]),
  intentPixels: 5, axisRatio: 1.25, dragFraction: .539, minDragPixels: 180,
  maxDragPixels: 1100, velocityWindowMs: 90, releaseVelocity: .45,
});
export const SHOWROOM_PALETTES25 = Object.freeze([
  Object.freeze({ top: '#03132f', mid: '#2457ff', floor: '#dbeaff' }),
  Object.freeze({ top: '#170b34', mid: '#9b36d7', floor: '#f1e5ff' }),
  Object.freeze({ top: '#042830', mid: '#078f9f', floor: '#def9f4' }),
  Object.freeze({ top: '#301606', mid: '#df6d20', floor: '#fff0d9' }),
  Object.freeze({ top: '#290c20', mid: '#c93368', floor: '#ffe8ed' }),
]);
const finite = value => typeof value === 'number' && Number.isFinite(value);
export function wrapCarouselIndex25(index, count) {
  if (!Number.isSafeInteger(count) || count < 0 || !finite(index)) throw new TypeError('Invalid carousel index.');
  return count ? ((Math.round(index) % count) + count) % count : -1;
}
export function carouselStep25(value) {
  if (!finite(value) || !value) throw new TypeError('A carousel step must have a direction.');
  return Math.sign(value);
}
export function carouselDragPixels25(width, config = SHOWROOM_CAROUSEL25) {
  if (!finite(width) || width <= 0) throw new TypeError('Invalid carousel drag width.');
  return Math.max(config.minDragPixels, Math.min(config.maxDragPixels, width * config.dragFraction));
}
export function carouselDragTarget25(position, start, velocity = 0, config = SHOWROOM_CAROUSEL25) {
  if (![position, start, velocity].every(finite)) throw new TypeError('Invalid carousel release.');
  // Velocity is signed CSS pixels/ms: positive brings the right-hand model in.
  return Math.abs(velocity) > config.releaseVelocity
    ? velocity > 0 ? Math.floor(position) + 1 : Math.ceil(position) - 1
    : Math.round(position);
}
const cubic25 = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
const clamp25 = value => Math.max(0, Math.min(1, value));
/** The exact reference curve and its inverse, shared by full moves and releases. */
export function carouselEase25(progress, inverse = false) {
  if (!finite(progress)) throw new TypeError('Invalid carousel easing progress.');
  const value = clamp25(progress), [x1, y1, x2, y2] = SHOWROOM_CAROUSEL25.ease;
  if (value === 0 || value === 1) return value;
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (cubic25(middle, inverse ? y1 : x1, inverse ? y2 : x2) < value) low = middle; else high = middle;
  }
  return cubic25((low + high) / 2, inverse ? x1 : y1, inverse ? x2 : y2);
}
export function carouselReleaseCurve25(position, target) {
  if (![position, target].every(finite)) throw new TypeError('Invalid carousel release curve.');
  const remaining = Math.min(1, Math.abs(target - position));
  const start = carouselEase25(1 - remaining, true);
  return {
    durationMs: SHOWROOM_CAROUSEL25.transitionMs * (1 - start),
    ease: t => remaining ? (carouselEase25(start + (1 - start) * clamp25(t)) - (1 - remaining)) / remaining : 1,
  };
}
export function carouselCanPlay25({ count, enabled, active, blocked, hidden, reduced, saveData, ready, moving, dragging, stopped }) {
  return count > 1 && enabled && active && ready && !blocked && !hidden && !reduced && !saveData && !moving && !dragging && !stopped;
}
const rgb = hex => [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
export function carouselPalette25(position, count, palettes = SHOWROOM_PALETTES25) {
  if (!finite(position) || !Number.isSafeInteger(count) || count < 0 || !palettes.length) throw new TypeError('Invalid showroom palette.');
  const floor = Math.floor(position), fraction = position - floor;
  const from = palettes[(count ? ((floor % count) + count) % count : 0) % palettes.length];
  const to = palettes[(count ? (((floor + 1) % count) + count) % count : 0) % palettes.length];
  return Object.fromEntries(['top', 'mid', 'floor'].map(key => {
    const a = rgb(from[key]), b = rgb(to[key]);
    return [key, `rgb(${a.map((n, i) => Math.round(n + (b[i] - n) * fraction)).join(' ')})`];
  }));
}
