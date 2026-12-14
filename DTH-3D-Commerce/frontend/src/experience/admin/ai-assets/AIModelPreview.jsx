import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { studioUrl } from '../../../shop/api';
import { AI_PRODUCT_LIMITS, AssetValidationError, inspectGLB } from '../../../shop/product/3d/modelValidation.mjs';
import { parseAdminPreview, previewTimeoutMs, readAdminPreviewBytes } from './aiPreviewLoader.mjs';

const validationMessages = {
  complexity: 'The GLB exceeds the Admin preview geometry budget.',
  'texture-size': 'A GLB texture exceeds the Admin preview dimension limit.',
  'texture-memory': 'The GLB textures exceed the Admin preview pixel budget.',
};

class PreviewErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure('WebGL could not start the preview. Check graphics acceleration and retry.'); }
  render() { return this.state.failed ? null : this.props.children; }
}

function PreviewFrame({ onDraw, onFailure }) {
  const canvas = useThree(state => state.gl.domElement);
  const drawn = useRef(false);
  const frame = useRef(false);
  useFrame(() => { frame.current = true; });
  // R3F calls useFrame before gl.render. Report readiness after the same frame has rendered.
  useLayoutEffect(() => addAfterEffect(() => {
    if (drawn.current || !frame.current) return;
    drawn.current = true;
    onDraw();
  }), [onDraw]);
  useEffect(() => {
    const onContextLost = event => {
      event.preventDefault();
      onFailure('The WebGL context was lost. Retry the 3D preview.');
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    return () => canvas.removeEventListener('webglcontextlost', onContextLost);
  }, [canvas, onFailure]);
  return null;
}

async function inspectForShop(bytes) {
  try { inspectGLB(bytes, AI_PRODUCT_LIMITS); }
  catch (error) {
    if (error instanceof AssetValidationError) return { code: error.code, issue: error.message };
    return { issue: 'Shop model validation could not be completed.' };
  }
  if (!globalThis.crypto?.subtle) return { issue: 'Open this page on HTTPS or localhost to verify the preview before export.' };
  try {
    const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
    return { sha256: Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') };
  } catch { return { issue: 'Could not verify the preview bytes. Reopen the preview and try again.' }; }
}

function PreviewAttempt({ jobId, candidateRevision, reviewForShop, onReview, onFailure }) {
  const [renderInput, setRenderInput] = useState(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let owned;
    if (reviewForShop) onReview(null);
    const timer = setTimeout(() => {
      controller.abort();
      onFailure('The saved GLB took too long to open. Retry the preview.');
    }, previewTimeoutMs);

    async function load() {
      // A dev StrictMode replay can clean up this effect before the fetch starts.
      await Promise.resolve();
      if (signal.aborted) return;
      try {
        const path = '/admin/ai-assets/jobs/' + encodeURIComponent(jobId) +
          (candidateRevision ? '/shop-candidate/' + encodeURIComponent(candidateRevision) + '/model' : '/model');
        const modelUrl = studioUrl(path);
        const response = await fetch(modelUrl, { credentials: 'include', redirect: 'error', cache: 'no-store', signal });
        const bytes = await readAdminPreviewBytes(response, signal);
        const shopReview = reviewForShop ? await inspectForShop(bytes) : null;
        signal.throwIfAborted();
        const model = await parseAdminPreview(bytes, signal);
        if (signal.aborted) {
          model.dispose();
          return;
        }
        owned = model;
        setRenderInput({ displayed: model.displayed, shopReview });
      } catch (error) {
        if (!signal.aborted) onFailure(error instanceof AssetValidationError
          ? validationMessages[error.code] ?? error.message
          : 'Could not read the saved GLB. Check the connection and retry.');
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => {
      clearTimeout(timer);
      controller.abort();
      owned?.dispose();
    };
  }, [jobId, candidateRevision, reviewForShop, onReview, onFailure]);

  const onDraw = useCallback(() => {
    setDrawn(true);
    if (renderInput?.shopReview) onReview(renderInput.shopReview);
  }, [renderInput, onReview]);

  return <>
    <div className="dth-ai-canvas" data-preview-state={drawn ? 'ready' : 'loading'}>
      {!drawn && <p className="dth-ai-preview-status" role="status">{renderInput ? 'Drawing the 3D preview…' : 'Loading saved GLB…'}</p>}
      {renderInput && <Canvas camera={{ position: [4.2, 2.3, 5.2], fov: 40 }} gl={{ antialias: true }} dpr={[1, 1.5]} frameloop="demand">
        <color attach="background" args={['#ebf3f7']} />
        <ambientLight intensity={1.6} />
        <directionalLight position={[5, 8, 5]} intensity={2.5} />
        <directionalLight position={[-4, 4, -4]} intensity={1.1} />
        <primitive object={renderInput.displayed} dispose={null} />
        <OrbitControls makeDefault enableDamping enableZoom enablePan minDistance={2.5} maxDistance={12} />
        <PreviewFrame onDraw={onDraw} onFailure={onFailure} />
      </Canvas>}
    </div>
    {drawn && <p className="dth-ai-preview-note">Drag to rotate · Scroll to zoom · Right-drag to pan.</p>}
  </>;
}

export default function AIModelPreview({ jobId, candidateRevision, reviewForShop = false, onShopReview }) {
  const [failure, setFailure] = useState('');
  const review = useCallback(value => { onShopReview?.(jobId, candidateRevision, value); }, [jobId, candidateRevision, onShopReview]);
  const fail = useCallback(message => { review(null); setFailure(message); }, [review]);
  if (failure) return <div className="dth-ai-preview-failure" data-preview-state="error">
    <p role="alert">{failure}</p>
    <div className="dth-ai-job-actions"><button type="button" onClick={() => setFailure('')}>Retry preview</button></div>
  </div>;
  return <PreviewErrorBoundary onFailure={fail}>
    <PreviewAttempt jobId={jobId} candidateRevision={candidateRevision} reviewForShop={reviewForShop} onReview={review} onFailure={fail} />
  </PreviewErrorBoundary>;
}
