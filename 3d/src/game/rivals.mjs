// Rival bunker boats Bunker Bert and Truus Tank (engine.js updateRivals), simplified for
// 3D: they plan a route over water, load at a terminal, sail to a seagoing ship and
// bunker it. They look out ahead and stop for the player, each other and traffic,
// replan when stuck and are towed to the fairway if they stay stuck. All 110 × 11 m.
// Times in simulated seconds (2D values × 3).
//
// They sail on the straight MAP (see maps/warp.mjs): x, z, h and every route, quay and
// lane in this file are map coordinates. simulation.mjs hands in the player at its map
// position and publishes each boat's world pose (wx, wz, wh) after the update.
import {
  MAP,
  terminals,
  customers,
  basins,
  stripSpot,
  waterRouteM as waterRoute,
  waterAtM as waterAt,
  riverFrameM,
  riverAtM,
  riverHalfAt,
  inBasin as inBasinOf,
} from '../maps/index.mjs';
import { hullContacts } from './collisions.mjs';
const SIM = 3;
// On a real harbour (twice the length of a 2D map) the AI skippers cruise a little
// faster, so the competition keeps its pace. Approach and berthing stay as they are.
const PACE = MAP.aiPace || 1;
const RL = 55; // half length (m)
export const RIVAL_DEFS = [
  { name: 'Bunker Bert', color: '#c0392b', spd: 6.0 },
  { name: 'Truus Tank', color: '#8e44ad', spd: 5.6 },
];
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function clearTo(a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.max(1, Math.ceil(d / 8));
  for (let i = 1; i <= n; i++)
    if (!waterAt(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 6)) return false;
  return true;
}
export function createRivals(saved = []) {
  if (MAP.id === 'training') return [];
  return RIVAL_DEFS.map((d, i) => {
    const p = MAP.rivals[i] || MAP.mstart,
      sv = saved[i] || {};
    return {
      ...d,
      length: 110,
      beam: 11,
      x: Number.isFinite(sv.x) && waterAt(sv.x, sv.z, 6) ? sv.x : p.x,
      z: Number.isFinite(sv.z) && waterAt(sv.x, sv.z, 6) ? sv.z : p.z,
      h: Number.isFinite(sv.h) ? sv.h : p.h,
      cur: 0,
      gold: sv.gold ?? 300,
      jobs: sv.jobs ?? 0,
      grudge: sv.grudge ?? 0,
      damage: 0,
      mode: 'idle',
      path: [],
      wait: (2 + i * 4) * SIM,
      target: null,
      term: null,
      racing: false,
      stuckT: 0,
      hitCD: 0,
    };
  });
}
export const saveRivals = (rivals) =>
  rivals
    .filter((r) => !r.own)
    .map((r) => ({
      gold: Math.round(r.gold),
      jobs: r.jobs,
      x: r.x,
      z: r.z,
      h: r.h,
      grudge: r.grudge || 0,
    }));

