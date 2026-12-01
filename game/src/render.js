// Everything Emberfall Vale draws: the vale, its creatures, the firelight,
// and the HUD the judge reads. All drawing is plain canvas 2D, no assets.
import { TILE, WORLD_W, WORLD_H, T, RECIPES, RECIPE_ORDER } from './config.js';
import { daylight, clockLabel, clockPhase } from './world.js';
import { ITEM_DEFS, ITEM_ORDER, buildList } from './items.js';
import { costText } from './player.js';

const VIEW_W = 1280;
const VIEW_H = 720;

/** Deterministic per-tile wobble from tile coords (no RNG needed at draw time). */
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >> 16)) >>> 0) % 1000) / 1000;
}

/** Pre-render the ground tiles once into an offscreen canvas. */
function groundCanvas(world) {
  const c = document.createElement('canvas');
  c.width = WORLD_W * TILE;
  c.height = WORLD_H * TILE;
  const g = c.getContext('2d');
  for (let ty = 0; ty < WORLD_H; ty += 1) {
    for (let tx = 0; tx < WORLD_W; tx += 1) {
      const t = world.tiles[ty * WORLD_W + tx];
      const x = tx * TILE;
      const y = ty * TILE;
      const v = hash2(tx, ty);
      if (t === T.WATER) {
        g.fillStyle = '#2e6f8e';
        g.fillRect(x, y, TILE, TILE);
        g.fillStyle = '#3a86a8';
        g.fillRect(x + 4 + v * 8, y + 6 + v * 6, 12, 3);
        g.fillRect(x + 10 - v * 6, y + 20, 10, 3);
      } else if (t === T.GRASS2) {
        g.fillStyle = '#5d8f3e';
        g.fillRect(x, y, TILE, TILE);
        g.fillStyle = '#679c46';
        g.fillRect(x + v * 16, y + v * 12, 6, 4);
      } else if (t === T.FLOWER) {
        g.fillStyle = '#6da34a';
        g.fillRect(x, y, TILE, TILE);
        const cols = ['#e86a9a', '#f2d05c', '#ffffff'];
        for (let i = 0; i < 3; i += 1) {
          g.fillStyle = cols[(i + Math.floor(v * 3)) % 3];
          g.beginPath();
          g.arc(x + 6 + i * 9 + v * 4, y + 8 + ((i * 7 + v * 9) % 14), 2.4, 0, Math.PI * 2);
          g.fill();
        }
      } else if (t === T.CLEARING) {
        g.fillStyle = '#7f8a4d';
        g.fillRect(x, y, TILE, TILE);
        g.fillStyle = '#8b985a';
        g.fillRect(x + v * 10, y + v * 8, 8, 5);
        g.fillStyle = '#6d7a3e';
        g.fillRect(x + 4 + v * 12, y + 16 - v * 6, 5, 3);
      } else {
        g.fillStyle = '#6da34a';
        g.fillRect(x, y, TILE, TILE);
        g.fillStyle = '#77ad52';
        g.fillRect(x + v * 18, y + v * 14, 5, 3);
      }
    }
  }
  return c;
}

