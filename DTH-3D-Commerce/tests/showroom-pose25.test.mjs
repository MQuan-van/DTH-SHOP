import test from 'node:test';
import assert from 'node:assert/strict';
import { fitShowroomCorners25, projectShowroomBounds25, showroomIndex25, showroomPose25, showroomReferenceLayout25, showroomSlots25, SHOWROOM_LAYOUT25 } from '../frontend/src/experience/studio25Preview/showroom-pose25.mjs';

const corners = (x, y, z) => [-x, x].flatMap(a => [-y, y].flatMap(b => [-z, z].map(c => [a, b, c])));
const almost = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('carousel windows are unique and bounded for every supported collection size', () => {
  assert.deepEqual(showroomSlots25(0, 0), []);
  assert.deepEqual(showroomSlots25(32.71, 1), [{ index: 0, offset: 0 }]);
  for (let count = 2; count <= 40; count++) for (const progress of [-40.9, -1, -.25, 0, .25, .5, .9999, 1, count - .2, count, count + .2]) {
    const slots = showroomSlots25(progress, count);
    assert.equal(new Set(slots.map(slot => slot.index)).size, slots.length);
    assert.ok(slots.length <= Math.min(count, Number.isInteger(progress) ? 3 : 4));
    assert.ok(slots.every(slot => slot.index >= 0 && slot.index < count && Math.abs(slot.offset) <= 2));
    assert.ok(slots.some(slot => slot.index === showroomIndex25(Math.round(progress), count)));
  }
});

test('last-to-first travel and negative/reversed drag retain continuous physical positions', () => {
  for (const count of [4, 5, 12]) {
    const near = showroomSlots25(count - 1e-6, count), after = showroomSlots25(count + 1e-6, count);
    for (const index of [count - 1, 0, 1]) {
      almost(near.find(slot => slot.index === index).offset, after.find(slot => slot.index === index).offset, .000003);
    }
    const left = showroomSlots25(-.37, count), right = showroomSlots25(count - .37, count);
    for (const slot of left) almost(slot.offset, right.find(other => other.index === slot.index).offset);
  }
});

test('portrait shocks, wide wheels and deep bounds fit both display rectangle axes', () => {
  const shapes = [corners(.14, 3.8, .28), corners(4.2, .6, .8), corners(1.2, 1.5, 2.8)];
  for (const aspect of [390 / 844, 844 / 390, 16 / 9, 1, .25]) for (const shape of shapes) {
    const pose = showroomPose25(0, shape, aspect), bounds = projectShowroomBounds25(shape, pose, aspect);
    const rect = aspect < 1 ? SHOWROOM_LAYOUT25.mobile : SHOWROOM_LAYOUT25.desktop;
    assert.ok(bounds.left >= rect.left && bounds.right <= rect.right, JSON.stringify({ aspect, bounds, rect }));
    assert.ok(bounds.top >= rect.top && bounds.bottom <= rect.bottom, JSON.stringify({ aspect, bounds, rect }));
    assert.equal(pose.blur, 0); assert.equal(pose.opacity, 1);
  }
});

test('neighbor treatment comes from the same continuous progress and center stays sharp', () => {
  const shape = corners(.5, 2, .3), center = showroomPose25(0, shape, 16 / 9), side = showroomPose25(1, shape, 16 / 9);
  almost(side.scale / center.scale, .596774);
  assert.ok(side.position[0] > center.position[0]); almost(side.position[1], center.position[1]);
  almost(side.blur, SHOWROOM_LAYOUT25.neighborBlur); almost(side.opacity, SHOWROOM_LAYOUT25.neighborOpacity);
  assert.equal(showroomPose25(1.7, shape, 16 / 9).opacity, 0);
  for (const offset of [-1, -.5, 0, .5, 1]) {
    const a = showroomPose25(offset - 1e-7, shape, .5), b = showroomPose25(offset + 1e-7, shape, .5);
    for (const key of ['scale', 'opacity', 'blur']) almost(a[key], b[key], .00001);
    a.position.forEach((value, index) => almost(value, b.position[index], .00001));
  }
});

test('measured panel height reserves a terminal viewport budget instead of page tail space', () => {
  const layout = showroomReferenceLayout25({ width: 1440, height: 900, panelHeight: 172, headerBottom: 88, safeBottom: 34 });
  assert.equal(layout.tier, 'wide'); assert.equal(layout.center.x, 720);
  assert.equal(layout.panel.top, 694); assert.equal(layout.panel.height, 172); assert.equal(layout.panel.bottom, 34);
  assert.equal(layout.toolbar.top, layout.panel.top - 52);
  assert.ok(layout.headline.top > layout.headerBottom);
  assert.ok(layout.model.ground < layout.toolbar.top);
  assert.equal(layout.arrows.diameter, 44);
  assert.equal(layout.arrows.y, layout.center.y);
  const shorterPanel = showroomReferenceLayout25({ width: 1440, height: 900, panelHeight: 144, headerBottom: 88, safeBottom: 34 });
  assert.ok(shorterPanel.model.height > layout.model.height);
  assert.equal(shorterPanel.panel.top - layout.panel.top, 28);
});

