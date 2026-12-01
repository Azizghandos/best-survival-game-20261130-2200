// Emberfall Vale — the game object, the loop, and the one update step the
// live game and the screenshot autopilot both drive.
import { TILE, WORLD_W, WORLD_H, CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, BUILD_RANGE } from './config.js';
import { createWorld, clockPhase } from './world.js';
import { createPlayer, movePlayer, gather, placeBuilding, swingSpear, eatFood, cookMeat, tickVitals } from './player.js';
import { spawnWolves, stepWolf, wolvesTonight, wolvesFlee, insideFirelight } from './wolves.js';
import { createAudio } from './audio.js';
import { createInput, blankInput } from './input.js';
import { drawGame, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';
import { mulberry32 } from './random.js';
import { RECIPE_ORDER } from './config.js';

export function createGame(seed) {
  const world = createWorld(seed);
  const game = {
    seed,
    rng: mulberry32(seed ^ 0x9e3779b9),
    world,
    player: null,
    wolves: [],
    pickups: [],
    floaters: [],
    particles: [],
    toasts: [],
    stats: { gathered: 0, built: 0, wolvesDown: 0, eaten: 0 },
    clock: 10, // mid-morning of day 1
    day: 1,
    time: 0, // seconds since load, drives animation
    screen: 'title',
    paused: false,
    over: false,
    frozen: false,
    frozenTime: 0,
    blink: true,
    audio: createAudio(),
    mouseWX: 0,
    mouseWY: 0,
    camX: 0,
    camY: 0,
    nightSpawnedForDay: 0,
    spawnedWolves: false,
    _ground: null,
  };
  game.player = createPlayer(world);
  return game;
}

export function resetGame(game, seed) {
  const fresh = createGame(seed);
  for (const key of Object.keys(fresh)) game[key] = fresh[key];
  game.screen = 'play';
}

export function toast(game, text, dur) {
  game.toasts.push({ text, t: dur || 3.2, max: dur || 3.2 });
  if (game.toasts.length > 3) game.toasts.shift();
}

/** Camera for the player, clamped to the world. Shared by draw and input. */
export function cameraFor(game) {
  const p = game.player;
  return {
    x: Math.max(0, Math.min(WORLD_W * TILE - VIEW_W, p.x - VIEW_W / 2)),
    y: Math.max(0, Math.min(WORLD_H * TILE - VIEW_H, p.y - VIEW_H / 2)),
  };
}

/** One fixed step of the live rules. `input` is a live or autopilot snapshot. */
export function update(game, input, dt) {
  const p = game.player;
  game.time += dt;
  game.blink = (game.time % 1) < 0.6;

  // Consume this frame's click up front, so a click that lands while the
  // game is paused or on a menu is swallowed, not queued for later.
  const clicked = input.clicked;
  input.clicked = false;

  // Mouse position in world coordinates (for build ghost + click targets).
  const cam = cameraFor(game);
  game.camX = cam.x;
  game.camY = cam.y;
  game.mouseWX = cam.x + input.mouseX;
  game.mouseWY = cam.y + input.mouseY;
  game.mouseSeen = !!input.mouseSeen;

  if (game.screen !== 'play' || game.over) return;
  // Pause and mute must answer while paused, before the early return below.
  if (input.pause) game.paused = !game.paused;
  if (input.mute) {
    const muted = game.audio.toggleMute();
    toast(game, muted ? 'Sound off.' : 'Sound on.', 1.4);
  }
  if (game.paused) return;

  // --- the clock ---
  const prevPhase = clockPhase(game.clock);
  game.clock += dt;
  if (game.clock >= CYCLE_SECONDS) {
    game.clock -= CYCLE_SECONDS;
    game.day += 1;
    wolvesFlee(game);
    toast(game, `Dawn of day ${game.day} — you survived the night.`);
    game.audio.dawn();
  }
  const phase = clockPhase(game.clock);
  if (phase === 'dusk' && prevPhase === 'day') {
    toast(game, 'Dusk falls — light a fire before dark.');
  }
  if (phase === 'night' && prevPhase !== 'night' && game.nightSpawnedForDay !== game.day) {
    game.nightSpawnedForDay = game.day;
    const n = wolvesTonight(game.day);
    spawnWolves(game, n, game.rng);
    toast(game, `Night falls — ${n} shade ${n === 1 ? 'wolf hunts' : 'wolves hunt'}. Stay in the firelight!`);
    game.audio.night();
    game.audio.growl();
  }

  // --- movement ---
  let mx = 0;
  let my = 0;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  movePlayer(game, mx, my, dt);

  // --- verbs ---
  if (input.gather) {
    const got = gather(game);
    if (got) toast(game, `Gathered ${got}.`, 1.6);
  }
  if (input.buildKey >= 1 && input.buildKey <= 3) {
    p.buildSel = RECIPE_ORDER[input.buildKey - 1];
  }
  if (clicked) {
    const wx = game.mouseWX;
    const wy = game.mouseWY;
    const dx = wx - p.x;
    const dy = wy - p.y;
    const inBuildRange = dx * dx + dy * dy <= BUILD_RANGE * BUILD_RANGE;
    // A click on a wolf is an attack, even with a build selected — the
    // player meant the wolf, not the ground under it.
    let wolfNear = false;
    for (const w of game.wolves) {
      if (w.dead || w.gone) continue;
      const wdx = w.x - wx;
      const wdy = w.y - wy;
      if (wdx * wdx + wdy * wdy < 36 * 36) {
        wolfNear = true;
        break;
      }
    }
    if (wolfNear) {
      swingSpear(game, wx, wy);
    } else if (p.buildSel && inBuildRange) {
      const msg = placeBuilding(game, wx, wy);
      if (msg) toast(game, msg, 2.2);
    } else {
      swingSpear(game, wx, wy);
    }
  } else if (input.attack) {
    swingSpear(game, p.x + Math.cos(p.facing) * 60, p.y + Math.sin(p.facing) * 60);
  }
  if (input.eat) {
    const msg = eatFood(game);
    if (msg) toast(game, msg, 2.0);
  }
  if (input.cook) {
    const msg = cookMeat(game);
    if (msg) toast(game, msg, 2.2);
  }

  // --- vitals, wolves, pickups, fx ---
  tickVitals(game, dt);
  for (const w of game.wolves) {
    if (!w.dead && !w.gone) stepWolf(game, w, dt);
  }
  game.wolves = game.wolves.filter((w) => !w.dead && !w.gone);
  for (const pk of game.pickups) {
    const dx = p.x - pk.x;
    const dy = p.y - pk.y;
    if (dx * dx + dy * dy < 30 * 30) {
      pk.taken = true;
      p.inv[pk.kind] = (p.inv[pk.kind] || 0) + pk.amount;
      game.floaters.push({ x: pk.x, y: pk.y - 18, text: `+${pk.amount} ${pk.kind}`, t: 1, max: 1, color: '#ffb08a' });
      game.audio.pickup();
    }
  }
  game.pickups = game.pickups.filter((pk) => !pk.taken);
  for (const f of game.floaters) f.t -= dt;
  game.floaters = game.floaters.filter((f) => f.t > 0);
  for (const pt of game.particles) {
    pt.t -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  game.particles = game.particles.filter((pt) => pt.t > 0);
  for (const t of game.toasts) t.t -= dt;
  game.toasts = game.toasts.filter((t) => t.t > 0);

  if (game.over) {
    game.screen = 'over';
    game.audio.night();
  }
}

// ---- boot ----

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : (Date.now() % 100000) + 1;
const game = createGame(seed);
window.__game = game;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);

const shotName = params.get('shot');
if (shotName) {
  // Staged screenshot: play the real rules forward with the autopilot, then
  // freeze the frame so the screenshot is exactly this moment.
  game.screen = 'play';
  stageShot(shotName, game, update);
  game.frozen = true;
  game.frozenTime = game.time;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) {
    input.poll();
    if (game.screen === 'title') {
      game.time += dt;
      game.blink = (game.time % 1) < 0.6;
      if (input.start) {
        game.audio.unlock();
        game.screen = 'play';
        toast(game, 'Day 1 — gather wood and stone before dark.', 4);
      }
      input.clicked = false; // the starting click must not also swing
    } else if (game.screen === 'over') {
      game.time += dt;
      if (input.restart) {
        resetGame(game, (Date.now() % 100000) + 1);
      }
      input.clicked = false;
    } else {
      update(game, input, dt);
      if (input.start) game.audio.unlock();
    }
  }
  drawGame(game, ctx, game.frozen ? game.frozenTime : game.time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
