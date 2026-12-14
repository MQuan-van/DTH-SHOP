import { Component, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useProfiledModel } from '../../shop/product/3d/useProfiledModel';
import { useProduct3DProfile } from '../../shop/product/3d/useProduct3DProfile';
import { frameDistance } from '../../shop/product/inspection.logic.mjs';
import { isPresentationModel21 } from '../../../../shared/productPresentation21.mjs';
import './industrial-stage.css';

// This preview uses the production bounded loader. It never edits a source
// material, geometry, product, or the Admin-authored presentation profile.
class StageBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    this.props.onFailure(error?.message || 'Unable to display this 3D model.');
  }
  render() { return this.state.failed ? null : this.props.children; }
}

function StudioEnvironment({ onFailure, entryController }) {
  const { gl, scene, invalidate } = useThree();
  const ambient = useRef(null), hemisphere = useRef(null), keyLight = useRef(null), rimLight = useRef(null);
  useEffect(() => {
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    let room, generator, environment;
    const contextLost = event => {
      event.preventDefault();
      onFailure('The 3D context was lost. Close other heavy 3D tabs and retry.');
    };
    gl.domElement.addEventListener('webglcontextlost', contextLost);
    try {
      room = new RoomEnvironment();
      generator = new THREE.PMREMGenerator(gl);
      environment = generator.fromScene(room, 0.04);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.82;
      invalidate();
    } catch (error) {
      onFailure(error?.message || 'Unable to prepare the 3D lighting.');
    } finally {
      room?.dispose();
      generator?.dispose();
    }
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', contextLost);
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      environment?.dispose();
    };
  }, [gl, scene, invalidate, onFailure]);
  useEffect(() => {
    if (!entryController) return;
    return entryController.subscribe(progress => {
      // Only light intensity changes. The source GLB materials and exposure
      // remain untouched, and the final rig is the existing Studio rig.
      if (ambient.current) ambient.current.intensity = 0.18 + 0.1 * progress;
      if (hemisphere.current) hemisphere.current.intensity = 0.38 + 0.27 * progress;
      if (keyLight.current) keyLight.current.intensity = 1.55 + 0.85 * progress;
      if (rimLight.current) rimLight.current.intensity = 0.45 + 0.4 * progress;
      scene.environmentIntensity = 0.64 + 0.18 * progress;
      invalidate();
    });
  }, [entryController, scene, invalidate]);
  return <>
    <ambientLight ref={ambient} intensity={0.28} />
    <hemisphereLight ref={hemisphere} args={['#eef4ff', '#151c29', 0.65]} />
    <directionalLight ref={keyLight} position={[-4, 5, 5]} intensity={2.4} color="#f7faff" />
    <directionalLight ref={rimLight} position={[4, 2, -3]} intensity={0.85} color="#8bb5ff" />
  </>;
}

function RenderGate({ paused }) {
  const { setFrameloop, invalidate } = useThree();
  useEffect(() => {
    setFrameloop(paused ? 'never' : 'demand');
    if (!paused) invalidate();
  }, [paused, setFrameloop, invalidate]);
  return null;
}

