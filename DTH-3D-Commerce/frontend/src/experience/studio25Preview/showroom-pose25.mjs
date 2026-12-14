/** Presentation coordinates only. No asset, commerce or intro timing is changed here. */
export const SHOWROOM_LAYOUT25 = Object.freeze({
  desktop: Object.freeze({ left: .2, right: .8, top: .2, bottom: .62 }),
  mobile: Object.freeze({ left: .15, right: .85, top: .2, bottom: .57 }),
  neighborScale: .596774, neighborBlur: 4.5, neighborOpacity: 1,
  spacing: .54, lift: 0, cameraDistance: 10, fov: 36,
});
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => { const p = clamp(n); return p * p * (3 - 2 * p); };
export const showroomIndex25 = (index, count) => count > 0 ? ((index % count) + count) % count : -1;

/** Viewport budget shared by the DOM controls and the real eight-corner GLB fit.
 * The panel is bottom anchored and measured: product content never creates a
 * second page below this terminal showroom. All values are local CSS pixels.
 */
export function showroomReferenceLayout25({ width: w, height: h, panelTop, panelHeight,
  headerBottom = w <= 600 ? 60 : 64, safeBottom = 0 } = {}) {
  if (![w, h, headerBottom, safeBottom].every(Number.isFinite) || w <= 0 || h <= 0
    || [panelTop, panelHeight].some(value => value !== undefined && !Number.isFinite(value))) throw new TypeError('Invalid showroom reference viewport.');
  const tier = w / h < 1.2 ? 'tall' : h <= 500 || w < 900 ? 'short' : 'wide';
  const narrow = w <= 760 && h > 500, compact = h <= 360;
  const measuredPanel = panelHeight ?? (narrow ? 232 : compact ? 112 : h <= 500 ? 128 : 144);
  const bottom = Math.max(h <= 500 ? 8 : 12, safeBottom);
  const panel = panelTop ?? h - bottom - measuredPanel;
  const toolbar = { top: panel - 52, height: 44 };
  const top = Math.max(0, headerBottom) + (compact ? 2 : 8);
  const modelBottom = toolbar.top - (compact ? 4 : 10);
  const band = Math.max(8, modelBottom - top);
  const wordWidth = Math.min(w - (narrow ? 24 : 40), band * (narrow ? 3.8 : 4.2));
  const wordHeight = Math.min(wordWidth * 198.5 / 1357, band * .34);
  const headline = { left: (w - wordWidth) / 2, top, width: wordWidth, height: wordHeight };
  const modelTop = top + wordHeight * .36;
  const bikeH = Math.max(4, modelBottom - modelTop), bikeW = w * (narrow ? .82 : .62);
  const cx = w / 2, cy = (modelTop + modelBottom) / 2, ground = modelBottom;
  const step = w / 2 - .022 * w + bikeW * SHOWROOM_LAYOUT25.neighborScale / 2;
  const u = wordWidth / 1357, ox = headline.left, oy = headline.top;
  const arrows = narrow ? { leftX: w / 2 - 28, rightX: w / 2 + 28, y: toolbar.top + 22, diameter: 44 }
    : { leftX: Math.max(28, cx - bikeW / 2 - 28), rightX: Math.min(w - 28, cx + bikeW / 2 + 28), y: cy, diameter: 44 };
  const rect = { left: (cx - bikeW / 2) / w, right: (cx + bikeW / 2) / w, top: (cy - bikeH / 2) / h, bottom: (cy + bikeH / 2) / h };
  return { ...SHOWROOM_LAYOUT25, width: w, height: h, tier, u, origin: { x: ox, y: oy },
    panel: { top: panel, height: measuredPanel, bottom }, toolbar, headerBottom,
    center: { x: cx, y: cy }, model: { width: bikeW, height: bikeH, ground }, rect, step, spacing: step / w, headline, arrows, edgePeek: .022 };
}

/** Unique physical products, including the next entering edge during travel.
 * Duplicate wrap occurrences for N=2/3 choose the nearer copy. A switch between
 * equally distant outer copies happens beyond the fully transparent boundary.
 */
export function showroomSlots25(progress, count) {
  if (!Number.isFinite(progress) || !Number.isSafeInteger(count) || count < 0) throw new TypeError('Invalid showroom progress.');
  if (!count) return [];
  if (count === 1) return [{ index: 0, offset: 0 }];
  const start = Math.floor(progress) - 1, end = Math.ceil(progress) + 1, slots = new Map();
  for (let ordinal = start; ordinal <= end; ordinal++) {
    const index = showroomIndex25(ordinal, count), offset = ordinal - progress, previous = slots.get(index);
    if (!previous || Math.abs(offset) < Math.abs(previous.offset) - 1e-9
      || Math.abs(Math.abs(offset) - Math.abs(previous.offset)) < 1e-9 && offset > previous.offset) slots.set(index, { index, offset });
  }
  return [...slots.values()].sort((a, b) => a.offset - b.offset);
}

