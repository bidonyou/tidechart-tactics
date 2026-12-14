// render.js — canvas board: parchment sea-chart terrain, distinct unit
// silhouettes, move/range overlays that never hide the board, floaters.
import { GRID_W, GRID_H, TILE, CLASSES } from './config.js';
import { key } from './board.js';

const TILE_COLORS = {
  '.': ['#7fb069', '#74a35e'],
  's': ['#e9d8a6', '#e2cd92'],
  'f': ['#5a9367', '#52855d'],
  'h': ['#b08968', '#a37c5c'],
  '~': ['#90e0d8', '#7fd4cc'],
  'W': ['#1273a8', '#0f6696'],
  'r': ['#6c757d', '#5f686f'],
  'p': ['#bc8a5f', '#b07f55'],
  'c': ['#e6ccb2', '#dcbf9f'],
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const ch = state.map[y][x];
      const px = x * TILE, py = y * TILE;
      const flooded = ch === '~' && state.tide >= 2;
      const colors = flooded ? TILE_COLORS.W : TILE_COLORS[ch];
      ctx.fillStyle = colors[(x + y) % 2];
      ctx.fillRect(px, py, TILE, TILE);

      if (ch === 'W' || ch === '~') {
        // Animated wave strokes; shallows show sand ripples at low tide.
        ctx.strokeStyle = ch === 'W' || flooded ? 'rgba(255,255,255,0.35)' : 'rgba(18,115,168,0.45)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
          const wy = py + 18 + i * 26 + Math.sin(time / 600 + x * 1.3 + y + i * 2) * 3;
          ctx.beginPath();
          ctx.moveTo(px + 8, wy);
          ctx.quadraticCurveTo(px + 22, wy - 6, px + 32, wy);
          ctx.quadraticCurveTo(px + 42, wy + 6, px + 56, wy);
          ctx.stroke();
        }
        if (ch === '~' && state.tide === 1) {
          ctx.fillStyle = 'rgba(193,18,31,0.85)';
          ctx.font = 'bold 15px system-ui';
          ctx.textAlign = 'right';
          ctx.fillText('▲', px + TILE - 4, py + 16);
        }
      }
      if (ch === 'f') {
        // Palm grove: three canopy blobs on trunks.
        for (const [ox, oy, r] of [[20, 24, 13], [42, 18, 11], [32, 40, 12]]) {
          ctx.strokeStyle = '#6f4e2e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy + r);
          ctx.lineTo(px + ox, py + oy + 4);
          ctx.stroke();
          ctx.fillStyle = '#1b6a43';
          ctx.beginPath();
          ctx.arc(px + ox, py + oy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2a9d5c';
          ctx.beginPath();
          ctx.arc(px + ox - 3, py + oy - 3, r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (ch === 'h') {
        ctx.strokeStyle = 'rgba(70,45,25,0.55)';
        ctx.lineWidth = 3;
        for (const off of [16, 30, 44]) {
          ctx.beginPath();
          ctx.moveTo(px + 12, py + off + 10);
          ctx.lineTo(px + 32, py + off - 4);
          ctx.lineTo(px + 52, py + off + 10);
          ctx.stroke();
        }
      }
      if (ch === 'r') {
        ctx.fillStyle = '#495057';
        for (const [ox, oy, w, h] of [[10, 34, 24, 20], [30, 22, 26, 30], [18, 12, 18, 16]]) {
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy + h);
          ctx.lineTo(px + ox + w / 2, py + oy);
          ctx.lineTo(px + ox + w, py + oy + h);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(px + 8, py + 54, 48, 3);
      }
      if (ch === 'p') {
        ctx.strokeStyle = 'rgba(80,50,20,0.6)';
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(px, py + i * 16);
          ctx.lineTo(px + TILE, py + i * 16);
          ctx.stroke();
        }
        ctx.fillStyle = '#7a5326';
        for (const [ox, oy] of [[6, 6], [54, 6], [6, 54], [54, 54]]) {
          ctx.beginPath();
          ctx.arc(px + ox, py + oy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (ch === 'c') {
        // Chart table: parchment map with a compass rose.
        ctx.fillStyle = '#f4e9d4';
        roundRect(ctx, px + 7, py + 10, 50, 44, 3);
        ctx.fill();
        ctx.strokeStyle = '#9c6644';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(18,115,168,0.7)';
        ctx.beginPath();
        ctx.moveTo(px + 12, py + 44);
        ctx.quadraticCurveTo(px + 28, py + 22, px + 44, py + 38);
        ctx.stroke();
        ctx.fillStyle = '#c1121f';
        ctx.beginPath();
        ctx.arc(px + 44, py + 38, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9c6644';
        ctx.beginPath();
        ctx.moveTo(px + 20, py + 16);
        ctx.lineTo(px + 20, py + 30);
        ctx.moveTo(px + 13, py + 23);
        ctx.lineTo(px + 27, py + 23);
        ctx.stroke();
      }
      if (ch === '.' || ch === 's') {
        ctx.fillStyle = ch === '.' ? 'rgba(27,106,67,0.5)' : 'rgba(156,102,68,0.45)';
        const seed = (x * 37 + y * 91) % 40;
        ctx.fillRect(px + 10 + seed, py + 14 + (seed % 30), 3, 6);
        ctx.fillRect(px + 40 - (seed % 24), py + 44 - (seed % 18), 3, 6);
      }
      ctx.strokeStyle = 'rgba(38,70,83,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
}

function drawOverlays(ctx, state, time) {
  // Reachable tiles: translucent teal with a bright edge — board stays visible.
  if (state.reachable && state.phase === 'player') {
    for (const node of state.reachable.values()) {
      if (node.x === state.active.x && node.y === state.active.y) continue;
      ctx.fillStyle = 'rgba(42,157,220,0.42)';
      ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,225,255,0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Attack / ability range ring.
  if (state.targetTiles && state.phase === 'player') {
    for (const t of state.targetTiles) {
      ctx.fillStyle = 'rgba(230,57,70,0.20)';
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,130,0.9)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.setLineDash([]);
    }
  }
  // Hovered path.
  if (state.hoverPath && state.hoverPath.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const step of state.hoverPath.slice(1)) {
      ctx.beginPath();
      ctx.arc(step.x * TILE + TILE / 2, step.y * TILE + TILE / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1273a8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  // Keyboard cursor.
  if (state.cursor) {
    const pulse = 2 + Math.sin(time / 180) * 1;
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = pulse;
    ctx.strokeRect(state.cursor.x * TILE + 3, state.cursor.y * TILE + 3, TILE - 6, TILE - 6);
  }
}

// Distinct silhouettes per class: hat, weapon and cloak shape all differ.
function drawUnit(ctx, state, unit, time) {
  const cls = CLASSES[unit.cls];
  const cx = unit.px + TILE / 2;
  const cy = unit.py + TILE / 2;
  const acted = state.queueDone && state.queueDone.has(unit.id);
  const isActive = state.active === unit;
  const bob = unit.dead ? 0 : Math.sin(time / 420 + unit.id * 1.7) * 1.6;

  // Shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, 19, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#00c2a8' : '#e63946';
  ctx.lineWidth = isActive ? 4 : 3;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 22, 21, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive && !unit.dead) {
    const r = 26 + Math.sin(time / 160) * 3;
    ctx.strokeStyle = 'rgba(255,214,10,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy + 2, r, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing arrow over the active unit.
    const ay = cy - 44 + Math.sin(time / 160) * 4;
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(cx - 8, ay);
    ctx.lineTo(cx + 8, ay);
    ctx.lineTo(cx, ay + 11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  if (acted && !isActive) ctx.globalAlpha = 0.55;
  if (unit.dead) ctx.globalAlpha = 0.25;
  const by = cy + bob;

  // Cloak / body.
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.moveTo(cx - 15, by + 22);
  ctx.quadraticCurveTo(cx - 16, by - 6, cx - 8, by - 12);
  ctx.lineTo(cx + 8, by - 12);
  ctx.quadraticCurveTo(cx + 16, by - 6, cx + 15, by + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Trim sash.
  ctx.strokeStyle = cls.trim;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 11, by + 8);
  ctx.lineTo(cx + 11, by + 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = unit.side === 'player' ? '#f1c27d' : '#c9ada7';
  ctx.beginPath();
  ctx.arc(cx, by - 18, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Eyes.
  ctx.fillStyle = '#212529';
  ctx.fillRect(cx - 4, by - 19, 2.4, 2.4);
  ctx.fillRect(cx + 2, by - 19, 2.4, 2.4);

  // Class headgear + weapon.
  ctx.fillStyle = cls.trim;
  ctx.strokeStyle = cls.trim;
  if (unit.cls === 'captain' || unit.cls === 'admiral') {
    ctx.beginPath(); // bicorne
    ctx.ellipse(cx, by - 27, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 8, by - 34, 16, 8);
    ctx.strokeStyle = '#e9ecef'; // cutlass
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 13, by + 4);
    ctx.quadraticCurveTo(cx + 24, by - 6, cx + 22, by - 18);
    ctx.stroke();
  } else if (unit.cls === 'harpooner') {
    ctx.beginPath(); // bandana knot
    ctx.arc(cx, by - 24, 9, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; // harpoon shaft
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 16, by + 20);
    ctx.lineTo(cx + 20, by - 26);
    ctx.stroke();
    ctx.fillStyle = '#e9ecef';
    ctx.beginPath();
    ctx.moveTo(cx + 15, by - 24);
    ctx.lineTo(cx + 25, by - 24);
    ctx.lineTo(cx + 20, by - 34);
    ctx.closePath();
    ctx.fill();
  } else if (unit.cls === 'tidecaller') {
    ctx.beginPath(); // tall hood
    ctx.moveTo(cx - 10, by - 14);
    ctx.quadraticCurveTo(cx, by - 42, cx + 10, by - 14);
    ctx.closePath();
    ctx.fillStyle = cls.color;
    ctx.fill();
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#74c69d'; // wave staff
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 17, by + 20);
    ctx.lineTo(cx + 17, by - 22);
    ctx.stroke();
    ctx.strokeStyle = '#90e0d8';
    ctx.beginPath();
    ctx.arc(cx + 17, by - 26, 6, 0, Math.PI * 1.6);
    ctx.stroke();
  } else if (unit.cls === 'cannoneer') {
    ctx.fillRect(cx - 10, by - 30, 20, 6); // flat cap
    ctx.fillStyle = '#343a40'; // cannon barrel
    roundRect(ctx, cx + 8, by - 2, 22, 9, 4);
    ctx.fill();
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.arc(cx + 14, by + 12, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'surveyor') {
    ctx.beginPath(); // wide sun hat
    ctx.ellipse(cx, by - 25, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 7, by - 33, 14, 8);
    ctx.strokeStyle = '#e9ecef'; // spyglass
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + 10, by - 8);
    ctx.lineTo(cx + 24, by - 14);
    ctx.stroke();
  } else if (unit.cls === 'brute') {
    ctx.fillStyle = cls.color; // bigger shoulders
    ctx.beginPath();
    ctx.ellipse(cx, by - 4, 21, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e9ecef'; // horns
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 8, by - 26);
      ctx.quadraticCurveTo(cx + s * 16, by - 32, cx + s * 15, by - 20);
      ctx.stroke();
    }
    ctx.fillStyle = '#6f4e2e'; // club
    roundRect(ctx, cx + 14, by - 20, 9, 30, 4);
    ctx.fill();
  } else if (unit.cls === 'powderimp') {
    ctx.fillStyle = '#343a40'; // powder keg body
    roundRect(ctx, cx - 12, by - 8, 24, 28, 6);
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 12, by + 2);
    ctx.lineTo(cx + 12, by + 2);
    ctx.moveTo(cx - 12, by + 14);
    ctx.lineTo(cx + 12, by + 14);
    ctx.stroke();
    ctx.strokeStyle = '#ffb703'; // sparking fuse
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, by - 27);
    ctx.quadraticCurveTo(cx + 6, by - 36, cx + 2, by - 40);
    ctx.stroke();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.arc(cx + 2, by - 41, 3 + Math.sin(time / 90) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'musketeer') {
    ctx.beginPath(); // pointed hood
    ctx.moveTo(cx - 9, by - 16);
    ctx.lineTo(cx + 2, by - 38);
    ctx.lineTo(cx + 10, by - 16);
    ctx.closePath();
    ctx.fillStyle = cls.color;
    ctx.fill();
    ctx.strokeStyle = '#6f4e2e'; // musket
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + 8, by + 10);
    ctx.lineTo(cx + 26, by - 16);
    ctx.stroke();
  } else { // cutlass
    ctx.fillRect(cx - 10, by - 29, 20, 6); // headband
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 13, by + 6);
    ctx.quadraticCurveTo(cx + 25, by - 2, cx + 24, by - 15);
    ctx.stroke();
  }
  ctx.restore();

  // Marked crosshair.
  if (unit.markedRounds > 0 && !unit.dead) {
    ctx.strokeStyle = '#ff006e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 17, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 13, cy - 6 + dy * 13);
      ctx.lineTo(cx + dx * 21, cy - 6 + dy * 21);
      ctx.stroke();
    }
  }
  if (unit.buffRounds > 0 && !unit.dead) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('▲', cx + 14, cy - 26);
  }

  // HP bar + class glyph badge.
  if (!unit.dead) {
    const w = 44;
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, cx - w / 2, cy + 27, w, 8, 3);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#51cf66' : frac > 0.25 ? '#ffd43b' : '#ff6b6b';
    if (frac > 0) {
      roundRect(ctx, cx - w / 2 + 1, cy + 28, (w - 2) * frac, 6, 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, cy + 34.5);
    ctx.fillStyle = cls.color;
    ctx.beginPath();
    ctx.arc(cx - 22, cy - 26, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(cls.glyph, cx - 22, cy - 22.5);
  }
}

export function drawBoard(ctx, state, time) {
  drawTerrain(ctx, state, time);
  drawOverlays(ctx, state, time);
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, time);

  // Particles.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = 'bold 21px system-ui';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // Center banner (round / tide / victory).
  if (state.banner && state.banner.life > 0) {
    const alpha = Math.min(1, state.banner.life);
    ctx.globalAlpha = alpha * 0.88;
    ctx.fillStyle = '#102a43';
    const bw = 520, bh = 74;
    const bx = (GRID_W * TILE - bw) / 2, by = 26;
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 27px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner.title, GRID_W * TILE / 2, by + 34);
    ctx.font = '16px system-ui';
    ctx.fillStyle = '#b8f1ff';
    ctx.fillText(state.banner.sub || '', GRID_W * TILE / 2, by + 58);
    ctx.globalAlpha = 1;
  }
}

export { key };
