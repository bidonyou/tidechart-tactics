// board.js — terrain queries, movement ranges (Dijkstra), paths, push/pull geometry.
import { GRID_W, GRID_H, TERRAIN } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function tileAt(state, x, y) {
  if (!inGrid(x, y)) return 'W';
  return state.map[y][x];
}

export function terrainAt(state, x, y) {
  return TERRAIN[tileAt(state, x, y)];
}

// A tile can be entered unless it is deep water / reef, or shallows at high tide.
export function passable(state, x, y) {
  const t = terrainAt(state, x, y);
  if (!Number.isFinite(t.cost)) return false;
  if (t.floodable && state.tide >= 2) return false;
  return true;
}

export function unitAt(state, x, y) {
  return state.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

export function aliveUnits(state, side) {
  return state.units.filter((u) => !u.dead && (!side || u.side === side));
}

// Dijkstra over terrain costs. Enemies block; allies can be passed through
// but not stopped on. Returns Map key -> {x, y, cost, prev}.
export function reachableTiles(state, unit) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny) || !passable(state, nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terrainAt(state, nx, ny).cost;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an ally.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? reachable.get(node.prev) : null;
  }
  return path;
}

// Tiles a unit could attack from a given tile (its weapon range ring).
export function rangeTiles(state, from, range) {
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= range[0] && d <= range[1]) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function inRange(from, to, range) {
  const d = manhattan(from, to);
  return d >= range[0] && d <= range[1];
}

// Push `unit` away from `from` by `steps`; returns {moved, crashed} where
// crashed means a wall/reef/deep-water/occupied tile stopped the shove early.
export function shove(state, unit, from, steps) {
  const dx = Math.sign(unit.x - from.x);
  const dy = Math.sign(unit.y - from.y);
  // Shove along the dominant axis so diagonal attackers still push cleanly.
  const axis = Math.abs(unit.x - from.x) >= Math.abs(unit.y - from.y)
    ? { x: dx || 1, y: 0 } : { x: 0, y: dy || 1 };
  let moved = 0;
  let crashed = false;
  for (let i = 0; i < steps; i++) {
    const nx = unit.x + axis.x, ny = unit.y + axis.y;
    if (!inGrid(nx, ny) || !passable(state, nx, ny) || unitAt(state, nx, ny)) {
      crashed = true;
      break;
    }
    unit.x = nx; unit.y = ny; moved++;
  }
  return { moved, crashed };
}

// Pull `unit` one tile toward `toward` if that tile is free.
export function haul(state, unit, toward) {
  const options = [
    { x: unit.x + Math.sign(toward.x - unit.x), y: unit.y },
    { x: unit.x, y: unit.y + Math.sign(toward.y - unit.y) },
  ].filter((p) => (p.x !== unit.x || p.y !== unit.y));
  options.sort((a, b) => manhattan(a, toward) - manhattan(b, toward));
  for (const p of options) {
    if (inGrid(p.x, p.y) && passable(state, p.x, p.y) && !unitAt(state, p.x, p.y)) {
      unit.x = p.x; unit.y = p.y;
      return true;
    }
  }
  return false;
}
