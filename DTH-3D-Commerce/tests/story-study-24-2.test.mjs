import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { presentationFromBounds21 } from '../frontend/src/shop/presentation21/presentationMath21.mjs';
import { defaultPresentation21 } from '../shared/productPresentation21.mjs';
import { storyStudyCorners242, storyStudyPose242 } from '../frontend/src/experience/story22s/storyStudy242.logic.mjs';

function setup(bounds, settings = {}) {
  const center = bounds.min.map((axis, i) => (axis + bounds.max[i]) / 2);
  const radius = Math.hypot(...bounds.max.map((axis, i) => axis - center[i]));
  return presentationFromBounds21(bounds, { scale: 1.35 / radius, offset: center.map(axis => -axis) }, {
    ...defaultPresentation21('/models/ai-products/test.glb'), ...settings,
  });
}

const x1rBounds = { min: [-.9521, -.4385, -.2403], max: [.9511, .4376, .2379] };
const tallBounds = { min: [-.26, -1.217, -.28], max: [.485, 1.177, .28] };

function project(presentation, corners, aspect, progress, zoom) {
  const view = new PerspectiveCamera(presentation.camera.fov, aspect, .05, 250);
  const pose = storyStudyPose242(presentation.camera, corners, aspect, progress, zoom);
  view.position.fromArray(pose.position);
  view.lookAt(...pose.target);
  view.updateMatrixWorld(true);
  return corners.map(point => new Vector3().fromArray(point).project(view));
}

test('measured product corners remain inside the frustum throughout the Story study', () => {
  for (const bounds of [x1rBounds, tallBounds]) {
    const presentation = setup(bounds, { rotationDeg: [20, -35, 15], offset: [.18, -.15, .14], scale: 1.25 });
    const corners = storyStudyCorners242(presentation);
    for (const aspect of [.72, 1.17, 2.02]) {
      for (let frame = 0; frame <= 20; frame++) {
        const projected = project(presentation, corners, aspect, frame / 20, 1.25);
        assert.ok(projected.every(p => Math.abs(p.x) <= .941 && Math.abs(p.y) <= .941 && Math.abs(p.z) < 1));
      }
    }
  }
});

test('the Detail view uses a tighter projection than Form across mobile and desktop', () => {
  const presentation = setup(x1rBounds);
  const corners = storyStudyCorners242(presentation);
  for (const aspect of [.78, 1.17, 1.65]) {
    const edge = points => Math.max(...points.flatMap(p => [Math.abs(p.x), Math.abs(p.y)]));
    const form = edge(project(presentation, corners, aspect, .12, 1));
    const detail = edge(project(presentation, corners, aspect, .84, 1));
    assert.ok(detail > form + .12);
  }
});
