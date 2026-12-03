import * as T from '../../vendor/three.js';
// Een romp wordt gebouwd uit spanten: per station langs de lengte een lijn punten over
// de huid, van bakboord naar stuurboord. Tussen twee stations spant deze functie een
// strook driehoeken. Eén band is één kleur — de rode bodem, de zwarte boottopping, het
// bovenwaterschip — en batchVessel() voegt ze daarna tot één mesh samen.
// De normalen worden per driehoek gezet: dat geeft de vlakke, hoekige stijl van het spel.
export function loftBand(mesh, parent, stations, sectionAt, color) {
  const pos = [];
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = sectionAt(stations[i]),
      b = sectionAt(stations[i + 1]);
    for (let j = 0; j + 1 < a.length; j++) {
      const p = [a[j], a[j + 1], b[j + 1], b[j]];
      pos.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return mesh(geo, color, 0, 0, 0, parent);
}
// De stations zelf: n + 1 waarden van achter naar voren (de boeg ligt op −z).
export const stationsBetween = (stern, bow, n) =>
  Array.from({ length: n + 1 }, (_, i) => stern + ((bow - stern) * i) / n);