function ProductCamera({ presentation, paused, controlsApi, entryController }) {
  const { camera, gl, size, invalidate } = useThree();
  const controls = useRef(null);
  const pausedRef = useRef(paused), lastEntryProgress = useRef(null), baseOffset = useRef(new THREE.Vector3());
  const baseTarget = useRef(new THREE.Vector3()), applyingEntry = useRef(false);
  pausedRef.current = paused;
  const framing = presentation.camera;
  const distance = frameDistance(size.width, size.height, framing.frameRadius ?? framing.radius, framing.fov);
  const normalMin = Math.max(framing.radius * 1.55, distance * 0.57);
  const normalMax = Math.max(normalMin, distance * 1.9);
  const publishCamera = useCallback(() => {
    const orbit = controls.current, node = entryController?.elementRef.current;
    if (!orbit || !node) return;
    node.dataset.cameraDistance = camera.position.distanceTo(orbit.target).toFixed(6);
    node.dataset.cameraMultiplier = (camera.position.distanceTo(orbit.target) / Math.max(baseOffset.current.length(), 1e-8)).toFixed(6);
    node.dataset.cameraOwner = entryController.progressRef.current < 1 ? 'entry' : 'orbit';
    node.dataset.cameraControlsReady = String(orbit.enabled);
  }, [camera, distance, entryController]);
  const seekEntry = useCallback((progress, force = false) => {
    const orbit = controls.current;
    if (!orbit || !entryController) return;
    const previous = lastEntryProgress.current;
    lastEntryProgress.current = progress;
    const entering = progress < 1;
    // Once entry has landed, repeated page updates must not overwrite a user's
    // manual orbit. Reverse scrolling explicitly reclaims the authored overview.
    if (force || entering || previous === null || previous < 1) {
      const multiplier = 1 + (entryController.farDistanceMultiplier - 1) * (1 - progress);
      orbit.target.copy(baseTarget.current);
      camera.position.copy(baseOffset.current).multiplyScalar(multiplier).add(orbit.target);
      orbit.minDistance = normalMin;
      orbit.maxDistance = entering ? Math.max(normalMax, baseOffset.current.length() * entryController.farDistanceMultiplier * 1.01) : normalMax;
      applyingEntry.current = true;
      orbit.update();
      applyingEntry.current = false;
    }
    orbit.enabled = !pausedRef.current && !entering;
    publishCamera();
    invalidate();
  }, [camera, distance, framing, entryController, invalidate, normalMin, normalMax, publishCamera]);
  const reset = useCallback(() => {
    const orbit = controls.current;
    if (!orbit) return;
    const front = framing.presets.front;
    const ratio = distance / framing.referenceDistance;
    camera.up.set(0, 1, 0);
    camera.fov = framing.fov;
    camera.updateProjectionMatrix();
    orbit.target.fromArray(front.target);
    baseTarget.current.copy(orbit.target);
    baseOffset.current.fromArray(front.position).sub(orbit.target).multiplyScalar(ratio);
    camera.position.copy(baseOffset.current).add(orbit.target);
    orbit.minDistance = normalMin;
    orbit.maxDistance = normalMax;
    orbit.update();
    orbit.saveState();
    if (entryController) seekEntry(entryController.progressRef.current, true);
    publishCamera();
    invalidate();
  }, [camera, framing, distance, invalidate, entryController, normalMin, normalMax, seekEntry, publishCamera]);
  const resetRef = useRef(reset);
  resetRef.current = reset;

  useEffect(() => {
    const previousTouchAction = gl.domElement.style.touchAction;
    const orbit = new OrbitControls(camera, gl.domElement);
    controls.current = orbit;
    orbit.enablePan = false;
    // OrbitControls returns before preventDefault when zoom is disabled.
    // Wheel/trackpad therefore retain their normal page-scrolling behavior.
    orbit.enableZoom = false;
    orbit.enableDamping = false;
    orbit.autoRotate = false;
    orbit.rotateSpeed = 0.65;
    orbit.minPolarAngle = THREE.MathUtils.degToRad(25);
    orbit.maxPolarAngle = THREE.MathUtils.degToRad(155);
    gl.domElement.style.touchAction = 'pan-y';
    const changed = () => {
      if (entryController?.progressRef.current >= 1 && !applyingEntry.current) {
        // Keep the user's settled orbit/zoom as the return ray. Scrolling back
        // out then zooms away from that exact pose instead of snapping its angle.
        baseTarget.current.copy(orbit.target);
        baseOffset.current.copy(camera.position).sub(orbit.target);
      }
      publishCamera(); invalidate();
    };
    orbit.addEventListener('change', changed);
    controlsApi.current = {
      reset: () => resetRef.current(),
      zoom: factor => {
        const offset = camera.position.clone().sub(orbit.target);
        offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, orbit.minDistance, orbit.maxDistance));
        camera.position.copy(orbit.target).add(offset);
        orbit.update();
        invalidate();
      },
      rotate: (horizontal, vertical = 0) => {
        const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
        spherical.theta += horizontal;
        spherical.phi = THREE.MathUtils.clamp(spherical.phi + vertical, orbit.minPolarAngle, orbit.maxPolarAngle);
        camera.position.setFromSpherical(spherical).add(orbit.target);
        orbit.update();
        invalidate();
      },
    };
    resetRef.current();
    return () => {
      controlsApi.current = null;
      controls.current = null;
      orbit.removeEventListener('change', changed);
      orbit.dispose();
      gl.domElement.style.touchAction = previousTouchAction;
    };
  }, [camera, gl, invalidate, controlsApi, publishCamera, entryController]);

  useEffect(() => { reset(); }, [reset]);
  useEffect(() => {
    if (!entryController) return;
    return entryController.subscribe(progress => seekEntry(progress));
  }, [entryController, seekEntry]);
  useEffect(() => {
    if (controls.current) controls.current.enabled = !paused && (!entryController || entryController.progressRef.current >= 1);
    publishCamera();
  }, [paused, entryController, publishCamera]);
  return null;
}