test('reference tiers depend on aspect and short landscape, independently of phone width', () => {
  assert.equal(showroomReferenceLayout25({ width: 1100, height: 1000 }).tier, 'tall');
  assert.equal(showroomReferenceLayout25({ width: 850, height: 600 }).tier, 'short');
  assert.equal(showroomReferenceLayout25({ width: 1440, height: 500 }).tier, 'short');
  assert.equal(showroomReferenceLayout25({ width: 1200, height: 800 }).tier, 'wide');
  for (const [width, height] of [[1440, 900], [1366, 768], [844, 390], [568, 320], [1100, 1000], [390, 844], [390, 667], [320, 568]]) {
    const config = showroomReferenceLayout25({ width, height });
    assert.equal(config.panel.top + config.panel.height + config.panel.bottom, height);
    assert.ok(config.toolbar.top >= config.headerBottom, `${width}×${height} controls touch header`);
    assert.ok(config.headline.left >= 0 && config.headline.left + config.headline.width <= width);
    assert.ok(config.headline.top >= config.headerBottom);
    assert.ok(config.arrows.leftX >= 22 && config.arrows.rightX <= width - 22);
    assert.ok(config.arrows.y >= config.headerBottom + 22 && config.arrows.y + 22 <= config.panel.top);
    assert.ok(config.model.width > 0 && config.model.height > 0);
    for (const shape of [corners(.14, 3.8, .28), corners(4.2, .6, .8), corners(1.2, 1.5, 2.8)]) {
      const pose = showroomPose25(0, shape, width / height, 1, config), b = projectShowroomBounds25(shape, pose, width / height);
      assert.ok(b.left >= config.rect.left && b.right <= config.rect.right);
      assert.ok(b.top >= config.rect.top && b.bottom <= config.rect.bottom);
      assert.ok(b.bottom * height < config.toolbar.top, `${width}×${height} model overlaps controls or product panel`);
      assert.ok(b.top * height >= config.headerBottom, `${width}×${height} model touches the header`);
    }
  }
});

test('narrow real parts retain an edge peek without borrowing the bike aspect ratio', () => {
  const config = showroomReferenceLayout25({ width: 390, height: 844 }), shape = corners(.14, 3.8, .28);
  for (const offset of [-1, 1]) {
    const pose = showroomPose25(offset, shape, 390 / 844, 1, config), b = projectShowroomBounds25(shape, pose, 390 / 844);
    assert.ok(offset < 0 ? b.left < 0 && b.right > 0 : b.left < 1 && b.right > 1, JSON.stringify(b));
    assert.equal(pose.opacity, 1); assert.equal(pose.blur, 4.5);
  }
});

test('the existing intro tail fraction controls reversible entry without another clock', () => {
  const shape = corners(.7, 2, .3), settled = showroomPose25(0, shape, 16 / 9, 1);
  const initial = showroomPose25(0, shape, 16 / 9, 0), middle = showroomPose25(0, shape, 16 / 9, .5);
  assert.equal(initial.visible, false); assert.equal(middle.visible, true);
  assert.ok(initial.position[1] < middle.position[1] && middle.position[1] < settled.position[1]);
  almost(middle.position[1], (initial.position[1] + settled.position[1]) / 2);
  almost(initial.scale, settled.scale); assert.deepEqual(showroomPose25(0, shape, 16 / 9, .5), middle);
});

test('two- and three-product side-choice seams are fully transparent', () => {
  const shape = corners(.7, 2, .3);
  for (const [count, boundary] of [[2, 1], [3, 1.5]]) {
    assert.equal(showroomPose25(-boundary, shape, 1.7, 1, undefined, count).opacity, 0);
    assert.equal(showroomPose25(boundary, shape, 1.7, 1, undefined, count).opacity, 0);
  }
});

test('invalid dimensions and malformed progress fail before scene mutation', () => {
  assert.throws(() => showroomSlots25(NaN, 4), /progress/);
  assert.throws(() => showroomSlots25(0, -1), /progress/);
  assert.throws(() => fitShowroomCorners25(corners(1, 1, 1), 0, SHOWROOM_LAYOUT25.desktop), /bounds/);
  assert.throws(() => showroomPose25(0, [], 1), /bounds/);
});
