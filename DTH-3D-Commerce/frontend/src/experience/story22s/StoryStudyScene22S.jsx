import { Component, Suspense, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useProfiledModel, clearProfiledModelCache } from '../../shop/product/3d/useProfiledModel.js';
import { useProduct3DProfile } from '../../shop/product/3d/useProduct3DProfile.js';
import { presentationFromBounds21, fitDistance21 } from '../../shop/presentation21/presentationMath21.mjs';
import { defaultPresentation21, getPresentation21 } from '../../../../shared/productPresentation21.mjs';
import { studyPose22S } from './story22s.logic.mjs';
import { STORY_STUDY_DPR, storyStudyCorners242, storyStudyPose242 } from './storyStudy242.logic.mjs';
import './storyStudy242.css';

class Boundary22S extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { this.props.onError(error?.message || 'Unable to start the 3D view.'); }
  render() { return this.state.failed ? null : this.props.children; }
}
function OriginalEnvironment22S({ onError, cinematic }) {
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    const previous = scene.environment, previousIntensity = scene.environmentIntensity;
    let room, generator, environment;
    const lost = event => { event.preventDefault(); onError('3D graphics were interrupted. Retry the view.'); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    try {
      // Scene-level reflections preserve the GLB material and texture parameters.
      room = new RoomEnvironment(); generator = new THREE.PMREMGenerator(gl);
      environment = generator.fromScene(room, 0.04);
      scene.environment = environment.texture;
      scene.environmentIntensity = cinematic ? 0.82 : 0.7;
      invalidate();
    } catch (error) {
      if (!cinematic) onError(error.message || 'Unable to prepare the 3D environment.');
    }
    finally { room?.dispose(); generator?.dispose(); }
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', lost);
      scene.environment = previous; scene.environmentIntensity = previousIntensity; environment?.dispose();
    };
  }, [gl, scene, invalidate, onError, cinematic]);
  if (cinematic) return <>
    <ambientLight intensity={0.18} />
    <hemisphereLight args={['#f4f8ff', '#495663', 0.53]} />
    <directionalLight position={[-4, 5, 5]} intensity={2.2} />
    <directionalLight color="#e2eeff" position={[4, 2, -3]} intensity={1.35} />
  </>;
  return <>
    <ambientLight intensity={0.28} />
    <hemisphereLight args={['#ffffff', '#2b343b', 0.65]} />
    <directionalLight position={[-4, 5, 5]} intensity={2} />
    <directionalLight position={[4, 1, -3]} intensity={1.25} />
  </>;
}
function Model22S({ product, director, onReady, onError, cinematic }) {
  const selection = useProduct3DProfile(product);
  const asset = useProfiledModel(product, selection, onError);
  const settings = useMemo(() => getPresentation21(product) || defaultPresentation21(product.modelUrl), [product.presentation3d, product.modelUrl]);
  const camera = useThree(state => state.camera);
  const size = useThree(state => state.size);
  const invalidate = useThree(state => state.invalidate);
  const dirty = useRef(true), rendered = useRef(false), poseSample = useRef(null);
  const appliedProgress = useRef(null);
  const fit = useMemo(() => {
    if (!asset?.measured) return null;
    if (cinematic) return asset.presentation;
    return presentationFromBounds21({
      min: asset.measured.box.min.toArray(), max: asset.measured.box.max.toArray(),
    }, asset.measured.normalization, settings);
  }, [asset, settings, cinematic]);
  const corners = useMemo(() => cinematic && fit ? storyStudyCorners242(fit) : null, [cinematic, fit]);
  useEffect(() => {
    if (asset && !asset.measured) onError('The product loader needs the saved-presentation update before Story 3D can run.');
  }, [asset, onError]);
  useEffect(() => {
    const update = state => {
      const poseChanged = cinematic && appliedProgress.current !== state.progress;
      if (!document.hidden && !state.blocked && (state.active || poseChanged || !rendered.current)) {
        dirty.current = true;
        invalidate();
      }
    };
    const off = director.subscribe(update);
    const visible = () => { if (!document.hidden) { dirty.current = true; invalidate(); } };
    document.addEventListener('visibilitychange', visible); dirty.current = true; invalidate();
    return () => { off(); document.removeEventListener('visibilitychange', visible); };
  }, [director, invalidate, cinematic]);
  useEffect(() => { dirty.current = true; invalidate(); }, [fit, size.width, size.height, invalidate]);
  useEffect(() => {
    if (!asset?.scene) return undefined;
    let live = true, reported = false; const undo = [];
    asset.scene.traverse(object => {
      if (!object.isMesh) return;
      const previous = object.onAfterRender;
      object.onAfterRender = function (...args) {
        previous?.apply(this, args);
        if (live && !reported) { reported = true; rendered.current = true; queueMicrotask(() => { if (live) onReady(asset.report); }); }
      };
      undo.push(() => { object.onAfterRender = previous; });
    });
    dirty.current = true; invalidate();
    return () => { live = false; undo.forEach(fn => fn()); };
  }, [asset, invalidate, onReady]);
  useFrame(() => {
    if (!fit || !dirty.current || director.state.blocked || document.hidden) return;
    dirty.current = false;
    const { progress, motion } = director.state;
    appliedProgress.current = progress;
    let pose;
    if (cinematic) {
      // The director provides explicit step changes on reduced-motion layouts.
      const aspect = Math.max(1, size.width) / Math.max(1, size.height);
      pose = storyStudyPose242(fit.camera, corners, aspect, progress, settings.camera.zoom);
    } else {
      const front = fit.camera.presets.front;
      const ratio = fitDistance21(size.width, size.height, fit.camera.frameRadius, fit.camera.fov) / fit.camera.referenceDistance;
      const authored = Math.hypot(...front.position.map((value, i) => value - front.target[i]));
      const distance = Math.max(authored * ratio, fit.camera.radius * 1.9);
      if (motion || !poseSample.current) poseSample.current = { progress, motion };
      pose = studyPose22S(front, distance, poseSample.current.progress, poseSample.current.motion);
    }
    camera.up.set(0, 1, 0); camera.fov = fit.camera.fov;
    camera.position.fromArray(pose.position); camera.lookAt(...pose.target); camera.updateProjectionMatrix();
  }, -1);
  if (!asset || !fit) return null;
  // Only wrapper transforms change. The loader owns and disposes its parsed GLB.
  return <group scale={fit.scale} rotation={fit.rotation} position={fit.center}>
    <group position={fit.offset}><primitive object={asset.scene} dispose={null} /></group>
  </group>;
}
const productPreviewPattern = /^\/previews\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:webp|png|jpe?g|avif)$/i;

