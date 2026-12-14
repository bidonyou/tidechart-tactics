// ai.js — one brain for corsairs and for the auto-play demo.
// Scores every reachable tile + every legal strike by expected damage,
// kill value, target value, terrain, and danger, then picks the best plan.
import { ABILITIES } from './config.js';
import { reachableTiles, terrainAt, inRange, aliveUnits, manhattan } from './board.js';
import { forecast, abilityReady } from './combat.js';

function targetValue(target) {
  let v = 10 - target.hp * 0.25;                 // finish the wounded
  if (target.cls === 'captain' || target.cls === 'admiral') v += 6;
  if (target.cls === 'cannoneer' || target.cls === 'musketeer') v += 3;
  if (target.cls === 'powderimp') v -= 4;        // do not hug the bomb
  return v;
}

function dangerAt(state, unit, tile) {
  let danger = 0;
  for (const foe of aliveUnits(state, unit.side === 'player' ? 'enemy' : 'player')) {
    const reach = foe.move + foe.range[1];
    if (manhattan(tile, foe) <= reach) danger += foe.atk * 0.35;
  }
  return danger;
}

function terrainScore(state, tile) {
  const t = terrainAt(state, tile.x, tile.y);
  let s = t.def * 1.2 + t.cover * 0.06 + t.height * 2;
  if (t.floodable) s -= state.tide >= 1 ? 6 : 2;  // do not stand where the sea returns
  return s;
}

// Returns {dest, kind: 'attack'|'ability'|'wait', target|null, score}
export function planTurn(state, unit) {
  const foes = aliveUnits(state, unit.side === 'player' ? 'enemy' : 'player');
  const reachable = reachableTiles(state, unit);
  const ability = ABILITIES[unit.ability];
  let best = null;

  const consider = (plan) => {
    if (!best || plan.score > best.score) best = plan;
  };

  for (const node of reachable.values()) {
    const dest = { x: node.x, y: node.y };
    const ghost = { ...unit, x: dest.x, y: dest.y };
    const base = terrainScore(state, dest) - dangerAt(state, unit, dest) * 0.5;

    // Rally is worth it when allies are near and unbuffed.
    if (unit.ability === 'rally' && abilityReady(unit)) {
      const allies = aliveUnits(state, unit.side)
        .filter((a) => manhattan(a, dest) <= 2 && a.buffRounds <= 0).length;
      if (allies >= 2) consider({ dest, kind: 'ability', target: null, score: base + allies * 4 });
    }

    for (const foe of foes) {
      if (inRange(dest, foe, unit.range)) {
        const f = forecast(state, ghost, foe, 'attack');
        let score = base + (f.dmg * f.hit) / 100 + targetValue(foe);
        if (f.kills) score += 14;
        if (f.counter) score -= (f.counter.dmg * f.counter.hit) / 160;
        if (foe.cls === 'powderimp' && manhattan(dest, foe) <= 1) score -= 7;
        consider({ dest, kind: 'attack', target: foe, score });
      }
      if (abilityReady(unit) && ability.target === 'enemy' && inRange(dest, foe, ability.range)) {
        const kind = unit.ability;
        const f = forecast(state, ghost, foe, kind);
        let score = base + (f.dmg * f.hit) / 100 + targetValue(foe) + 2;
        if (f.kills) score += 14;
        if (kind === 'mark') score = base + (foe.markedRounds > 0 ? -5 : 9 + targetValue(foe));
        if (kind === 'mortar') {
          const splash = foes.filter((o) => o !== foe && manhattan(o, foe) <= 1).length;
          score += splash * 5;
        }
        if (kind === 'surge' || kind === 'slam') score += 3; // shoving into flood/reef
        if (kind === 'haul') score += 2;
        consider({ dest, kind: 'ability', target: foe, score });
      }
    }

    // No strike from here: advance toward the nearest foe, preferring cover.
    const nearest = Math.min(...foes.map((f) => manhattan(dest, f)));
    consider({ dest, kind: 'wait', target: null, score: base - nearest * 1.6 });
  }

  // A wounded unit with no good strike falls back toward its own side.
  if (unit.hp <= unit.maxHp * 0.3 && best.kind === 'wait') {
    let safest = best;
    for (const node of reachable.values()) {
      const dest = { x: node.x, y: node.y };
      const score = terrainScore(state, dest) - dangerAt(state, unit, dest);
      if (score > safest.score) safest = { dest, kind: 'wait', target: null, score };
    }
    return safest;
  }
  return best;
}
