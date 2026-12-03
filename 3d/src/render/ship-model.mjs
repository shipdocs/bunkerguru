import { batchVessel } from './scene-batch.mjs';
import { buildBunkerTanker } from './rival-tanker.mjs';
import { buildSeaVessel, seaTypeOf, SEA_LABELS } from './sea-vessel.mjs';
// Elk schip dat niet van jou is: de zeevaart en de havenvaart uit sea-vessel.mjs, en
// de bunkerboten van de concurrenten en je eigen vloot uit rival-tanker.mjs.
// De kaart geeft lengte, breedte, naam en de rederijkleur; daar komt alles uit.
export function createShipFactory(scene, primitives) {
  const { textSprite } = primitives;
  function ship(length, width, color, tanker = false, playerProfile = null, opts = {}) {
    // Bunker boats (yours, the rivals', your fleet): the detailed Rotterdam tanker.
    if (tanker && playerProfile) {
      const t = buildBunkerTanker(primitives, playerProfile, { color, name: opts.name });
      batchVessel(t);
      scene.add(t);
      return t;
    }
    const type = opts.type || seaTypeOf({ name: opts.name, length, beam: width });
    const g = buildSeaVessel(primitives, {
      type,
      length,
      beam: width,
      color,
      detail: opts.detail ?? 1,
    });
    // Het type op de boeg, zoals in het 2D-spel: je ziet van ver wat er aankomt.
    textSprite(
      SEA_LABELS[type],
      0,
      g.userData.freeboard + width * 0.12,
      -length * 0.36,
      Math.max(8, Math.min(16, length * 0.07)),
      '#faf4d7',
      g,
    );
    batchVessel(g);
    scene.add(g);
    return g;
  }
  return ship;
}
