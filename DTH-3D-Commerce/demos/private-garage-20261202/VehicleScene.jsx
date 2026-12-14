import { Component, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import gsap from 'gsap';
import { fetchModelBytes } from '../../frontend/src/shop/product/3d/modelValidation.mjs';
import { validateGLB } from '../../frontend/src/shop/discovery174/nvx3d/nvx3d.logic.mjs';
import { GARAGE_SCENE_LIMITS, garageFrame, projectedBounds, vehicleBinding } from './vehicleScene.logic.mjs';

// Byte cache only. Every decoded scene belongs to one mounted Canvas and is disposed there.
const rawCache = new Map();
let nextCanvas = 0;

function disposeAsset(asset) {
  if (!asset || asset.disposed) return;
  asset.disposed = true;
  const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set();
  asset.gltf.scene.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : node.material ? [node.material] : []) {
      materials.add(material); Object.values(material).forEach(value => { if (value?.isTexture) textures.add(value); });
    }
    node.skeleton?.dispose?.();
  });
  geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose());
  textures.forEach(value => { if (value.image) images.add(value.image); value.dispose(); }); images.forEach(value => value.close?.());
}

function prepareAsset(gltf, source) {
  const orientation = new THREE.Group(); orientation.rotation.fromArray([...source.rotation, 'XYZ']); orientation.add(gltf.scene); orientation.updateMatrixWorld(true);
  let meshes = 0; orientation.traverse(node => { if (node.isMesh) meshes++; if (node.isLight) node.visible = false; });
  const box = new THREE.Box3().setFromObject(orientation, true), dimensions = box.getSize(new THREE.Vector3());
  const extent = Math.max(dimensions.x, dimensions.y, dimensions.z), center = box.getCenter(new THREE.Vector3());
  if (!meshes || box.isEmpty() || !Number.isFinite(extent) || extent <= 0 || ![...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite)) throw Error('This GLB has no usable finite vehicle bounds.');
  // Same existing NVX stage space: authored orientation, one normalization to longest side 4.
  const scale = 4 / extent, root = new THREE.Group(); orientation.scale.setScalar(scale); orientation.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale); root.add(orientation); root.updateMatrixWorld(true);
  const normalized = new THREE.Box3().setFromObject(root, true);
  return { key: source.key, gltf, root, bounds: { min: normalized.min.toArray(), max: normalized.max.toArray() } };
}

function checkEmbeddedResources(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), length = data.getUint32(12, true);
  if (length > 16 * 1024 * 1024 || 20 + length > bytes.length) throw Error('The vehicle metadata is incomplete.');
  const metadata = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)).trim());
  if ([...(metadata.buffers || []), ...(metadata.images || [])].some(value => value.uri !== undefined)) throw Error('This demo requires self-contained GLB resources.');
}

async function loadAsset(source, signal) {
  let bytes = rawCache.get(source.url);
  if (!bytes) {
    bytes = await fetchModelBytes(source.url, { signal, maximum: GARAGE_SCENE_LIMITS.bytes });
    validateGLB(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), GARAGE_SCENE_LIMITS.bytes); checkEmbeddedResources(bytes);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    rawCache.set(source.url, bytes); while (rawCache.size > GARAGE_SCENE_LIMITS.rawCache) rawCache.delete(rawCache.keys().next().value);
  }
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const manager = new THREE.LoadingManager(); manager.setURLModifier(url => { if (url.startsWith('blob:')) return url; throw Error('External vehicle resources are not allowed.'); });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  let result;
  try { result = prepareAsset(gltf, source); }
  catch (error) { disposeAsset({ gltf }); throw error; }
  if (signal.aborted) { disposeAsset(result); throw new DOMException('Aborted', 'AbortError'); }
  return result;
}