function StoryStudyScene22S({ product, director, compact, allowed = true, capable, onStatus, cinematic = false }) {
  const [attempt, setAttempt] = useState(0), [status, setStatus] = useState('loading'), [error, setError] = useState('');
  const [failedImage, setFailedImage] = useState(null);
  const callbacks = useRef(onStatus); callbacks.current = onStatus;
  const modelState = capable === false ? 'unavailable' : status;
  const failed = useCallback(message => { setError(message || 'Unable to display this model.'); setStatus('error'); }, []);
  const loaded = useCallback(() => { setStatus('ready'); setError(''); }, []);
  useEffect(() => { callbacks.current?.(modelState); }, [modelState]);
  useEffect(() => {
    if (!allowed || capable === false || status !== 'loading') return undefined;
    const timer = setTimeout(() => failed('The 3D model took too long to load. Retry the view.'), 90000);
    return () => clearTimeout(timer);
  }, [allowed, capable, status, attempt, failed]);
  const retry = () => { clearProfiledModelCache(product.modelUrl); setStatus('loading'); setError(''); setAttempt(n => n + 1); };
  const poster = cinematic && typeof product.imageUrl === 'string' && failedImage !== product.imageUrl && productPreviewPattern.test(product.imageUrl)
    ? product.imageUrl : null;
  const message = modelState === 'unavailable' ? 'Interactive 3D is unavailable in this browser.' : error || 'Preparing 3D';
  const canRetry = modelState === 'error';
  const dpr = cinematic ? (compact ? STORY_STUDY_DPR.compact : STORY_STUDY_DPR.desktop) : (compact ? 1.35 : 2);
  return <div className="s22-model" data-quality={compact ? 'high' : 'ultra'} data-model-state={modelState}
    role="group" aria-label={`${product.name}: 3D study`} aria-busy={allowed && capable !== false && status === 'loading'}>
    {allowed && capable !== false && status !== 'error' && <Boundary22S key={`${product.id}:${product.modelUrl}:${attempt}`} onError={failed}>
      <Canvas dpr={[1, dpr]} frameloop="demand" camera={{ position: [0, 0, 6], fov: 36, near: 0.05, far: 250 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => { gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1; gl.outputColorSpace = THREE.SRGBColorSpace; }}>
        <OriginalEnvironment22S onError={failed} cinematic={cinematic} />
        <Suspense fallback={null}><Model22S product={product} director={director} onReady={loaded} onError={failed} cinematic={cinematic} /></Suspense>
      </Canvas>
    </Boundary22S>}
    {modelState !== 'ready' && <div className={cinematic ? 's242-model-fallback' : 's22-model-status'}>
      {poster && <figure className="s242-model-preview">
        <img src={poster} alt={product.name} onError={() => setFailedImage(poster)} />
        <figcaption>Product image</figcaption>
      </figure>}
      <p role="status">{message}</p>
      {canRetry && <button type="button" className="s22-button s22-button-outline" onClick={retry}><span>Retry 3D</span></button>}
    </div>}
  </div>;
}

export default memo(StoryStudyScene22S);