function ProductBody({ product, paused, controlsApi, onReady, onFailure, entryController }) {
  // The validated loader owns/disposes decoded scenes and textures, including
  // aborted loads and React StrictMode effect replays. No second GLTF cache.
  const model = useMemo(() => ({ ...product }), [product.id, product.modelUrl, product.presentation3d]);
  const selection = useProduct3DProfile(model);
  const asset = useProfiledModel(model, selection, onFailure);
  const { invalidate } = useThree();

  useEffect(() => {
    if (!asset?.scene) return;
    let live = true, reported = false;
    const restore = [];
    asset.scene.traverse(node => {
      if (!node.isMesh) return;
      const previous = node.onAfterRender;
      node.onAfterRender = function (...args) {
        previous?.apply(this, args);
        if (live && !reported) {
          reported = true;
          queueMicrotask(() => { if (live) onReady(asset.report); });
        }
      };
      restore.push(() => { node.onAfterRender = previous; });
    });
    invalidate();
    return () => { live = false; restore.forEach(undo => undo()); };
  }, [asset, invalidate, onReady]);

  if (!asset?.presentation) return null;
  const fit = asset.presentation;
  return <>
    <group scale={fit.scale} rotation={fit.rotation} position={fit.center}>
      <group position={fit.offset}><primitive object={asset.scene} dispose={null} /></group>
    </group>
    <ProductCamera presentation={fit} paused={paused} controlsApi={controlsApi} entryController={entryController} />
  </>;
}

