import { useLayoutEffect, useMemo, useRef } from 'react';
import IndustrialProductStage from '../studioIndustrialPreview/IndustrialProductStage';

const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const FAR_DISTANCE_MULTIPLIER = 2.4;

/** Entry facade only. It does not create another renderer, model or frame loop.
 * The page's one scroll director supplies an already-eased camera sample. */
export default function EntryProductStage({ product, paused = false, reduced = false, onStatus, onStageApi, initialProgress = 0 }) {
  const element = useRef(null);
  const controller = useMemo(() => {
    const listeners = new Set();
    const progressRef = { current: clamp(initialProgress) };
    return {
      progressRef,
      farDistanceMultiplier: FAR_DISTANCE_MULTIPLIER,
      elementRef: element,
      subscribe(listener) {
        listeners.add(listener);
        listener(progressRef.current);
        return () => listeners.delete(listener);
      },
      setProgress(value) {
        const progress = clamp(value);
        progressRef.current = progress;
        if (element.current) element.current.dataset.entryProgress = progress.toFixed(5);
        listeners.forEach(listener => listener(progress));
      },
      clear() { listeners.clear(); },
    };
    // initialProgress is a mount seed. Later updates come only through the
    // director's API, so metadata/parent renders cannot restart entry framing.
  }, []);
  const publicApi = useMemo(() => ({ setEntryProgress: value => controller.setProgress(value) }), [controller]);

  useLayoutEffect(() => {
    if (element.current) element.current.dataset.entryProgress = controller.progressRef.current.toFixed(5);
    onStageApi?.(publicApi);
    return () => { onStageApi?.(null); };
  }, [controller, onStageApi, publicApi]);
  useLayoutEffect(() => () => controller.clear(), [controller]);

  return <div ref={element} className="dth-entry-product-stage" data-testid="entry-product-stage"
    data-entry-product-id={product?.id || ''} style={{ width: '100%', height: '100%', position: 'relative' }}>
    <IndustrialProductStage product={product} paused={paused} reduced={reduced} onStatus={onStatus} entryController={controller} />
  </div>;
}
