import * as T from '../../vendor/three.js';
import { hullOutline } from '../game/ship-profile.mjs';
import { batchVessel } from './scene-batch.mjs';
import { buildBunkerTanker } from './rival-tanker.mjs';
export function createShipFactory(scene, { mesh, box, cyl, beam, textSprite }) {
  // Low-poly hulls with decks, pipes, railings, accommodation and wheelhouse.
  function ship(length, width, color, tanker = false, playerProfile = null, opts = {}) {
    // Bunker boats (yours, the rivals', your fleet): the detailed Rotterdam tanker.
    if (tanker && playerProfile) {
      const t = buildBunkerTanker({ mesh, box, cyl, beam }, playerProfile, {
        color,
        name: opts.name,
      });
      batchVessel(t);
      scene.add(t);
      return t;
    }
    const g = new T.Group();
    const type = opts.type || (tanker ? 'inland-tanker' : 'bulk');
    const tug = type === 'tug',
      seaTanker = type === 'product-tanker',
      container = type === 'container',
      lowDeck = tanker || tug;
    g.userData.mastHeight = lowDeck ? 13 : 17;
    const sh = new T.Shape();
    sh.moveTo(-width * 0.4, length * 0.5);
    sh.lineTo(-width * 0.5, length * 0.38);
    sh.lineTo(-width * 0.5, -length * 0.32);
    sh.quadraticCurveTo(-width * 0.45, -length * 0.49, 0, -length * 0.5);
    sh.quadraticCurveTo(width * 0.45, -length * 0.49, width * 0.5, -length * 0.32);
    sh.lineTo(width * 0.5, length * 0.38);
    sh.lineTo(width * 0.4, length * 0.5);
    sh.closePath();
    if (playerProfile) {
      sh.curves = [];
      sh.currentPoint.set(0, 0);
      for (const [method, ...args] of hullOutline(playerProfile)) sh[method](...args);
      sh.closePath();
    }
    const hull = mesh(
      new T.ExtrudeGeometry(sh, {
        depth: lowDeck ? 3 : 7,
        bevelEnabled: true,
        bevelSize: playerProfile ? 0 : 0.5,
        bevelThickness: playerProfile ? 0 : 0.5,
        bevelSegments: 1,
        steps: 1,
      }),
      color,
      0,
      lowDeck ? 2.4 : 6,
      0,
      g,
    );
    hull.rotation.x = Math.PI / 2;
    const deck = mesh(new T.ShapeGeometry(sh), '#637f7c', 0, lowDeck ? 2.8 : 6.5, 0, g);
    deck.rotation.x = Math.PI / 2;
    deck.material.side = T.DoubleSide;
    const y = lowDeck ? 3 : 7;
    for (let side of [-1, 1]) {
      beam(
        [side * width * 0.46, y + 0.8, length * 0.35],
        [side * width * 0.46, y + 0.8, -length * 0.32],
        0.12,
        '#e2d9b8',
        g,
      );
      for (let z = -length * 0.3; z < length * 0.4; z += length / 12)
        beam([side * width * 0.46, y, z], [side * width * 0.46, y + 1, z], 0.09, '#dddcc1', g);
    }
    const houseZ = tug ? length * -0.07 : length * 0.31,
      houseLift = container ? 8 : tug ? 0.6 : 0;
    box(
      width * 0.8,
      3.5 + houseLift,
      length * 0.15,
      '#ebe9d5',
      0,
      y + 1.7 + houseLift / 2,
      houseZ,
      g,
    );
    box(
      width * 0.72,
      2.4,
      length * 0.1,
      '#eeeede',
      0,
      y + 4.6 + houseLift,
      houseZ - length * 0.03,
      g,
    );
    box(
      width * 0.75,
      0.35,
      length * 0.115,
      '#d8dbcd',
      0,
      y + 6 + houseLift,
      houseZ - length * 0.03,
      g,
    );
    box(width * 0.62, 1.4, 0.12, '#31515d', 0, y + 4.7 + houseLift, houseZ - length * 0.081, g);
    for (const side of [-1, 1])
      box(
        0.12,
        1.3,
        length * 0.065,
        '#31515d',
        side * width * 0.365,
        y + 4.7 + houseLift,
        houseZ - length * 0.03,
        g,
      );
    const mastY = y + 8 + houseLift;
    cyl(0.35, 5, '#d2d4c1', 0, mastY, houseZ, g);
    beam([-2, mastY, houseZ], [2, mastY, houseZ], 0.13, '#ede4c6', g);
    g.userData.mastHeight = mastY + 2.55;
    g.userData.mastZ = houseZ;
    const exhaustZ = houseZ + length * 0.08;
    box(1.4, 4, 1.6, '#e19b54', width * 0.23, y + 4 + houseLift, exhaustZ, g);
    box(1.6, 0.5, 1.8, '#253f45', width * 0.23, y + 6 + houseLift, exhaustZ, g);
    if (tanker) {
      for (let z = -length * 0.28; z < length * 0.16; z += 5) {
        cyl(1.25, 0.65, '#d3d6c5', 0, y + 0.4, z, g);
        box(width * 0.65, 0.18, 0.25, '#d8c48f', 0, y + 0.7, z, g);
      }
      for (let x of [-1.5, -0.7, 0.7, 1.5])
        beam([x, y + 0.5, -length * 0.35], [x, y + 0.5, length * 0.16], 0.18, '#d4bd83', g);
      for (let z of [-length * 0.32, length * 0.15])
        box(width * 0.7, 0.5, 2, '#dd9653', 0, y + 0.5, z, g);
    } else if (seaTanker) {
      // Continuous pipe racks and a transverse bunker manifold at the working deck.
      box(width * 0.75, 0.16, length * 0.58, '#766f60', 0, y + 0.06, -length * 0.07, g);
      for (const side of [-1, 1]) {
        for (const offset of [0.07, 0.13, 0.19])
          beam(
            [side * width * offset, y + 0.85, -length * 0.31],
            [side * width * offset, y + 0.85, length * 0.21],
            0.24,
            '#c6b89a',
            g,
          );
        box(width * 0.2, 0.45, 4, '#d6a858', side * width * 0.29, y + 0.45, -length * 0.015, g);
        for (const dz of [-1.6, 0, 1.6])
          beam(
            [side * width * 0.12, y + 1.15, -length * 0.015 + dz],
            [side * width * 0.38, y + 1.15, -length * 0.015 + dz],
            0.38,
            '#b16a4a',
            g,
          );
      }
      for (let z = -length * 0.28; z < length * 0.2; z += length / 12) {
        box(width * 0.53, 0.35, 1.05, '#5e564d', 0, y + 0.47, z, g);
        cyl(1, 0.5, '#b5b4a1', 0, y + 0.48, z, g);
      }
    } else if (container) {
      const colors = ['#9e4940', '#536d82', '#af8a50', '#adb1a6', '#587567'];
      const bays = Math.max(1, Math.floor((length * 0.53) / 12.5)),
        rows = Math.max(2, Math.floor((width * 0.81) / 2.55));
      for (let bay = 0; bay < bays; bay++)
        for (let row = 0; row < rows; row++) {
          const tiers = 1 + ((bay * 7 + row * 3) % 4);
          const x = (row - (rows - 1) / 2) * 2.55,
            z = -length * 0.29 + bay * 12.5;
          for (let tier = 0; tier < tiers; tier++)
            box(
              2.42,
              2.48,
              12.05,
              colors[(bay * 3 + row + tier * 2) % colors.length],
              x,
              y + 1.3 + tier * 2.6,
              z,
              g,
            );
        }
    } else if (tug) {
      // Towing winch aft, reinforced rubber bow and push knees.
      const bow = mesh(new T.ShapeGeometry(sh), '#242b2c', 0, y + 0.2, 0, g);
      bow.rotation.x = Math.PI / 2;
      bow.material.side = T.DoubleSide;
      bow.scale.set(0.97, 0.98, 1);
      const winch = cyl(0.8, width * 0.42, '#586462', 0, y + 0.9, length * 0.24, g);
      winch.rotation.z = Math.PI / 2;
      for (const side of [-1, 1])
        box(
          width * 0.13,
          1.35,
          length * 0.17,
          '#242b2c',
          side * width * 0.34,
          y - 0.1,
          -length * 0.34,
          g,
        );
    } else {
      for (let z = -length * 0.28; z < length * 0.16; z += 15) {
        box(width * 0.75, 1.5, 12, '#7a9999', 0, y + 0.8, z, g);
        box(width * 0.78, 0.3, 12.5, '#a5bab4', 0, y + 1.7, z, g);
      }
    }
    for (let side of [-1, 1])
      for (let z = -length * 0.2; z < length * 0.4; z += length * 0.15) {
        const f = cyl(0.7, 1.2, '#1d3036', side * width * 0.51, y - 1, z, g);
        f.rotation.z = Math.PI / 2;
      }
    // Deck fittings use the same vessel dimensions as the hull.
    if (tanker) {
      for (const side of [-1, 1]) {
        box(0.1, 1.45, length * 0.1, '#234650', side * width * 0.366, y + 4.7, length * 0.28, g);
        for (let k = 0; k < 4; k++)
          box(
            0.15,
            1.6,
            0.12,
            '#e8e6d8',
            side * width * 0.38,
            y + 4.7,
            length * (0.235 + k * 0.03),
            g,
          );
        for (const end of [-0.38, 0.43]) {
          box(1.5, 0.25, 1.2, '#3c5559', side * width * 0.28, y + 0.1, length * end, g);
          cyl(0.18, 0.65, '#263c40', side * width * 0.28 - 0.35, y + 0.45, length * end, g);
          cyl(0.18, 0.65, '#263c40', side * width * 0.28 + 0.35, y + 0.45, length * end, g);
        }
      }
      box(width * 0.65, 0.14, length * 0.5, '#46615f', 0, y + 0.06, -length * 0.09, g);
      for (let z = -length * 0.3; z < length * 0.1; z += length * 0.1) {
        cyl(0.55, 0.25, '#b9c2ae', 0, y + 0.3, z, g);
        cyl(0.23, 0.35, '#ce8851', width * 0.2, y + 0.5, z, g);
      }
      for (const z of [-length * 0.12, length * 0.1]) {
        const reel = mesh(
          new T.TorusGeometry(0.8, 0.22, 6, 16),
          '#253d40',
          -width * 0.25,
          y + 1,
          z,
          g,
        );
        reel.rotation.y = Math.PI / 2;
        box(0.8, 0.3, 2, '#bb8655', -width * 0.25, y + 0.15, z, g);
      }
      beam(
        [width * 0.3, y + 0.3, length * 0.1],
        [width * 0.3, y + 3, length * 0.1],
        0.18,
        '#dda758',
        g,
      );
      beam(
        [width * 0.3, y + 3, length * 0.1],
        [width * 0.1, y + 3.8, -length * 0.04],
        0.16,
        '#dda758',
        g,
      );
      for (const side of [-1, 1]) {
        const ring = mesh(
          new T.TorusGeometry(0.4, 0.12, 6, 12),
          '#e6894d',
          side * width * 0.405,
          y + 2,
          length * 0.31,
          g,
        );
        ring.rotation.y = Math.PI / 2;
      }
      box(width * 0.6, 0.15, length * 0.08, '#56737a', 0, y + 6.25, length * 0.28, g);
    }
    if (!lowDeck) {
      for (const side of [-1, 1]) {
        const x = side * (width * 0.5 + 0.08);
        for (let mark = 0; mark < 5; mark++)
          box(
            0.12,
            0.12,
            mark % 2 ? 0.65 : 1.25,
            '#e0d9c7',
            x,
            0.75 + mark * 0.44,
            -length * 0.305,
            g,
          );
        box(0.14, 0.95, 1.4, '#4d4740', x, y - 2.1, -length * 0.3, g);
        cyl(0.42, 0.8, '#465353', side * width * 0.31, y + 0.4, -length * 0.36, g);
      }
    }
    textSprite(
      {
        'inland-tanker': 'BINNENVAARTTANKER',
        'product-tanker': 'PRODUCT TANKER',
        container: 'CONTAINER',
        tug: 'SLEEPBOOT',
      }[type] || 'BULK CARRIER',
      0,
      y + 2,
      -length * 0.37,
      tanker ? 8 : 15,
      '#faf4d7',
      g,
    );
    for (const side of [-1, 1]) {
      const lightMat = new T.MeshStandardMaterial({
        color: side < 0 ? '#ff5940' : '#59e6aa',
        emissive: side < 0 ? '#ff2200' : '#00bb66',
        emissiveIntensity: 1.5,
      });
      mesh(
        new T.SphereGeometry(0.25, 8, 6),
        lightMat,
        side * width * 0.4,
        y + 5 + houseLift,
        houseZ - length * 0.05,
        g,
      );
    }
    batchVessel(g);
    scene.add(g);
    return g;
  }

  return ship;
}