function StudioLight() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const room = new RoomEnvironment(), generator = new THREE.PMREMGenerator(gl), previous = scene.environment;
    let environment;
    try { environment = generator.fromScene(room, .04); scene.environment = environment.texture; scene.environmentIntensity = .8; invalidate(); }
    finally { room.dispose(); generator.dispose(); }
    return () => { scene.environment = previous; environment?.dispose(); };
  }, [gl, scene, invalidate]);
  return <><hemisphereLight args={['#f5f8ff', '#304059', 1.4]} /><directionalLight position={[3, 6, 7]} intensity={2.7} /><directionalLight position={[-4, 3, -5]} color="#9fc0ff" intensity={1.35} /></>;
}

function ContactShadow({ asset }) {
  const [texture] = useState(() => {
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128; const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64); gradient.addColorStop(0, 'rgba(0,0,0,.6)'); gradient.addColorStop(.45, 'rgba(0,0,0,.34)'); gradient.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(canvas);
  });
  useEffect(() => () => texture.dispose(), [texture]);
  if (!asset) return null;
  const [min, max] = [asset.bounds.min, asset.bounds.max];
  return <mesh rotation-x={-Math.PI / 2} position={[0, -.015, 0]} scale={[(max[0] - min[0]) * 1.16, (max[2] - min[2]) * 1.8, 1]}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={texture} transparent opacity={.7} depthWrite={false} /></mesh>;
}

