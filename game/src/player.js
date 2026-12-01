// Wren, the forager: movement, gathering, building, fighting and eating.
// One function per verb, all reading the same game state the other files use.
import {
  TILE, WORLD_W, WORLD_H, PLAYER_SPEED, PLAYER_RADIUS, GATHER_RANGE,
  GATHER_COOLDOWN, BUILD_RANGE, SPEAR_RANGE, SPEAR_ARC, SPEAR_DAMAGE,
  SPEAR_COOLDOWN, HUNGER_DRAIN, STARVE_DAMAGE, HEAL_WHEN_FED,
} from './config.js';
import { tileAt, pointFree, nearestResource } from './world.js';
import { emptyInventory, canAfford, payRecipe, eatBest } from './items.js';
import { RECIPES, RECIPE_ORDER, T } from './config.js';

export function createPlayer(world) {
  const x = world.clearX * TILE + TILE / 2;
  const y = world.clearY * TILE + TILE / 2 + TILE;
  return {
    x, y, dir: 0, moving: false,
    hp: 100, hunger: 100,
    inv: emptyInventory(),
    buildSel: 'campfire', // selected recipe key, or null for none
    gatherCd: 0, spearCd: 0, swingT: 0, swingDir: 0,
    hurtT: 0, // red flash timer after a bite
    facing: 0, // radians, where the player looks
  };
}

/** Move with collision. `mx, my` are -1..1 wish directions. */
export function movePlayer(game, mx, my, dt) {
  const p = game.player;
  const len = Math.hypot(mx, my);
  if (len < 0.01) {
    p.moving = false;
    return;
  }
  p.moving = true;
  const nx = mx / len;
  const ny = my / len;
  p.facing = Math.atan2(ny, nx);
  const step = PLAYER_SPEED * dt;
  const tryX = p.x + nx * step;
  if (pointFree(game.world, tryX, p.y, PLAYER_RADIUS)) p.x = tryX;
  const tryY = p.y + ny * step;
  if (pointFree(game.world, p.x, tryY, PLAYER_RADIUS)) p.y = tryY;
  p.x = Math.max(PLAYER_RADIUS, Math.min(WORLD_W * TILE - PLAYER_RADIUS, p.x));
  p.y = Math.max(PLAYER_RADIUS, Math.min(WORLD_H * TILE - PLAYER_RADIUS, p.y));
}

/** Hit the nearest resource in range. Returns the yield text or null. */
export function gather(game) {
  const p = game.player;
  if (p.gatherCd > 0) return null;
  const res = nearestResource(game.world, p.x, p.y, GATHER_RANGE);
  if (!res) return null;
  p.gatherCd = GATHER_COOLDOWN;
  p.swingT = 0.22;
  p.swingDir = Math.atan2(res.y - p.y, res.x - p.x);
  res.hp -= 1;
  game.audio.chop();
  game.particles.push({ x: res.x, y: res.y - 14, vx: 0, vy: -22, t: 0.5, max: 0.5, kind: 'puff' });
  if (res.hp > 0) return null;
  // Harvested: remove it and pay out its yields.
  const idx = game.world.resources.indexOf(res);
  if (idx !== -1) game.world.resources.splice(idx, 1);
  const def = { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 };
  const yields = { tree: { wood: 2 }, oak: { wood: 2, fiber: 1 }, rock: { stone: 2 }, bush: { berry: 3 }, tuft: { fiber: 1 } }[res.kind];
  const parts = [];
  for (const [kind, n] of Object.entries(yields)) {
    p.inv[kind] += n;
    game.stats.gathered += n;
    parts.push(`+${n} ${kind}`);
    def[kind] += n;
  }
  game.audio.pickup();
  game.floaters.push({ x: res.x, y: res.y - 22, text: parts.join('  '), t: 1.1, max: 1.1, color: '#ffe9a8' });
  return parts.join(', ');
}

/** Place the selected building at a world point. Returns a message or null. */
export function placeBuilding(game, wx, wy) {
  const p = game.player;
  const key = p.buildSel;
  if (!key) return 'Select a build with 1, 2 or 3 first.';
  const recipe = RECIPES[key];
  const dx = wx - p.x;
  const dy = wy - p.y;
  if (dx * dx + dy * dy > BUILD_RANGE * BUILD_RANGE) return 'Too far — step closer to build.';
  if (!canAfford(p.inv, recipe)) return `Need ${costText(recipe)} for a ${recipe.name}.`;
  const tx = Math.floor(wx / TILE);
  const ty = Math.floor(wy / TILE);
  if (tileAt(game.world, tx, ty) === T.WATER) return 'Cannot build on water.';
  if (!pointFree(game.world, wx, wy, 10)) return 'No room there.';
  payRecipe(p.inv, recipe);
  if (key === 'campfire') {
    game.world.fires.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, kind: 'campfire', light: recipe.light });
  } else if (key === 'fence') {
    game.world.fences.push({ tx, ty, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, hp: recipe.hp, maxHp: recipe.hp });
  } else {
    game.world.torches.push({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, light: recipe.light });
  }
  game.stats.built += 1;
  game.audio.build();
  game.floaters.push({ x: wx, y: wy - 20, text: `${recipe.name} built!`, t: 1.2, max: 1.2, color: '#ffd27a' });
  return `${recipe.name} built.`;
}

