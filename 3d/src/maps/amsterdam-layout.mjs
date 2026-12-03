// Port chart details fitted into the compressed Amsterdam map. Coordinates are
// in the original s/n frame, before the conversion to metres and river warp.
const inlets = [
  [700, 901, 280, 358], // Amerikahaven: side docks between the piers
  [710, 901, 1026, 1094],
  [2299, 2520, 856, 938], // Westhaven: finger basin behind the working berth
  [2100, 2220, 999, 1100], // recess at the head of Westhaven
  [3799, 3890, 402, 473], // Coenhaven
  [4299, 4400, 389, 463], // Mercuriushaven
  [4035, 4105, -385, -139], // west side of the NDSM quay
  [4365, 4445, -454, -139], // Johan van Hasseltkanaal west
];

export const amsterdamRoads = [
  {
    width: 15,
    pts: [
      [620, 1230],
      [1720, 1230],
      [1720, 1180],
    ],
  }, // S102
  {
    width: 13,
    pts: [
      [1570, 1230],
      [1570, 285],
    ],
  }, // Hornweg
  {
    width: 13,
    pts: [
      [2390, 1180],
      [2390, 1010],
      [2540, 1010],
      [2540, 342],
    ],
  }, // Westhavenweg
  {
    width: 12,
    pts: [
      [3520, 1180],
      [3520, 935],
      [3990, 935],
      [3990, 570],
    ],
  }, // S101
  {
    width: 10,
    pts: [
      [3750, -980],
      [3750, -540],
      [4250, -540],
      [4250, -385],
    ],
  },
  {
    width: 10,
    pts: [
      [4250, -540],
      [4520, -540],
      [4520, -350],
    ],
  },
];

export const amsterdamLabels = [
  { s: 4280, n: -470, text: 'NDSM-werf', size: 15 },
  { s: 4405, n: -288, text: 'Johan van Hasseltkanaal', size: 12 },
  { s: 1760, n: 1110, text: 'Westpoort', size: 15 },
];

export function cutAmsterdamInlets(land, toX, toZ) {
  for (const [s0, s1, n0, n1] of inlets) {
    const x0 = toX(s0),
      x1 = toX(s1),
      z0 = toZ(n0),
      z1 = toZ(n1);
    land = land.flatMap((lot) => {
      const left = Math.max(x0, lot.x0),
        right = Math.min(x1, lot.x1),
        top = Math.max(z0, lot.z0),
        bottom = Math.min(z1, lot.z1);
      if (left >= right || top >= bottom) return [lot];
      return [
        { ...lot, z1: top },
        { ...lot, z0: bottom },
        { ...lot, x1: left, z0: top, z1: bottom },
        { ...lot, x0: right, z0: top, z1: bottom },
      ].filter((piece) => piece.x0 < piece.x1 && piece.z0 < piece.z1);
    });
  }
  return land;
}
