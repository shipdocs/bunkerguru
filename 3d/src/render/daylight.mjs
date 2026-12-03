// Day and night from the harbour clock (fase 3). Pure numbers, no Three.js, so the
// tests can check them: night 0 at noon … 1 at midnight, dusk warm at sunrise/sunset.
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Sun up at 6:00, down at 21:00 (Dutch summer-ish); twilight one hour either side.
export function daylight(daySeconds) {
  const h = (((daySeconds % 86400) + 86400) % 86400) / 3600;
  const night = 1 - smooth(4.8, 6.6, h) * (1 - smooth(20.4, 22.2, h));
  const dusk = Math.max(0, 1 - Math.abs(h - 6.2) / 1.2) + Math.max(0, 1 - Math.abs(h - 21) / 1.2);
  return { hour: h, night, dusk: Math.min(1, dusk) };
}
const mix = (a, b, t) => a + (b - a) * t;
const mixHex = (a, b, t) => {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  let out = 0;
  for (const sh of [16, 8, 0]) out |= Math.round(mix((pa >> sh) & 255, (pb >> sh) & 255, t)) << sh;
  return '#' + out.toString(16).padStart(6, '0');
};
// Colours and intensities for the scene. Night stays readable: deep blue, not black.
export function skyLook(daySeconds) {
  const { night, dusk } = daylight(daySeconds);
  const day = { sky: '#4e86b0', fog: '#c4d2d3', sun: '#ffe9bf' };
  // Sunrise and sunset: the zenith stays blue, the horizon glows.
  const eve = { sky: '#526b9e', fog: '#e8b588', sun: '#ffa85a' };
  const dark = { sky: '#0a1429', fog: '#293f56', sun: '#9fb6ff' };
  const lit = (k) => mixHex(mixHex(day[k], eve[k], dusk * (1 - night)), dark[k], night);
  return {
    night,
    dusk,
    sky: lit('sky'),
    fog: lit('fog'),
    sunColor: lit('sun'),
    sun: mix(3.05, 0.27, night),
    hemi: mix(1.12, 0.56, night),
    exposure: mix(1.02, 1.07, night),
  };
}

// Where the sun stands (unit vector towards it; x east, y up, z south): up in the
// east-north-east at dawn, high in the south early in the afternoon, down in the
// west-north-west in the evening (Rotterdam, summer). At night the moon, in the south.
export function sunDirection(daySeconds) {
  const h = (((daySeconds % 86400) + 86400) % 86400) / 3600;
  const day = Math.max(0, Math.min(1, (h - 5.5) / 16));
  const az = ((70 + day * 220) * Math.PI) / 180,
    el = (Math.max(7, 55 * Math.sin(day * Math.PI)) * Math.PI) / 180;
  const sx = Math.sin(az) * Math.cos(el),
    sy = Math.sin(el),
    sz = -Math.cos(az) * Math.cos(el);
  // Hand over to the moon in the hour around 05:00 and 22:00, without a jump.
  const m = Math.max(0, Math.min(1, h < 12 ? 5.5 - h : h - 21.5)),
    mn = norm(0.25, 0.75, 0.6);
  return norm(sx + (mn.x - sx) * m, sy + (mn.y - sy) * m, sz + (mn.z - sz) * m);
}
function norm(x, y, z) {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}
