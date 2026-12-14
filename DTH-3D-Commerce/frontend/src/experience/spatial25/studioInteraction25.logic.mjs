// Input readiness follows the visible handoff, not exact native scroll rounding.
// The statement must already be gone; its final entrance remains scroll-driven.
export const STUDIO_ACTIONS_VISIBILITY25 = .9;
export function studioActionsAvailable25(sample) {
  return !!sample && Number.isFinite(sample.studio) && sample.studio >= STUDIO_ACTIONS_VISIBILITY25
    && (!sample.statement || Number.isFinite(sample.statement.opacity) && sample.statement.opacity <= .001);
}

/** Native document origin, unaffected by route entrance translate/scale. */
export function studioLayoutTop25(element) {
  let top = 0, current = element;
  const visited = new Set();
  while (current) {
    if (visited.has(current) || !Number.isFinite(current.offsetTop)) throw new TypeError('Invalid Studio layout origin.');
    visited.add(current); top += current.offsetTop;
    current = current.offsetParent;
    if (current) top += current.clientTop || 0;
  }
  return Math.round(top);
}