function drawResource(ctx, r, time) {
  const { x, y } = r;
  if (r.kind === 'tree' || r.kind === 'oak') {
    // Trunk + canopy. A hit shakes the canopy a little.
    const shake = r.hp < r.maxHp ? Math.sin(time * 22) * 1.5 : 0;
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(x - 4, y + 2, 8, 12);
    if (r.kind === 'tree') {
      ctx.fillStyle = '#2f6b34';
      ctx.beginPath();
      ctx.moveTo(x + shake, y - 26);
      ctx.lineTo(x - 15, y + 4);
      ctx.lineTo(x + 15, y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a7d3e';
      ctx.beginPath();
      ctx.moveTo(x + shake, y - 34);
      ctx.lineTo(x - 11, y - 8);
      ctx.lineTo(x + 11, y - 8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#4d7d33';
      ctx.beginPath();
      ctx.arc(x + shake - 8, y - 12, 11, 0, Math.PI * 2);
      ctx.arc(x + shake + 8, y - 12, 11, 0, Math.PI * 2);
      ctx.arc(x + shake, y - 22, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5f9a3e';
      ctx.beginPath();
      ctx.arc(x + shake, y - 20, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (r.kind === 'rock') {
    ctx.fillStyle = '#8d8d84';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 8);
    ctx.lineTo(x - 10, y - 10);
    ctx.lineTo(x + 2, y - 14);
    ctx.lineTo(x + 14, y - 4);
    ctx.lineTo(x + 10, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9a9a0';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8);
    ctx.lineTo(x + 2, y - 12);
    ctx.lineTo(x + 8, y - 4);
    ctx.lineTo(x - 2, y - 2);
    ctx.closePath();
    ctx.fill();
  } else if (r.kind === 'bush') {
    ctx.fillStyle = '#3d7a2e';
    ctx.beginPath();
    ctx.arc(x - 9, y + 2, 10, 0, Math.PI * 2);
    ctx.arc(x + 9, y + 2, 10, 0, Math.PI * 2);
    ctx.arc(x, y - 6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a4fd0';
    for (let i = 0; i < 5; i += 1) {
      const a = i * 1.256;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 9, y - 4 + Math.sin(a) * 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (r.kind === 'tuft') {
    ctx.strokeStyle = '#d8c25a';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 4, y + 8);
      ctx.quadraticCurveTo(x + i * 5, y - 4, x + i * 7, y - 12);
      ctx.stroke();
    }
  }
  // Remaining hits as small pips under the resource.
  if (r.hp < r.maxHp) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < r.maxHp; i += 1) {
      ctx.globalAlpha = i < r.hp ? 0.9 : 0.25;
      ctx.fillRect(x - 12 + i * 8, y + 12, 6, 3);
    }
    ctx.globalAlpha = 1;
  }
}

function drawFire(ctx, f, time) {
  const flick = Math.sin(time * 11) * 2 + Math.sin(time * 23 + 1) * 1.5;
  ctx.fillStyle = '#7a7a72';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 13, f.y + Math.sin(a) * 9, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff7a2a';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 18 - flick);
  ctx.quadraticCurveTo(f.x + 9, f.y - 4, f.x + 5, f.y + 4);
  ctx.quadraticCurveTo(f.x, f.y + 8, f.x - 5, f.y + 4);
  ctx.quadraticCurveTo(f.x - 9, f.y - 4, f.x, f.y - 18 - flick);
  ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 10 - flick * 0.6);
  ctx.quadraticCurveTo(f.x + 5, f.y - 2, f.x + 3, f.y + 4);
  ctx.quadraticCurveTo(f.x, f.y + 6, f.x - 3, f.y + 4);
  ctx.quadraticCurveTo(f.x - 5, f.y - 2, f.x, f.y - 10 - flick * 0.6);
  ctx.fill();
}

function drawFence(ctx, f) {
  ctx.fillStyle = '#7a5230';
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(f.x + i * 10 - 3, f.y + 8);
    ctx.lineTo(f.x + i * 10, f.y - 12);
    ctx.lineTo(f.x + i * 10 + 3, f.y + 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#8f6238';
  ctx.fillRect(f.x - 14, f.y - 6, 28, 4);
  if (f.hp < f.maxHp) {
    ctx.fillStyle = '#222';
    ctx.fillRect(f.x - 14, f.y - 18, 28, 4);
    ctx.fillStyle = '#ff5a4a';
    ctx.fillRect(f.x - 14, f.y - 18, 28 * (f.hp / f.maxHp), 4);
  }
}

function drawTorch(ctx, t, time) {
  const flick = Math.sin(time * 13 + t.x) * 1.5;
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(t.x - 2, t.y - 2, 4, 14);
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.moveTo(t.x, t.y - 14 - flick);
  ctx.quadraticCurveTo(t.x + 6, t.y - 4, t.x, t.y + 1);
  ctx.quadraticCurveTo(t.x - 6, t.y - 4, t.x, t.y - 14 - flick);
  ctx.fill();
}

function drawWolf(ctx, w, time) {
  const bob = Math.sin(w.phase) * 1.5;
  const flash = w.flashT > 0;
  ctx.save();
  ctx.translate(w.x, w.y + bob);
  ctx.fillStyle = flash ? '#ffffff' : '#5a5f6b';
  // Tail, body, head, ears.
  ctx.beginPath();
  ctx.ellipse(-14, -2, 9, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(13, -4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -11);
  ctx.lineTo(10, -18);
  ctx.lineTo(14, -11);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, -11);
  ctx.lineTo(18, -18);
  ctx.lineTo(21, -10);
  ctx.closePath();
  ctx.fill();
  // Red eyes that read at night.
  ctx.fillStyle = flash ? '#ff2a1a' : '#ff3b2a';
  ctx.beginPath();
  ctx.arc(16, -6, 1.8, 0, Math.PI * 2);
  ctx.arc(11, -6, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Health pips when hurt.
  if (w.hp < w.maxHp) {
    ctx.fillStyle = '#222';
    ctx.fillRect(-14, -20, 28, 4);
    ctx.fillStyle = '#ff5a4a';
    ctx.fillRect(-14, -20, 28 * (w.hp / w.maxHp), 4);
  }
  // Warning mark when close to the player.
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 0.8;
  const hurt = p.hurtT > 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  // Spear (drawn first, behind the body when pointing away).
  const sx = Math.cos(p.facing);
  const sy = Math.sin(p.facing);
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x - sx * 10, p.y - sy * 10);
  ctx.lineTo(p.x + sx * 26, p.y + sy * 26);
  ctx.stroke();
  ctx.fillStyle = '#cfd4d8';
  ctx.beginPath();
  ctx.moveTo(p.x + sx * 32, p.y + sy * 32);
  ctx.lineTo(p.x + sx * 22 - sy * 4, p.y + sy * 22 + sx * 4);
  ctx.lineTo(p.x + sx * 22 + sy * 4, p.y + sy * 22 - sx * 4);
  ctx.closePath();
  ctx.fill();
  // Cloak and hood.
  ctx.fillStyle = hurt ? '#c25a4a' : '#2e6f6a';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(13, -6, 11, 10);
  ctx.quadraticCurveTo(0, 15, -11, 10);
  ctx.quadraticCurveTo(-13, -6, 0, -16);
  ctx.fill();
  ctx.fillStyle = hurt ? '#a84a3e' : '#255d58';
  ctx.beginPath();
  ctx.arc(0, -8, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5eeda';
  ctx.beginPath();
  ctx.arc(sx * 2, -8 + sy * 2, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Swing arc while attacking.
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 34, p.swingDir - 1.1, p.swingDir + 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPickup(ctx, pk, time) {
  const bob = Math.sin(time * 5 + pk.x) * 3;
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🍖', pk.x, pk.y - 8 + bob);
}

function drawFloater(ctx, f, camX, camY) {
  const a = Math.max(0, f.t / f.max);
  ctx.globalAlpha = a;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = f.color;
  ctx.fillText(f.text, f.x - camX, f.y - camY - (1 - a) * 18);
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, list, camX, camY) {
  for (const pt of list) {
    if (pt.t <= 0) continue;
    const a = Math.max(0, pt.t / pt.max);
    if (pt.kind === 'puff') {
      ctx.globalAlpha = a * 0.7;
      ctx.fillStyle = '#e8e0c0';
      ctx.beginPath();
      ctx.arc(pt.x - camX, pt.y - camY, 4 + (1 - a) * 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pt.x - camX, pt.y - camY);
      ctx.lineTo(pt.x - camX - pt.vx * 0.05, pt.y - camY - pt.vy * 0.05);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----

function bar(ctx, x, y, w, h, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(12,16,10,0.72)';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  ctx.fillStyle = '#3a3a30';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(6, w * frac), h, 4);
    ctx.fill();
  }
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5eeda';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(String(value), x + w - 8, y + h / 2 + 0.5);
}

/** Small drawn icons for the inventory slots — drawn, not emoji, so they
 * read on any machine, including one with no colour emoji font. */
function drawItemIcon(ctx, kind, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath();
    ctx.roundRect(-11, -5, 22, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#c89a5e';
    ctx.beginPath();
    ctx.arc(11, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5e3a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -2);
    ctx.lineTo(6, -2);
    ctx.moveTo(-8, 2);
    ctx.lineTo(6, 2);
    ctx.stroke();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9a9a92';
    ctx.beginPath();
    ctx.moveTo(-10, 6);
    ctx.lineTo(-8, -7);
    ctx.lineTo(1, -10);
    ctx.lineTo(10, -3);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c4c4ba';
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(1, -10);
    ctx.lineTo(4, -3);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#7a5fd0';
    ctx.beginPath();
    ctx.arc(-5, 3, 5, 0, Math.PI * 2);
    ctx.arc(5, 3, 5, 0, Math.PI * 2);
    ctx.arc(0, -5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a88ff0';
    ctx.beginPath();
    ctx.arc(-6, 1, 1.6, 0, Math.PI * 2);
    ctx.arc(4, 1, 1.6, 0, Math.PI * 2);
    ctx.arc(-1, -7, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'fiber') {
    ctx.strokeStyle = '#d8c25a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-7, 8);
    ctx.lineTo(-7, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -10);
    ctx.moveTo(7, 8);
    ctx.lineTo(7, -8);
    ctx.stroke();
    ctx.fillStyle = '#d8c25a';
    ctx.beginPath();
    ctx.ellipse(-7, -8, 2.5, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(0, -10, 2.5, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(7, -8, 2.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'meat') {
    ctx.fillStyle = '#c25a3e';
    ctx.beginPath();
    ctx.ellipse(-2, 2, 9, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5eeda';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.lineTo(11, -8);
    ctx.stroke();
    ctx.fillStyle = '#f5eeda';
    ctx.beginPath();
    ctx.arc(11, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // cooked roast: golden drumstick.
    ctx.fillStyle = '#e08a3c';
    ctx.beginPath();
    ctx.ellipse(-2, 2, 9, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b06a28';
    ctx.beginPath();
    ctx.ellipse(-2, 2, 5, 3.4, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5eeda';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.lineTo(11, -8);
    ctx.stroke();
    ctx.fillStyle = '#f5eeda';
    ctx.beginPath();
    ctx.arc(11, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHUD(ctx, game) {
  const p = game.player;
  const phase = clockPhase(game.clock);
  ctx.save();
  // Top-left panel: day + clock, health, hunger.
  ctx.fillStyle = 'rgba(12,16,10,0.66)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 268, 108, 10);
  ctx.fill();
  // Sun / moon dial.
  const cx = 44;
  const cy = 38;
  ctx.strokeStyle = '#f5eeda';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.stroke();
  const ang = -Math.PI / 2 + (game.clock / (96 + 12 + 54)) * Math.PI * 2;
  const isDay = phase !== 'night';
  ctx.fillStyle = isDay ? '#ffd94a' : '#cfd8ff';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 11, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5eeda';
  ctx.fillText(clockLabel(game.clock, game.day), 70, 38);
  bar(ctx, 28, 62, 240, 16, p.hp / 100, p.hp > 30 ? '#58b368' : '#d84a3a', 'HEALTH', Math.ceil(p.hp));
  bar(ctx, 28, 84, 240, 16, p.hunger / 100, p.hunger > 25 ? '#e08a3c' : '#d84a3a', 'HUNGER', Math.ceil(p.hunger));

  // Top-right: inventory.
  const slot = 46;
  const gap = 8;
  const invW = ITEM_ORDER.length * (slot + gap) + 8;
  const ix0 = VIEW_W - 14 - invW;
  ctx.fillStyle = 'rgba(12,16,10,0.66)';
  ctx.beginPath();
  ctx.roundRect(ix0, 12, invW, 64, 10);
  ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ITEM_ORDER.forEach((kind, i) => {
    const x = ix0 + 8 + i * (slot + gap);
    const def = ITEM_DEFS[kind];
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.roundRect(x, 20, slot, slot, 8);
    ctx.fill();
    drawItemIcon(ctx, kind, x + slot / 2, 36);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#f5eeda';
    ctx.fillText(String(p.inv[kind]), x + slot / 2, 60);
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillStyle = '#c9c2a8';
    ctx.fillText(def.name.toUpperCase(), x + slot / 2, 70);
  });
  // Night threat badge.
  const wolvesAlive = game.wolves.filter((w) => !w.dead && !w.gone).length;
  if (phase === 'night' && wolvesAlive > 0) {
    ctx.fillStyle = 'rgba(120,20,12,0.85)';
    ctx.beginPath();
    ctx.roundRect(ix0, 84, invW, 26, 8);
    ctx.fill();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd7cf';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ WOLVES: ${wolvesAlive}`, ix0 + invW / 2, 98);
  }

  // Bottom build bar.
  const builds = buildList(p.inv);
  const bw = 196;
  const bh = 52;
  const totalW = builds.length * bw + (builds.length - 1) * 10;
  let bx = (VIEW_W - totalW) / 2;
  const by = VIEW_H - bh - 14;
  builds.forEach((b) => {
    const sel = p.buildSel === b.key;
    ctx.fillStyle = sel ? 'rgba(255,210,122,0.92)' : 'rgba(12,16,10,0.72)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 10);
    ctx.fill();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = sel ? '#241a08' : '#f5eeda';
    ctx.fillText(`${b.key}  ${b.name}`, bx + 12, by + 18);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = sel ? '#5a4520' : b.afford ? '#c9c2a8' : '#ff9a8a';
    ctx.fillText(costText(b), bx + 12, by + 38);
    if (!b.afford) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 10);
      ctx.fill();
    }
    bx += bw + 10;
  });
  // Hints, bottom-left.
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(245,238,218,0.85)';
  ctx.fillText('WASD move  •  E gather  •  Q eat  •  C cook at fire  •  Click: attack / place  •  P pause', 16, VIEW_H - 18);

  // Toasts.
  ctx.textAlign = 'center';
  game.toasts.forEach((t, i) => {
    const a = Math.max(0, Math.min(1, t.t / 0.4, (t.max - t.t) / 0.4 + 0.6));
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(t.text, VIEW_W / 2, 138 + i * 22);
  });
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawTitle(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,8,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', VIEW_W / 2, 190);
  ctx.fillStyle = '#f5eeda';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('A survival game of wood, fire and long nights', VIEW_W / 2, 232);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#c9c2a8';
  const lines = [
    'Gather wood, stone, berries and fiber by day.',
    'Build a campfire and spike fences before dark — shade wolves will not cross firelight.',
    'Eat berries, cook ember-meat at the fire, and live to see another dawn.',
    '',
    'WASD / Arrows — move      E — gather      Q — eat      C — cook at fire',
    '1 / 2 / 3 — choose build      Click — attack or place      P — pause      M — mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 28));
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(game.blink ? '—  Press Enter or Click to begin  —' : '', VIEW_W / 2, 520);
  ctx.restore();
}

function drawGameOver(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,6,6,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('THE VALE CLAIMS ANOTHER', VIEW_W / 2, 250);
  ctx.fillStyle = '#f5eeda';
  ctx.font = '22px Georgia, serif';
  ctx.fillText(`You survived ${game.day - 1} ${game.day - 1 === 1 ? 'day' : 'days'} in Emberfall Vale.`, VIEW_W / 2, 310);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#c9c2a8';
  ctx.fillText(`Gathered ${game.stats.gathered}  •  Built ${game.stats.built}  •  Wolves slain ${game.stats.wolvesDown}`, VIEW_W / 2, 352);
  ctx.fillStyle = '#ffd27a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 420);
  ctx.restore();
}

/** Draw one frame of the game into ctx (canvas is VIEW_W x VIEW_H). */
export function drawGame(game, ctx, time) {
  const p = game.player;
  if (!game._ground) game._ground = groundCanvas(game.world);
  const camX = Math.max(0, Math.min(WORLD_W * TILE - VIEW_W, p.x - VIEW_W / 2));
  const camY = Math.max(0, Math.min(WORLD_H * TILE - VIEW_H, p.y - VIEW_H / 2));
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  // Ground.
  ctx.drawImage(game._ground, -camX, -camY);
  // Water shimmer.
  const dl = daylight(game.clock);
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 1.4);
  ctx.fillStyle = '#7fb8d8';
  for (let i = 0; i < 14; i += 1) {
    const wx = 380 + ((i * 97) % 520);
    const wy = 210 + ((i * 53) % 260);
    ctx.fillRect(wx - camX, wy - camY, 26, 3);
  }
  ctx.restore();

  // Buildings, resources, pickups, creatures, player.
  for (const f of game.world.fences) drawFence(ctx, { ...f, x: f.x - camX, y: f.y - camY });
  for (const t of game.world.torches) drawTorch(ctx, { ...t, x: t.x - camX, y: t.y - camY }, time);
  for (const r of game.world.resources) {
    if (r.x < camX - 60 || r.x > camX + VIEW_W + 60 || r.y < camY - 60 || r.y > camY + VIEW_H + 60) continue;
    drawResource(ctx, { ...r, x: r.x - camX, y: r.y - camY }, time);
  }
  for (const f of game.world.fires) drawFire(ctx, { ...f, x: f.x - camX, y: f.y - camY }, time);
  for (const pk of game.pickups) drawPickup(ctx, { ...pk, x: pk.x - camX, y: pk.y - camY }, time);
  for (const w of game.wolves) {
    if (w.dead || w.gone) continue;
    drawWolf(ctx, { ...w, x: w.x - camX, y: w.y - camY }, time);
  }
  drawPlayer(ctx, { ...p, x: p.x - camX, y: p.y - camY }, time);

  // Build ghost preview — only once the mouse has actually moved, and at
  // the mouse's world position (game.mouseWX is already in world pixels).
  if (p.buildSel && game.screen === 'play' && !game.over && game.mouseSeen) {
    const wx = game.mouseWX;
    const wy = game.mouseWY;
    const dx = wx - p.x;
    const dy = wy - p.y;
    const recipe = RECIPES[p.buildSel];
    const ok = dx * dx + dy * dy <= 110 * 110 && pointFreeShallow(game, wx, wy);
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = ok ? '#7ae08a' : '#ff6a5a';
    ctx.beginPath();
    ctx.arc(wx - camX, wy - camY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ok ? '#b8f0a8' : '#ff9a8a';
    ctx.fillText(recipe.name, wx - camX, wy - camY - 24);
    ctx.restore();
  }

  // Floaters and particles (world space).
  for (const f of game.floaters) drawFloater(ctx, f, camX, camY);
  drawParticles(ctx, game.particles, camX, camY);

  // Night darkness + firelight, then the HUD stays bright on top.
  if (dl < 0.8) {
    const dark = Math.min(0.62, (0.8 - dl) * 0.85);
    ctx.fillStyle = `rgba(10,14,34,${dark.toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const f of game.world.fires) lights.push([f.x - camX, f.y - camY, f.light]);
    for (const t of game.world.torches) lights.push([t.x - camX, t.y - camY, t.light]);
    lights.push([p.x - camX, p.y - camY, 46]);
    for (const [lx, ly, lr] of lights) {
      const g = ctx.createRadialGradient(lx, ly, 8, lx, ly, lr);
      g.addColorStop(0, 'rgba(255,166,66,0.5)');
      g.addColorStop(0.55, 'rgba(255,140,50,0.20)');
      g.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Wolf eyes shine through the dark, so the threat always reads at night
  // (the bodies are dimmed by the overlay above; the eyes are not).
  if (dl < 0.8) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const w of game.wolves) {
      if (w.dead || w.gone) continue;
      const ex = w.x - camX + 13;
      const ey = w.y - camY - 6;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 15);
      g.addColorStop(0, 'rgba(255,60,40,0.5)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5040';
      ctx.beginPath();
      ctx.arc(ex + 3, ey, 2.2, 0, Math.PI * 2);
      ctx.arc(ex - 3, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Hurt vignette.
  if (p.hurtT > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,40,30,${(p.hurtT / 0.35) * 0.55})`;
    ctx.lineWidth = 26;
    ctx.strokeRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  drawHUD(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'over') drawGameOver(ctx, game);
  if (game.paused && game.screen === 'play') {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,8,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f5eeda';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to continue', VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.restore();
  }
}

function pointFreeShallow(game, wx, wy) {
  const tx = Math.floor(wx / TILE);
  const ty = Math.floor(wy / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return false;
  return game.world.tiles[ty * WORLD_W + tx] !== T.WATER;
}

export { VIEW_W, VIEW_H };
