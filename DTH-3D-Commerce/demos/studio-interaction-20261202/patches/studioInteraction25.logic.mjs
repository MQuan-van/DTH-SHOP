// Readiness for interaction is separate from exact document scroll completion.
// The statement is already gone and the bar's actionable row has entered at
// this point. Its remaining entrance motion must not make visible buttons inert.
export const STUDIO_ACTIONS_VISIBILITY25 = .9;
export function studioActionsAvailable25(sample) {
  return !!sample && Number.isFinite(sample.studio) && sample.studio >= STUDIO_ACTIONS_VISIBILITY25
    && (!sample.statement || sample.statement.opacity <= .001);
}

/** Native document position, independent of route/ancestor CSS transforms. */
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
