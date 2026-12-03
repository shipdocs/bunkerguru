import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from '../vendor/three.js';
import { createCameraController } from '../src/render/camera-controller.mjs';
import { bridgeLabelScale } from '../src/render/primitives.mjs';
import {
  nextCamera,
  followElevation,
  cameraPose,
  bridgeEye,
  bridgeDir,
} from '../src/render/camera.mjs';
test('follow camera stays astern and aims forward at all headings', () => {
  for (const h of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 5.9]) {
    const s = { x: 35, z: 80, h, u: 4 },
      p = cameraPose(s, 'follow', 1.8, 0.65, 160),
      f = { x: Math.sin(h), z: -Math.cos(h) };
    assert((p.position.x - s.x) * f.x + (p.position.z - s.z) * f.z < 0);
    assert((p.focus.x - s.x) * f.x + (p.focus.z - s.z) * f.z > 0);
    assert(Math.abs((p.position.x - s.x) * -f.z + (p.position.z - s.z) * f.x) < 1e-10);
    assert(p.position.y > 40);
  }
});
test('follow framing rises near the quay', () => {
  assert(followElevation({ d: 12 }) > followElevation(null));
  assert.equal(followElevation({ d: 150 }), followElevation(null));
});
test('follow controller stays on the centreline through turns and after other views', (t) => {
  const oldDocument = globalThis.document;
  globalThis.document = {};
  t.after(() => {
    if (oldDocument) globalThis.document = oldDocument;
    else delete globalThis.document;
  });
  const button = { setAttribute() {} };
  const canvas = { setPointerCapture() {} };
  const $ = (id) => (id === 'cam' ? button : id === 'world' ? canvas : {});
  const camera = new PerspectiveCamera(44, 1, 0.5, 6000);
  const ship = { x: 35, z: 80, h: 0, u: 3, v: 0 };
  const controller = createCameraController({
    $,
    camera,
    zoomLimits: { initial: 300, min: 160, max: 1400 },
    state: ship,
    toast() {},
    boat: new Group(),
  });
  function checkAlignment() {
    const rightX = Math.cos(ship.h),
      rightZ = Math.sin(ship.h);
    assert(
      Math.abs((camera.position.x - ship.x) * rightX + (camera.position.z - ship.z) * rightZ) <
        1e-10,
    );
    const aim = camera.getWorldDirection(new Vector3());
    assert(Math.abs(aim.x * rightX + aim.z * rightZ) < 1e-10);
  }
  for (const h of [0.2, 1.6, 3.13, -3.13, -2]) {
    Object.assign(ship, { h, x: ship.x + 2, z: ship.z - 1 });
    controller.update(ship, 1 / 60);
    checkAlignment();
  }
  canvas.onpointerdown({ clientX: 0, clientY: 0, pointerId: 1 });
  canvas.onpointermove({ clientX: 150, clientY: 20 });
  assert.equal(controller.mode, 'free');
  controller.update(ship, 1);
  button.onclick(); // top
  button.onclick(); // bridge
  controller.update(ship, 1 / 60);
  button.onclick(); // follow
  controller.update(ship, 1 / 60);
  assert.equal(controller.mode, 'follow');
  checkAlignment();
});
test('camera modes cycle and top/free do not look ahead', () => {
  assert.equal(nextCamera('follow'), 'free');
  assert.equal(nextCamera('free'), 'top');
  assert.equal(nextCamera('top'), 'bridge');
  assert.equal(nextCamera('bridge'), 'follow');
  for (const mode of ['free', 'top']) {
    const p = cameraPose({ x: 20, z: 40, h: 1, u: 4 }, mode, 0.6, 0.65, 100);
    assert.equal(p.focus.x, 20);
    assert.equal(p.focus.z, 40);
    if (mode === 'top') assert(p.position.y > 99);
  }
});

test('wheelhouse eye: behind the bow, in front of the window, above the deck', () => {
  const p = { length: 110, beam: 11 };
  const e = bridgeEye(p, 0);
  assert(e.z > 0 && e.z < 0.229 * 110, 'aft of midships, just forward of the window');
  assert(e.y > 3 + 3.4 && e.y < 3 + 5.8, 'standing height inside the wheelhouse');
  const port = bridgeEye(p, -1),
    stbd = bridgeEye(p, 1);
  assert(port.x < -5.5 && stbd.x > 5.5, 'wings outside the hull side');
  // Port wing looks to port (−x), starboard to +x; straight ahead is −z.
  assert(bridgeDir(port.yaw, 0).x < -0.8);
  assert(bridgeDir(stbd.yaw, 0).x > 0.8);
  assert(bridgeDir(0, 0).z < -0.99);
});

test('wheelhouse labels stay modest: never wider than their own size, small up close', () => {
  assert.equal(bridgeLabelScale(90, 100), 12); // a 90 m terminal board 100 m ahead
  assert.equal(bridgeLabelScale(40, 2000), 40);
  assert.equal(bridgeLabelScale(40, 5), 3);
});

test('follow camera auto-zoom: close in when slow, further out at speed', async () => {
  const { autoZoomFactor } = await import('../src/render/camera.mjs');
  assert(Math.abs(autoZoomFactor(0) - 0.6) < 1e-9);
  assert(Math.abs(autoZoomFactor(3) - 1) < 1e-9);
  assert(Math.abs(autoZoomFactor(20) - 1.3) < 1e-9);
  for (let v = 0; v < 8; v += 0.5) assert(autoZoomFactor(v + 0.5) >= autoZoomFactor(v));
  const { fresh, restore } = await import('../src/game/state.mjs');
  assert.equal(fresh().autoZoom, true);
  assert.equal(restore({ ...fresh(), autoZoom: false }).autoZoom, false);
});
