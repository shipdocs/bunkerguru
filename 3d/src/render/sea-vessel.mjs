import * as T from '../../vendor/three.js';
import { loftBand, stationsBetween } from './hull-loft.mjs';
// De zeevaart en de havenvaart: zeven scheepstypen, elk met een eigen romp en een eigen
// dek, gebouwd uit de lengte en de breedte die de kaart opgeeft. Hergebruik gaat via de
// kleur: de kaart geeft de rederijkleur, en liveryOf() leidt daar het hele kleurschema
// van af, zodat hetzelfde model er als een ander schip uitziet.
//
// Frame: boeg naar −z, bakboord naar −x, waterlijn op y = 0, meters (VESSEL_RULES.md).
// De romp komt uit spanten (hull-loft.mjs): een rode bodem, een zwarte boottopping, het
// bovenwaterschip in de rederijkleur. batchVessel() voegt het daarna tot één mesh samen.
export const SEA_TYPES = ['container', 'bulk', 'tanker', 'coaster', 'ferry', 'tug', 'launch'];
export const SEA_LABELS = {
  container: 'CONTAINERSCHIP',
  bulk: 'BULK CARRIER',
  tanker: 'PRODUCT TANKER',
  coaster: 'KUSTVAARDER',
  ferry: 'PASSAGIERSSCHIP',
  tug: 'SLEEPBOOT',
  launch: 'HAVENDIENST',
};
// Rompvorm per type. fb (holte) en draft (zichtbare diepgang) zijn maten van de breedte;
// pBow/pStern zeggen waar het voor- en achterschip begint te versmallen, bowPow hoe vol
// de boeg blijft, transom hoe breed de spiegel is, e0/e1 hoe kastvormig de spanten staan
// (midscheeps vol, bij de uiteinden een V), rake hoeveel de steven vooruit steekt.
// counter is de open kont: vanaf pCounter loopt de bodem naar achteren op en komt bij
// de spiegel boven water uit, zodat de kont over het water hangt en de schroef er vrij
// onder draait. De waarde is hoe hoog de spiegel boven water hangt, als deel van de
// holte. 0 = dicht: een havensleper en een watertaxi houden hun hiel tot achteraan.
// prettier-ignore
export const HULLS = Object.freeze({
  container: { fb: 0.40, draft: 0.24, pBow: 0.54, pStern: 0.74, bowPow: 0.60, transom: 0.74, e0: 6.0, e1: 1.6, sheer: 0.018, flare: 0.16, rake: 0.050, pCounter: 0.66, counter: 0.28 },
  bulk:      { fb: 0.36, draft: 0.26, pBow: 0.60, pStern: 0.76, bowPow: 0.44, transom: 0.70, e0: 8.0, e1: 1.9, sheer: 0.014, flare: 0.10, rake: 0.035, pCounter: 0.68, counter: 0.26 },
  tanker:    { fb: 0.30, draft: 0.27, pBow: 0.62, pStern: 0.77, bowPow: 0.42, transom: 0.66, e0: 8.0, e1: 2.0, sheer: 0.012, flare: 0.08, rake: 0.030, pCounter: 0.68, counter: 0.26 },
  coaster:   { fb: 0.34, draft: 0.22, pBow: 0.56, pStern: 0.70, bowPow: 0.56, transom: 0.60, e0: 4.5, e1: 1.6, sheer: 0.022, flare: 0.15, rake: 0.045, pCounter: 0.66, counter: 0.30 },
  ferry:     { fb: 0.28, draft: 0.18, pBow: 0.48, pStern: 0.64, bowPow: 0.80, transom: 0.52, e0: 3.2, e1: 1.4, sheer: 0.016, flare: 0.18, rake: 0.060, pCounter: 0.68, counter: 0.34 },
  tug:       { fb: 0.40, draft: 0.30, pBow: 0.40, pStern: 0.56, bowPow: 0.95, transom: 0.80, e0: 3.0, e1: 1.5, sheer: 0.030, flare: 0.24, rake: 0.050, pCounter: 1.00, counter: 0.00 },
  launch:    { fb: 0.34, draft: 0.16, pBow: 0.34, pStern: 0.62, bowPow: 1.10, transom: 0.88, e0: 2.6, e1: 1.3, sheer: 0.026, flare: 0.26, rake: 0.090, pCounter: 1.00, counter: 0.00 },
});
// Schepen die op de kaarten containers varen; de rest leidt zich af uit naam en maat.
const CONTAINER_SHIPS = new Set([
  'MV EEMHAVEN',
  'MV DEURGANCK',
  'MV AMERIKA',
  'MV WESTPOORT',
  'MV TRAAG',
  'MV CARTOON STAR',
  'MV KAASKOP',
]);
// Welk model bij een schip hoort. De kaart zegt alleen hoe lang, hoe breed en hoe het
// heet; daar valt het type uit af te leiden. Lang en smal is binnenvaart: die krijgt de
// kustvaarder, die op die maten vanzelf een aak wordt.
export function seaTypeOf({
  name = '',
  length = 200,
  beam = 26,
  tug = false,
  shuttle = false,
} = {}) {
  const n = String(name).toUpperCase();
  // Havendienst: watertaxi, loodsboot, roeiersboot, patrouille. De naam gaat voor de
  // maat, want zo'n bootje pendelt net als een sleper heen en weer over het water en
  // zou anders aan die beweging voor een sleper worden aangezien.
  if (/WATERTAXI|LOODS|ROEIER|RPA|PATROUILLE|HAVENDIENST/.test(n)) return 'launch';
  if (tug || /\b(SLB|SLEEP|ASSIST|DUW)\b/.test(n)) return 'tug';
  // Alles onder de 25 meter vaart in de haven, niet op zee.
  if (length < 25) return 'launch';
  if (shuttle || /SPIDO|RONDVAART|VEERBOOT|FERRY/.test(n)) return 'ferry';
  // Kort en gedrongen vaart niet op zee: dat is een havensleper.
  if (length < 45 && beam > length * 0.22) return 'tug';
  // Een Rijnschip is hooguit een meter of vijftien breed; zeeschepen beginnen daarboven.
  if (beam < 16 && length > 45) return 'coaster'; // binnenvaart
  if (/^MT /.test(n)) return 'tanker';
  if (CONTAINER_SHIPS.has(n)) return 'container';
  // Boven de 300 meter vaart er in de Rotterdamse haven niets anders dan containers
  // en ruwe olie, en de olie heet MT: wat overblijft is een containerreus.
  if (length >= 300) return 'container';
  return length < 150 ? 'coaster' : 'bulk';
}
const shade = (hex, f) => {
  const c = new T.Color(hex);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
};
// Eén kleurschema uit de rederijkleur van de kaart. Dezelfde romp in een andere kleur is
// een ander schip: dat is hoe de zes modellen hergebruikt worden.
export function liveryOf(color = '#7a8b92', type = 'bulk') {
  const hull = color;
  return {
    hull,
    stripe: shade(hull, 1.45),
    under: '#7b2f24', // antifouling
    boot: '#15191c', // boottopping op de waterlijn
    deck: type === 'tanker' ? '#6b5a4b' : type === 'ferry' ? '#7d6a52' : '#4a6a5f',
    hatch: type === 'bulk' ? '#9b9177' : shade(hull, 0.75),
    house: '#efece0',
    trim: '#d8d6c9',
    glass: '#22343d',
    funnel: shade(hull, 0.72),
    dark: '#242c30',
    steel: '#98a09f',
    rail: '#e7e5d8',
    rust: '#b06a3f',
  };
}
// De romplijnen: halve breedte op dekhoogte en op de waterlijn, en de dekhoogte zelf.
function hullLines(L, B, s) {
  const hB = B / 2,
    // Holte en diepgang zijn maten van de breedte, maar die regel loopt stuk bij een
    // reus: 61 m breed zou 24 m vrijboord geven, en dan steekt de romp boven zijn eigen
    // containers uit. Boven de 250 m gaat de lengte meetellen, zoals in het echt.
    FB = Math.min(B * s.fb, 7 + L * 0.03),
    DR = B * s.draft;
  const half = (z, bowTip, sternTip) => {
    const t = z / (L / 2),
      tb = bowTip / (L / 2),
      ts = sternTip / (L / 2);
    if (t < -s.pBow) {
      const u = Math.min(1, (-t - s.pBow) / Math.max(1e-6, -tb - s.pBow));
      return hB * Math.pow(Math.max(0, 1 - u * u), s.bowPow);
    }
    if (t > s.pStern) {
      const u = Math.min(1, (t - s.pStern) / Math.max(1e-6, ts - s.pStern));
      return hB * (1 - (1 - s.transom) * u * u);
    }
    return hB;
  };
  const deckHalf = (z) => half(z, -L / 2, L / 2),
    waterHalf = (z) => half(z, -L / 2 + L * s.rake, L / 2 - L * 0.012);
  // Open kont: achter pCounter loopt de bodem op en komt bij de spiegel boven water
  // uit, zodat de kont over het water hangt en je er onderdoor kijkt. keelY is het
  // laagste punt van het spant; voor een sleper en een watertaxi blijft dat -DR.
  const keelY = (z) => {
    const t = z / (L / 2);
    if (s.pCounter >= 1 || t <= s.pCounter) return -DR;
    const u = Math.min(1, (t - s.pCounter) / (1 - s.pCounter));
    return -DR + (DR + s.counter * FB) * Math.pow(u, 1.3);
  };
  // Zeeg: het dek loopt op naar de boeg en een beetje naar achteren.
  const deckY = (z) =>
    FB +
    s.sheer *
      L *
      (Math.max(0, (-z - 0.24 * L) / (0.26 * L)) ** 2 +
        0.3 * Math.max(0, (z - 0.32 * L) / (0.18 * L)) ** 2);
  // Hoe vol het spant staat: 0 midscheeps, 1 bij de uiteinden.
  const fine = (z) => Math.max(0, Math.min(1, (Math.abs(z / (L / 2)) - 0.42) / 0.58));
  const side = (z) => {
    const yd = deckY(z),
      hd = deckHalf(z),
      hw = waterHalf(z),
      y0 = keelY(z),
      f = fine(z);
    // Onder de kim bestaat het spant niet: elke hoogte wordt eerst tegen de kiel
    // geklemd. Waar de kiel boven water ligt (de open kont) valt het hele
    // onderwaterdeel daarmee vanzelf weg.
    const cl = (y) => Math.max(y, y0);
    return {
      yd,
      hd,
      hw,
      y0,
      f,
      cl,
      // boven water: van de waterlijn uitvallend naar de dekrand
      at: (y) => {
        const yy = cl(y);
        if (yy >= 0) return hw + (hd - hw) * Math.max(0, Math.min(1, yy / yd));
        return below(yy);
      },
      // onder water: een superellips, kastvormig midscheeps en een V bij de uiteinden
      below,
    };
    function below(y) {
      const yy = cl(y);
      if (yy >= 0) return hw + (hd - hw) * Math.max(0, Math.min(1, yy / yd));
      const e = s.e0 + (s.e1 - s.e0) * f,
        k = Math.min(1, -yy / -y0);
      return hw * Math.pow(Math.max(0, 1 - Math.pow(k, e)), 1 / e);
    }
  };
  return { side, deckY, keelY, FB, DR, hB };
}
export function buildSeaVessel(prims, options = {}) {
  const { mesh, box, cyl, beam } = prims;
  const type = SEA_TYPES.includes(options.type) ? options.type : 'bulk';
  const L = Math.max(8, options.length || 200),
    B = Math.max(2, options.beam || 26),
    s = HULLS[type],
    C = liveryOf(options.color, type),
    detail = options.detail ?? 1;
  const g = new T.Group();
  g.name = 'sea-' + type;
  const { side, deckY, keelY, FB, DR } = hullLines(L, B, s);
  const N = Math.max(14, Math.round((detail ? 34 : 20) * Math.min(1.6, Math.max(0.5, L / 180))));
  const stations = stationsBetween(L / 2, -L / 2, N);
  const band = (sectionAt, color) => loftBand(mesh, g, stations, sectionAt, color);
  // ---- Romp ----
  const UNDER = 5; // spanten onder water, genoeg voor een ronde kim
  band((z) => {
    const p = [],
      v = side(z),
      yTop = Math.max(v.y0, 0); // bij de open kont ligt de kiel al boven water
    for (let i = UNDER; i >= 0; i--) {
      const y = v.y0 + ((yTop - v.y0) * (UNDER - i)) / UNDER;
      p.push([-v.below(y), y, z]);
    }
    for (let i = 1; i <= UNDER; i++) {
      const y = v.y0 + ((yTop - v.y0) * (UNDER - (UNDER - i))) / UNDER;
      p.push([v.below(y), y, z]);
    }
    return p;
  }, C.under);
  // Boottopping: een band van een paar tiental centimeter, maar nooit een kwart van
  // de holte, anders draagt een bootje van 12 meter een zwarte rok.
  const BOOT = Math.min(FB * 0.17, Math.max(0.18, B * 0.035));
  for (const k of [-1, 1])
    band((z) => {
      const v = side(z);
      return [
        [k * v.below(0), v.cl(0), z],
        [k * v.at(BOOT), v.cl(BOOT), z],
      ];
    }, C.boot);
  const stripeY = (z) => deckY(z) - Math.max(0.35, B * 0.028);
  for (const k of [-1, 1])
    band((z) => {
      const v = side(z);
      return [
        [k * v.at(BOOT), v.cl(BOOT), z],
        [k * v.at(stripeY(z)), v.cl(stripeY(z)), z],
      ];
    }, C.hull);
  // Een lichte gang onder de dekrand: de scheepsnaam leest erop en hij breekt de romp.
  for (const k of [-1, 1])
    band((z) => {
      const v = side(z);
      return [
        [k * v.at(stripeY(z)), v.cl(stripeY(z)), z],
        [k * v.hd, v.yd, z],
      ];
    }, C.stripe);
  band((z) => {
    const v = side(z);
    return [
      [-v.hd, v.yd, z],
      [v.hd, v.yd, z],
    ];
  }, C.deck);
  // Verschansing rondom: een lage wand op de dekrand, hoger rond de bak.
  const bulwark = (z) => Math.max(0.6, B * 0.045) * (z < -0.33 * L ? 1.7 : 1);
  for (const k of [-1, 1])
    band((z) => {
      const v = side(z);
      return [
        [k * v.hd, v.yd, z],
        [k * v.hd, v.yd + bulwark(z), z],
        [k * (v.hd - 0.25), v.yd + bulwark(z), z],
      ];
    }, C.rail);
  // ---- Bak: ankerlier, ankers in hun kluis, bolders, voormast ----
  // Een havendienstbootje heeft dat allemaal niet: geen ankerlier op een watertaxi.
  if (type !== 'launch') forecastle();
  function forecastle() {
    const zF = -0.44 * L,
      vF = side(zF),
      yF = vF.yd;
    box(B * 0.5, Math.max(0.6, B * 0.04), L * 0.07, C.deck, 0, yF + 0.3, -0.45 * L, g);
    box(B * 0.14, B * 0.05, B * 0.1, C.dark, 0, yF + 0.9, zF, g);
    for (const k of [-1, 1]) {
      const w = cyl(B * 0.035, B * 0.05, C.steel, k * B * 0.1, yF + 0.9, zF, g);
      w.rotation.z = Math.PI / 2;
      box(
        0.2,
        B * 0.1,
        B * 0.11,
        C.dark,
        k * (side(-0.46 * L).at(FB * 0.55) + 0.1),
        FB * 0.55,
        -0.46 * L,
        g,
      );
      cyl(B * 0.018, B * 0.05, C.dark, k * B * 0.17, yF + 0.6, -0.41 * L, g);
    }
    const mastH = Math.max(5, B * 0.42);
    cyl(Math.max(0.12, B * 0.012), mastH, C.trim, 0, yF + mastH / 2 + 0.4, -0.4 * L, g);
    box(B * 0.2, 0.12, 0.12, C.trim, 0, yF + mastH * 0.85, -0.4 * L, g);
  }
  // ---- Onder de open kont: hielstuk, schroef en roer ----
  // Zonder dit kijk je door een leeg gat; in het echt hangt daar juist het werk.
  if (s.counter > 0) stern();
  function stern() {
    // Waar de kiel door het water komt: daarachter hangt de kont vrij.
    let zw = s.pCounter * (L / 2);
    for (let i = 0; i <= 40; i++) {
      const z = s.pCounter * (L / 2) + ((1 - s.pCounter) * (L / 2) * i) / 40;
      if (keelY(z) < 0) zw = z;
    }
    const zc = zw - (L / 2 - zw) * 1.6, // het hielstuk begint ruim voor de schroef
      t = Math.max(0.25, B * 0.02); // dikte van de plaat
    // Hielstuk: de verticale plaat op hart schip waar de schroefas uit komt.
    box(t, DR * 0.85, zw - zc, C.under, 0, -DR * 0.58, (zc + zw) / 2, g);
    // Schroefas en naaf, liggend in de lengte, net voor het eind van de kiel.
    const rp = Math.max(0.5, B * 0.075),
      zp = zw - rp * 1.2;
    const boss = cyl(rp * 0.42, rp * 2.2, C.dark, 0, -DR * 0.62, zp, g);
    boss.rotation.x = Math.PI / 2;
    // Schroef: vier platte bladen op de naaf, net genoeg om hem te herkennen.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4,
        bl = box(
          rp * 1.5,
          0.2,
          rp * 0.55,
          C.steel,
          Math.sin(a) * rp * 0.8,
          -DR * 0.62 + Math.cos(a) * rp * 0.8,
          zp + rp * 1.1,
          g,
        );
      bl.rotation.z = a;
      bl.rotation.y = 0.45;
    }
    // Roer achter de schroef, onder de overhangende kont. Het blijft binnen de
    // scheepslengte: de maat van de kaart is de lengte over alles.
    const rud = Math.min((L / 2 - zw) * 1.1, rp * 3.2),
      zr = Math.min(zw + rud * 0.7, 0.985 * (L / 2) - rud / 2);
    box(t * 1.8, DR * 0.8, rud, C.under, 0, -DR * 0.55, zr, g);
  }
  // ---- Opbouw, schoorsteen en de dekinrichting per type ----
  const house = (zc, decks, widthFactor, lift = 0, depth = L * 0.085) => {
    const v = side(zc),
      y0 = v.yd + lift,
      step = Math.max(2.4, B * 0.11),
      h = decks * step,
      // De opbouw past op het dek zoals het daar ligt: achterop versmalt de romp, dus
      // de woning versmalt mee en steekt nooit over de verschansing heen.
      width = Math.min(B * widthFactor, v.hd * 1.86);
    box(width, h, depth, C.house, 0, y0 + h / 2, zc, g);
    // Eén raamstrook per woondek: voor, en langs beide zijden.
    for (let d = 0; d < decks; d++) {
      const y = y0 + d * step + step * 0.62;
      box(width * 0.88, step * 0.42, 0.1, C.glass, 0, y, zc - depth / 2 - 0.08, g);
      for (const k of [-1, 1])
        box(0.1, step * 0.42, depth * 0.8, C.glass, k * (width / 2 + 0.06), y, zc, g);
    }
    // Stuurhuis bovenop, met brugvleugels tot buiten de romp.
    const wh = y0 + h,
      wid = Math.min(B * 1.02, v.hd * 2 + B * 0.16);
    box(width * 0.92, step * 0.95, depth * 0.72, C.trim, 0, wh + step * 0.5, zc - depth * 0.06, g);
    box(width * 0.86, step * 0.5, 0.12, C.glass, 0, wh + step * 0.6, zc - depth * 0.42, g);
    box(wid, 0.3, depth * 0.3, C.trim, 0, wh + 0.2, zc - depth * 0.1, g);
    for (const k of [-1, 1])
      box(
        0.12,
        step * 0.6,
        depth * 0.28,
        C.glass,
        k * wid * 0.47,
        wh + step * 0.45,
        zc - depth * 0.1,
        g,
      );
    box(width * 0.9, 0.3, depth * 0.78, C.trim, 0, wh + step, zc - depth * 0.06, g);
    // Radarmast
    const m = wh + step + 0.2;
    cyl(0.18, Math.max(3, B * 0.26), C.trim, 0, m + B * 0.13, zc, g);
    box(B * 0.17, 0.12, 0.5, C.steel, 0, m + B * 0.23, zc, g);
    g.userData.mastHeight = m + B * 0.3;
    g.userData.mastZ = zc;
    return { y0, h, step, top: wh };
  };
  const funnel = (zc, yTop, w, h) => {
    box(w, h, w * 1.15, C.funnel, 0, yTop + h / 2, zc, g);
    box(w * 1.1, h * 0.17, w * 1.25, C.dark, 0, yTop + h, zc, g);
    box(w * 1.06, h * 0.2, w * 1.2, C.trim, 0, yTop + h * 0.52, zc, g);
  };
  const mooringGear = () => {
    for (const k of [-1, 1])
      for (const t of [-0.42, -0.2, 0.18, 0.42]) {
        const z = t * L,
          v = side(z);
        if (v.hd < B * 0.2) continue;
        cyl(
          Math.max(0.12, B * 0.014),
          Math.max(0.5, B * 0.045),
          C.dark,
          k * (v.hd - B * 0.07),
          v.yd + B * 0.02,
          z,
          g,
        );
      }
  };
  const deckCargo = {
    container() {
      const zc = 0.34 * L;
      const built = house(zc, 5, 0.74);
      funnel(zc + L * 0.05, built.top, B * 0.2, B * 0.44);
      // Containerstapels tussen de bak en de opbouw: bays van 12,2 m, rijen van 2,55 m.
      // De buitenste rijen staan lager dan de rijen in het midden, zoals in een echt
      // stuwplan; hoe hoog een stapel wordt, hangt verder van de bay af.
      const z0 = -0.4 * L,
        z1 = 0.24 * L,
        bays = Math.max(1, Math.floor((z1 - z0) / 12.6)),
        // Hoeveel blokken één stapel mag kosten: het totaal moet onder het budget
        // blijven dat een telefoon aankan, hoe lang het schip ook is.
        slices = Math.max(1, Math.min(6, Math.floor(600 / (bays * Math.max(1, (B * 0.9) / 2.6)))));
      const box20 = ['#9a4a40', '#4f6b80', '#a8854e', '#9ea49a', '#54736a', '#7b5570'];
      for (let bay = 0; bay < bays; bay++) {
        const z = z0 + 6.3 + ((z1 - z0 - 12.6) * bay) / Math.max(1, bays - 1),
          v = side(z);
        const rows = Math.max(
          2,
          Math.min(Math.floor((B * 0.9) / 2.6), Math.floor((v.hd * 1.82) / 2.6)),
        );
        box(Math.min(B * 0.94, v.hd * 1.9), 0.5, 12.3, C.hatch, 0, v.yd + 0.35, z, g);
        for (let row = 0; row < rows; row++) {
          const x = (row - (rows - 1) / 2) * 2.6,
            mid = 1 - Math.abs(row - (rows - 1) / 2) / Math.max(1, (rows - 1) / 2),
            // Hoe breder het schip, hoe hoger het stuwplan: een feeder stapelt er drie,
            // een reus zeven. Midscheeps gaat de stapel hoger dan langs de zijde.
            tiers = Math.max(
              2,
              Math.round(1 + Math.min(4, B / 16) + mid * 3 + ((bay * 5 + row) % 3) - 1),
            ),
            n = Math.max(1, Math.min(slices, tiers));
          // De stapel in n blokken: op een feeder is dat elke container apart, op een
          // reus van 400 m één blok per stapel. Op die afstand telt alleen dat de
          // stapels van elkaar verschillen in hoogte en kleur, niet hoe ze gesjord zijn.
          for (let j = 0; j < n; j++) {
            const t0 = Math.round((tiers * j) / n),
              t1 = Math.round((tiers * (j + 1)) / n);
            box(
              2.44,
              2.5 + (t1 - t0 - 1) * 2.62,
              12.1,
              box20[(bay * 3 + row + t1 * 2) % box20.length],
              x,
              v.yd + 1.9 + t0 * 2.62 + ((t1 - t0 - 1) * 2.62) / 2,
              z,
              g,
            );
          }
        }
        // Lashing bridge: de stalen brug tussen twee bays waar de sjorstangen op staan.
        if (bay % 3 === 2 && detail)
          for (const k of [-1, 1])
            box(0.35, B * 0.34, 0.35, C.steel, k * B * 0.42, v.yd + 1 + B * 0.17, z + 6.3, g);
      }
      // Achter de opbouw: machinekamerluik, reddingsboot in haar davit, bolders.
      const za = zc + L * 0.1,
        va = side(za);
      box(B * 0.4, Math.max(0.6, B * 0.035), L * 0.05, C.steel, 0, va.yd + B * 0.018, za, g);
      for (const k of [-1, 1]) {
        box(B * 0.1, B * 0.06, L * 0.035, C.trim, k * B * 0.3, va.yd + B * 0.05, zc - L * 0.04, g);
        cyl(0.12, B * 0.14, C.steel, k * B * 0.33, va.yd + B * 0.09, zc - L * 0.04, g);
      }
    },
    bulk() {
      const zc = 0.32 * L;
      const built = house(zc, 4, 0.72);
      funnel(zc + L * 0.045, built.top, B * 0.19, B * 0.42);
      const z0 = -0.38 * L,
        z1 = 0.24 * L,
        holds = Math.max(3, Math.round((z1 - z0) / (L * 0.1)));
      for (let i = 0; i < holds; i++) {
        const z = z0 + ((i + 0.5) * (z1 - z0)) / holds,
          v = side(z);
        const w = Math.min(B * 0.62, v.hd * 1.3),
          d = ((z1 - z0) / holds) * 0.66;
        box(w + 0.5, Math.max(1.1, B * 0.075), d + 0.5, C.steel, 0, v.yd + B * 0.037, z, g);
        box(w, 0.4, d, C.hatch, 0, v.yd + B * 0.075, z, g);
        for (let r = 0; r < 4; r++)
          box(w, 0.14, 0.2, C.dark, 0, v.yd + B * 0.078, z - d / 2 + (d * (r + 0.5)) / 4, g);
      }
      // Dekkranen tussen de luiken: voet, draaihuis, giek schuin omhoog en de loper
      // met het blok eraan. Ze staan op de hartlijn, tussen twee luiken in.
      if (detail)
        for (let i = 1; i < holds; i++) {
          const z = z0 + (i * (z1 - z0)) / holds,
            v = side(z),
            base = v.yd + B * 0.06;
          cyl(B * 0.09, B * 0.16, C.steel, 0, base + B * 0.08, z, g);
          box(B * 0.26, B * 0.2, B * 0.34, C.rust, 0, base + B * 0.26, z + B * 0.04, g);
          box(B * 0.2, B * 0.1, 0.12, C.glass, 0, base + B * 0.3, z - B * 0.13, g);
          const tip = [0, base + B * 0.78, z - L * 0.07];
          beam([0, base + B * 0.3, z], tip, Math.max(0.14, B * 0.022), C.trim, g);
          beam([0, base + B * 0.44, z + B * 0.1], tip, Math.max(0.08, B * 0.01), C.steel, g);
          cyl(0.1, B * 0.4, C.dark, tip[0], tip[1] - B * 0.2, tip[2], g);
          box(B * 0.07, B * 0.07, B * 0.07, C.dark, tip[0], tip[1] - B * 0.4, tip[2], g);
        }
    },
    tanker() {
      const zc = 0.33 * L;
      const built = house(zc, 4, 0.7);
      funnel(zc + L * 0.045, built.top, B * 0.18, B * 0.4);
      const z0 = -0.4 * L,
        z1 = 0.26 * L,
        yd = deckY(0) + 0.1;
      // Loopbrug op poten over de hele ladingzone, met leuning.
      box(Math.max(1.4, B * 0.07), 0.16, z1 - z0, C.steel, 0, yd + B * 0.09, (z0 + z1) / 2, g);
      for (let z = z0; z <= z1; z += L * 0.04) {
        box(0.16, B * 0.09, 0.16, C.steel, 0, yd + B * 0.045, z, g);
        for (const k of [-1, 1])
          box(0.09, B * 0.045, 0.09, C.rail, k * B * 0.032, yd + B * 0.115, z, g);
      }
      for (const k of [-1, 1]) {
        const r = cyl(0.07, z1 - z0, C.rail, k * B * 0.032, yd + B * 0.137, (z0 + z1) / 2, g);
        r.rotation.x = Math.PI / 2;
      }
      // Ladingleidingen, tankkoepels en hoge ontluchters.
      for (const [x, r] of [
        [-B * 0.13, B * 0.013],
        [-B * 0.09, B * 0.011],
        [B * 0.09, B * 0.012],
        [B * 0.13, B * 0.01],
      ]) {
        const p = cyl(Math.max(0.1, r), z1 - z0, C.steel, x, yd + 0.5, (z0 + z1) / 2, g);
        p.rotation.x = Math.PI / 2;
      }
      const tanks = Math.max(3, Math.round((z1 - z0) / (L * 0.12)));
      for (let i = 0; i < tanks; i++) {
        const z = z0 + ((i + 0.5) * (z1 - z0)) / tanks;
        for (const k of [-1, 1]) {
          cyl(B * 0.045, 0.45, C.trim, k * B * 0.26, yd + 0.2, z, g);
          cyl(B * 0.03, 0.14, C.dark, k * B * 0.26, yd + 0.5, z, g);
        }
        if (detail) {
          cyl(0.12, B * 0.3, C.steel, -B * 0.33, yd + B * 0.15, z + L * 0.02, g);
          cyl(0.26, 0.3, C.rust, -B * 0.33, yd + B * 0.31, z + L * 0.02, g);
          cyl(0.12, B * 0.3, C.steel, B * 0.33, yd + B * 0.15, z - L * 0.02, g);
          cyl(0.26, 0.3, C.rust, B * 0.33, yd + B * 0.31, z - L * 0.02, g);
        }
      }
      // Manifold midscheeps: dwarspijpen met flenzen en een lekbak.
      for (const k of [-1, 1]) {
        const pipe = cyl(
          Math.max(0.13, B * 0.016),
          B * 0.4,
          C.steel,
          k * B * 0.2,
          yd + 0.7,
          -0.04 * L,
          g,
        );
        pipe.rotation.z = Math.PI / 2;
        const fl = cyl(
          Math.max(0.22, B * 0.026),
          0.16,
          '#2f5fae',
          k * B * 0.4,
          yd + 0.7,
          -0.04 * L,
          g,
        );
        fl.rotation.z = Math.PI / 2;
        box(B * 0.1, 0.25, B * 0.1, C.dark, k * B * 0.35, yd + 0.2, -0.04 * L, g);
      }
    },
    coaster() {
      const zc = 0.31 * L;
      const built = house(zc, 2, 0.76);
      funnel(zc + L * 0.055, built.top, B * 0.17, B * 0.38);
      const z0 = -0.36 * L,
        z1 = 0.2 * L;
      for (const [a, b] of [
        [z0, z0 + (z1 - z0) * 0.46],
        [z0 + (z1 - z0) * 0.54, z1],
      ]) {
        const z = (a + b) / 2,
          v = side(z),
          w = Math.min(B * 0.7, v.hd * 1.45);
        box(w + 0.4, Math.max(0.7, B * 0.06), b - a + 0.4, C.steel, 0, v.yd + B * 0.03, z, g);
        box(w, 0.35, b - a, C.hatch, 0, v.yd + B * 0.062, z, g);
      }
      // Eén dekkraan tussen de twee ruimen. Een binnenvaartschip (lang en smal) heeft er
      // geen: daar blijft het dek vlak, en dan is het een aak.
      if (detail && B > L * 0.13) {
        const z = z0 + (z1 - z0) * 0.5,
          base = deckY(z) + B * 0.06;
        cyl(B * 0.07, B * 0.12, C.steel, 0, base + B * 0.06, z, g);
        box(B * 0.2, B * 0.15, B * 0.26, C.rust, 0, base + B * 0.2, z, g);
        beam(
          [0, base + B * 0.24, z],
          [0, base + B * 0.62, z - L * 0.07],
          Math.max(0.1, B * 0.016),
          C.trim,
          g,
        );
      }
    },
    ferry() {
      // Passagiersdekken over bijna de hele lengte, met doorlopende raamstroken.
      const z0 = -0.38 * L,
        z1 = 0.4 * L,
        yd = deckY(0),
        step = Math.max(2.3, B * 0.3),
        decks = L > 60 ? 2 : 1;
      for (let d = 0; d < decks; d++) {
        const w = B * (0.84 - d * 0.1),
          a = z0 + d * L * 0.03,
          b = z1 - d * L * 0.04,
          y = yd + d * step;
        box(w, step * 0.86, b - a, C.house, 0, y + step * 0.43, (a + b) / 2, g);
        for (const k of [-1, 1])
          box(
            0.12,
            step * 0.42,
            (b - a) * 0.9,
            C.glass,
            k * (w / 2 + 0.05),
            y + step * 0.5,
            (a + b) / 2,
            g,
          );
        box(w * 0.8, step * 0.42, 0.12, C.glass, 0, y + step * 0.5, a - 0.06, g);
        box(w + B * 0.08, 0.26, b - a + B * 0.06, C.trim, 0, y + step * 0.86, (a + b) / 2, g);
      }
      // Zonnedek met reling en een stuurhuis voorop.
      const top = yd + decks * step;
      for (const k of [-1, 1])
        for (let z = z0 + 2; z < z1; z += Math.max(2, L * 0.04))
          box(0.1, Math.max(0.8, B * 0.1), 0.1, C.rail, k * B * 0.4, top + B * 0.05, z, g);
      box(B * 0.56, step * 0.8, L * 0.08, C.trim, 0, top + step * 0.4, z0 + L * 0.06, g);
      box(B * 0.5, step * 0.4, 0.12, C.glass, 0, top + step * 0.46, z0 + L * 0.02, g);
      cyl(0.14, B * 0.4, C.trim, 0, top + step * 0.8 + B * 0.2, z0 + L * 0.09, g);
      funnel(z1 - L * 0.06, top + step * 0.1, B * 0.16, B * 0.3);
      g.userData.mastHeight = top + step * 0.8 + B * 0.42;
      g.userData.mastZ = z0 + L * 0.09;
    },
    tug() {
      // Havensleper: opbouw voor het midden, rondomramen, sleeplier achter, dikke
      // stootrand om de hele romp en een stevige schoorsteen.
      const zc = -0.08 * L,
        v = side(zc),
        step = Math.max(2.2, B * 0.32);
      box(B * 0.78, step, L * 0.26, C.house, 0, v.yd + step / 2, zc, g);
      box(B * 0.72, step * 0.45, 0.12, C.glass, 0, v.yd + step * 0.6, zc - L * 0.131, g);
      for (const k of [-1, 1])
        box(0.12, step * 0.45, L * 0.22, C.glass, k * B * 0.39, v.yd + step * 0.6, zc, g);
      const wy = v.yd + step;
      box(B * 0.62, step * 0.9, L * 0.15, C.trim, 0, wy + step * 0.45, zc - L * 0.02, g);
      for (const k of [-1, 1])
        box(0.12, step * 0.5, L * 0.13, C.glass, k * B * 0.31, wy + step * 0.5, zc - L * 0.02, g);
      box(B * 0.58, step * 0.4, 0.12, C.glass, 0, wy + step * 0.5, zc - L * 0.095, g);
      box(B * 0.66, 0.25, L * 0.17, C.trim, 0, wy + step * 0.9, zc - L * 0.02, g);
      cyl(0.14, B * 0.5, C.trim, 0, wy + step * 0.9 + B * 0.25, zc, g);
      g.userData.mastHeight = wy + step * 0.9 + B * 0.52;
      g.userData.mastZ = zc;
      funnel(zc + L * 0.14, v.yd + step * 0.2, B * 0.24, B * 0.52);
      const winch = cyl(B * 0.13, B * 0.42, C.steel, 0, side(0.3 * L).yd + B * 0.12, 0.3 * L, g);
      winch.rotation.z = Math.PI / 2;
      box(B * 0.5, 0.2, B * 0.12, C.dark, 0, side(0.42 * L).yd + B * 0.05, 0.42 * L, g);
      // Stootrand: een dikke band rond de romp, net boven de waterlijn.
      band((z) => {
        const w = side(z),
          y = w.yd - Math.max(0.5, B * 0.07);
        const r = Math.max(0.3, B * 0.055);
        return [
          [-w.at(y - r), y - r, z],
          [-w.at(y) - r, y, z],
          [-w.at(y + r), y + r, z],
        ];
      }, C.dark);
      band((z) => {
        const w = side(z),
          y = w.yd - Math.max(0.5, B * 0.07);
        const r = Math.max(0.3, B * 0.055);
        return [
          [w.at(y + r), y + r, z],
          [w.at(y) + r, y, z],
          [w.at(y - r), y - r, z],
        ];
      }, C.dark);
      box(B * 0.46, B * 0.3, 0.6, C.dark, 0, side(-0.46 * L).yd - B * 0.1, -0.485 * L, g);
    },
    launch() {
      // Havendienst: watertaxi, loodsboot, roeiersboot. Een lage stuurhut voorop met
      // rondomramen, een open werkdek achter, en een stootrand over de volle lengte,
      // want dit bootje ligt de hele dag tegen andermans huid aan.
      const zc = -0.12 * L,
        v = side(zc),
        step = Math.max(1.4, B * 0.5),
        w = Math.min(B * 0.82, v.hd * 1.8);
      box(w, step, L * 0.34, C.house, 0, v.yd + step / 2, zc, g);
      box(w * 0.9, step * 0.5, 0.1, C.glass, 0, v.yd + step * 0.62, zc - L * 0.172, g);
      box(w * 0.9, step * 0.42, 0.1, C.glass, 0, v.yd + step * 0.58, zc + L * 0.172, g);
      for (const k of [-1, 1])
        box(0.1, step * 0.5, L * 0.3, C.glass, k * (w / 2 + 0.05), v.yd + step * 0.62, zc, g);
      box(w * 1.06, 0.14, L * 0.37, C.trim, 0, v.yd + step, zc, g);
      // Open werkdek met een reling eromheen.
      for (const k of [-1, 1])
        for (let z = 0.08 * L; z < 0.46 * L; z += Math.max(1, L * 0.07))
          box(0.08, Math.max(0.5, B * 0.14), 0.08, C.rail, k * v.hd * 0.86, v.yd + B * 0.07, z, g);
      // Stootrand rondom: het enige wat een havenbootje echt nodig heeft.
      for (const k of [-1, 1])
        band((z) => {
          const u = side(z),
            y = u.yd - Math.max(0.18, B * 0.09),
            r = Math.max(0.12, B * 0.07);
          return [
            [k * u.at(y - r), y - r, z],
            [k * (u.at(y) + r), y, z],
            [k * u.at(y + r), y + r, z],
          ];
        }, C.dark);
      // Een lage mast met het toplicht, en een zwaailicht op de hut.
      const m = v.yd + step + 0.1;
      cyl(0.07, Math.max(1.2, B * 0.5), C.trim, 0, m + B * 0.25, zc + L * 0.1, g);
      g.userData.mastHeight = m + B * 0.5;
      g.userData.mastZ = zc + L * 0.1;
    },
  };
  deckCargo[type]();
  mooringGear();
  // Navigatielichten: rood aan bakboord, groen aan stuurboord, op de brugvleugels.
  const navY = (g.userData.mastHeight ?? FB + B * 0.5) - B * 0.12;
  for (const k of [-1, 1]) {
    const m = new T.MeshStandardMaterial({
      color: k < 0 ? '#ff5940' : '#59e6aa',
      emissive: k < 0 ? '#ff2200' : '#00bb66',
      emissiveIntensity: 1.5,
    });
    mesh(
      new T.SphereGeometry(Math.max(0.08, Math.min(B * 0.012, L * 0.006)), 8, 6),
      m,
      k * B * 0.48,
      navY,
      g.userData.mastZ ?? 0,
      g,
    );
  }
  g.userData.seaType = type;
  g.userData.freeboard = FB;
  g.userData.draft = DR;
  return g;
}
