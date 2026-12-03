import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.js';
import { createPrimitives } from '../src/render/primitives.mjs';
import { batchVessel } from '../src/render/scene-batch.mjs';
import {
  buildSeaVessel,
  seaTypeOf,
  liveryOf,
  SEA_TYPES,
  SEA_LABELS,
  HULLS,
} from '../src/render/sea-vessel.mjs';

globalThis.document ??= {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      measureText: () => ({ width: 10 }),
      fillText() {},
      strokeText() {},
      fillRect() {},
      createRadialGradient: () => ({ addColorStop() {} }),
    }),
  }),
};

const build = (type, length, beam, color = '#3a6ea5') => {
  const scene = new T.Scene(),
    g = buildSeaVessel(createPrimitives(scene), { type, length, beam, color });
  scene.add(g);
  return g;
};
const bounds = (g) => {
  g.updateMatrixWorld(true);
  return new T.Box3().setFromObject(g);
};

test('elk zeeschip past op zijn eigen maat: lengte, breedte en een romp die blijft drijven', () => {
  for (const type of SEA_TYPES) {
    const L = type === 'tug' ? 32 : type === 'ferry' ? 52 : 200,
      B = type === 'tug' ? 10 : type === 'ferry' ? 8 : 26;
    const g = build(type, L, B),
      box = bounds(g),
      size = box.getSize(new T.Vector3());
    // De romp blijft binnen de maat die de kaart opgeeft: die maat stuurt ook de
    // botsingen en de ligplaats (VESSEL_RULES.md), dus hij mag er niet buiten steken.
    assert.ok(size.z <= L + 0.5, `${type} lengte ${size.z.toFixed(1)} ≤ ${L}`);
    assert.ok(size.z > L * 0.9, `${type} vult zijn lengte (${size.z.toFixed(1)})`);
    // Alleen de brugvleugels mogen buiten de breedte uitsteken, zoals op een echt schip.
    assert.ok(size.x <= B * 1.25, `${type} breedte ${size.x.toFixed(1)} ≤ ${B} + vleugels`);
    assert.ok(size.x > B * 0.8, `${type} vult zijn breedte (${size.x.toFixed(1)})`);
    assert.ok(box.min.y < 0 && box.min.y > -B, `${type} heeft een onderwaterschip`);
    assert.ok(box.max.y > B * HULLS[type].fb, `${type} steekt boven water uit`);
    assert.ok(Number.isFinite(g.userData.mastHeight), `${type} draagt een toplicht`);
    assert.ok(SEA_LABELS[type], `${type} heeft een naam op de boeg`);
  }
});

test('een schip is licht genoeg voor een telefoon en wordt in één keer getekend', () => {
  for (const type of SEA_TYPES) {
    const g = batchVessel(build(type, type === 'tug' ? 32 : 250, type === 'tug' ? 10 : 26));
    let triangles = 0,
      batched = 0,
      loose = 0;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      assert.ok([...p.array].every(Number.isFinite), `${type} heeft eindige punten`);
      triangles += (o.geometry.index?.count || p.count) / 3;
      if (o.name === 'batched-vessel') batched++;
      else loose++;
    });
    assert.ok(triangles < 12000, `${type} ${Math.round(triangles)} driehoeken`);
    assert.equal(batched, 1, `${type} in één tekenbeurt`);
    // Alleen de navigatielichten blijven los: die gloeien en horen niet in de batch.
    assert.ok(loose <= 2, `${type} heeft ${loose} losse delen`);
  }
});

test('de kaart kiest het model uit naam en maat, binnenvaart wordt een aak', () => {
  assert.equal(seaTypeOf({ name: 'MT WAALHAVEN', length: 240, beam: 26 }), 'tanker');
  assert.equal(seaTypeOf({ name: 'MV EEMHAVEN', length: 240, beam: 26 }), 'container');
  assert.equal(seaTypeOf({ name: 'MV KRALINGEN', length: 220, beam: 26 }), 'bulk');
  assert.equal(seaTypeOf({ name: 'MS HEMBRUG', length: 115, beam: 26 }), 'coaster');
  assert.equal(seaTypeOf({ name: 'MT MAASSLUIS', length: 115, beam: 26 }), 'tanker');
  assert.equal(seaTypeOf({ name: 'SLB ASSIST', length: 32, beam: 8, tug: true }), 'tug');
  assert.equal(seaTypeOf({ name: 'SPIDO', length: 52, beam: 8, shuttle: true }), 'ferry');
  assert.equal(seaTypeOf({ name: 'RONDVAART 1', length: 120, beam: 10 }), 'ferry');
  // Lang en smal: een binnenvaartschip, geen kustvaarder met een kraan erop.
  assert.equal(seaTypeOf({ name: 'MS VOLHARDING', length: 110, beam: 11.4 }), 'coaster');
  const aak = build('coaster', 110, 11.4),
    kust = build('coaster', 115, 18);
  const top = (g) => bounds(g).max.y;
  assert.ok(top(aak) < top(kust), 'de aak houdt een vlak dek, de kustvaarder krijgt haar kraan');
  assert.equal(seaTypeOf({}), 'bulk', 'zonder gegevens een gewoon vrachtschip');
});

test('dezelfde romp in een andere kleur is een ander schip', () => {
  const a = liveryOf('#c0392b', 'bulk'),
    b = liveryOf('#1f4e79', 'bulk');
  assert.notEqual(a.hull, b.hull);
  assert.notEqual(a.funnel, b.funnel, 'de schoorsteen volgt de rederijkleur');
  assert.equal(a.under, b.under, 'het onderwaterschip blijft antifouling');
  assert.equal(a.boot, b.boot, 'en de boottopping zwart');
  // De tanker krijgt een ander dek dan een vrachtschip, bij dezelfde rompkleur.
  assert.notEqual(liveryOf('#c0392b', 'tanker').deck, a.deck);
  for (const value of Object.values(a)) assert.match(value, /^#[0-9a-f]{6}$/i);
});
