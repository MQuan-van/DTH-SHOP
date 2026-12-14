import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { shelfPose25 } from './shelf-capture25.logic.mjs';
import { projectShowroomBounds25, showroomPose25, showroomReferenceLayout25, showroomSlots25 } from './showroom-pose25.mjs';
import { studioActionsAvailable25 } from '../spatial25/studioInteraction25.logic.mjs';

/** The sole camera/pose owner while native page scroll directs the gallery.
 * Presentation-only outer transforms preserve the authored inner asset tree.
 * No clock advances choreography, and no render loop exists beside R3F.
 */
export default function GalleryMotionDirector25({ intro, showroom, registry, callbacks, apiRef, options }) {
  const { camera, gl, size, invalidate } = useThree();
  const latest = useRef(null), engine = useRef(null), referenceLayout = useRef(null);
  latest.current = { intro, showroom, options, size };
  useLayoutEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = false;
    controls.autoRotate = false; controls.enabled = false;
    controls.minDistance = 3; controls.maxDistance = 16;
    const offset = new THREE.Vector3(), center = new THREE.Vector3(), projected = new THREE.Vector3();
    const authoredViews = new WeakMap(), showroomCorners = new WeakMap();
    const diagnosticBounds = new WeakMap(), localBoundsById = {};
    const state = { inspect: false, inspectScale: 0, signature: '', readySignature: '', inspectedId: '', disposed: false };
    const debug = value => {
      if (import.meta.env.VITE_EXPERIENCE_TESTS === 'true') gl.domElement.dataset.galleryControl25 = JSON.stringify(value);
    };
    const permitted = () => latest.current.options.active && !latest.current.options.blocked
      && !document.hidden && !latest.current.options.failureRef.current;
    const sampleIntro = () => {
      const { intro: current, options: gate } = latest.current;
      return current ? current.sample(current.progress.current, { reduced: gate.reduced })
        : { progress: 1, studio: 1, phase: 'complete' };
    };
    const report = () => {
      // A late loader notification cannot replace a fatal renderer/context
      // failure with ready/loading and make its explicit Retry disappear.
      if (latest.current.options.failureRef.current) return;
      const live = latest.current.showroom;
      if (live) {
        const id = live.committedId || live.products[0]?.id || '', entry = registry.entries.get(id), error = registry.errors.get(id);
        const product = live.products.find(item => item.id === id);
        const phase = !id ? 'empty' : error ? 'error' : entry?.rendered ? 'ready' : 'loading';
        const message = error ? `${product?.name || id}: ${error.message}` : phase === 'loading' ? `Opening ${product?.name || 'original product'}…` : '';
        const signature = `${phase}:${id}:${message}`;
        if (state.signature !== signature) {
          state.signature = signature;
          callbacks.current.status({ phase, productId: id, displayProductId: id, message });
        }
        if (state.readySignature !== signature) {
          state.readySignature = signature;
          live.onReady?.({ id, ready: phase === 'ready', error: error?.message || '' });
        }
      }
    };
    const apply = () => {
      if (state.disposed) return;
      const { showroom: live, options: gate, size: bounds } = latest.current;
      const layout = live?.layout || referenceLayout.current;
      const aspect = bounds.width / Math.max(1, bounds.height);
      const sample = sampleIntro();
      // Reduced motion keeps the settled model position and fades the
      // compositor output; authored GLB materials are never changed.
      const studio = gate.reduced && sample.studio > 0 ? 1 : sample.studio;
      if (live && state.inspect && state.inspectedId !== live.committedId) state.inspect = false;
      if (!studioActionsAvailable25(sample) || latest.current.options.failureRef.current) {
        if (state.inspect) debug({ event: 'suspended', progress: sample.progress, permitted: permitted() });
        state.inspect = false;
      }
      controls.enabled = state.inspect && permitted();
      gl.domElement.style.touchAction = controls.enabled ? 'none' : 'pan-y';
      if (!state.inspect) {
        camera.position.set(0, 0, 10); controls.target.set(0, 0, 0);
        camera.fov = 36; camera.near = .01; camera.far = 100;
        camera.lookAt(controls.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      }
      // The statement owns its DOM presentation. This scene only receives the
      // carousel entrance fraction after the complete sentence has left.
      const poses = [];
      const getAuthored = entry => {
        let authoredView = authoredViews.get(entry);
        if (!authoredView) {
          const product = live?.products.find(item => item.id === entry.id);
          const view = shelfPose25(entry.asset, entry.descriptor, product);
          authoredView = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(
            new THREE.Vector3(...view.position), new THREE.Vector3(...view.target), new THREE.Vector3(0, 1, 0))).invert();
          authoredViews.set(entry, authoredView);
        }
        return authoredView;
      };
      const getCorners = entry => {
        let corners = showroomCorners.get(entry);
        if (!corners) {
          const fit = entry.asset.presentation;
          const matrix = new THREE.Matrix4().makeTranslation(...fit.center)
            .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...fit.rotation, 'XYZ')))
            .multiply(new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale))
            .multiply(new THREE.Matrix4().makeTranslation(...fit.offset));
          const box = entry.asset.measured.box, origin = new THREE.Vector3(...entry.descriptor.center);
          corners = [];
          for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
            corners.push(new THREE.Vector3(x, y, z).applyMatrix4(matrix).sub(origin).applyQuaternion(getAuthored(entry)).toArray());
          }
          showroomCorners.set(entry, corners);
        }
        return corners;
      };
      registry.showroomComposite = !!live && sample.studio > 0 && !state.inspect;
      if (live && sample.studio > 0) {
        const slots = state.inspect ? [{ index: live.products.findIndex(product => product.id === live.committedId), offset: 0 }]
          : showroomSlots25(live.progress.current, live.products.length);
        for (const slot of slots) {
          const product = live.products[slot.index], entry = product && registry.entries.get(product.id);
          if (!product || !entry) continue;
          const pose = { ...showroomPose25(slot.offset, getCorners(entry), aspect, studio, layout || undefined, live.products.length), rotation: [0, 0, 0], showroom: true };
          if (gate.reduced) pose.opacity *= sample.studio;
          const index = poses.findIndex(([id]) => id === product.id);
          if (index >= 0) poses[index] = [product.id, pose]; else poses.push([product.id, pose]);
        }
        if (state.inspect) for (const tuple of poses) if (tuple[0] !== live.committedId) tuple[1] = { ...tuple[1], visible: false };
      }
      const selected = new Set(poses.map(([id]) => id));
      for (const entry of registry.entries.values()) { entry.showroom = null; if (!selected.has(entry.id)) entry.root.visible = false; }
      const diagnostic = [];
      for (const [id, pose] of poses) {
        const entry = registry.entries.get(id);
        if (!entry) { diagnostic.push({ id, ready: false, visible: false, rendered: false }); continue; }
        const scale = pose.scale;
        entry.root.rotation.set(...pose.rotation); entry.root.scale.setScalar(scale);
        const authoredView = getAuthored(entry);
        entry.root.quaternion.multiply(authoredView);
        // Align the measured authored centre, not a guessed model origin.
        offset.fromArray(entry.descriptor.center).multiplyScalar(scale).applyEuler(entry.root.rotation);
        entry.root.position.fromArray(pose.position).sub(offset);
        entry.root.visible = pose.visible; entry.root.updateMatrixWorld(true);
        entry.showroom = pose.showroom ? pose : null;
        if (pose.showroom && state.inspect && entry.id === live.committedId) {
          // Responsive fitting updates the model on every mode. Preserve the
          // customer's orbit and relative zoom while following its new center.
          offset.copy(camera.position).sub(controls.target);
          if (state.inspectScale > 0) offset.multiplyScalar(pose.scale / state.inspectScale);
          controls.target.fromArray(pose.position); camera.position.copy(controls.target).add(offset);
          camera.lookAt(controls.target); camera.updateMatrixWorld(true); state.inspectScale = pose.scale;
        }
        if (import.meta.env.VITE_EXPERIENCE_TESTS === 'true') {
          center.fromArray(entry.descriptor.center).applyMatrix4(entry.root.matrixWorld);
          projected.copy(center).project(camera);
          let corners = diagnosticBounds.get(entry);
          if (!corners) {
            const fit = entry.asset.presentation;
            const matrix = new THREE.Matrix4().makeTranslation(...fit.center)
              .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...fit.rotation, 'XYZ')))
              .multiply(new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale))
              .multiply(new THREE.Matrix4().makeTranslation(...fit.offset));
            const box = entry.asset.measured.box.clone().applyMatrix4(matrix);
            corners = [];
            for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
              corners.push(new THREE.Vector3(x, y, z).sub(new THREE.Vector3(...entry.descriptor.center)).divideScalar(entry.descriptor.radius).toArray());
            }
            diagnosticBounds.set(entry, corners); localBoundsById[id] = corners;
            const host = gl.domElement.closest('.s25-stage-canvas');
            if (host) host.dataset.galleryLocalBounds = JSON.stringify(localBoundsById);
          }
          // Conservative projected bounds of the actual authored GLB box;
          // diagnostic only, never used to replace/mutate source geometry.
          let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
          for (const point of corners) {
            offset.fromArray(point).multiplyScalar(pose.scale).applyQuaternion(entry.root.quaternion).add(center).project(camera);
            const x = (offset.x + 1) / 2, y = (1 - offset.y) / 2;
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
          }
          diagnostic.push({ id, uuid: entry.root.uuid, ready: true, visible: entry.root.visible, rendered: entry.rendered,
            position: center.toArray(), rotation: entry.root.rotation.toArray().slice(0, 3), radius: pose.scale,
            projected: [(projected.x + 1) / 2, (1 - projected.y) / 2, projected.z],
            bounds: { left, right, top, bottom }, entry: pose.entry, exit: pose.exit,
            phase: pose.phase || 'studio', timelinePhase: sample.phase });
          if (pose.showroom) Object.assign(diagnostic[diagnostic.length - 1], { showroom: true, scale, blur: pose.blur, opacity: pose.opacity, offset: pose.offset,
            bounds: projectShowroomBounds25(getCorners(entry), pose, aspect) });
        }
      }
      if (import.meta.env.VITE_EXPERIENCE_TESTS === 'true') {
        gl.domElement.dataset.spatialCamera25 = JSON.stringify({ position: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov });
        const host = gl.domElement.closest('.s25-stage-canvas');
        if (host) {
          host.dataset.galleryModels = JSON.stringify(diagnostic); host.dataset.galleryDrawCalls = String(gl.info.render.calls);
          host.dataset.showroomModels = JSON.stringify(diagnostic.filter(item => item.showroom));
          host.dataset.showroomInspect = String(state.inspect);
          host.dataset.showroomRegistryCount = String(registry.entries.size);
          host.dataset.showroomCameraOwner = state.inspect ? 'inspect' : live && sample.studio > 0 ? 'carousel' : 'statement';
          if (layout) { host.dataset.showroomDisplayRect = JSON.stringify(layout.rect); host.dataset.showroomTier = layout.tier; host.dataset.showroomReference = JSON.stringify({ width: layout.width, height: layout.height, center: layout.center, model: layout.model, step: layout.step }); }
        }
      }
      report();
    };
    const update = () => { report(); if (permitted()) { apply(); invalidate(); } };
    const changed = () => invalidate();
    controls.addEventListener('change', changed);
    const unsubscribe = registry.subscribe(update), stopProgress = intro?.progress.subscribe(update), stopShowroom = showroom?.progress.subscribe(update);
    const visibility = () => { state.inspect = false; controls.enabled = false; invalidate(); };
    document.addEventListener('visibilitychange', visibility);
    const manual = action => {
      debug({ event: 'manual', progress: sampleIntro().progress, permitted: permitted(),
        active: latest.current.options.active, blocked: latest.current.options.blocked, hidden: document.hidden, failed: latest.current.options.failureRef.current });
      if (!permitted() || !studioActionsAvailable25(sampleIntro())) return;
      if (!state.inspect) {
        const bounds = latest.current.size;
        const live = latest.current.showroom, entry = live && registry.entries.get(live.committedId);
        if (!live || !entry?.rendered || !showroomCorners.has(entry)) return;
        const pose = showroomPose25(0, showroomCorners.get(entry), bounds.width / Math.max(1, bounds.height), 1, live.layout || referenceLayout.current || undefined);
        controls.target.fromArray(pose.position); camera.lookAt(controls.target); camera.updateMatrixWorld(true);
        state.inspectScale = entry ? pose.scale : 0;
      }
      state.inspect = true; state.inspectedId = latest.current.showroom?.committedId || ''; controls.enabled = true; gl.domElement.style.touchAction = 'none'; action(); invalidate();
    };
    const reset = () => { state.inspect = false; apply(); invalidate(); };
    const orbit = amount => manual(() => {
      offset.copy(camera.position).sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), amount);
      camera.position.copy(controls.target).add(offset); camera.lookAt(controls.target); camera.updateMatrixWorld(true);
    });
    const api = { reset, orbit, rotate: orbit, pauseRotation() {},
      setInspect(value) { if (!value) reset(); else manual(() => {}); },
      zoom(factor) { if (!(factor > 0) || !Number.isFinite(factor)) return; manual(() => {
        offset.copy(camera.position).sub(controls.target); offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, 3, 16));
        camera.position.copy(controls.target).add(offset); camera.lookAt(controls.target); camera.updateMatrixWorld(true);
      }); } };
    apiRef.current = api; engine.current = { apply, reset }; update();
    return () => {
      state.disposed = true; unsubscribe(); stopProgress?.(); stopShowroom?.(); document.removeEventListener('visibilitychange', visibility);
      controls.removeEventListener('change', changed); controls.dispose(); gl.domElement.style.touchAction = 'pan-y';
      if (apiRef.current === api) apiRef.current = null; engine.current = null;
      registry.showroomComposite = false;
      // Hand the original station geometry back to the existing product director.
      for (const entry of registry.entries.values()) {
        entry.root.position.fromArray(entry.station); entry.root.rotation.set(0, 0, 0); entry.root.scale.setScalar(1); entry.root.visible = false;
      }
    };
  }, [camera, gl, registry, callbacks, apiRef, invalidate, intro?.progress, intro?.sample, showroom?.progress]);
  useLayoutEffect(() => {
    if (!showroom) return;
    const canvas = gl.domElement, page = canvas.closest('[data-studio="spatial25"]'), panel = page?.querySelector('[data-carousel-panel]');
    const header = document.querySelector('[data-studio-shellheader]');
    const measure = () => {
      // Height and bottom anchoring are independent of the intro's translated
      // entrance. A moving bounding-rect top would fit the model below screen.
      const panelHeight = panel?.offsetHeight;
      const safeBottom = panel ? Number.parseFloat(getComputedStyle(panel).bottom) || 0 : 0;
      referenceLayout.current = showroomReferenceLayout25({ width: size.width, height: size.height,
        panelHeight: panelHeight > 0 ? panelHeight : undefined, safeBottom,
        headerBottom: header?.offsetHeight || (size.width <= 600 ? 60 : 64) });
      engine.current?.apply(); invalidate();
    };
    const observer = new ResizeObserver(measure); observer.observe(canvas); if (panel) observer.observe(panel);
    if (header) observer.observe(header);
    // Geometry variables change only on the DOM surface's resize pass. Palette
    // updates live on the page root and never trigger a layout read here.
    const surface = page?.querySelector('.showroom25'), styles = new MutationObserver(measure);
    if (surface) styles.observe(surface, { attributes: true, attributeFilter: ['style'] });
    measure(); return () => { observer.disconnect(); styles.disconnect(); };
  }, [gl, size.width, size.height, showroom?.progress, invalidate]);
  useLayoutEffect(() => { engine.current?.apply(); invalidate(); }, [size.width, size.height, options.active, options.blocked, options.reduced, showroom?.committedId, showroom?.products, invalidate]);
  useFrame(() => engine.current?.apply(), -1);
  return null;
}

/** The standalone preview keeps its existing station visibility contract. */
export function LegacyVisibility25({ registry, residents }) {
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const sync = () => {
      for (const entry of registry.entries.values()) {
        entry.root.position.fromArray(entry.station); entry.root.rotation.set(0, 0, 0); entry.root.scale.setScalar(1);
        entry.root.visible = residents.includes(entry.id);
      }
      invalidate();
    };
    const unsubscribe = registry.subscribe(sync); sync(); return unsubscribe;
  }, [registry, residents, invalidate]);
  return null;
}
