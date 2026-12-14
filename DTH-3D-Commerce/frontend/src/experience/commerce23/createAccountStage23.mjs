import { accountPose23, fitBox23 } from './spatial23.logic.mjs';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { NVX_STAGE as CONFIG, publicAsset } from '../../shop/discovery174/nvx3d/nvx3d.config.mjs';
import { clamp, validateGLB } from '../../shop/discovery174/nvx3d/nvx3d.logic.mjs';

function disposeGLTF(gltf) {
  if (!gltf) return;
  const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set();
  for (const scene of gltf.scenes || [gltf.scene]) scene?.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : object.material ? [object.material] : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
    object.skeleton?.dispose?.();
  });
  geometries.forEach(value => value.dispose());
  materials.forEach(value => value.dispose());
  textures.forEach(value => {
    if (value.image) images.add(value.image);
    value.dispose();
  });
  images.forEach(value => value.close?.());
}

function prepareModel(gltf, spec) {
  // Do not rewrite materials, flatten meshes, or clone a skinned scene incorrectly.
  const orientation = new THREE.Group();
  orientation.rotation.fromArray([...(spec.rotation || [0, 0, 0]), 'XYZ']);
  orientation.add(gltf.scene);
  orientation.updateMatrixWorld(true);
  let meshCount = 0;
  orientation.traverse(object => {
    if (object.isMesh) meshCount++;
    // Use the studio lighting, not an arbitrary light exported with the asset.
    if (object.isLight) object.visible = false;
  });
  const box = new THREE.Box3().setFromObject(orientation);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  if (!meshCount || box.isEmpty() || !Number.isFinite(largest) || largest <= 0) {
    throw new Error('The GLB contains no visible mesh with valid bounds.');
  }
  const scale = CONFIG.normalizedSize / largest;
  const root = new THREE.Group();
  orientation.scale.setScalar(scale);
  orientation.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  root.add(orientation);
  const dimensions = size.multiplyScalar(scale);
  return { gltf, root, dimensions, radius: dimensions.length() / 2 };
}

