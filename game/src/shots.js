// Staged screenshot scenes for Emberfall Vale. Each scene plays the real
// rules forward from a fresh world with a scripted autopilot — the same
// update step, the same seeded stream — so every frame is what a short game
// really looks like, and the same seed always gives the same frame.
import { blankInput } from './input.js';
import { TILE } from './config.js';
import { RECIPE_ORDER } from './config.js';

const STEP = 1 / 30;

/** Run the game forward `seconds` with a fixed input. */
function runFor(game, updateFn, input, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) updateFn(game, input, STEP);
}

/** Walk toward a world point until close or out of time. Stops at 40 px:
 * resources are solid tiles, so a player can never stand on their centre.
 * If the straight line stalls on an obstacle (distance stops shrinking),
 * it sidesteps along the axis perpendicular to the goal — a naive aim
 * otherwise pushes straight into a tree's edge forever, as a player
 * never would. A sidestep that makes no progress flips side next time. */
function walkTo(game, updateFn, tx, ty, budgetSec) {
  const input = blankInput();
  const n = Math.round((budgetSec || 12) / STEP);
  let bestD = Infinity;
  let sinceImprove = 0;
  let detour = 0; // steps left in detour mode
  let detourDir = -1; // which side to step to; flips when a detour fails
  let detourStartBest = Infinity;
  for (let i = 0; i < n; i += 1) {
    const p = game.player;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 40) return true;
    if (d < bestD - 1) {
      bestD = d;
      sinceImprove = 0;
    } else {
      sinceImprove += 1;
    }
    if (sinceImprove > 45 && detour === 0) {
      detour = 30;
      detourStartBest = bestD;
      sinceImprove = 0;
    }
    input.up = input.down = input.left = input.right = false;
    if (detour > 0) {
      detour -= 1;
      // Sidestep perpendicular to the goal, plus a push toward it so the
      // walk slides around the corner instead of backing away from it.
      const horizGoal = Math.abs(dx) > Math.abs(dy);
      if (horizGoal) {
        if (detourDir < 0) input.up = true;
        else input.down = true;
        if (dx > 6) input.right = true;
        else if (dx < -6) input.left = true;
      } else {
        if (detourDir < 0) input.left = true;
        else input.right = true;
        if (dy > 6) input.down = true;
        else if (dy < -6) input.up = true;
      }
      if (detour === 0 && bestD >= detourStartBest) detourDir = -detourDir;
    } else {
      input.up = dy < -6;
      input.down = dy > 6;
      input.left = dx < -6;
      input.right = dx > 6;
    }
    updateFn(game, input, STEP);
  }
  return false;
}

