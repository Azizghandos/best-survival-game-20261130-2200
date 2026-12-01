// The vale itself: terrain, resources, buildings, and the day-night clock.
// Everything here is pure data plus small helpers; drawing lives in render.js.
import { TILE, WORLD_W, WORLD_H, T, RESOURCE_KINDS, CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS } from './config.js';
import { mulberry32, randInt, chance } from './random.js';

/** Build a fresh world from a seed. Returns { tiles, resources, fires, fences, torches }. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  for (let i = 0; i < tiles.length; i += 1) tiles[i] = chance(rng, 0.24) ? T.GRASS2 : T.GRASS;

  // A pond in the north-west, drawn as a blobby ellipse of water.
  const pondX = 12;
  const pondY = 8;
  for (let y = 0; y < WORLD_H; y += 1) {
    for (let x = 0; x < WORLD_W; x += 1) {
      const dx = (x - pondX) / 7;
      const dy = (y - pondY) / 4.5;
      if (dx * dx + dy * dy < 1) tiles[y * WORLD_W + x] = T.WATER;
    }
  }
  // Flower meadows: a few soft patches for colour.
  for (let p = 0; p < 7; p += 1) {
    const cx = randInt(rng, 4, WORLD_W - 5);
    const cy = randInt(rng, 4, WORLD_H - 5);
    for (let i = 0; i < 14; i += 1) {
      const x = cx + randInt(rng, -3, 3);
      const y = cy + randInt(rng, -2, 2);
      if (inBounds(x, y) && tiles[y * WORLD_W + x] === T.GRASS) tiles[y * WORLD_W + x] = T.FLOWER;
    }
  }
  // The camp clearing near the middle, where the player starts: a rounded
  // worn patch, not a rectangle — a rectangle of dirt reads as a UI slab.
  const clearX = Math.floor(WORLD_W / 2);
  const clearY = Math.floor(WORLD_H / 2);
  for (let y = clearY - 3; y <= clearY + 3; y += 1) {
    for (let x = clearX - 4; x <= clearX + 4; x += 1) {
      const dx = (x - clearX) / 3.6;
      const dy = (y - clearY) / 2.6;
      if (dx * dx + dy * dy >= 1) continue;
      if (inBounds(x, y) && tiles[y * WORLD_W + x] !== T.WATER) tiles[y * WORLD_W + x] = T.CLEARING;
    }
  }

  // Resources: scattered, kept clear of the pond and the clearing.
  const resources = [];
  const spots = [];
  for (let y = 1; y < WORLD_H - 1; y += 1) {
    for (let x = 1; x < WORLD_W - 1; x += 1) {
      if (tiles[y * WORLD_W + x] === T.WATER) continue;
      if (Math.abs(x - clearX) <= 4 && Math.abs(y - clearY) <= 3) continue;
      spots.push([x, y]);
    }
  }
  // Shuffle the spots with the seeded stream so placement is stable per seed.
  for (let i = spots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = spots[i];
    spots[i] = spots[j];
    spots[j] = tmp;
  }
  const plan = [
    ['tree', 46], ['oak', 22], ['rock', 26], ['bush', 20], ['tuft', 30],
  ];
  let cursor = 0;
  for (const [kind, count] of plan) {
    for (let n = 0; n < count && cursor < spots.length; n += 1, cursor += 1) {
      const [tx, ty] = spots[cursor];
      const def = RESOURCE_KINDS[kind];
      resources.push({ kind, tx, ty, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, hp: def.hp, maxHp: def.hp });
    }
  }

  return {
    tiles,
    resources,
    fires: [], // { x, y, kind: 'campfire', light }
    fences: [], // { tx, ty, x, y, hp, maxHp }
    torches: [], // { x, y, light }
    clearX,
    clearY,
  };
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
}

export function tileAt(world, tx, ty) {
  if (!inBounds(tx, ty)) return T.WATER; // outside the vale is water: impassable
  return world.tiles[ty * WORLD_W + tx];
}

/** True when a tile blocks walking (water, or a resource standing on it). */
export function tileSolid(world, tx, ty) {
  if (tileAt(world, tx, ty) === T.WATER) return true;
  for (const r of world.resources) if (r.tx === tx && r.ty === ty) return true;
  for (const f of world.fences) if (f.tx === tx && f.ty === ty) return true;
  return false;
}

/** True when a point (px) is free for a circle of the given radius to stand on. */
export function pointFree(world, x, y, radius) {
  const minTx = Math.floor((x - radius) / TILE);
  const maxTx = Math.floor((x + radius) / TILE);
  const minTy = Math.floor((y - radius) / TILE);
  const maxTy = Math.floor((y + radius) / TILE);
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      if (!tileSolid(world, tx, ty)) continue;
      const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
      const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < radius * radius) return false;
    }
  }
  for (const fire of world.fires) {
    const dx = x - fire.x;
    const dy = y - fire.y;
    if (dx * dx + dy * dy < (radius + 14) * (radius + 14)) return false;
  }
  return true;
}

/** Nearest living resource to a point, within maxDist px, or null. */
export function nearestResource(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const r of world.resources) {
    const dx = r.x - x;
    const dy = r.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

// ---- the clock ----

/** Phase of the cycle for a clock value in [0, CYCLE_SECONDS). */
export function clockPhase(clock) {
  if (clock < DAY_SECONDS) return 'day';
  if (clock < DAY_SECONDS + DUSK_SECONDS) return 'dusk';
  return 'night';
}

/** 0..1 daylight: 1 at noon, 0 in the deep night. Used for the sky tint. */
export function daylight(clock) {
  const phase = clockPhase(clock);
  if (phase === 'day') {
    const t = clock / DAY_SECONDS; // 0 dawn .. 1 dusk
    return 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  }
  if (phase === 'dusk') {
    const t = (clock - DAY_SECONDS) / DUSK_SECONDS;
    return 0.55 * (1 - t);
  }
  const t = (clock - DAY_SECONDS - DUSK_SECONDS) / (CYCLE_SECONDS - DAY_SECONDS - DUSK_SECONDS);
  return 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
}

/** Human label for the clock, e.g. "DAY 2 — MORNING" / "NIGHT 2". */
export function clockLabel(clock, day) {
  const phase = clockPhase(clock);
  if (phase === 'day') {
    const t = clock / DAY_SECONDS;
    const part = t < 0.25 ? 'MORNING' : t < 0.6 ? 'MIDDAY' : t < 0.85 ? 'AFTERNOON' : 'EVENING';
    return `DAY ${day} — ${part}`;
  }
  if (phase === 'dusk') return `DAY ${day} — DUSK`;
  return `NIGHT ${day}`;
}