function createShadow() {
  // A small procedural contact shadow, not a network HDR or a postprocessing pass.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 5, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(19,42,54,0.22)');
  gradient.addColorStop(0.45, 'rgba(19,42,54,0.10)');
  gradient.addColorStop(1, 'rgba(19,42,54,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.012;
  mesh.visible = false;
  return { mesh, dispose() { mesh.geometry.dispose(); material.dispose(); texture.dispose(); } };
}

/** One renderer per mounted Account stage. Selecting a vehicle reuses it. */
export function createAccountStage23(host, { onStatus = () => {}, compact = false } = {}) {
  let disposed = false, contextBroken = false, raf = 0, dirty = true, inView = true;
  let motion = true, generation = 0, controller = null;
  let current = null, desired = null;
  let width = 0, height = 0, composition = 'overview', interactive = false;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1 : CONFIG.maxDpr));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.nvxCanvas = 'true';
  host.appendChild(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CONFIG.cameraFov, 1, 0.01, 250);
  camera.position.set(7, 3, 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.8;
  controls.panSpeed = 0.6;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.maxTargetRadius = 1.25;
  controls.enabled = false;
  controls.enableZoom = false; // Wheel always remains page navigation.
  controls.enablePan = false;
  canvas.style.touchAction = 'pan-y';
  const hemi = new THREE.HemisphereLight(0xf4faff, 0xb0b6ba, 1.4);
  const key = new THREE.DirectionalLight(0xffffff, 2.7);
  key.position.set(4, 7, 6);
  const rim = new THREE.DirectionalLight(0xd9edff, 1.3);
  rim.position.set(-5, 4, -4);
  scene.add(hemi, key, rim);
  const shadow = createShadow();
  scene.add(shadow.mesh);
  let environment = null;
  let room, pmrem;
  try {
    room = new RoomEnvironment();
    pmrem = new THREE.PMREMGenerator(renderer);
    environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.8;
  } catch (error) {
    // Directional/hemisphere lights still permit inspection if PMREM fails.
    console.warn('[NVX 3D] Studio reflections unavailable:', error);
  } finally {
    room?.dispose();
    pmrem?.dispose();
  }
  const draco = new DRACOLoader().setDecoderPath(publicAsset('decoders/nvx3d/draco/'));
  const ktx2 = new KTX2Loader().setTranscoderPath(publicAsset('decoders/nvx3d/basis/'));
  ktx2.detectSupport(renderer);

  function emit(next) {
    if (disposed) return;
    onStatus({ ...next, id: desired?.id || null });
  }
  function visible() { return inView && !document.hidden && !disposed && !contextBroken; }
  function request() {
    dirty = true;
    if (!raf && visible()) raf = requestAnimationFrame(frame);
  }
  function snapshotCamera() {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    return { radius: spherical.radius, phi: spherical.phi, theta: spherical.theta, target: controls.target.toArray() };
  }
  function placeCamera(pose) {
    // Flush damping from the previous drag before positioning a new view.
    controls.enableDamping = false;
    controls.update();
    controls.target.fromArray(pose.target);
    controls.cursor.copy(controls.target);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSphericalCoords(pose.radius, pose.phi, pose.theta));
    camera.lookAt(controls.target);
    controls.update();
    controls.enableDamping = motion;
    request();
  }
  function fitForAngle(pose, aspect) {
    const { x, y, z } = current.dimensions;
    return fitBox23({ min: [-x / 2, 0, -z / 2], max: [x / 2, y, z / 2], aspect,
      fov: camera.fov, theta: pose.theta, phi: pose.phi, target: pose.target, padding: 1.13 }).radius;
  }
  function fit(previousAspect) {
    if (!current || !width || !height) return;
    const pose = accountPose23({ dimensions: current.dimensions.toArray(), aspect: camera.aspect, fov: camera.fov, mode: composition });
    controls.minDistance = Math.max(current.radius * 1.12, pose.radius * .45);
    controls.maxDistance = pose.radius * 3;
    if (previousAspect && interactive) {
      const previous = snapshotCamera();
      previous.radius = clamp(previous.radius * fitForAngle(previous, camera.aspect) / fitForAngle(previous, previousAspect),
        controls.minDistance, controls.maxDistance);
      placeCamera(previous);
    } else {
      placeCamera(pose);
    }
  }
  function resize() {
    if (disposed) return;
    const rect = host.getBoundingClientRect();
    const w = Math.round(rect.width), h = Math.round(rect.height);
    if (w < 2 || h < 2 || (w === width && h === height)) return;
    const previousAspect = width && height ? camera.aspect : 0;
    width = w; height = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    fit(previousAspect);
    request();
  }
  function removeCurrent() {
    if (current) {
      scene.remove(current.root);
      disposeGLTF(current.gltf);
    }
    current = null;
    shadow.mesh.visible = false;
    controls.enabled = false;
  }
  function frame() {
    raf = 0;
    if (!visible()) return;
    const wasDirty = dirty;
    dirty = false;
    const changed = current && interactive && controls.update();
    try {
      if (wasDirty || changed) renderer.render(scene, camera);
    } catch (error) {
      contextBroken = true;
      syncControls();
      cancelAnimationFrame(raf);
      raf = 0;
      emit({ phase: 'error', fatal: true, message: `3D rendering stopped: ${error.message}` });
      return;
    }
    if (changed || dirty) request();
  }
  controls.addEventListener('change', request);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function onVisibility() {
    syncControls();
    if (visible()) request();
    else { cancelAnimationFrame(raf); raf = 0; }
  }
  document.addEventListener('visibilitychange', onVisibility);
  function contextLost(event) {
    event.preventDefault();
    contextBroken = true;
    cancelAnimationFrame(raf); raf = 0;
    syncControls();
    emit({ phase: 'error', fatal: true, message: 'The browser lost the 3D context. Use Retry 3D to recreate it.' });
  }
  canvas.addEventListener('webglcontextlost', contextLost);

  async function select(spec) {
    if (disposed || contextBroken) return;
    const ticket = ++generation;
    controller?.abort();
    desired = spec;
    removeCurrent();
    syncControls();
    request();
    if (!spec?.file) {
      emit({ phase: 'unavailable', message: 'A 3D model has not been supplied for this vehicle.' });
      return;
    }

    controller = new AbortController();
    const signal = controller.signal;
    emit({ phase: 'loading', message: `Loading ${spec.label}…` });
    const url = publicAsset(spec.file);
    let gltf = null;
    const timeout = setTimeout(() => controller?.signal === signal && controller.abort(), CONFIG.fetchTimeoutMs);
    try {
      const response = await fetch(url, { signal, credentials: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
      if (Number(response.headers.get('content-length')) > CONFIG.maxModelBytes) {
        throw new Error('The model exceeds the 128 MiB safety limit. Optimize it or adjust maxModelBytes.');
      }
      const bytes = await response.arrayBuffer();
      validateGLB(bytes, CONFIG.maxModelBytes);
      if (disposed || contextBroken || generation !== ticket) return;
      clearTimeout(timeout);
      const resourceErrors = [];
      const manager = new THREE.LoadingManager();
      manager.onError = resource => resourceErrors.push(resource);
      const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
      gltf = await loader.parseAsync(bytes, new URL('.', new URL(url, window.location.href)).href);
      if (resourceErrors.length) throw new Error(`Missing model resources: ${resourceErrors.join(', ')}`);
      if (disposed || contextBroken || generation !== ticket) { disposeGLTF(gltf); return; }
      current = prepareModel(gltf, spec);
      gltf = null; // Ownership transfers to the stage, not a global GLTF cache.
      scene.add(current.root);
      shadow.mesh.scale.set(Math.max(current.dimensions.x * 1.6, 2), Math.max(current.dimensions.z * 1.6, 2), 1);
      shadow.mesh.visible = true;
      fit();
      syncControls();
      emit({ phase: 'ready', message: 'Live 3D preview' });
      request();
    } catch (error) {
      if (gltf) disposeGLTF(gltf);
      if (disposed || contextBroken || generation !== ticket) return;
      removeCurrent();
      emit({
        phase: 'error', message: error.name === 'AbortError'
          ? 'The model download timed out. Check the file size and server, then retry.'
          : 'Check your connection and try again.',
      });
      request();
    } finally { clearTimeout(timeout); }
  }
  function syncControls() {
    controls.enabled = interactive && !!current && visible();
    canvas.style.touchAction = controls.enabled ? 'none' : 'pan-y';
    controls.enableDamping = motion;
  }
  function setOptions(options = {}) {
    const reducedDuringDrag = motion && options.motion === false && interactive && current;
    motion = options.motion !== false;
    interactive = options.interactive === true;
    if (reducedDuringDrag) placeCamera(snapshotCamera());
    syncControls();
    request();
  }
  function setComposition(mode) {
    const next = mode === 'vehicle' ? 'vehicle' : 'overview';
    if (next === composition) return;
    composition = next;
    fit();
  }
  function command(name) {
    if (!current || disposed || contextBroken) return;
    if (name === 'reset') {
      fit();
      return;
    }
    if (!interactive || !['left', 'right', 'in', 'out'].includes(name)) return;
    const pose = snapshotCamera();
    if (name === 'left' || name === 'right') pose.theta += (name === 'left' ? -1 : 1) * Math.PI / 12;
    if (name === 'in' || name === 'out') pose.radius = clamp(pose.radius * (name === 'in' ? .88 : 1.14), controls.minDistance, controls.maxDistance);
    placeCamera(pose);
  }
  function dispose() {
    if (disposed) return;
    disposed = true; generation++;
    controller?.abort();
    cancelAnimationFrame(raf);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', contextLost);
    controls.removeEventListener('change', request);
    controls.dispose();
    removeCurrent();
    shadow.dispose();
    environment?.dispose();
    draco.dispose(); ktx2.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  resize();
  return {
    select, setOptions, setComposition, command, dispose,
    setVisible(value) {
      if (inView === !!value) return;
      inView = !!value;
      onVisibility();
    },
  };
}