export function costText(recipe) {
  const bits = [];
  if (recipe.wood) bits.push(`${recipe.wood} wood`);
  if (recipe.stone) bits.push(`${recipe.stone} stone`);
  if (recipe.fiber) bits.push(`${recipe.fiber} fiber`);
  return bits.join(' + ');
}

/** Swing the spear toward a world point. Hits wolves in the arc. */
export function swingSpear(game, wx, wy) {
  const p = game.player;
  if (p.spearCd > 0) return;
  p.spearCd = SPEAR_COOLDOWN;
  p.swingT = 0.28;
  const dir = Math.atan2(wy - p.y, wx - p.x);
  p.swingDir = dir;
  p.facing = dir;
  game.audio.swing();
  let hitAny = false;
  for (const w of game.wolves) {
    const dx = w.x - p.x;
    const dy = w.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > SPEAR_RANGE + 14) continue;
    let diff = Math.atan2(dy, dx) - dir;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > SPEAR_ARC / 2) continue;
    w.hp -= SPEAR_DAMAGE;
    w.flashT = 0.18;
    hitAny = true;
    game.particles.push({ x: w.x, y: w.y - 10, vx: (game.rng() - 0.5) * 60, vy: -40, t: 0.4, max: 0.4, kind: 'spark' });
    if (w.hp <= 0) killWolf(game, w);
  }
  if (hitAny) game.audio.hit();
}

export function killWolf(game, wolf) {
  wolf.dead = true;
  game.stats.wolvesDown += 1;
  game.floaters.push({ x: wolf.x, y: wolf.y - 18, text: 'Wolf down! +1 ember-meat', t: 1.4, max: 1.4, color: '#ffb08a' });
  game.pickups.push({ x: wolf.x, y: wolf.y, kind: 'meat', amount: 1, t: 0 });
  game.audio.wolfDown();
}

/** Eat the best food on hand. Returns a message or null. */
export function eatFood(game) {
  const p = game.player;
  const meal = eatBest(p.inv);
  if (!meal) return 'Nothing to eat — gather berries first.';
  p.hunger = Math.min(100, p.hunger + meal.hunger);
  p.hp = Math.min(100, Math.max(0, p.hp + meal.hp));
  game.stats.eaten += 1;
  game.audio.eat();
  const label = meal.kind === 'cooked' ? 'Roast' : meal.kind === 'berry' ? 'Berries' : 'Ember-meat (raw)';
  game.floaters.push({ x: p.x, y: p.y - 26, text: `Ate ${label} (+${meal.hunger} hunger)`, t: 1.1, max: 1.1, color: '#b8f0a8' });
  return `Ate ${label}.`;
}

/** Cook all raw meat at a nearby campfire. Returns a message or null. */
export function cookMeat(game) {
  const p = game.player;
  if (p.inv.meat <= 0) return 'No ember-meat to cook.';
  let near = false;
  for (const f of game.world.fires) {
    const dx = f.x - p.x;
    const dy = f.y - p.y;
    if (dx * dx + dy * dy < 130 * 130) near = true;
  }
  if (!near) return 'Cook at a campfire — stand close to the flames.';
  const n = p.inv.meat;
  p.inv.meat = 0;
  p.inv.cooked += n;
  game.audio.cook();
  game.floaters.push({ x: p.x, y: p.y - 26, text: `Cooked ${n} roast!`, t: 1.2, max: 1.2, color: '#ffd27a' });
  return `Cooked ${n} roast over the fire.`;
}

/** Per-frame vitals: hunger drain, starving, slow healing. */
export function tickVitals(game, dt) {
  const p = game.player;
  p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - STARVE_DAMAGE * dt);
  } else if (p.hunger > 70 && p.hp > 0) {
    p.hp = Math.min(100, p.hp + HEAL_WHEN_FED * dt);
  }
  if (p.gatherCd > 0) p.gatherCd = Math.max(0, p.gatherCd - dt);
  if (p.spearCd > 0) p.spearCd = Math.max(0, p.spearCd - dt);
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.hp <= 0) game.over = true;
}
