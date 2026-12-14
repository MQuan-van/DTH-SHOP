import { Component, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import gsap from 'gsap';
import { useStartupAllowed } from '../../../experience/loader/StartupRenderContext.jsx';
import { publicAsset } from '../../discovery174/nvx3d/nvx3d.config.mjs';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { validateGLB } from '../../discovery174/nvx3d/nvx3d.logic.mjs';
import { GARAGE_SCENE_LIMITS, WORKSPACE_MOTION, fetchVehicleBytes, ambientAngles, dampScalar, garageFrame, projectedBounds, sceneActivity, vehicleBinding, workspaceFrame } from './vehicleScene.logic.mjs';
import {captureCameraPose,restoreCameraPose} from './camera-pose.logic.mjs';

// Byte cache only. Every decoded scene belongs to one mounted Canvas and is disposed there.
const rawCache = new Map();
let nextCanvas = 0;
let sceneOwners = 0;
let nextAsset = 0;

function disposeAsset(asset) {
  if (!asset || asset.disposed) return;
  asset.disposed = true;
  const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set();
  for (const scene of asset.gltf.scenes || [asset.gltf.scene]) scene?.traverse(node => {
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
  return { key: source.key, serial: ++nextAsset, gltf, root, bounds: { min: normalized.min.toArray(), max: normalized.max.toArray() } };
}

function checkEmbeddedResources(bytes) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), length = data.getUint32(12, true);
  if (length > 16 * 1024 * 1024 || 20 + length > bytes.length) throw Error('The vehicle metadata is incomplete.');
  const metadata = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)).trim());
  if ([...(metadata.buffers || []), ...(metadata.images || [])].some(value => value.uri !== undefined)) throw Error('The vehicle preview requires self-contained GLB resources.');
}

async function loadAsset(source, signal, renderer) {
  let bytes = rawCache.get(source.url);
  if (!bytes) {
    bytes = await fetchVehicleBytes(source, { signal });
    validateGLB(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), GARAGE_SCENE_LIMITS.bytes); checkEmbeddedResources(bytes);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    rawCache.set(source.url, bytes); while (rawCache.size > GARAGE_SCENE_LIMITS.rawCache) rawCache.delete(rawCache.keys().next().value);
  }
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const manager = new THREE.LoadingManager(); manager.setURLModifier(url => { if (url.startsWith('blob:')) return url; throw Error('External vehicle resources are not allowed.'); });
  const draco = new DRACOLoader().setDecoderPath(publicAsset('decoders/nvx3d/draco/'));
  const ktx2 = new KTX2Loader().setTranscoderPath(publicAsset('decoders/nvx3d/basis/'));
  ktx2.detectSupport(renderer);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  let gltf;
  try { gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''); }
  finally { draco.dispose(); ktx2.dispose(); }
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

