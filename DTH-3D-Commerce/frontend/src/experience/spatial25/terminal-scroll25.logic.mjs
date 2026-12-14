/** Integer native-scroll geometry: the final scene ends at the document end. */
export function terminalViewport25({ layoutHeight, visualHeight = layoutHeight, visualScale = 1, screens }) {
  if (![layoutHeight, screens].every(n => typeof n === 'number' && Number.isFinite(n) && n > 0)) throw new TypeError('Invalid Studio viewport.');
  const usableVisual = visualScale === 1 && typeof visualHeight === 'number' && Number.isFinite(visualHeight) && visualHeight > 0;
  const sceneHeight = Math.max(1, Math.round(usableVisual ? visualHeight : layoutHeight));
  const scrollportHeight = Math.max(1, Math.round(layoutHeight));
  const distance = Math.max(1, Math.round(sceneHeight * screens));
  return { sceneHeight, scrollportHeight, distance, runwayHeight: distance + scrollportHeight };
}