// The player's boat, as last seen by updateRivals: berths it lies at are taken.
const playerRef = { p: null };
// Is the player lying (or slowly manoeuvring) at this quay stretch?
function playerAt(t, margin = 40) {
  const p = playerRef.p;
  if (!p || Math.hypot(p.u || 0, p.v || 0) > 1.5) return false;
  return p.x > t.x0 - margin && p.x < t.x1 + margin && p.z > t.z0 - margin && p.z < t.z1 + margin;
}
function terminalSpot(r, rivals) {
  const byDist = terminals
    .map((t, i) => i)
    .sort(
      (a, b) =>
        Math.hypot(terminals[a].mx - r.x, terminals[a].mz - r.z) -
        Math.hypot(terminals[b].mx - r.x, terminals[b].mz - r.z),
    );
  const len = (t) => t.len ?? (t.alongZ ? t.z1 - t.z0 : t.x1 - t.x0);
  // A short terminal holds one boat; a rival or the player there makes it busy.
  // A long one holds two – but with the player lying there, only one rival fits.
  const heading = (i) =>
    rivals.some((o) => o !== r && o.term === i && ['toTerminal', 'loading'].includes(o.mode));
  const busy = (i) =>
    len(terminals[i]) < 4 * RL + 40
      ? playerAt(terminals[i]) || heading(i)
      : playerAt(terminals[i]) && heading(i);
  const ti = byDist.find((i) => !busy(i)) ?? byDist[0],
    t = terminals[ti];
  // Two berths along a long terminal: take the one no other boat is heading for.
  const taken = rivals.some(
    (o) => o !== r && o.term === ti && o.slot === 0 && ['toTerminal', 'loading'].includes(o.mode),
  );
  let slot = (r.slot = r.own ? (taken ? 1 : 0) : rivals.indexOf(r) % 2);
  const l = len(t),
    pos = (s) => (s - 0.5) * (2 * RL + 20);
  // On a long terminal, the berth away from the player when the player lies there.
  if (l >= 4 * RL + 40 && playerAt(t)) {
    const pc = t.tx
      ? (playerRef.p.x - t.mx) * t.tx + (playerRef.p.z - t.mz) * t.tz
      : t.alongZ
        ? playerRef.p.z - t.mz
        : playerRef.p.x - t.mx;
    slot = r.slot = Math.abs(pos(0) - pc) > Math.abs(pos(1) - pc) ? 0 : 1;
  }
  const d = l < 4 * RL + 40 ? 0 : pos(slot);
  // Lie against the wall: half a beam plus a fender off the quay.
  return {
    ti,
    ...stripSpot(t, d),
    away: t.away || (t.alongZ ? { x: -t.wall, z: 0 } : { x: 0, z: -t.wall }),
  };
}
function berthSpot(bi) {
  const b = customers[bi];
  return {
    x: b.mx,
    z: b.mz,
    h: b.mh,
    away: b.away && MAP.real ? b.away : b.alongX ? { x: 0, z: b.side } : { x: b.side, z: 0 },
  };
}
function plan(r, spot) {
  // Approach parallel to the quay: a point one ship length before the spot, first
  // reached from further off the wall, so a 110 m hull never has to turn against it.
  const away = spot.away || { x: 0, z: 0 };
  const cands = [spot.h, spot.h + Math.PI].map((h) => {
    const pre = {
      x: spot.x - Math.sin(h) * (RL * 2 + 40),
      z: spot.z + Math.cos(h) * (RL * 2 + 40),
      h,
    };
    let off = null;
    const bx = -Math.sin(h) * 70,
      bz = Math.cos(h) * 70;
    for (const k of [70, 45, 25])
      if (waterAt(pre.x + bx + away.x * k, pre.z + bz + away.z * k, 14)) {
        off = { x: pre.x + bx + away.x * k, z: pre.z + bz + away.z * k };
        break;
      }
    // Room for the whole hull behind the approach point (not against a basin head).
    const ax = away.x * 14,
      az = away.z * 14;
    const room = waterAt(
      pre.x + ax - Math.sin(h) * (RL + 40),
      pre.z + az + Math.cos(h) * (RL + 40),
      6,
    );
    return { pre, off, ok: waterAt(pre.x + ax, pre.z + az, 6) && room };
  });
  const c =
    cands
      .filter((c) => c.ok)
      .sort(
        (a, b) =>
          Math.hypot(a.pre.x - r.x, a.pre.z - r.z) - Math.hypot(b.pre.x - r.x, b.pre.z - r.z),
      )[0] || cands[0];
  const first = c.off || c.pre;
  const route = waterRoute({ x: r.x, z: r.z }, first, 16).slice(1);
  r.path = [...route, { x: spot.x, z: spot.z, final: true, h: c.pre.h }];
  r.stuckT = 0;
}
export function rivalStartJob(r, bi, rivals, racing = false) {
  const spot = terminalSpot(r, rivals);
  r.term = spot.ti;
  r.target = bi;
  r.racing = racing;
  r.mode = 'toTerminal';
  plan(r, spot);
}
// fx: {say, sound}; player: state; traffic: list. Returns an event or null:
// {kind:'stole', rival} when a racing rival bunkered the player's ship first.
// Alongside first wins (engine.js): a racing rival arriving before the player has
// started bunkering takes the job; arriving after, it gives up and sails on.
function arrive(r, player) {
  if (r.mode === 'toTerminal') {
    r.mode = 'loading';
    r.wait = (8 + Math.random() * 6) * SIM;
    return null;
  }
  const contested = r.racing && player.job?.berth === r.target;
  if (contested && ['bunker', 'done'].includes(player.phase)) {
    Object.assign(r, { racing: false, target: null, mode: 'idle', wait: 10 * SIM });
    return null;
  }
  r.mode = 'bunkering';
  r.wait = 8 * SIM;
  return contested ? { kind: 'stole', rival: r } : null;
}
const gatesRef = { list: [] };
// Personality from the 2D game: a rival under way that finds you close ahead gives
// one blast on the horn and, half the time, a remark on the VHF. Once per meeting.
const HAILS = [
  'Bunkerguru, aan de kant, je ligt in de weg!',
  'Bunkerguru, ik kom over stuurboord, ruimte graag!',
  'Bunkerguru, even opletten daar, ik heb haast!',
  'Bunkerguru, slaap je? Ik wil erlangs!',
];
function hail(r, player, fx) {
  if (r.own || player.phase === 'sunk') return;
  const dx = player.x - r.x,
    dz = player.z - r.z,
    d = Math.hypot(dx, dz);
  if (d > 420) r.honked = false;
  if (r.honked || d > 190 || !(r.cur > 1)) return;
  // Only when the player is ahead of the bow (heading h: forward = sin h, −cos h).
  if (dx * Math.sin(r.h) - dz * Math.cos(r.h) < d * 0.6) return;
  r.honked = true;
  fx.sound?.('horn');
  if (Math.random() < 0.5)
    fx.radio?.([{ who: r.name, spk: 3, text: HAILS[Math.floor(Math.random() * HAILS.length)] }]);
}
export function updateRivals(rivals, dt, player, traffic, fx = {}, gates = []) {
  gatesRef.list = gates;
  playerRef.p = player;
  let event = null;
  for (const r of rivals) {
    if (r.hitCD > 0) r.hitCD -= dt;
    if (r.mode === 'sunk') {
      r.sinkT += dt;
      if (r.sinkT > 9 * SIM) {
        const t = terminals[Math.floor(Math.random() * terminals.length)];
        Object.assign(r, {
          x: t.mx,
          z: t.mz,
          h: t.mh,
          damage: 0,
          mode: 'idle',
          wait: 6 * SIM,
          cur: 0,
        });
      }
      continue;
    }
    if (r.damage >= 100) {
      r.mode = 'sunk';
      r.sinkT = 0;
      r.cur = 0;
      fx.say?.('🫧 ' + r.name + ' is gezonken!', 4);
      fx.sound?.('sink');
      continue;
    }
    hail(r, player, fx);
    if (r.mode === 'idle') {
      r.cur = 0;
      if (r.own) continue; // your own boats wait for orders (fleet.mjs)
      r.wait -= dt;
      if (r.wait <= 0) {
        const pool = customers
          .map((_, i) => i)
          .filter(
            (i) =>
              !customers[i].gate &&
              i !== player.job?.berth &&
              !rivals.some((o) => o.target === i && o !== r),
          );
        if (pool.length) {
          // Een schipper pakt werk in de buurt, niet aan de andere kant van de haven.
          // Uit de drie dichtstbijzijnde ligplaatsen, zodat ze niet allemaal dezelfde
          // kiezen. Op een kaart van 18 km (Amsterdam IJ) scheelt dat een half uur
          // varen per klus; op een korte kaart merk je er weinig van.
          const near = pool
            .sort(
              (a, b) =>
                Math.hypot(customers[a].x - r.x, customers[a].z - r.z) -
                Math.hypot(customers[b].x - r.x, customers[b].z - r.z),
            )
            .slice(0, 3);
          rivalStartJob(r, near[Math.floor(Math.random() * near.length)], rivals);
        } else r.wait = 3 * SIM;
      }
      continue;
    }
    if (r.mode === 'loading' || r.mode === 'bunkering') {
      r.cur = 0;
      r.wait -= dt;
      if (r.mode === 'loading' && r.damage > 0) {
        const fix = Math.min(r.damage, (dt / SIM) * 10);
        r.damage -= fix;
        r.gold = Math.max(0, r.gold - fix * 2);
      }
      if (r.wait <= 0) {
        if (r.mode === 'loading') {
          r.mode = 'toShip';
          plan(r, berthSpot(r.target));
        } else if (r.own) {
          // Paid by fleetTick from the job it carried.
          Object.assign(r, { finished: true, target: null, mode: 'idle', wait: 0 });
          r.jobs++;
        } else {
          r.gold += 400 + Math.round(Math.random() * 500);
          r.jobs++;
          r.racing = false;
          r.target = null;
          r.mode = 'idle';
          r.wait = (10 + Math.random() * 20) * SIM;
          // Leave the berth: first straight ahead to the fairway.
        }
      }
      continue;
    }
    // Stuck? Replan after 15 s, towed to the fairway after 45 s (2D seconds).
    if (r.stuckX === undefined || Math.hypot(r.x - r.stuckX, r.z - r.stuckZ) > 8) {
      r.stuckX = r.x;
      r.stuckZ = r.z;
      r.stuckT = 0;
      r.replanned = false;
    } else r.stuckT += dt;
    const spotNow = () => (r.mode === 'toTerminal' ? terminalSpot(r, rivals) : berthSpot(r.target));
    if (r.stuckT > 15 * SIM && !r.replanned) {
      r.replanned = true;
      plan(r, spotNow());
    }
    if (r.stuckT > 45 * SIM) {
      if (MAP.river) {
        // Towed onto the downbound side of the fairway, abreast of where it was.
        const f = riverFrameM(r.x, r.z),
          q = riverAtM(f.s, -riverHalfAt(f.s) * 0.3);
        Object.assign(r, { x: q.x, z: q.z, h: q.h + Math.PI });
      } else {
        const lane = MAP.lanes ? MAP.lanes.down : -20;
        r.z = Math.abs(r.z) < MAP.riverHalf ? lane : Math.sign(r.z) * (MAP.riverHalf - 33);
        r.h = -Math.PI / 2;
      }
      r.cur = 0;
      r.stuckT = 0;
      plan(r, spotNow());
    }
    const wp = r.path[0];
    if (!wp) {
      r.mode = 'idle';
      r.wait = 3 * SIM;
      continue;
    }
    const dx = wp.x - r.x,
      dz = wp.z - r.z,
      d = Math.hypot(dx, dz);
    const segA = Math.atan2(dx, -dz);
    let da = ang(segA - r.h);
    const last = r.path.length === 1;
    let target = last
      ? Math.min(r.spd, 0.3 + d / 45)
      : r.path.length === 2
        ? Math.min(r.spd, 3.5)
        : r.spd * PACE;
    if (r.path.length >= 2) {
      // A bend ahead: slow down in time (engine.js: "bocht verderop: afremmen").
      const n2 = r.path[1],
        turn = Math.abs(ang(Math.atan2(n2.x - wp.x, -(n2.z - wp.z)) - segA));
      if (turn > 0.5) target = Math.min(target, 0.6 + d / 50);
    }
    const astern = Math.abs(da) > Math.PI - 0.45 && Math.abs(Math.sin(da)) * d < 13 && d < 3 * RL;
    if (astern) {
      da = ang(segA + Math.PI - r.h);
      target = Math.min(target, 3);
    } else if (Math.abs(da) > 0.12 && !(last && d < 25))
      target = Math.min(target, Math.abs(da) > 0.45 ? 0.15 : 0.6);
    // Final metres: slide in parallel to the quay.
    let wantH = segA;
    if (last && d < 40) {
      const ha = [wp.h, wp.h + Math.PI].sort(
        (a, b) => Math.abs(ang(a - r.h)) - Math.abs(ang(b - r.h)),
      )[0];
      wantH = ha;
      da = ang(ha - r.h);
    } else if (astern) wantH = segA + Math.PI;
    // Lookout ahead: player, other rivals, traffic.
    const sgn = astern ? -1 : 1,
      fx0 = Math.sin(r.h) * sgn,
      fz0 = -Math.cos(r.h) * sgn;
    const me = rivals.indexOf(r);
    const moored = (o) => o.mode === 'loading' || o.mode === 'bunkering';
    const obstacles = [
      { x: player.x, z: player.z, len: 110, still: player.moored },
      ...rivals
        .filter((o) => o !== r && o.mode !== 'sunk')
        // Two rivals face to face: the second one gives way, the first goes on.
        .filter((o) => !(o.yieldTo === me && me < rivals.indexOf(o)))
        .map((o) => ({ x: o.x, z: o.z, len: 110, rival: rivals.indexOf(o), still: moored(o) })),
      ...traffic.map((t) => ({
        x: t.x,
        z: t.z,
        len: t.length,
        vx: t.path ? t.vx : t.axis === 'x' ? t.v * t.k : 0,
        vz: t.path ? t.vz : t.axis === 'z' ? t.v * t.k : 0,
      })),
    ];
    // Patience runs out: after half a minute of waiting, pass with care (the hull
    // contacts still keep everyone apart) instead of waiting for ever.
    r.waitT = r.yield ? (r.waitT || 0) + dt : 0;
    const impatient = r.waitT > 30 * SIM;
    r.yieldTo = null;
    r.yield = false;
    if (!impatient)
      for (const o of obstacles) {
        const ox = o.x - r.x,
          oz = o.z - r.z,
          ahead = ox * fx0 + oz * fz0,
          lat = Math.abs(ox * -fz0 + oz * fx0);
        // A boat lying alongside a quay is passed, not waited for.
        if (o.still && lat > 16) continue;
        const reach = RL + o.len / 2 + 30 + Math.abs(r.cur) * 12;
        if (ahead > 0 && ahead < reach && lat < 30 + o.len * 0.15) {
          // Behind a ship going the same way: follow at its speed, don't stop dead.
          const along = (o.vx || 0) * fx0 + (o.vz || 0) * fz0;
          const follow = along > 0.5 && ahead > RL + o.len / 2 ? along * 0.9 : null;
          target = Math.min(target, follow ?? (ahead < RL + o.len / 2 + 10 ? 0 : 0.8));
          if (follow === null) r.yield = true;
          if (o.rival !== undefined) r.yieldTo = o.rival;
        }
      }
    // A basin with another rival manoeuvring in it: wait at the mouth (engine.js).
    const inBasin = (p) =>
      basins.find((b) =>
        b.poly ? inBasinOf(b, p.x, p.z) : p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1,
      );
    const mine = inBasin(r),
      next = inBasin(wp);
    if (next && next !== mine)
      for (const o of rivals)
        if (
          o !== r &&
          o.mode !== 'sunk' &&
          o.mode !== 'loading' &&
          o.mode !== 'bunkering' &&
          inBasin(o) === next &&
          Math.hypot(o.x - r.x, o.z - r.z) < 500
        ) {
          target = 0;
          r.yield = true;
        }
    // Final glide: within two ship lengths of the spot, come in parallel and slide
    // the last metres alongside (bow thruster and a skilled skipper).
    if (last && d < 2 * RL + 200 && !clearTo(r, wp)) {
      // Straight line to the spot crosses land: route round the corner first.
      const via = waterRoute({ x: r.x, z: r.z }, { x: wp.x, z: wp.z }, 10).slice(1, -1);
      if (via.length) {
        r.path = [...via, wp];
        continue;
      }
    }
    if (last && d < 2 * RL + 200) {
      // Never glide into the player: hold off while its hull is in the way, and
      // look for another berth if it stays there (it is loading or bunkering).
      const pd = Math.hypot(player.x - wp.x, player.z - wp.z),
        pr = Math.hypot(player.x - r.x, player.z - r.z);
      if (
        pd < 2 * RL + 15 ||
        (pr < 2 * RL + 10 && (player.x - r.x) * dx + (player.z - r.z) * dz > 0)
      ) {
        // Stop dead (gliding speeds are low): no metre more towards the player.
        r.cur = 0;
        if (!r.blockT && !r.own && Math.random() < 0.5)
          fx.radio?.([
            { who: r.name, spk: 3, text: 'Bunkerguru, schiet eens op, ik wacht op die plek!' },
          ]);
        r.blockT = (r.blockT || 0) + dt;
        if (r.blockT > 8 * SIM && r.mode === 'toTerminal') {
          r.blockT = 0;
          const spot = terminalSpot(r, rivals);
          r.term = spot.ti;
          plan(r, spot);
        }
        continue;
      }
      r.blockT = 0;
      const ha = [wp.h, wp.h + Math.PI].sort(
        (a, b) => Math.abs(ang(a - r.h)) - Math.abs(ang(b - r.h)),
      )[0];
      r.h += Math.max(-0.08 * dt, Math.min(0.08 * dt, ang(ha - r.h)));
      const v = Math.min(1.6, 0.2 + d / 40) * (Math.abs(ang(ha - r.h)) > 0.6 ? 0.3 : 1);
      r.cur += Math.max(-0.25 * dt, Math.min(0.15 * dt, v - r.cur));
      const step = Math.min(d, r.cur * dt);
      if (d > 1e-6) {
        r.x += (dx / d) * step;
        r.z += (dz / d) * step;
      }
      if (d < 3 && Math.abs(ang(ha - r.h)) < 0.05) {
        r.path = [];
        r.cur = 0;
        r.x = wp.x;
        r.z = wp.z;
        event = arrive(r, player) || event;
      }
      continue;
    }
    // Speed and turning: a 110 m boat, about 0.1 rad/s at speed.
    const sp = target * sgn;
    r.cur += Math.max(-0.25 * dt, Math.min(0.15 * dt, sp - r.cur));
    const turn = (0.04 + Math.min(0.08, Math.abs(r.cur) * 0.03)) * dt;
    r.h += Math.max(-turn, Math.min(turn, ang(wantH - r.h)));
    r.x += Math.sin(r.h) * r.cur * dt;
    r.z -= Math.cos(r.h) * r.cur * dt;
    // Same hull probes as the player against quays and moored ships: slide, never overlap.
    const hull = {
      x: r.x,
      z: r.z,
      h: r.h,
      u: r.cur,
      v: 0,
      r: 0,
      damage: r.damage,
      hitCD: r.hitCD,
      shipId: 'legacy',
    };
    const dmg = hullContacts(hull, dt, {
      space: 'map',
      gates: gatesRef.list,
      traffic,
      rivals: rivals.filter((o) => o !== r),
    });
    r.x = hull.x;
    r.z = hull.z;
    if (dmg) r.damage += dmg * 0.3; // scraping a quay should not sink an AI skipper
    r.hitCD = hull.hitCD;
    if (Math.abs(hull.u) < Math.abs(r.cur)) r.cur = hull.u;
    // Waypoint reached; sharp corners need to be sailed closer.
    const turnNext =
      r.path.length >= 2
        ? Math.abs(ang(Math.atan2(r.path[1].x - wp.x, -(r.path[1].z - wp.z)) - segA))
        : 0;
    if (!last && d < (turnNext > 0.8 ? 14 : 30)) r.path.shift();
    else if (last && d < 6 && Math.abs(r.cur) < 0.6) {
      r.path = [];
      r.cur = 0;
      event = arrive(r, player) || event;
    }
  }
  return event;
}