function Engine({ vehicle, modelSpec, active, blocked, inspect, workMode, reduced, idle, parallax, composition, typing, onStatus, api, host, fadeHost, attempt }) {
  const { camera, gl, size, invalidate, setFrameloop } = useThree();
  const cache = useRef(new Map()), retired = useRef(new Set()), pendingSwap = useRef(null), status = useRef(onStatus), latest = useRef({}), controls = useRef(null), selected = useRef(null), generation = useRef(0), animated = useRef(null), displayed = useRef(null), frameCount = useRef(0);
  const motion = useRef({ base: null, transition: null, time: 0, pointer: [0, 0], theta: 0, phi: 0, assetKey: null, assetSerial:null, wasInspect: inspect, restoredHold:false, restoreCount:0 });
  const [asset, setAsset] = useState(null), [hidden, setHidden] = useState(document.hidden), [contextLost, setContextLost] = useState(false);
  status.current = onStatus;
  const activity = sceneActivity({ active: active && !contextLost, hidden, blocked, workMode, inspect, reduced, typing, idle, parallax, hasAsset: !!asset });
  latest.current = { active, blocked, inspect, workMode, reduced, typing, asset, size, hidden, activity, composition };
  let source = null, sourceError = null; try { source = vehicleBinding(vehicle, modelSpec); } catch (error) { sourceError = error.message; }
  const identity = source?.key || `${vehicle?.id || 'none'}|missing`;

  function cameraPose() {
    const target = controls.current?.target || new THREE.Vector3();
    const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
    return { radius: spherical.radius, theta: spherical.theta, phi: spherical.phi, target: target.toArray() };
  }
  function applyPose(pose) {
    const control = controls.current; if (!control) return;
    // Overview/fit and OrbitControls never write to the camera in the same frame.
    control.enableDamping = false;
    control.update();
    control.target.fromArray(pose.target);
    camera.position.copy(control.target).add(new THREE.Vector3().setFromSphericalCoords(pose.radius, pose.phi, pose.theta));
    camera.lookAt(control.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); control.update();
  }
  function fit(reset = true, immediate = false) {
    const current = displayed.current, control = controls.current, viewport = latest.current.size; if (!current || !control) return;
    if (!(viewport.width > 0 && viewport.height > 0)) return;
    const prior = cameraPose(), pose = garageFrame(current.bounds, viewport.width / viewport.height, reset ? undefined : prior);
    control.minDistance = pose.radius * .6; control.maxDistance = pose.radius * 2;
    const moving = motion.current; moving.restoredHold = false;
    if (immediate || latest.current.reduced || !moving.base || moving.assetKey !== current.key) {
      moving.base = pose; moving.transition = null; moving.theta = 0; moving.phi = 0; moving.assetKey = current.key;moving.assetSerial=current.serial; applyPose(pose);
    } else {
      moving.transition = { from: latest.current.inspect ? prior : moving.base, to: pose, elapsed: 0 };
      control.enabled = false;
    }
    invalidate();
  }
  function snapshot() {
    return captureCameraPose(camera,controls.current,displayed.current,latest.current.inspect);
  }
  function restore(value) {
    const control=controls.current,current=displayed.current;
    if(!current||!control)return false;
    const pose=restoreCameraPose(camera,control,value,current);
    if(!pose)return false;
    const moving=motion.current;moving.base=cameraPose();moving.transition=null;moving.theta=0;moving.phi=0;moving.pointer=[0,0];moving.restoredHold=true;moving.assetKey=current.key;moving.assetSerial=current.serial;moving.restoreCount++;
    invalidate();return true;
  }
  useEffect(() => {
    const control = new OrbitControls(camera, gl.domElement); controls.current = control;
    control.enableZoom = false; control.enablePan = false; control.enableDamping = false; control.dampingFactor = .09; control.rotateSpeed = .65; control.minPolarAngle = .3; control.maxPolarAngle = Math.PI * .49;
    const change = () => invalidate(); control.addEventListener('change', change);
    const start = () => { motion.current.restoredHold=false; };
    control.addEventListener('start',start);
    api.current = {
      capturePose:snapshot,restorePose:restore,
      reset: () => fit(true),
      rotate(direction) { if (!latest.current.activity.interactive) return; motion.current.transition = null;motion.current.restoredHold=false; const offset = camera.position.clone().sub(control.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sign(direction) * .26); camera.position.copy(control.target).add(offset); camera.lookAt(control.target); control.update(); motion.current.base = cameraPose(); invalidate(); },
      zoom(direction) { if (!latest.current.activity.interactive) return; motion.current.transition = null;motion.current.restoredHold=false; const offset = camera.position.clone().sub(control.target), radius = THREE.MathUtils.clamp(offset.length() * (Math.sign(direction) > 0 ? .86 : 1.16), control.minDistance, control.maxDistance); camera.position.copy(control.target).add(offset.setLength(radius)); control.update(); motion.current.base = cameraPose(); invalidate(); },
    };
    const canvas = gl.domElement; canvas.dataset.garageCanvas = String(++nextCanvas); canvas.setAttribute('aria-hidden', 'true');
    const lost = event => { event.preventDefault(); setContextLost(true); status.current({ phase: 'error', vehicleId: selected.current, message: 'The graphics context was lost. Retry 3D to rebuild the preview.' }); setFrameloop('never'); };
    const pointer = event => {
      if (event.pointerType === 'touch' || !latest.current.activity.parallax) return;
      const rect = canvas.getBoundingClientRect(); if (!(rect.width > 0 && rect.height > 0)) return;
      motion.current.pointer = [THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1), THREE.MathUtils.clamp((event.clientY - rect.top) / rect.height * 2 - 1, -1, 1)]; invalidate();
    };
    const leave = () => { motion.current.pointer = [0, 0]; invalidate(); };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('pointermove', pointer, { passive: true }); canvas.addEventListener('pointerleave', leave);
    return () => { api.current = null; canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('pointermove', pointer); canvas.removeEventListener('pointerleave', leave); control.removeEventListener('change', change);control.removeEventListener('start',start); control.dispose(); controls.current = null; };
  }, [camera, gl, invalidate]);

  useEffect(() => { const listener = () => setHidden(document.hidden); document.addEventListener('visibilitychange', listener); return () => document.removeEventListener('visibilitychange', listener); }, []);
  useEffect(() => { setFrameloop(activity.render ? 'demand' : 'never'); if (host.current) host.current.dataset.frameMode = activity.render ? 'demand' : 'never'; if (activity.render) invalidate(); }, [activity.render, invalidate, setFrameloop]);
  useEffect(() => {
    const control = controls.current; if (!control) return;
    control.enabled = activity.interactive && !motion.current.transition; control.enableDamping = activity.interactive && !reduced;
    gl.domElement.style.touchAction = activity.interactive ? 'none' : 'pan-y';
    if (!activity.parallax) motion.current.pointer = [0, 0];
    invalidate();
  }, [activity.interactive, activity.idle, activity.parallax, reduced, gl, invalidate]);
  useLayoutEffect(() => {
    displayed.current = asset;
    const changed=asset&&motion.current.assetSerial!==asset.serial;
    // A working view may resize around the same model without changing its saved camera.
    if (asset && (changed||(!workMode&&!motion.current.restoredHold))) fit(!inspect, changed);
    else if(!asset) { motion.current.base = null; motion.current.transition = null; motion.current.assetKey = null;motion.current.assetSerial=null;motion.current.restoredHold=false; }
  }, [asset, size.width, size.height]);
  useEffect(() => {
    // A fading model stays owned until React has committed its replacement.
    for (const stale of retired.current) if (stale !== asset) { disposeAsset(stale); retired.current.delete(stale); }
  }, [asset]);
  useEffect(() => {
    if (!reduced) return;
    animated.current?.revert(); animated.current = null;
    pendingSwap.current?.();
    if (fadeHost.current) fadeHost.current.style.opacity = '1';
  }, [reduced]);
  useLayoutEffect(()=>{
    const moving=motion.current,control=controls.current;
    if(workMode){moving.base=cameraPose();moving.transition=null;moving.theta=0;moving.phi=0;moving.pointer=[0,0];if(control){control.enabled=false;control.enableDamping=false;}}
    invalidate();
  },[workMode,invalidate]);
  useEffect(() => {
    const moving = motion.current;
    if (moving.wasInspect === inspect) return;
    moving.wasInspect = inspect; moving.pointer = [0, 0];
    // The app closes interaction while a task is open; that is not a request to reset the view.
    if(latest.current.workMode){moving.transition=null;invalidate();return;}
    if (inspect) { moving.base = cameraPose(); moving.transition = null; moving.theta = 0; moving.phi = 0; }
    else fit(true);
    invalidate();
  }, [inspect, invalidate]);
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
      pendingSwap.current = null;
      setAsset(next);
      // Ready comes from a real mesh onAfterRender, not merely a parsed GLB.
      invalidate();
      if (next === asset && host.current?.dataset.drawnVehicle === vehicle?.id) emit({ phase: 'ready', bounds: next.bounds });
    };
    if (!source || sourceError) {
      displayed.current = null; setAsset(null); if (fadeHost.current) fadeHost.current.style.opacity = '1'; invalidate();
      emit({ phase: sourceError ? 'error' : 'missing', message: sourceError || 'A correct 3D source has not been supplied for this vehicle.' });
      clearTimeout(timer); return () => { alive = false; controller.abort(); };
    }
    emit({ phase: 'loading', previousVehicleId: displayed.current?.key.split('|')[0] || null });
    const cached = cache.current.get(source.key);
    const pending = cached && !cached.disposed ? Promise.resolve(cached) : loadAsset(source, controller.signal, gl);
    pending.then(next => {
      if (!alive || currentGeneration !== generation.current) { if (!cache.current.has(next.key)) disposeAsset(next); return; }
      cache.current.delete(next.key); cache.current.set(next.key, next);
      const current = displayed.current;
      pendingSwap.current = () => swap(next);
      if (current === next || !fadeHost.current || latest.current.reduced || !current) {
        swap(next);
        if (fadeHost.current && !latest.current.reduced && current !== next) { animated.current = gsap.context(() => { gsap.fromTo(fadeHost.current, { opacity: 0 }, { opacity: 1, duration: .52, ease: 'power2.out' }); }, host); }
      } else {
        animated.current = gsap.context(() => { gsap.timeline().to(fadeHost.current, { opacity: 0, duration: .2, ease: 'power1.inOut' }).call(() => swap(next)).to(fadeHost.current, { opacity: 1, duration: .48, ease: 'power2.out' }); }, host);
      }
      while (cache.current.size > GARAGE_SCENE_LIMITS.decodedCache) {
        const [key, stale] = cache.current.entries().next().value; cache.current.delete(key);
        if (stale !== next) { if (stale === displayed.current) retired.current.add(stale); else disposeAsset(stale); }
      }
    }).catch(error => {
      if (!alive || currentGeneration !== generation.current) return;
      if (error.name === 'AbortError' && !controller.signal.aborted) return;
      // A previously drawn model stays visible, identified as the old vehicle, on a failed switch.
      invalidate(); emit({ phase: 'error', previousVehicleId: displayed.current?.key.split('|')[0] || null, message: controller.signal.aborted ? 'The vehicle took too long to load. Retry 3D.' : error.message || 'The vehicle could not load. Retry 3D.' });
    }).finally(() => clearTimeout(timer));
    return () => { alive = false; pendingSwap.current = null; clearTimeout(timer); controller.abort(); animated.current?.revert(); animated.current = null; };
  }, [identity, attempt]);

  useEffect(() => {
    sceneOwners++;
    return () => { generation.current++; pendingSwap.current = null; animated.current?.revert(); for (const item of cache.current.values()) disposeAsset(item); for (const item of retired.current) disposeAsset(item); cache.current.clear(); retired.current.clear(); displayed.current = null; if (--sceneOwners === 0) rawCache.clear(); };
  }, []);
  useFrame((_, delta) => {
    const current = latest.current, gates = current.activity, moving = motion.current, control = controls.current;
    if (!gates.render || !control) return;
    const dt = Math.min(Math.max(delta, 0), .05);
    let needsFrame = false;
    if(current.workMode){
      // A first load or resize may draw once. CSS owns spatial composition and
      // the camera remains untouched; no follow-up frame is requested here.
    } else if (moving.transition && displayed.current) {
      moving.transition.elapsed += dt;
      const { from, to, elapsed } = moving.transition;
      const progress = reduced ? 1 : Math.min(elapsed / WORKSPACE_MOTION.resizeSeconds, 1);
      moving.base = workspaceFrame(from, to, progress, displayed.current.bounds, size.width / Math.max(1, size.height), !inspect);
      applyPose(moving.base);
      if (progress === 1) { moving.transition = null; control.enabled = gates.interactive; control.enableDamping = gates.interactive && !reduced; needsFrame = gates.idle; }
      else needsFrame = true;
    } else if (inspect) {
      // Manual Inspect is the only camera owner until Done/reset or a viewport fit.
      if (gates.interactive) { control.enableDamping = !reduced; control.update(); }
    } else if (moving.base && displayed.current && !moving.restoredHold) {
      if (gates.idle) moving.time += dt;
      const target = ambientAngles(moving.time, moving.pointer, gates);
      moving.theta = reduced ? 0 : dampScalar(moving.theta, target.theta, dt);
      moving.phi = reduced ? 0 : dampScalar(moving.phi, target.phi, dt);
      const pose = { ...moving.base, theta: moving.base.theta + moving.theta, phi: moving.base.phi + moving.phi };
      pose.radius = Math.max(pose.radius, garageFrame(displayed.current.bounds, size.width / Math.max(1, size.height), pose).radius);
      applyPose(pose);
      needsFrame = gates.idle || Math.abs(moving.theta - target.theta) > .00001 || Math.abs(moving.phi - target.phi) > .00001;
    }
    if (needsFrame) invalidate();
    frameCount.current++;
    const element = host.current;
    if (element) {
      element.dataset.renderCount = String(frameCount.current); element.dataset.decodedModels = String(cache.current.size); element.dataset.cameraPosition = camera.position.toArray().join(',');element.dataset.cameraTarget=control.target.toArray().join(',');element.dataset.cameraZoom=String(camera.zoom);element.dataset.cameraQuaternion=camera.quaternion.toArray().join(',');element.dataset.poseRestoreCount=String(moving.restoreCount);
      element.dataset.frameMode = gates.render ? 'demand' : 'never'; element.dataset.cameraOwner = current.workMode?'parked':moving.transition ? 'fit' : inspect ? 'inspect' : moving.restoredHold?'restored':'overview'; element.dataset.ambientMotion = String(!current.workMode&&!moving.restoredHold&&(gates.idle || gates.parallax)); element.dataset.typing = String(typing); element.dataset.composition = composition;
      const pose=captureCameraPose(camera,control,displayed.current,inspect);if(pose)element.dataset.cameraPose=JSON.stringify(pose);else delete element.dataset.cameraPose;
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

const VehicleScene = forwardRef(function VehicleScene({ vehicle, modelSpec, active = true, blocked = false, inspect = false, workMode = false, reduced = false, onStatus = () => {}, idle = true, parallax = true, composition = 'hero', typing = false }, ref) {
  const api = useRef(null), host = useRef(null), fadeHost = useRef(null), statusCallback = useRef(onStatus);
  const allowed = useStartupAllowed();
  const [armed, setArmed] = useState(false), [inView, setInView] = useState(true);
  const [systemReduced, setSystemReduced] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const effectiveReduced = reduced || systemReduced;
  useEffect(() => { if (allowed && active) setArmed(true); }, [allowed, active]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReduced(media.matches); update();
    media.addEventListener('change', update); return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!host.current || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting === true), { threshold: .01 });
    observer.observe(host.current); return () => observer.disconnect();
  }, []);
  const [attempt, retry] = useState(0), [phase, setPhase] = useState('loading'); statusCallback.current = onStatus;
  const status = value => { setPhase(value.phase); statusCallback.current(value); };
  const unavailable = () => status({ phase: 'error', vehicleId: vehicle?.id || null, message: 'Interactive 3D is unavailable in this browser. Vehicle details and account actions remain usable.' });
  useImperativeHandle(ref, () => ({ capturePose:()=>api.current?.capturePose()||null,restorePose:pose=>api.current?.restorePose(pose)||false,reset: () => api.current?.reset(), rotate: direction => api.current?.rotate(direction), zoom: direction => api.current?.zoom(direction), retry: () => retry(value => value + 1) }), []);
  return <div ref={host} data-vehicle-scene data-state={phase} data-selected-vehicle={vehicle?.id || ''} style={{ position: 'absolute', inset: 0 }}>
    <div ref={fadeHost} style={{ position: 'absolute', inset: 0 }}>
      <SceneBoundary key={attempt} onFailure={unavailable}>
        {/* R3F mounts fallback inside every canvas, including working WebGL.
            Keep it passive; actual renderer errors reach SceneBoundary. */}
        {armed && <Canvas camera={{ position: [4, 3, 7], fov: 34, near: .01, far: 100 }} dpr={[1, 1.5]} frameloop="demand" resize={{ offsetSize: true, debounce: { scroll: 0, resize: 0 } }} gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping }} fallback={<span>Interactive 3D is unavailable in this browser.</span>}>
          <Engine vehicle={vehicle} modelSpec={modelSpec} active={active && allowed && inView} blocked={blocked} inspect={inspect} workMode={workMode} reduced={effectiveReduced} idle={idle} parallax={parallax} composition={composition} typing={typing} onStatus={status} api={api} host={host} fadeHost={fadeHost} attempt={attempt} />
        </Canvas>}
      </SceneBoundary>
    </div>
  </div>;
});
export default VehicleScene;