function Engine({ vehicle, active, blocked, inspect, reduced, onStatus, api, host, fadeHost, attempt, forceError }) {
  const { camera, gl, size, invalidate, setFrameloop } = useThree();
  const cache = useRef(new Map()), status = useRef(onStatus), latest = useRef({}), controls = useRef(null), selected = useRef(null), generation = useRef(0), animated = useRef(null), displayed = useRef(null), frameCount = useRef(0);
  const [asset, setAsset] = useState(null), [hidden, setHidden] = useState(document.hidden);
  status.current = onStatus; latest.current = { active, blocked, inspect, reduced, asset, size, hidden };
  const allowed = active && !blocked && !hidden;
  let source = null, sourceError = null; try { source = vehicleBinding(vehicle); } catch (error) { sourceError = error.message; }
  const identity = source?.key || `${vehicle?.id || 'none'}|missing`;

  function fit(reset = true) {
    const current = displayed.current, control = controls.current; if (!current || !control) return;
    const previous = camera.position.clone().sub(control.target), spherical = new THREE.Spherical().setFromVector3(previous);
    const viewport = latest.current.size;
    if (!(viewport.width > 0 && viewport.height > 0)) return;
    const pose = garageFrame(current.bounds, viewport.width / Math.max(1, viewport.height), reset ? undefined : { theta: spherical.theta, phi: spherical.phi });
    const target = new THREE.Vector3(...pose.target); control.enableDamping = false; control.update(); control.target.copy(target);
    camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(pose.radius, pose.phi, pose.theta)); camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    control.minDistance = pose.radius * .6; control.maxDistance = pose.radius * 2; control.update(); control.enableDamping = !latest.current.reduced; invalidate();
  }
  useEffect(() => {
    const control = new OrbitControls(camera, gl.domElement); controls.current = control;
    control.enableZoom = false; control.enablePan = false; control.enableDamping = !reduced; control.dampingFactor = .09; control.rotateSpeed = .65; control.minPolarAngle = .3; control.maxPolarAngle = Math.PI * .49;
    const change = () => invalidate(); control.addEventListener('change', change);
    api.current = {
      reset: () => fit(true),
      rotate(direction) { if (!latest.current.inspect || !latest.current.active || latest.current.blocked) return; const offset = camera.position.clone().sub(control.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sign(direction) * .26); camera.position.copy(control.target).add(offset); camera.lookAt(control.target); control.update(); invalidate(); },
      zoom(direction) { if (!latest.current.inspect || !latest.current.active || latest.current.blocked) return; const offset = camera.position.clone().sub(control.target), radius = THREE.MathUtils.clamp(offset.length() * (Math.sign(direction) > 0 ? .86 : 1.16), control.minDistance, control.maxDistance); camera.position.copy(control.target).add(offset.setLength(radius)); control.update(); invalidate(); },
    };
    const canvas = gl.domElement; canvas.dataset.garageCanvas = String(++nextCanvas); canvas.setAttribute('aria-hidden', 'true');
    const lost = event => { event.preventDefault(); status.current({ phase: 'error', vehicleId: selected.current, message: 'The graphics context was lost. Retry 3D to rebuild the preview.' }); setFrameloop('never'); };
    canvas.addEventListener('webglcontextlost', lost);
    return () => { api.current = null; canvas.removeEventListener('webglcontextlost', lost); control.removeEventListener('change', change); control.dispose(); controls.current = null; };
  }, [camera, gl, invalidate]);

  useEffect(() => { const listener = () => setHidden(document.hidden); document.addEventListener('visibilitychange', listener); return () => document.removeEventListener('visibilitychange', listener); }, []);
  useEffect(() => { setFrameloop(allowed ? 'demand' : 'never'); if (allowed) invalidate(); }, [allowed, invalidate, setFrameloop]);
  useEffect(() => { if (!controls.current) return; controls.current.enabled = allowed && inspect && !!asset; controls.current.enableDamping = !reduced; gl.domElement.style.touchAction = inspect ? 'none' : 'pan-y'; if (!inspect) fit(true); }, [inspect, allowed, reduced, asset, gl]);
  useLayoutEffect(() => { if (asset) fit(!inspect); }, [asset, size.width, size.height]);
  useLayoutEffect(() => {
    if (!asset) return;
    let mesh;
    asset.root.traverse(node => { if (!mesh && node.isMesh) mesh = node; });
    if (!mesh) return;
    const previous = mesh.onAfterRender;
    let drawn = false;
    mesh.onAfterRender = function (...args) {
      previous?.apply(this, args);
      if (drawn) return;
      drawn = true;
      const id = asset.key.split('|')[0];
      if (selected.current === id) status.current({ phase: 'ready', vehicleId: id, bounds: asset.bounds });
      if (host.current) host.current.dataset.drawnVehicle = id;
    };
    invalidate();
    return () => { mesh.onAfterRender = previous; };
  }, [asset, invalidate]);

  useEffect(() => {
    const currentGeneration = ++generation.current; selected.current = vehicle?.id || null;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), GARAGE_SCENE_LIMITS.timeout);
    let alive = true; animated.current?.revert(); animated.current = null;
    const emit = value => { if (alive && generation.current === currentGeneration) status.current({ ...value, vehicleId: vehicle?.id || null }); };
    const swap = next => {
      if (!alive) return;
      displayed.current = next; setAsset(next);
      // Ready comes from a real mesh onAfterRender, not merely a parsed GLB.
      invalidate();
      if (displayed.current === asset && host.current?.dataset.drawnVehicle === vehicle?.id) emit({ phase: 'ready', bounds: next.bounds });
    };
    if (!source || sourceError || forceError) {
      displayed.current = null; setAsset(null); if (fadeHost.current) fadeHost.current.style.opacity = '1'; invalidate();
      emit({ phase: sourceError || forceError ? 'error' : 'missing', message: sourceError || (forceError ? 'Preview unavailable in this isolated error scenario. Retry 3D to restore it.' : 'A correct 3D source has not been supplied for this vehicle.') });
      clearTimeout(timer); return () => { alive = false; controller.abort(); };
    }
    emit({ phase: 'loading', previousVehicleId: asset?.key || null });
    const cached = cache.current.get(source.key);
    const pending = cached && !cached.disposed ? Promise.resolve(cached) : loadAsset(source, controller.signal);
    pending.then(next => {
      if (!alive || currentGeneration !== generation.current) { if (!cache.current.has(next.key)) disposeAsset(next); return; }
      cache.current.delete(next.key); cache.current.set(next.key, next);
      const current = displayed.current;
      if (current === next || !fadeHost.current || reduced || !current) {
        swap(next);
        if (fadeHost.current && !reduced && current !== next) { animated.current = gsap.context(() => { gsap.fromTo(fadeHost.current, { opacity: 0 }, { opacity: 1, duration: .52, ease: 'power2.out' }); }, host); }
      } else {
        animated.current = gsap.context(() => { gsap.timeline().to(fadeHost.current, { opacity: 0, duration: .2, ease: 'power1.inOut' }).call(() => swap(next)).to(fadeHost.current, { opacity: 1, duration: .48, ease: 'power2.out' }); }, host);
      }
      while (cache.current.size > GARAGE_SCENE_LIMITS.decodedCache) { const [key, stale] = cache.current.entries().next().value; cache.current.delete(key); if (stale !== next) disposeAsset(stale); }
    }).catch(error => {
      if (!alive || currentGeneration !== generation.current) return;
      if (error.name === 'AbortError' && !controller.signal.aborted) return;
      displayed.current = null; setAsset(null); invalidate(); emit({ phase: 'error', message: controller.signal.aborted ? 'The vehicle took too long to load. Retry 3D.' : error.message || 'The vehicle could not load. Retry 3D.' });
    }).finally(() => clearTimeout(timer));
    return () => { alive = false; clearTimeout(timer); controller.abort(); animated.current?.revert(); animated.current = null; };
  }, [identity, attempt, forceError]);

  useEffect(() => () => { generation.current++; animated.current?.revert(); for (const item of cache.current.values()) disposeAsset(item); cache.current.clear(); }, []);
  useFrame(() => {
    if (!allowed) return;
    frameCount.current++; controls.current?.update();
    const element = host.current;
    if (element) {
      element.dataset.renderCount = String(frameCount.current); element.dataset.decodedModels = String(cache.current.size); element.dataset.cameraPosition = camera.position.toArray().join(',');
      if (displayed.current) {
        camera.updateMatrixWorld(true); element.dataset.fittedBounds = JSON.stringify(projectedBounds(displayed.current.bounds, point => new THREE.Vector3(...point).project(camera).toArray()));
        element.dataset.visibleVehicle = displayed.current.key.split('|')[0];
      } else { delete element.dataset.fittedBounds; delete element.dataset.visibleVehicle; delete element.dataset.drawnVehicle; }
    }
  });
  return <><StudioLight /><ContactShadow asset={asset} />{asset && <primitive object={asset.root} dispose={null} />}</>;
}

