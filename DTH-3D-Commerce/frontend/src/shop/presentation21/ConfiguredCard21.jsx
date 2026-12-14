import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { isPresentationModel21 } from '../../../../shared/productPresentation21.mjs';
import ProductImage from '../catalog/components/ProductImage';
import './presentation21.css';
const Preview21 = lazy(() => import('./ProductPresentationPreview21.jsx'));

/** The actual image remains visible until this product's model draws a frame. */
export default function ConfiguredCard21({ product, motion = true, eager = false }) {
  const root = useRef(null);
  const [visible, setVisible] = useState(false), [prepared, setPrepared] = useState(false), [failed, setFailed] = useState(false);
  const ready = useCallback(() => setPrepared(true), []);
  const failure = useCallback(() => { setPrepared(false); setFailed(true); }, []);
  const modelAvailable = isPresentationModel21(product.modelUrl);
  const modelReady = modelAvailable && visible && prepared && !failed;
  useEffect(() => { if (!visible) setPrepared(false); }, [visible]);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .1 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={root} className="dth-configured-card21" data-preview-ready={modelReady}
    role={modelReady ? 'img' : 'group'} aria-label={`${product.name}: ${modelReady ? '3D preview' : 'product preview'}`}>
    {!modelReady && <ProductImage product={product} eager={eager} className="dth-card-fallback21" />}
    {modelAvailable && !failed && (visible
      ? <Suspense fallback={<span className="dth-card-message21">Preparing 3D…</span>}>
        <Preview21 key={`${product.id}:${product.modelUrl}`} product={product} motion={motion}
          interactive={false} onReady={ready} onError={failure} />
      </Suspense>
      : <span className="dth-card-message21" aria-hidden="true">3D preview</span>)}
  </div>;
}
