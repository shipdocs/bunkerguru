import * as T from '../../vendor/three.js';
import { nearestQuay, MAP } from '../maps/index.mjs';
import { mooredWait } from '../game/simulation.mjs';
import { sideOf } from '../game/vessel-equipment.mjs';
import { createPrimitives } from './primitives.mjs';
import { batchVessel } from './scene-batch.mjs';

const DECK = 2.67;
const BOOTS = '#26323a';
const OVERALL = '#283d53';
const REFLECTIVE = '#d5dcc8';

function worker(name, jacket, helmet, tool) {
  const root = new T.Group();
  root.name = name;
  const { box, mesh } = createPrimitives(root);
  const torso = new T.Group();
  box(0.45, 0.53, 0.27, jacket, 0, 0.97, 0, torso);
  box(0.455, 0.055, 0.28, REFLECTIVE, 0, 0.86, 0, torso);
  box(0.29, 0.12, 0.035, OVERALL, 0, 1.02, 0.143, torso);
  box(0.23, 0.23, 0.22, '#b88164', 0, 1.34, 0, torso);
  mesh(new T.SphereGeometry(0.155, 10, 6), helmet, 0, 1.47, 0, torso);
  box(0.32, 0.035, 0.32, helmet, 0, 1.435, -0.035, torso);
  if (tool === 'torch') box(0.25, 0.22, 0.075, '#243843', 0, 1.35, -0.136, torso);
  if (tool === 'valve') box(0.07, 0.16, 0.06, '#293236', -0.12, 1.09, -0.15, torso);
  batchVessel(torso);
  root.add(torso);

  const arms = [],
    legs = [];
  for (const side of [-1, 1]) {
    const arm = new T.Group();
    box(0.13, 0.35, 0.14, jacket, 0, -0.16, 0, arm);
    box(0.132, 0.06, 0.144, REFLECTIVE, 0, -0.27, 0, arm);
    box(0.13, 0.12, 0.15, BOOTS, 0, -0.38, 0, arm);
    if (side > 0) {
      if (tool === 'torch') box(0.06, 0.24, 0.06, '#a98e62', 0, -0.45, -0.065, arm);
      if (tool === 'clipboard') box(0.24, 0.31, 0.035, '#e1d7bc', 0, -0.39, -0.13, arm);
    }
    batchVessel(arm);
    arm.position.set(side * 0.27, 1.12, 0);
    torso.add(arm);
    arms.push(arm);

    const leg = new T.Group();
    box(0.16, 0.59, 0.17, OVERALL, 0, -0.3, 0, leg);
    box(0.17, 0.06, 0.18, REFLECTIVE, 0, -0.51, 0, leg);
    box(0.17, 0.14, 0.28, BOOTS, 0, -0.625, -0.047, leg);
    batchVessel(leg);
    leg.position.set(side * 0.12, 0.7, 0);
    root.add(leg);
    legs.push(leg);
  }
  return { root, torso, arms, legs };
}

export function createDeckCrew(boat, { length, beam }) {
  const root = new T.Group();
  root.name = 'Dekploegen';
  root.visible = false;
  boat.add(root);
  const yard = [
    worker('Lasser', '#c95b2b', '#a94b26', 'torch'),
    worker('Werfmonteur', '#e39335', '#f4c450', 'clipboard'),
  ];
  const bunker = [
    worker('Slangbediener', '#cc6726', '#f6c44e', 'valve'),
    worker('Dekmaat', '#bccc49', '#f2eee1', 'clipboard'),
  ];

  const weld = new T.Group();
  weld.name = 'Lasboog en vonken';
  const glow = new T.Mesh(
    new T.SphereGeometry(0.13, 10, 6),
    new T.MeshBasicMaterial({ color: '#b7e9ff' }),
  );
  const sparkCount = 20;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(sparkCount * 6), 3);
  positions.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const sparks = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ color: '#ffc16e', transparent: true, opacity: 0.9 }),
  );
  sparks.frustumCulled = false;
  weld.add(glow, sparks);
  let mode = '',
    side = 1,
    elapsed = 0;

  function update(s, dt, customer) {
    const next =
      s.phase === 'bunker' && customer
        ? 'bunker'
        : MAP.id !== 'training' && s.damage > 0 && s.gold > 0 && mooredWait(s)?.yard
          ? 'yard'
          : '';
    root.visible = !!next;
    if (next !== mode) {
      mode = next;
      elapsed = 0;
      root.clear();
      if (mode === 'bunker') {
        root.add(...bunker.map(({ root: person }) => person));
        side = sideOf(s, customer);
      }
      if (mode === 'yard') {
        root.add(...yard.map(({ root: person }) => person), weld);
        const quay = nearestQuay(s.x, s.z);
        side = quay ? sideOf(s, { shipX: quay.x, shipZ: quay.z }) : 1;
      }
    }
    if (!mode) return;
    elapsed += dt;
    const atYard = mode === 'yard';
    const team = atYard ? yard : bunker;
    const walk = Math.max(0, 1 - elapsed / 0.85);
    for (const [i, { root: person, torso, arms, legs }] of team.entries()) {
      const along = atYard ? -0.23 : -0.1;
      const station = length * along + (i ? 2.8 : 0.8);
      const kneel = atYard && i === 0 ? 1 - walk : 0;
      const stride = Math.sin(elapsed * 16 + i) * Math.min(1, walk * 5);
      const reach = 0.5 + 0.18 * Math.sin(elapsed * 6 + i);
      person.position.set(
        side * beam * (i ? 0.33 : 0.41),
        DECK,
        station + walk * (i ? 1.85 : -1.65),
      );
      person.rotation.y = walk ? (i ? 0 : Math.PI) : (-side * Math.PI) / 2;
      torso.position.y = Math.abs(stride) * 0.045 - kneel * 0.18;
      torso.rotation.x = -kneel * 0.24;
      for (let j = 0; j < 2; j++) {
        const swing = j ? stride : -stride;
        arms[j].rotation.x = swing * 0.52 + reach * (1 - walk) * (j ? 1.6 : 1.05);
        legs[j].rotation.x = -swing * 0.55 + kneel * (j ? 0.37 : -0.23);
      }
    }
    const burst = (elapsed - 0.85) % 1.8;
    weld.visible = atYard && !walk && burst < 1.28;
    if (!weld.visible) return;
    weld.position.set(side * beam * 0.46, DECK + 0.29, -length * 0.23 + 0.8);
    glow.scale.setScalar(0.8 + 0.2 * Math.sin(burst * 19));
    for (let i = 0; i < sparkCount; i++) {
      const phase = (burst * 2.4 + i / sparkCount) % 1;
      const drift = Math.sin(i * 2.4),
        spray = Math.cos(i * 2.4) * 0.65,
        y = phase * (1.1 + (i % 5) * 0.11) - phase * phase * 1.18;
      positions.setXYZ(i * 2, drift * phase * 0.68, y, spray * phase);
      positions.setXYZ(i * 2 + 1, drift * (phase + 0.1) * 0.68, y - 0.04, spray * (phase + 0.1));
    }
    positions.needsUpdate = true;
  }
  return { update };
}