class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const VehicleScene = forwardRef(function VehicleScene({ vehicle, active = true, blocked = false, inspect = false, reduced = false, onStatus = () => {}, forceError = false }, ref) {
  const api = useRef(null), host = useRef(null), fadeHost = useRef(null), statusCallback = useRef(onStatus);
  const [attempt, retry] = useState(0), [phase, setPhase] = useState('loading'); statusCallback.current = onStatus;
  const status = value => { setPhase(value.phase); statusCallback.current(value); };
  useImperativeHandle(ref, () => ({ reset: () => api.current?.reset(), rotate: direction => api.current?.rotate(direction), zoom: direction => api.current?.zoom(direction), retry: () => retry(value => value + 1) }), []);
  return <div ref={host} data-vehicle-scene data-state={phase} data-selected-vehicle={vehicle?.id || ''} style={{ position: 'absolute', inset: 0 }}>
    <div ref={fadeHost} style={{ position: 'absolute', inset: 0 }}>
      <SceneBoundary key={attempt} onFailure={() => status({ phase: 'error', vehicleId: vehicle?.id || null, message: 'Interactive 3D is unavailable in this browser. Vehicle details and demo actions remain usable.' })}>
        <Canvas camera={{ position: [4, 3, 7], fov: 34, near: .01, far: 100 }} dpr={[1, 1.5]} frameloop="demand" gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }} fallback={null}>
          <Engine vehicle={vehicle} active={active} blocked={blocked} inspect={inspect} reduced={reduced} onStatus={status} api={api} host={host} fadeHost={fadeHost} attempt={attempt} forceError={forceError} />
        </Canvas>
      </SceneBoundary>
    </div>
  </div>;
});
export default VehicleScene;