export default function IndustrialProductStage({ product, paused = false, reduced = false, onStatus, entryController = null }) {
  const instructionsId = useId();
  const [attempt, setAttempt] = useState(0);
  const [canvasEpoch, setCanvasEpoch] = useState(0);
  const [canvasError, setCanvasError] = useState('');
  const [hidden, setHidden] = useState(() => document.hidden);
  const [result, setResult] = useState(null);
  const [entryReady, setEntryReady] = useState(() => !entryController || entryController.progressRef.current >= 1);
  const controlsApi = useRef(null);
  const callbacks = useRef({ onStatus });
  callbacks.current = { onStatus };
  const productId = product?.id ?? null;
  const modelUrl = product?.modelUrl ?? '';
  const valid = isPresentationModel21(modelUrl);
  const key = `${productId}|${modelUrl}|${attempt}`;
  const current = useRef(key);
  current.current = key;
  const status = canvasError
    ? { phase: 'error', message: canvasError }
    : result?.key === key ? result
      : valid ? { phase: 'loading' }
        : { phase: 'missing', message: 'No 3D model is published for this product.' };
  const report = status.report;
  const inactive = paused || hidden;
  const interactionInactive = inactive || !entryReady;

  const failed = useCallback(message => {
    if (current.current === key) setResult({ key, phase: 'error', message: message || 'Unable to load this model.' });
  }, [key]);
  const loaded = useCallback(reportValue => {
    if (current.current === key) setResult({ key, phase: 'ready', report: reportValue });
  }, [key]);
  const canvasFailed = useCallback(message => setCanvasError(message), []);
  const retry = () => {
    if (canvasError) { setCanvasError(''); setCanvasEpoch(value => value + 1); }
    setResult(null);
    setAttempt(value => value + 1);
  };

  useEffect(() => {
    const changed = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);
  useEffect(() => {
    if (!entryController) { setEntryReady(true); return; }
    let ready = entryController.progressRef.current >= 1;
    setEntryReady(ready);
    return entryController.subscribe(progress => {
      const next = progress >= 1;
      if (next !== ready) { ready = next; setEntryReady(next); }
    });
  }, [entryController]);
  useEffect(() => {
    callbacks.current.onStatus?.({ productId, phase: status.phase, message: status.message, report });
  }, [productId, status.phase, status.message, report]);
  useEffect(() => {
    if (status.phase !== 'loading' || inactive) return;
    const timeout = setTimeout(() => failed('The model took too long to load. Check your connection and retry.'), 60000);
    return () => clearTimeout(timeout);
  }, [key, status.phase, inactive, failed]);

  const command = (name, ...args) => {
    if (!interactionInactive && (!entryController || entryController.progressRef.current >= 1) && status.phase === 'ready') controlsApi.current?.[name]?.(...args);
  };
  const keyboard = event => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const actions = {
      ArrowLeft: () => command('rotate', -0.12), ArrowRight: () => command('rotate', 0.12),
      ArrowUp: () => command('rotate', 0, -0.1), ArrowDown: () => command('rotate', 0, 0.1),
      '+': () => command('zoom', 0.85), '=': () => command('zoom', 0.85),
      '-': () => command('zoom', 1.15), Home: () => command('reset'),
    };
    if (actions[event.key] && status.phase === 'ready' && !interactionInactive) {
      event.preventDefault();
      actions[event.key]();
    }
  };

  return <div className="dth-industrial-stage" data-product-id={productId ?? ''} data-phase={status.phase}
    data-drawn-product-id={status.phase === 'ready' ? productId : undefined}
    data-reduced={reduced || undefined} role="group" aria-label={`${product?.name || 'Product'}: interactive 3D`}
    aria-busy={status.phase === 'loading'} aria-describedby={instructionsId} tabIndex={status.phase === 'ready' && !interactionInactive ? 0 : -1}
    onKeyDown={keyboard}>
    <div className="dth-industrial-stage__floor" aria-hidden="true" />
    <div className="dth-industrial-stage__canvas" aria-hidden="true">
      <StageBoundary key={canvasEpoch} onFailure={canvasFailed}>
        <Canvas dpr={[1, 1.5]} frameloop="demand" camera={{ position: [0, 0, 6], fov: 36, near: 0.05, far: 250 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
          fallback={<p>3D viewing requires WebGL. Enable hardware acceleration and reload.</p>}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NeutralToneMapping;
            gl.toneMappingExposure = 1;
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.setClearColor(0x000000, 0);
          }}>
          <RenderGate paused={inactive} />
          <StudioEnvironment onFailure={canvasFailed} entryController={entryController} />
          {valid && status.phase !== 'error' && <StageBoundary key={key} onFailure={failed}>
            <Suspense fallback={null}>
              <ProductBody key={key} product={product} paused={inactive} controlsApi={controlsApi}
                onReady={loaded} onFailure={failed} entryController={entryController} />
            </Suspense>
          </StageBoundary>}
        </Canvas>
      </StageBoundary>
    </div>
    {status.phase !== 'ready' && <div className="dth-industrial-stage__status" role="status" aria-live="polite">
      {status.phase === 'loading' && <span className="dth-industrial-stage__loading" aria-hidden="true" />}
      <p>{status.phase === 'loading' ? 'Loading 3D model…' : status.message}</p>
      {status.phase === 'error' && <button type="button" onClick={retry}>Retry 3D</button>}
    </div>}
    {status.phase === 'ready' && <div className="dth-industrial-stage__tools">
      <span className="dth-industrial-stage__hint">Drag to rotate</span>
      <div className="dth-industrial-stage__buttons" role="group" aria-label="3D view controls">
        <button type="button" aria-label="Zoom out" disabled={interactionInactive} onClick={() => command('zoom', 1.15)}>−</button>
        <button type="button" aria-label="Zoom in" disabled={interactionInactive} onClick={() => command('zoom', 0.85)}>+</button>
        <button type="button" disabled={interactionInactive} onClick={() => command('reset')}>Reset view</button>
      </div>
    </div>}
    <span id={instructionsId} className="dth-industrial-stage__sr">Focus this viewer and use arrow keys to rotate, plus or minus to zoom, and Home to reset. Mouse wheel scrolls the page.</span>
  </div>;
}
