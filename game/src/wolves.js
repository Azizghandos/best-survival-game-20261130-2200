// Shade wolves: the night threat. They spawn at the vale's edges after dark,
// hunt the player, and will not step into a campfire's light. They are scared
// off by dawn and drop ember-meat when slain.
import { TILE, WORLD_W, WORLD_H, T, WOLF_SPEED, WOLF_HP, WOLF_BITE, WOLF_BITE_COOLDOWN, WOLF_COUNT_BASE, WOLF_COUNT_CAP, FIRE_KEEP_OUT } from './config.js';
import { tileAt, pointFree } from './world.js';

export function createWolf(x, y, rng) {
  return {
    x, y,
    hp: WOLF_HP, maxHp: WOLF_HP,
    state: 'hunt', // hunt | flee
    attackCd: 0,
    flashT: 0,
    phase: rng() * Math.PI * 2, // idle bob phase, so wolves don't move in lockstep
    dead: false,
  };
}

/** How many wolves tonight (night number counts from 1). */
export function wolvesTonight(day) {
  return Math.min(WOLF_COUNT_BASE + (day - 1), WOLF_COUNT_CAP);
}

/** Spawn tonight's wolves at the map edges, away from the player. */
export function spawnWolves(game, count, rng) {
  const p = game.player;
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 200) {
    guard += 1;
    const side = Math.floor(rng() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = 2 * TILE + rng() * (WORLD_W - 4) * TILE; y = 2 * TILE; }
    if (side === 1) { x = 2 * TILE + rng() * (WORLD_W - 4) * TILE; y = (WORLD_H - 2) * TILE; }
    if (side === 2) { x = 2 * TILE; y = 2 * TILE + rng() * (WORLD_H - 4) * TILE; }
    if (side === 3) { x = (WORLD_W - 2) * TILE; y = 2 * TILE + rng() * (WORLD_H - 4) * TILE; }
    const dx = x - p.x;
    const dy = y - p.y;
    if (dx * dx + dy * dy < 420 * 420) continue; // not on top of the player
    if (!pointFree(game.world, x, y, 14)) continue;
    game.wolves.push(createWolf(x, y, rng));
    placed += 1;
  }
}

/** Is a point inside any campfire's keep-out light? */
export function insideFirelight(game, x, y) {
  for (const f of game.world.fires) {
    const dx = x - f.x;
    const dy = y - f.y;
    if (dx * dx + dy * dy < FIRE_KEEP_OUT * FIRE_KEEP_OUT) return true;
  }
  return false;
}

/** One wolf's step: chase, circle the firelight, or bite. */
export function stepWolf(game, w, dt) {
  const p = game.player;
  if (w.flashT > 0) w.flashT -= dt;
  if (w.attackCd > 0) w.attackCd -= dt;
  w.phase += dt * 3;

  const dx = p.x - w.x;
  const dy = p.y - w.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  if (w.state === 'flee') {
    // Dawn: run for the nearest edge and fade out there.
    const cx = WORLD_W * TILE / 2;
    const cy = WORLD_H * TILE / 2;
    const ox = w.x - cx;
    const oy = w.y - cy;
    const od = Math.hypot(ox, oy) || 1;
    moveWolf(game, w, (ox / od) * WOLF_SPEED * 1.25 * dt, (oy / od) * WOLF_SPEED * 1.25 * dt);
    if (w.x < TILE || w.x > (WORLD_W - 1) * TILE || w.y < TILE || w.y > (WORLD_H - 1) * TILE) w.gone = true;
    return;
  }

  // Bite when close enough.
  if (dist < 30) {
    if (w.attackCd <= 0) {
      w.attackCd = WOLF_BITE_COOLDOWN;
      p.hp = Math.max(0, p.hp - WOLF_BITE);
      p.hurtT = 0.35;
      game.audio.bite();
      game.floaters.push({ x: p.x, y: p.y - 26, text: `-${WOLF_BITE} HP`, t: 0.9, max: 0.9, color: '#ff7a6a' });
      if (p.hp <= 0) game.over = true;
    }
    return;
  }

  // Wolves will not step into firelight: if the player is inside it, pace at its edge.
  const targetInside = insideFirelight(game, p.x, p.y);
  const wolfInside = insideFirelight(game, w.x, w.y);
  if (targetInside && !wolfInside) {
    // Circle the fire's edge instead of charging in.
    const fire = nearestFire(game, p.x, p.y);
    if (fire) {
      const fx = w.x - fire.x;
      const fy = w.y - fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      // Tangential drift around the fire plus a small pull toward its edge.
      // (fx, fy) points FROM the fire, so the pull toward the fire is the
      // negated unit vector — the sign here was flipped once, and the pack
      // was pushed out to the map's edges instead of closing in.
      const tangX = -fy / fd;
      const tangY = fx / fd;
      const edge = FIRE_KEEP_OUT + 26;
      const pull = fd > edge ? 0.55 : fd < edge - 30 ? -0.7 : 0;
      const mx = (tangX * 0.8 - (fx / fd) * pull) * WOLF_SPEED * dt;
      const my = (tangY * 0.8 - (fy / fd) * pull) * WOLF_SPEED * dt;
      moveWolf(game, w, mx, my);
      return;
    }
  }

  // Plain chase, with a little weave so the pack doesn't stack.
  const weave = Math.sin(w.phase) * 0.35;
  const px = nx - ny * weave;
  const py = ny + nx * weave;
  moveWolf(game, w, px * WOLF_SPEED * dt, py * WOLF_SPEED * dt);
}

function nearestFire(game, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of game.world.fires) {
    const dx = f.x - x;
    const dy = f.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function moveWolf(game, w, dx, dy) {
  const nx = w.x + dx;
  if (wolfFree(game, nx, w.y, 13)) w.x = nx;
  const ny = w.y + dy;
  if (wolfFree(game, w.x, ny, 13)) w.y = ny;
}

/**
 * Where a wolf can stand: water blocks it, and so do spike fences (that is
 * what fences are for) — but a shade wolf slips through trees and bushes,
 * the way a shadow does. Without this, a wolf wedges on a tree line at the
 * map's edge and slides along it forever instead of hunting.
 */
function wolfFree(game, x, y, radius) {
  const minTx = Math.floor((x - radius) / TILE);
  const maxTx = Math.floor((x + radius) / TILE);
  const minTy = Math.floor((y - radius) / TILE);
  const maxTy = Math.floor((y + radius) / TILE);
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      // Water blocks wolves; tileAt already reports outside the vale as water.
      if (tileAt(game.world, tx, ty) === T.WATER) {
        const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
        const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy < radius * radius) return false;
      }
    }
  }
  for (const f of game.world.fences) {
    const cx = Math.max(f.tx * TILE, Math.min(x, f.tx * TILE + TILE));
    const cy = Math.max(f.ty * TILE, Math.min(y, f.ty * TILE + TILE));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < radius * radius) return false;
  }
  return true;
}

/** At dawn every living wolf flees. */
export function wolvesFlee(game) {
  for (const w of game.wolves) w.state = 'flee';
}
