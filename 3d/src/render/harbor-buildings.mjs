import * as T from '../../vendor/three.js';

// Low-poly landmarks built in the same batched kit as the harbour scenery.
// Keep the silhouette and large facade details readable from the river.
const brick = '#945e49';
const pale = '#d1bda0';
const slate = '#5c6468';
const glass = '#526e76';

function windowRow(k, count, step, y, z, width = 2.2, height = 2.4) {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * step;
    k.box(width + 0.3, height + 0.24, 0.16, pale, x, y - 0.11, z);
    k.box(width, height, 0.18, glass, x, y, z);
  }
}

function warehouse(k, f, width, depth, h, color, bays, floors) {
  k.box(width, h, depth, color, 0, 0, 0);
  k.box(width + 0.5, 0.55, depth + 0.6, pale, 0, h, 0);
  const step = (width - 7) / bays;
  for (let i = 0; i < floors; i++)
    windowRow(k, bays, step, 2.3 + i * ((h - 3.5) / floors), f * (depth / 2 + 0.1), step * 0.52);
}

// The visible IJ facade folds from a low western shoulder to the raised
// eastern end. Separate facets keep the white cladding crisp in side light.
const eyeCladding = (() => {
  const vertices = [
    [-38, 6, 14],
    [-19, 13, 16],
    [6, 15, 17],
    [40, 20, 12],
    [-31, 11, -11],
    [-8, 16, -16],
    [15, 19, -15],
    [37, 19.5, -12],
    [-35, 4.5, 11],
    [-16, 8, 10],
    [4, 8.5, 9.5],
    [35, 15.3, 10],
    [-29, 6, -9],
    [-8, 8.3, -13],
    [14, 9.2, -13],
    [32, 13.2, -10],
  ];
  const indices = [
    0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 3, 6, 7, 0, 1, 8, 1, 9, 8, 1, 2, 9, 2, 10, 9, 2, 3,
    10, 3, 11, 10, 4, 12, 5, 5, 12, 13, 5, 13, 6, 6, 13, 14, 6, 14, 7, 7, 14, 15, 0, 8, 4, 4, 8, 12,
    3, 7, 11, 7, 15, 11, 8, 9, 12, 9, 13, 12, 9, 10, 13, 10, 14, 13, 10, 11, 14, 11, 15, 14,
  ];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      indices.flatMap((i) => vertices[i]),
      3,
    ),
  );
  geometry.computeVertexNormals();
  return geometry;
})();

const trainShedRoof = (() => {
  const pos = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 16,
      b = ((i + 1) * Math.PI) / 16;
    const y0 = Math.sin(a),
      z0 = Math.cos(a) * 0.5;
    const y1 = Math.sin(b),
      z1 = Math.cos(b) * 0.5;
    pos.push(-0.5, y0, z0, 0.5, y0, z0, -0.5, y1, z1, 0.5, y0, z0, 0.5, y1, z1, -0.5, y1, z1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.computeVertexNormals();
  return geometry;
})();
const stationLetters = {
  A: [
    [
      [0, 0],
      [0.5, 1],
      [1, 0],
    ],
    [
      [0.24, 0.42],
      [0.76, 0.42],
    ],
  ],
  M: [
    [
      [0, 0],
      [0, 1],
      [0.5, 0.4],
      [1, 1],
      [1, 0],
    ],
  ],
  S: [
    [
      [1, 1],
      [0, 1],
      [0, 0.52],
      [1, 0.52],
      [1, 0],
      [0, 0],
    ],
  ],
  T: [
    [
      [0, 1],
      [1, 1],
    ],
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  E: [
    [
      [1, 1],
      [0, 1],
      [0, 0],
      [1, 0],
    ],
    [
      [0, 0.5],
      [0.82, 0.5],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0.53],
      [0, 0.53],
    ],
    [
      [0.52, 0.53],
      [1, 0],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 1],
      [0.74, 1],
      [1, 0.77],
      [1, 0.23],
      [0.74, 0],
      [0, 0],
    ],
  ],
};

