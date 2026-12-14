// combat.js — damage forecasts, attack resolution, abilities, death effects.
// Everything the forecast panel shows is computed here, so preview == reality.
import { ABILITIES } from './config.js';
import { terrainAt, inRange, shove, haul, aliveUnits, manhattan } from './board.js';

export function effectiveAtk(unit) {
  return unit.atk + (unit.buffRounds > 0 ? 2 : 0);
}

export function effectiveDef(state, unit) {
  const marked = unit.markedRounds > 0 ? 2 : 0;
  return Math.max(0, unit.def - marked + terrainAt(state, unit.x, unit.y).def);
}

// Forecast one strike. kind: 'attack' or an ability id.
export function forecast(state, attacker, defender, kind = 'attack') {
  const aTerr = terrainAt(state, attacker.x, attacker.y);
  const dTerr = terrainAt(state, defender.x, defender.y);
  const heightEdge = aTerr.height - dTerr.height;
  let hit = attacker.hit + heightEdge * 5 - dTerr.cover;
  if (defender.markedRounds > 0) hit += 15;
  if (kind === 'mark') hit = 100;
  hit = Math.max(35, Math.min(98, hit));
  if (kind === 'mark') hit = 100;
  let dmg = Math.max(1, effectiveAtk(attacker) + heightEdge - effectiveDef(state, defender));
  if (kind === 'haul') dmg = Math.max(1, Math.round(dmg * 0.7));
  if (kind === 'mortar') dmg = Math.max(1, Math.round(dmg * 0.8));
  if (kind === 'surge') dmg = Math.max(1, Math.round(dmg * 0.5));
  if (kind === 'mark') dmg = 0;
  const crit = kind === 'mark' ? 0 : 10;
  const kills = dmg >= defender.hp;
  // Counterattack: only plain attacks, defender alive afterwards, in its range.
  let counter = null;
  if (kind === 'attack' && !kills && inRange(defender, attacker, defender.range)) {
    const c = forecast(state, defender, attacker, 'counter');
    counter = { hit: c.hit, dmg: Math.max(1, Math.round(c.dmg * 0.6)) };
  }
  return { hit, dmg, crit, kills, counter, cover: dTerr.cover, heightEdge };
}

function hurt(state, fx, unit, amount, why) {
  if (unit.dead || amount <= 0) return;
  unit.hp -= amount;
  fx.floater(unit.x, unit.y, '-' + amount, unit.side === 'player' ? '#ff8fa3' : '#ffe066');
  fx.log(`${unit.name} takes ${amount} damage${why ? ' (' + why + ')' : ''}.`);
  if (unit.hp <= 0) killUnit(state, fx, unit);
}

export function killUnit(state, fx, unit) {
  if (unit.dead) return;
  unit.dead = true;
  unit.hp = 0;
  fx.floater(unit.x, unit.y, 'DOWN!', '#ffffff');
  fx.burst(unit.x, unit.y, unit.color);
  fx.log(`${unit.name} is defeated!`);
  fx.sound('down');
  if (unit.cls === 'powderimp') {
    fx.log('The Powder Imp explodes!');
    fx.burst(unit.x, unit.y, '#ffd60a');
    fx.sound('boom');
    for (const other of aliveUnits(state)) {
      if (other !== unit && manhattan(other, unit) <= 1) {
        hurt(state, fx, other, 6, 'powder blast');
      }
    }
  }
  if (unit.side === 'enemy') state.score += 100;
}

// Resolve a plain attack or targeted ability. Returns a summary for the log.
export function resolveStrike(state, fx, attacker, defender, kind = 'attack') {
  const f = forecast(state, attacker, defender, kind);
  const roll = state.rng() * 100;
  fx.lunge(attacker, defender);
  if (roll >= f.hit) {
    fx.floater(defender.x, defender.y, 'MISS', '#caf0f8');
    fx.log(`${attacker.name} attacks ${defender.name} — miss! (${f.hit}% to hit${f.cover ? ', cover helped' : ''})`);
    fx.sound('miss');
    return { hit: false };
  }
  const crit = state.rng() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.5) : f.dmg;
  fx.sound(kind === 'mortar' ? 'boom' : 'hit');
  if (crit) fx.floater(defender.x, defender.y, 'CRIT!', '#ffd60a');
  fx.log(`${attacker.name} ${kind === 'attack' ? 'attacks' : 'uses ' + ABILITIES[kind].name + ' on'} ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  hurt(state, fx, defender, dmg);

  if (kind === 'mark' && !defender.dead) {
    defender.markedRounds = 2;
    fx.floater(defender.x, defender.y, 'MARKED', '#b8f1ff');
    fx.log(`${defender.name} is marked: +15% to be hit, -2 DEF.`);
  }
  if (kind === 'haul' && !defender.dead) {
    if (haul(state, defender, attacker)) {
      fx.log(`${defender.name} is hauled closer!`);
      fx.sound('splash');
    }
  }
  if ((kind === 'surge' || kind === 'slam') && !defender.dead) {
    const steps = kind === 'surge' ? 2 : 1;
    const result = shove(state, defender, attacker, steps);
    if (result.moved) fx.log(`${defender.name} is shoved ${result.moved} tile${result.moved > 1 ? 's' : ''}!`);
    if (result.crashed) {
      fx.log(`${defender.name} crashes into the reef!`);
      hurt(state, fx, defender, 3, 'crash');
    }
    const terr = terrainAt(state, defender.x, defender.y);
    if (!defender.dead && terr.floodable && state.tide >= 1) {
      fx.log(`${defender.name} is dunked in the shallows!`);
      fx.sound('splash');
      hurt(state, fx, defender, 2, 'dunked');
    }
  }
  if (kind === 'mortar') {
    for (const other of aliveUnits(state, defender.side)) {
      if (other !== defender && manhattan(other, defender) <= 1) {
        hurt(state, fx, other, Math.max(1, Math.round(dmg * 0.6)), 'splash');
      }
    }
  }
  // Counterattack.
  if (f.counter && !defender.dead && !attacker.dead) {
    if (state.rng() * 100 < f.counter.hit) {
      fx.log(`${defender.name} counters for ${f.counter.dmg}!`);
      fx.sound('hit');
      hurt(state, fx, attacker, f.counter.dmg, 'counter');
    } else {
      fx.floater(attacker.x, attacker.y, 'MISS', '#caf0f8');
      fx.log(`${defender.name}'s counter misses.`);
    }
  }
  return { hit: true, dmg, crit };
}

export function resolveRally(state, fx, unit) {
  let count = 0;
  for (const ally of aliveUnits(state, unit.side)) {
    if (manhattan(ally, unit) <= 2) {
      ally.buffRounds = 2;
      count++;
      fx.floater(ally.x, ally.y, '+2 ATK', '#ffd166');
    }
  }
  fx.log(`${unit.name} rallies ${count} allies: +2 ATK for 2 rounds!`);
  fx.sound('horn');
  return count;
}

export function abilityReady(unit) {
  return unit.ability !== 'none' && unit.cooldown <= 0;
}

export function startCooldown(unit) {
  unit.cooldown = ABILITIES[unit.ability].cooldown;
}