/** Exact fit against all eight authored, oriented box corners at a fixed camera.
 * Perspective depth is included, so tall shocks and wide wheels obey both axes.
 */
export function fitShowroomCorners25(corners, aspect, rect, { distance = 10, fov = 36 } = {}) {
  if (!Array.isArray(corners) || !corners.length || !corners.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))
    || !(aspect > 0) || ![rect?.left, rect?.right, rect?.top, rect?.bottom, distance, fov].every(Number.isFinite)
    || rect.left >= rect.right || rect.top >= rect.bottom || distance <= 0 || fov <= 0 || fov >= 180) throw new TypeError('Invalid showroom fitting bounds.');
  const vertical = Math.tan(fov * Math.PI / 360), horizontal = vertical * aspect;
  const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2;
  const center = [(cx * 2 - 1) * distance * horizontal, (1 - cy * 2) * distance * vertical, 0];
  const planes = [(rect.right * 2 - 1) * horizontal, (rect.left * 2 - 1) * horizontal,
    (1 - rect.top * 2) * vertical, (1 - rect.bottom * 2) * vertical];
  let scale = Infinity;
  const constrain = (coefficient, allowance) => { if (coefficient > 1e-12) scale = Math.min(scale, allowance / coefficient); };
  for (const [x, y, z] of corners) {
    constrain(x + z * planes[0], distance * planes[0] - center[0]);
    constrain(-x - z * planes[1], center[0] - distance * planes[1]);
    constrain(y + z * planes[2], distance * planes[2] - center[1]);
    constrain(-y - z * planes[3], center[1] - distance * planes[3]);
    constrain(z, distance - .02);
  }
  if (!(scale > 0) || !Number.isFinite(scale)) throw new TypeError('The authored model has no finite showroom extent.');
  return { scale: scale * .99, center };
}

export function showroomPose25(offset, corners, aspect, studio = 1, config = SHOWROOM_LAYOUT25, count = 3) {
  if (![offset, aspect, studio].every(Number.isFinite) || aspect <= 0) throw new TypeError('Invalid showroom pose.');
  const rect = config.rect || (aspect < 1 ? config.mobile : config.desktop);
  const fit = fitShowroomCorners25(corners, aspect, rect, { distance: config.cameraDistance, fov: config.fov });
  const side = smooth(Math.abs(offset));
  // N=2 has only one unique neighbor. Let it disappear at the side-choice seam
  // rather than teleport a visible copy across the viewport on a reverse drag.
  const falloff = count === 2 ? smooth((1 - Math.abs(offset)) / .18) : 1 - smooth((Math.abs(offset) - 1.05) / .4);
  const vertical = Math.tan(config.fov * Math.PI / 360) * config.cameraDistance;
  const position = [...fit.center];
  let spacing = config.spacing;
  if (config.rect && offset !== 0) {
    const sideBounds = projectShowroomBounds25(corners, { position: fit.center, scale: fit.scale * config.neighborScale }, aspect, config);
    const halfWidth = (sideBounds.right - sideBounds.left) / 2, cx = (rect.left + rect.right) / 2;
    const peek = Math.min(config.edgePeek || .022, halfWidth * .8);
    // Reference bike row spacing stays exact whenever its silhouette reaches
    // the edge. A narrow real part moves only far enough for the same edge peek.
    const maximum = offset < 0 ? cx + halfWidth - peek : 1 - cx + halfWidth - peek;
    spacing = Math.min(spacing, Math.max(halfWidth, maximum));
  }
  position[0] += offset * spacing * vertical * aspect * 2;
  position[1] += side * config.lift * vertical * 2;
  // The existing intro studio tail is the sole entrance fraction. Reverse page
  // scrolling replays exactly the same path, without a second timing owner.
  position[1] -= (1 - clamp(studio)) * (vertical * 2 + 3);
  return { position, scale: fit.scale * (1 + (config.neighborScale - 1) * side),
    opacity: (1 + (config.neighborOpacity - 1) * side) * falloff,
    blur: config.neighborBlur * side, visible: studio > 0 && falloff > 0, offset };
}

export function projectShowroomBounds25(corners, pose, aspect, { distance = 10, fov = 36 } = {}) {
  const v = Math.tan(fov * Math.PI / 360), h = v * aspect;
  const result = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const corner of corners) {
    const point = corner.map((value, i) => value * pose.scale + pose.position[i]), depth = distance - point[2];
    const x = (point[0] / (depth * h) + 1) / 2, y = (1 - point[1] / (depth * v)) / 2;
    result.left = Math.min(result.left, x); result.right = Math.max(result.right, x);
    result.top = Math.min(result.top, y); result.bottom = Math.max(result.bottom, y);
  }
  return result;
}