/** Harvest `count` of a resource kind (tree, rock, bush, tuft). */
function harvestKind(game, updateFn, kind, count) {
  const yieldKey = { tree: 'wood', oak: 'wood', rock: 'stone', bush: 'berry', tuft: 'fiber' }[kind];
  const have = () => game.player.inv[yieldKey] || 0;
  const input = blankInput();
  let guard = 0;
  while (have() < count && guard < 4000) {
    guard += 1;
    // Nearest living resource of this kind.
    let best = null;
    let bestD = Infinity;
    for (const r of game.world.resources) {
      if (r.kind !== kind) continue;
      const dx = r.x - game.player.x;
      const dy = r.y - game.player.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    if (!best) return false;
    const reached = walkTo(game, updateFn, best.x, best.y, 14);
    if (!reached) return false;
    // Stand off and hammer E until it is harvested.
    let hits = 0;
    while (game.world.resources.includes(best) && hits < 12) {
      hits += 1;
      input.up = input.down = input.left = input.right = false;
      input.gather = true;
      updateFn(game, input, STEP);
      input.gather = false;
      runFor(game, updateFn, input, 0.4);
    }
  }
  return have() >= count;
}

/** Select a recipe (1/2/3) then click the ground to place it. Tries a few
 * nearby spots until the building lands (a spot can be a tree or water). */
function buildAt(game, updateFn, recipeKey, wx, wy) {
  const input = blankInput();
  const idx = RECIPE_ORDER.indexOf(recipeKey) + 1;
  input.buildKey = idx;
  updateFn(game, input, STEP);
  input.buildKey = 0;
  const before = recipeKey === 'campfire' ? game.world.fires.length
    : recipeKey === 'fence' ? game.world.fences.length : game.world.torches.length;
  const spots = [[0, 0], [-64, 10], [10, -64], [-40, -48], [74, 0], [0, 74], [-74, 0], [0, -74]];
  for (const [ox, oy] of spots) {
    const tx = wx + ox;
    const ty = wy + oy;
    const camX = Math.max(0, Math.min(56 * TILE - 1280, game.player.x - 640));
    const camY = Math.max(0, Math.min(40 * TILE - 720, game.player.y - 360));
    input.mouseX = tx - camX;
    input.mouseY = ty - camY;
    input.clicked = true;
    input.clickedX = input.mouseX;
    input.clickedY = input.mouseY;
    updateFn(game, input, STEP);
    input.clicked = false;
    runFor(game, updateFn, input, 0.2);
    const after = recipeKey === 'campfire' ? game.world.fires.length
      : recipeKey === 'fence' ? game.world.fences.length : game.world.torches.length;
    if (after > before) return true;
  }
  return false;
}

/** Advance the clock by stepping the world (keeps every rule honest). */
function fastForward(game, updateFn, seconds) {
  const input = blankInput();
  runFor(game, updateFn, input, seconds);
}

function nearestFire(game) {
  let best = null;
  let bestD = Infinity;
  for (const f of game.world.fires) {
    const dx = f.x - game.player.x;
    const dy = f.y - game.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

export function stageShot(name, game, updateFn) {
  const input = blankInput();
  if (name === 'build') {
    // Gather for a campfire and two fences, build them, drift into dusk.
    harvestKind(game, updateFn, 'tree', 14);
    harvestKind(game, updateFn, 'rock', 4);
    harvestKind(game, updateFn, 'tuft', 6);
    const p = game.player;
    buildAt(game, updateFn, 'campfire', p.x + 40, p.y + 30);
    buildAt(game, updateFn, 'fence', p.x - 60, p.y + 44);
    buildAt(game, updateFn, 'fence', p.x + 70, p.y + 52);
    // Drift into dusk (clock 100), whatever the gathering took.
    if (game.clock < 100) fastForward(game, updateFn, 100 - game.clock);
    game.toasts.push({ text: 'Campfire built — the vale is yours for tonight.', t: 3.2, max: 3.2 });
    return;
  }
  if (name === 'night') {
    // A fire, then darkness, then wolves closing in on the light.
    harvestKind(game, updateFn, 'tree', 6);
    harvestKind(game, updateFn, 'rock', 4);
    const p = game.player;
    buildAt(game, updateFn, 'campfire', p.x + 40, p.y + 30);
    fastForward(game, updateFn, 96); // into the night; wolves spawn on the way
    const fire = nearestFire(game);
    if (fire) walkTo(game, updateFn, fire.x + 30, fire.y + 40, 8);
    runFor(game, updateFn, input, 7); // let the pack close in
    game.toasts.push({ text: 'Night falls — stay in the firelight!', t: 3.2, max: 3.2 });
    return;
  }
  if (name === 'fight') {
    // Night combat: a wolf in spear range, mid-swing.
    harvestKind(game, updateFn, 'tree', 6);
    harvestKind(game, updateFn, 'rock', 4);
    const p = game.player;
    buildAt(game, updateFn, 'campfire', p.x + 40, p.y + 30);
    fastForward(game, updateFn, 96);
    const fire = nearestFire(game);
    if (fire) walkTo(game, updateFn, fire.x + 30, fire.y + 40, 8);
    runFor(game, updateFn, input, 6);
    // Chase the nearest wolf, re-aiming as it moves, and swing at it.
    const swingAtWolf = () => {
      let wolf = null;
      let bestD = Infinity;
      for (const w of game.wolves) {
        if (w.dead || w.gone) continue;
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          wolf = w;
        }
      }
      if (!wolf) return null;
      const camX = Math.max(0, Math.min(56 * TILE - 1280, p.x - 640));
      const camY = Math.max(0, Math.min(40 * TILE - 720, p.y - 360));
      input.mouseX = wolf.x - camX;
      input.mouseY = wolf.y - camY;
      input.clicked = true;
      input.clickedX = input.mouseX;
      input.clickedY = input.mouseY;
      updateFn(game, input, STEP);
      input.clicked = false;
      return wolf;
    };
    for (let round = 0; round < 3; round += 1) {
      const wolf = swingAtWolf();
      if (!wolf) break;
      if (wolf.hp < 30 || wolf.dead) break; // landed a hit — good enough
      // Not in range yet: close in, then swing again.
      walkTo(game, updateFn, wolf.x - 30, wolf.y, 3);
      runFor(game, updateFn, input, 0.5);
    }
    // One last swing right before the frame, so the arc is mid-air.
    swingAtWolf();
    runFor(game, updateFn, input, 0.12);
    game.toasts.push({ text: 'A shade wolf lunges from the dark!', t: 3.2, max: 3.2 });
    return;
  }
  // Default: 'day' — the cover. Gather wood, then berries, in bright morning.
  harvestKind(game, updateFn, 'tree', 6);
  harvestKind(game, updateFn, 'bush', 3);
  // Step toward a second tree so the frame shows the world ahead.
  let tree = null;
  let bestD = Infinity;
  for (const r of game.world.resources) {
    if (r.kind !== 'tree') continue;
    const dx = r.x - game.player.x;
    const dy = r.y - game.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD && d > 200 * 200) {
      bestD = d;
      tree = r;
    }
  }
  if (tree) walkTo(game, updateFn, tree.x, tree.y, 5);
  game.toasts.push({ text: 'Day 1 — gather wood and stone before dark.', t: 3.2, max: 3.2 });
}