export const harborBuildings = {
  // Rotterdam: the old port warehouses as distinct silhouettes on both banks.
  sintjobs(k, f) {
    warehouse(k, f, 92, 26, 22, '#9d6c53', 12, 4);
    for (const x of [-36, 0, 36]) {
      k.box(4.5, 19, 0.42, '#b18363', x, 0, f * 13.15);
      k.box(6.6, 6, 5.4, slate, x, 21, f * 9.5);
    }
    return 32;
  },
  laspalmas(k, f) {
    warehouse(k, f, 55, 20, 19, '#c7c1af', 9, 3);
    for (const y of [5.4, 10.5, 15.6]) k.box(54, 0.42, 0.65, '#e3daca', 0, y, f * 10.15);
    k.box(32, 3.4, 11, '#454e53', -3, 19.55, 0);
    return 28;
  },
  entrepot(k, f) {
    warehouse(k, f, 88, 27, 16, '#935e48', 11, 3);
    for (const x of [-31, -15.5, 0, 15.5, 31]) {
      k.pyr(13.5, 4, 23, slate, x, 16.3, 0);
      k.box(5.2, 4.1, 0.22, '#465858', x, 0.3, f * 13.65);
    }
    return 25;
  },

  // Maassluis, Vlaardingen and Schiedam.
  sleepvaartmuseum(k, f) {
    k.box(14, 11, 11.5, '#a4765f', 0, 0, 0);
    k.pyr(14.5, 5, 12, slate, 0, 11, 0);
    const front = f * 5.89;
    for (let step = 0; step < 4; step++)
      k.box(10.2 - step * 2.1, 0.94, 0.62, '#a87a60', 0, 11 + step * 0.85, front);
    windowRow(k, 3, 3.5, 3.5, front, 1.65, 2.2);
    windowRow(k, 3, 3.5, 7.3, front, 1.65, 1.95);
    k.box(2.1, 2.8, 0.4, '#46604f', 0, 0.4, front);
    return 20;
  },
  visbank(k, f) {
    const roof = '#686865';
    k.box(24, 0.28, 12, pale, 0, 0, 0);
    for (const x of [-10, -5, 0, 5, 10])
      for (const z of [-4.5, 4.5]) k.cyl(0.47, 4.5, pale, x, 0.28, z, 0.83, 8);
    k.box(24.5, 0.5, 12.5, '#c5b194', 0, 4.8, 0);
    k.pyr(24.5, 3.8, 12.5, roof, 0, 5.3, 0);
    k.box(2.1, 2.4, 0.35, '#a47558', 0, 4.85, f * 6.15);
    return 13;
  },
  nolet(k, f) {
    warehouse(k, f, 55, 22, 14, '#895943', 8, 2);
    k.pyr(55, 5.2, 22.5, slate, 0, 14.2, 0);
    k.box(2.8, 21.5, 2.8, '#8a5f4b', 22, 0, -6);
    k.box(3.35, 0.6, 3.35, pale, 22, 20.95, -6);
    for (const x of [-15, 2, 19]) k.box(4.5, 4.2, 0.23, '#4d5e59', x, 0.35, f * 11.2);
    return 29;
  },

  // Amsterdam: modern waterfront block, a gasworks rotunda and Amsterdam School brick.
  eye(k) {
    k.box(60, 0.55, 27, '#bdbbb2', 0, 0, 0);
    k.box(55, 5.3, 20, '#526b70', -1, 0.55, 0.4);
    k.box(49, 3.2, 21, '#597276', 6, 4, 0);
    for (let x = -24; x <= 25; x += 3.5) k.box(0.16, 5.55, 0.21, '#d6d7cd', x, 0.6, 10.48);
    k.put(eyeCladding, '#f4f2e9', 0, 0, 0, 1, 1, 1, 0, 0, 0, true);
    for (const z of [-8, 7]) k.beam([15, 0.5, z], [24, 11, z], 0.8, '#d3d4c9');
    return 26;
  },
  adamtoren(k, f) {
    const concrete = '#e6e2d5',
      dark = '#344747';
    k.box(23, 0.7, 24, '#8e8d82', 0, 0, 0);
    k.box(18, 8.2, 19, '#597075', 0, 0.5, 0);
    for (const z of [-8, 8]) {
      k.beam([0, 0.7, z], [-9.7, 11.6, z], 1.15, concrete);
      k.beam([0, 0.7, z], [9.7, 11.6, z], 1.15, concrete);
    }
    k.box(27.5, 69, 25.5, dark, 0, 10.8, 0);
    for (let floor = 0; floor < 19; floor++) {
      const y = 13.1 + floor * 3.45;
      for (let bay = 0; bay < 8; bay++) {
        const x = (bay - 3.5) * 2.92;
        const tint = (bay + floor * 3) % 7 === 0 ? '#75857c' : '#4d6061';
        k.box(1.45, 1.53, 0.16, tint, x, y, f * 12.81);
        k.box(0.16, 1.53, 1.52, tint, 13.82, y, x);
      }
    }
    k.box(15, 4.8, 15, '#494c47', 0, 79.8, 0);
    k.box(34, 1.35, 31, concrete, 0, 84.4, 0);
    k.box(31.5, 2.35, 27, '#4d6569', 0, 85.75, 0);
    k.box(34.8, 1.1, 32, '#d8d1b9', 0, 88.05, 0);
    for (const x of [-10.2, 10.2]) k.pyr(13.2, 4.4, 15.5, '#d4cbb7', x, 89.15, 0);
    k.beam([0, 89, -4], [0, 98, -4], 0.14, '#6d6c61');
    return 106;
  },
  silodam(k, f) {
    // Coloured facade bands run for several bays. Individual frames, glazed
    // double-height rooms and an open colonnade break up the long waterfront slab.
    const groups = [
      { w: 14, rows: ['#aa5c3a', '#bcb7a5', '#97a4a4', '#657779', '#895548', '#cbc272'] },
      { w: 18, rows: ['#626f71', '#b4c1b6', '#935744', '#73898e', '#c3ae51', '#68858c'] },
      { w: 17, rows: ['#aeb4a3', '#7c9298', '#a85b47', '#72949d', '#a9afb2', '#b9ac62'] },
      { w: 17, rows: ['#a99d88', '#b6ad98', '#a2614d', '#627988', '#6e8283', '#786d67'] },
    ];
    const depth = 22,
      podium = 3.35,
      floorH = 4;
    for (const x of [-30, -24, -17, -10, -3, 4, 11, 18, 25, 30])
      for (const z of [-7, 7]) k.box(0.85, podium, 0.95, '#696d67', x, 0, z);
    k.box(66, 0.65, 22.6, '#777b76', 0, podium - 0.2, 0);
    let left = -33;
    for (const { w, rows } of groups) {
      const cx = left + w / 2;
      for (const [floor, color] of rows.entries()) {
        const y = podium + 0.38 + floor * floorH;
        k.box(w, floorH, depth, color, cx, y, 0);
        const cols = Math.round(w / 2.4),
          step = w / cols;
        for (let i = 0; i < cols; i++) {
          const x = left + step * (i + 0.5);
          const height = floor === 4 && left > 12 ? 2.7 : 1.55;
          const tint = (floor + i) % 4 === 0 ? '#71868a' : '#4b6269';
          k.box(step * 0.85, height + 0.13, 0.17, '#c8c8b7', x, y + 0.82, f * 11.06);
          k.box(step * 0.75, height, 0.19, tint, x, y + 0.88, f * 11.12);
        }
      }
      left += w;
    }
    k.box(30, 2.9, 1.2, '#c4c6b6', 3, 2.1, f * 10.8);
    for (let i = 0; i < 13; i++)
      k.box(1.92, 1.95, 0.18, '#638083', -11 + i * 2.15, 2.62, f * 11.45);
    return 34;
  },
  centraal(k, f) {
    // At the IJ: the pale hall nearest the ferries and two older railway canopies.
    const roofs = [
      { z: f * 23, w: 29, h: 8.6, y: 7.8, color: '#b3baba', length: 141 },
      { z: f * 0.8, w: 16, h: 8, y: 9, color: '#526067', length: 137 },
      { z: -f * 16, w: 16, h: 8.6, y: 9, color: '#535d61', length: 130 },
    ];
    k.box(143, 0.35, 72, '#b9b3a5', 0, 0, 1);
    for (const { z, w, h, y, color, length } of roofs) {
      k.box(length, y - 0.2, w * 0.94, '#576c72', 0, 0.35, z);
      k.put(trainShedRoof, color, 0, y, z, length, h, w, 0, 0, 0, true);
      for (let x = -length * 0.49; x < length * 0.5; x += 13.8) {
        const point = (angle) => [x, y + h * Math.sin(angle) + 0.07, z + (Math.cos(angle) * w) / 2];
        for (let i = 0; i < 5; i++)
          k.beam(point((i * Math.PI) / 5), point(((i + 1) * Math.PI) / 5), 0.105, '#c4c6bc');
      }
    }
    const front = roofs[0];
    const roofPoint = (i, [u, v]) => {
      const angle = 0.4 + v * 0.66;
      return [
        (i - 4) * 10.7 + (u - 0.5) * 7.4,
        front.y + front.h * Math.sin(angle) + 0.13,
        front.z + (f * Math.cos(angle) * front.w) / 2,
      ];
    };
    for (const [i, letter] of [...'AMSTERDAM'].entries())
      for (const path of stationLetters[letter])
        for (let j = 1; j < path.length; j++)
          k.beam(roofPoint(i, path[j - 1]), roofPoint(i, path[j]), 0.19, '#876361');

    // The Cuypers building is behind the platforms, facing the city.
    k.box(124, 10.4, 13, '#965c49', 0, 0.25, -f * 31);
    windowRow(k, 17, 7, 4.1, -f * 37.58, 2.45, 3.2);
    for (const x of [-43, -15, 15, 43]) {
      k.box(8.8, 15, 11.6, '#a66c52', x, 0.25, -f * 33);
      k.pyr(10.3, 5.7, 12.7, '#64666b', x, 15.25, -f * 33);
    }
    return 29;
  },
  gashouder(k) {
    k.cyl(28, 15, '#905b46', 0, 0, 0, 1, 28);
    k.cyl(29.3, 1.2, '#c5a489', 0, 14.6, 0, 1, 28);
    k.cyl(28.6, 2.6, '#5d6765', 0, 15.4, 0, 0.71, 28);
    k.cyl(20.3, 0.7, '#768078', 0, 18, 0, 1, 28);
    for (let i = 0; i < 16; i++) {
      const yaw = (i * Math.PI) / 8;
      k.box(2, 9.2, 0.7, '#a46d52', Math.sin(yaw) * 27.9, 1.1, Math.cos(yaw) * 27.9, yaw);
    }
    return 26;
  },
  hetschip(k, f) {
    k.box(43, 13, 16, '#9c5039', 0, 0, 0);
    k.box(44, 0.52, 16.6, '#7f4b3b', 0, 12.6, 0);
    k.pyr(44, 5.1, 17, '#824936', 0, 13, 0);
    k.cyl(5.3, 17, '#a5573c', 19, 0, f * 5, 0.92, 12);
    k.cone(5.05, 8.6, '#744638', 19, 16.8, f * 5);
    windowRow(k, 7, 5, 5, f * 8.16, 2.6, 1.8);
    windowRow(k, 7, 5, 9, f * 8.16, 2.6, 1.8);
    return 31;
  },

  // Antwerp: the Scheldekaaien and the old warehouse district by the docks.
  zuiderterras(k, f) {
    k.box(66, 1.9, 18, '#b5aba0', 0, 0, 0);
    k.box(44, 4.2, 13, '#d6d1bc', 0, 1.9, 0);
    k.box(43.2, 2.65, 0.26, '#668692', 0, 2.75, f * 6.56);
    k.box(49, 0.65, 15.5, '#535e60', 0, 6.15, 0);
    for (let x = -30; x <= 30; x += 7.5) k.box(0.3, 1.6, 0.3, '#586265', x, 1.85, f * 8.45);
    k.box(65, 0.17, 0.21, '#666e70', 0, 3.35, f * 8.45);
    return 12;
  },
  loodswezen(k, f) {
    warehouse(k, f, 45, 23, 16, '#ad785a', 8, 3);
    k.pyr(46.4, 5.8, 24, slate, 0, 16.45, 0);
    k.box(10, 22, 10, '#b17f61', -14, 0, f * 5);
    k.cyl(5.3, 1.4, pale, -14, 21.6, f * 5, 1, 8);
    k.cone(5.3, 7.2, '#576965', -14, 22.8, f * 5);
    return 37;
  },
  felixarchief(k, f) {
    warehouse(k, f, 78, 31, 23, '#99624d', 11, 4);
    for (const x of [-29, -9.5, 9.5, 29]) {
      k.pyr(20, 4.2, 31.7, '#636367', x, 23.45, 0);
      k.box(1.25, 19, 0.5, '#b98160', x, 0.45, f * 15.68);
    }
    k.box(4.25, 5.6, 0.38, '#43565b', 0, 0.2, f * 15.75);
    return 34;
  },

  // The practice harbour is fictional; give each leg a distinct waypoint.
  vaarschool(k, f) {
    k.box(25, 6, 12, '#abb7a2', 0, 0, 0);
    k.pyr(26, 3.5, 13, '#526b65', 0, 6, 0);
    windowRow(k, 5, 4, 2.1, f * 6.12, 2.35, 2.5);
    k.box(4.2, 3.3, 2.4, '#e1d7bc', 0, 0, f * 6.5);
    return 14;
  },
  reddingsloods(k, f) {
    k.box(21, 6.2, 12.5, '#e3d3b9', 0, 0, 0);
    k.pyr(22, 3.8, 13.6, '#a25943', 0, 6.2, 0);
    for (const x of [-5, 5]) {
      k.box(7.4, 4.25, 0.46, '#766f60', x, 0.1, f * 6.36);
      k.box(6.8, 0.42, 0.52, '#c97950', x, 3.7, f * 6.4);
    }
    return 14;
  },
  oefenwatertoren(k) {
    k.cyl(4, 19, '#ae785b', 0, 0, 0, 0.82, 12);
    k.cyl(5.9, 3.45, '#a2a57a', 0, 17.8, 0, 1, 12);
    k.cyl(5.9, 7.8, '#7c8768', 0, 21, 0, 1, 12);
    k.cone(6.35, 4.9, '#546663', 0, 28.8, 0);
    return 40;
  },
};
