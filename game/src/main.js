// main.js — Tidechart Tactics state machine: initiative queue, tide cycle,
// player input (mouse + keyboard), enemy AI turns, demo/autoplay, screenshots.
import { GRID_W, GRID_H, TILE, CLASSES, ABILITIES, MISSIONS, TIDE_SCHEDULE, TIDE_NAMES, crewRoster, mulberry32 } from './config.js';
import { key, reachableTiles, pathTo, rangeTiles, inRange, unitAt, aliveUnits, terrainAt, manhattan } from './board.js';
import { forecast, resolveStrike, resolveRally, abilityReady, startCooldown, killUnit } from './combat.js';
import { planTurn } from './ai.js';
import { drawBoard } from './render.js';
import { playSound, setSoundEnabled } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const AUTOPLAY = params.get('autoplay') === '1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const delay = (normal) => sleep(AUTOPLAY ? Math.min(normal, 45) : state.demo ? Math.min(normal, 170) : normal);

let unitSeq = 0;
function makeUnit(side, cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: unitSeq++, side, cls, name, x, y,
    baseX: x * TILE, baseY: y * TILE, px: x * TILE, py: y * TILE,
    lungeX: 0, lungeY: 0, animating: false,
    hp: c.hp, maxHp: c.hp, move: c.move, speed: c.speed,
    atk: c.atk, def: c.def, range: c.range, hit: c.hit, ability: c.ability,
    color: c.color, cooldown: 0, buffRounds: 0, markedRounds: 0, dead: false,
  };
}

const state = {
  missionIdx: 0, map: [], units: [], round: 1, tide: 0, score: 0,
  queue: [], queueDone: new Set(), active: null, phase: 'player',
  reachable: null, targetTiles: null, targeting: null, hoverPath: null,
  cursor: null, floaters: [], particles: [], banner: null, log: [],
  rng: mulberry32(20261214), demo: AUTOPLAY, busy: false, moved: false,
  startPos: null, completed: new Set(), campaignScore: 0, over: false,
};
window.__game = state;

const fx = {
  floater(x, y, text, color) {
    state.floaters.push({ x: x * TILE + TILE / 2, y: y * TILE + 6, text, color, life: 1.25 });
  },
  burst(x, y, color) {
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 110;
      state.particles.push({
        x: x * TILE + TILE / 2, y: y * TILE + TILE / 2,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        r: 2 + Math.random() * 3.5, color, life: 0.9,
      });
    }
  },
  log(text) {
    state.log.push(text);
    if (state.log.length > 80) state.log.shift();
    renderLog();
  },
  sound: playSound,
  lunge(attacker, defender) {
    attacker.lungeX = Math.sign(defender.x - attacker.x) * 14;
    attacker.lungeY = Math.sign(defender.y - attacker.y) * 14;
  },
};

function banner(title, sub, life = 2.2) {
  state.banner = { title, sub, life };
}

function startMission(idx, keepScore = false) {
  const mission = MISSIONS[idx];
  state.missionIdx = idx;
  state.map = mission.map;
  state.round = 0;
  state.tide = 0;
  state.over = false;
  state.busy = false;
  state.targeting = null;
  state.targetTiles = null;
  state.hoverPath = null;
  state.floaters = [];
  state.particles = [];
  state.log = [];
  if (!keepScore) state.score = state.campaignScore;
  state.rng = mulberry32(20261214 + idx * 7919);
  unitSeq = 0;
  state.units = [
    ...crewRoster().map((c, i) => makeUnit('player', c.cls, c.name, mission.crewAt[i][0], mission.crewAt[i][1])),
    ...mission.foes.map((f) => makeUnit('enemy', f.cls, f.name, f.at[0], f.at[1])),
  ];
  fx.log(`${mission.title}. ${mission.objective}`);
  document.getElementById('mission-title').textContent = mission.title;
  document.getElementById('objective').textContent = mission.objective;
  renderMissionTabs();
  startRound();
}

function startRound() {
  state.round++;
  state.tide = TIDE_SCHEDULE[(state.round - 1) % TIDE_SCHEDULE.length];
  state.queue = aliveUnits(state).sort((a, b) =>
    b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  state.queueDone = new Set();
  const nextTide = TIDE_SCHEDULE[state.round % TIDE_SCHEDULE.length];
  banner(`Round ${state.round} — ${TIDE_NAMES[state.tide].split(' — ')[0]}`,
    state.tide === 2 ? 'Shallows are flooded! Anyone standing there takes 3 damage.'
      : nextTide === 2 ? '▲ Next round: HIGH TIDE floods the shallows. Get to high ground!'
      : MISSIONS[state.missionIdx].objective);
  fx.log(`— Round ${state.round}: ${TIDE_NAMES[state.tide]}.`);
  playSound(state.tide === 2 ? 'splash' : 'round');
  if (state.tide === 2) {
    for (const unit of aliveUnits(state)) {
      if (terrainAt(state, unit.x, unit.y).floodable) {
        unit.hp -= 3;
        fx.floater(unit.x, unit.y, '-3 🌊', '#90e0d8');
        fx.log(`${unit.name} is caught by the flood (-3).`);
        if (unit.hp <= 0) killUnit(state, fx, unit);
      }
    }
  }
  if (!checkEnd()) advance();
}

function advance() {
  if (state.over) return;
  state.targeting = null;
  state.targetTiles = null;
  state.hoverPath = null;
  const next = state.queue.find((u) => !u.dead && !state.queueDone.has(u.id));
  if (!next) {
    for (const unit of state.units) {
      if (unit.buffRounds > 0) unit.buffRounds--;
      if (unit.markedRounds > 0) unit.markedRounds--;
    }
    startRound();
    return;
  }
  state.active = next;
  state.moved = false;
  state.startPos = { x: next.x, y: next.y };
  if (next.cooldown > 0) next.cooldown--;
  state.cursor = { x: next.x, y: next.y };
  if (next.side === 'enemy' || state.demo) {
    state.phase = 'enemy';
    state.reachable = null;
    renderSide();
    aiTurn(next);
  } else {
    state.phase = 'player';
    state.reachable = reachableTiles(state, next);
    renderSide();
  }
}

async function animateMove(unit, path) {
  unit.animating = true;
  for (const step of path.slice(1)) {
    const fromX = unit.baseX, fromY = unit.baseY;
    const toX = step.x * TILE, toY = step.y * TILE;
    const frames = AUTOPLAY ? 2 : 7;
    for (let i = 1; i <= frames; i++) {
      unit.baseX = fromX + (toX - fromX) * (i / frames);
      unit.baseY = fromY + (toY - fromY) * (i / frames);
      unit.px = unit.baseX; unit.py = unit.baseY;
      await sleep(AUTOPLAY ? 8 : 22);
    }
    unit.x = step.x; unit.y = step.y;
    playSound('step');
  }
  unit.animating = false;
}

async function aiTurn(unit) {
  state.busy = true;
  await delay(420);
  if (state.over || unit.dead) { state.busy = false; return; }
  const plan = planTurn(state, unit);
  if (plan.dest.x !== unit.x || plan.dest.y !== unit.y) {
    const reachable = reachableTiles(state, unit);
    const path = pathTo(reachable, plan.dest.x, plan.dest.y);
    if (path.length > 1) await animateMove(unit, path);
  }
  await delay(240);
  if (plan.kind === 'attack' && plan.target && !plan.target.dead) {
    resolveStrike(state, fx, unit, plan.target, 'attack');
  } else if (plan.kind === 'ability') {
    if (unit.ability === 'rally') resolveRally(state, fx, unit);
    else if (plan.target && !plan.target.dead) resolveStrike(state, fx, unit, plan.target, unit.ability);
    startCooldown(unit);
  } else {
    fx.log(`${unit.name} waits${unit.side === 'enemy' ? ', watching the tide' : ''}.`);
  }
  await delay(520);
  state.busy = false;
  endTurn(unit);
}

function endTurn(unit) {
  state.queueDone.add(unit.id);
  renderSide();
  if (!checkEnd()) advance();
}

function checkEnd() {
  if (state.over) return true;
  const foes = aliveUnits(state, 'enemy').length;
  const crew = aliveUnits(state, 'player').length;
  if (foes > 0 && crew > 0) return false;
  state.over = true;
  state.phase = 'over';
  state.reachable = null;
  state.targetTiles = null;
  const mission = MISSIONS[state.missionIdx];
  if (foes === 0) {
    const parBonus = Math.max(0, (mission.par - state.round + 1)) * 50;
    const hpBonus = aliveUnits(state, 'player').reduce((s, u) => s + u.hp, 0) * 2;
    state.score += 500 + parBonus + hpBonus;
    state.completed.add(state.missionIdx);
    state.campaignScore = state.score;
    playSound('win');
    banner('VICTORY!', `${mission.title} cleared in ${state.round} rounds.`);
    fx.log(`Victory! +500 mission, +${parBonus} speed, +${hpBonus} crew health. Score ${state.score}.`);
    const last = state.missionIdx >= MISSIONS.length - 1;
    showOverlay(
      last ? '🏆 The ink fleet is sunk!' : '⚓ Mission complete!',
      last
        ? `Mara Vane charts the last reef as the tide falls. Campaign score: ${state.score}.\nRounds used in the finale: ${state.round} (par ${mission.par}).`
        : `${mission.title} cleared in ${state.round} rounds (par ${mission.par}).\nScore: ${state.score}. The tide is rising — next chart awaits.`,
      last
        ? [{ label: 'Play campaign again', fn: () => { state.campaignScore = 0; state.completed.clear(); startMission(0); } }]
        : [{ label: `Next: ${MISSIONS[state.missionIdx + 1].title}`, fn: () => startMission(state.missionIdx + 1, true) },
           { label: 'Replay mission', fn: () => startMission(state.missionIdx) }],
    );
    if (AUTOPLAY && last) document.title = 'AUTOPLAY_DONE';
    if (AUTOPLAY && !last) setTimeout(() => { hideOverlay(); startMission(state.missionIdx + 1, true); }, 350);
  } else {
    playSound('lose');
    banner('DEFEAT', 'The ink takes the chart… this time.');
    fx.log('The crew is defeated. The tide keeps the chart.');
    showOverlay('🌊 The crew is defeated',
      `${mission.title} — the corsairs hold the reef.\nTip: mark the toughest foe, rally before striking, and never end a round standing in the shallows before high tide.`,
      [{ label: 'Retry mission', fn: () => startMission(state.missionIdx) }]);
    if (AUTOPLAY) document.title = 'AUTOPLAY_DONE';
  }
  renderSide();
  return true;
}

// ---------- player input ----------
function playerCanAct() {
  return state.phase === 'player' && !state.busy && !state.over && !state.demo && state.active;
}

async function playerMoveTo(x, y) {
  const unit = state.active;
  const path = pathTo(state.reachable, x, y);
  if (path.length < 2) return;
  state.busy = true;
  state.hoverPath = null;
  await animateMove(unit, path);
  state.moved = true;
  state.reachable = null;
  state.busy = false;
  fx.log(`${unit.name} moves to ${terrainAt(state, x, y).name.toLowerCase()}. Now attack, use an ability, or wait.`);
  renderSide();
}

function beginTargeting(kind) {
  const unit = state.active;
  const range = kind === 'attack' ? unit.range : ABILITIES[unit.ability].range;
  const foes = aliveUnits(state, 'enemy').filter((f) => inRange(unit, f, range));
  if (!foes.length) {
    fx.log(`No enemy in ${kind === 'attack' ? 'weapon' : ABILITIES[unit.ability].name} range (${range[0]}-${range[1]}). Move closer or wait.`);
    renderSide();
    return;
  }
  state.targeting = kind;
  state.targetTiles = rangeTiles(state, unit, range);
  state.cursor = { x: foes[0].x, y: foes[0].y };
  showForecast(unit, foes[0], kind);
  renderSide();
}

async function playerStrike(target) {
  const unit = state.active;
  const kind = state.targeting === 'attack' ? 'attack' : unit.ability;
  state.targeting = null;
  state.targetTiles = null;
  hideForecast();
  state.busy = true;
  resolveStrike(state, fx, unit, target, kind);
  if (kind !== 'attack') startCooldown(unit);
  await delay(560);
  state.busy = false;
  endTurn(unit);
}

function tileClicked(x, y) {
  if (!playerCanAct()) return;
  state.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  if (state.targeting && clicked && clicked.side === 'enemy') {
    const range = state.targeting === 'attack' ? state.active.range : ABILITIES[state.active.ability].range;
    if (inRange(state.active, clicked, range)) { playerStrike(clicked); return; }
  }
  if (state.targeting) {
    state.targeting = null;
    state.targetTiles = null;
    hideForecast();
    renderSide();
    return;
  }
  if (!state.moved && state.reachable && state.reachable.has(key(x, y)) &&
      !(x === state.active.x && y === state.active.y)) {
    playerMoveTo(x, y);
    return;
  }
  if (clicked && clicked.side === 'enemy' && inRange(state.active, clicked, state.active.range)) {
    state.targeting = 'attack';
    state.targetTiles = rangeTiles(state, state.active, state.active.range);
    showForecast(state.active, clicked, 'attack');
    renderSide();
    return;
  }
  renderSide(clicked || state.active);
}

function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * GRID_W);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * GRID_H);
  return { x, y };
}

canvas.addEventListener('click', (ev) => {
  const { x, y } = tileFromEvent(ev);
  if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H) tileClicked(x, y);
});
canvas.addEventListener('mousemove', (ev) => {
  const { x, y } = tileFromEvent(ev);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return;
  state.cursor = { x, y };
  if (!playerCanAct()) return;
  if (!state.moved && state.reachable && state.reachable.has(key(x, y))) {
    state.hoverPath = pathTo(state.reachable, x, y);
  } else {
    state.hoverPath = null;
  }
  const hovered = unitAt(state, x, y);
  if (hovered && hovered.side === 'enemy') {
    const kind = state.targeting === 'ability' ? state.active.ability : 'attack';
    const range = kind === 'attack' ? state.active.range : ABILITIES[state.active.ability].range;
    if (inRange(state.active, hovered, range)) showForecast(state.active, hovered, kind);
    else hideForecast();
    renderUnitCard(hovered);
  } else if (hovered) {
    renderUnitCard(hovered);
  }
});

canvas.addEventListener('keydown', (ev) => {
  if (!playerCanAct()) return;
  const c = state.cursor || { x: state.active.x, y: state.active.y };
  const move = (dx, dy) => {
    state.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, c.x + dx)),
      y: Math.max(0, Math.min(GRID_H - 1, c.y + dy)),
    };
    if (!state.moved && state.reachable && state.reachable.has(key(state.cursor.x, state.cursor.y))) {
      state.hoverPath = pathTo(state.reachable, state.cursor.x, state.cursor.y);
    }
    const hovered = unitAt(state, state.cursor.x, state.cursor.y);
    if (hovered) renderUnitCard(hovered);
    ev.preventDefault();
  };
  if (ev.key === 'ArrowLeft') move(-1, 0);
  else if (ev.key === 'ArrowRight') move(1, 0);
  else if (ev.key === 'ArrowUp') move(0, -1);
  else if (ev.key === 'ArrowDown') move(0, 1);
  else if (ev.key === 'Enter') { tileClicked(c.x, c.y); ev.preventDefault(); }
  else if (ev.key === 'Escape') {
    state.targeting = null; state.targetTiles = null; hideForecast(); renderSide();
  } else if (ev.key === ' ') { document.getElementById('btn-wait').click(); ev.preventDefault(); }
  else if (ev.key === 'Tab') {
    const foes = aliveUnits(state, 'enemy').filter((f) => inRange(state.active, f, state.active.range));
    if (foes.length) {
      const idx = foes.findIndex((f) => f.x === c.x && f.y === c.y);
      const foe = foes[(idx + 1) % foes.length];
      state.cursor = { x: foe.x, y: foe.y };
      showForecast(state.active, foe, state.targeting === 'ability' ? state.active.ability : 'attack');
      renderUnitCard(foe);
    }
    ev.preventDefault();
  }
});

// ---------- side panel ----------
const $ = (id) => document.getElementById(id);

function renderMissionTabs() {
  const tabs = $('mission-tabs');
  tabs.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${state.completed.has(i) ? '✓ ' : ''}Mission ${i + 1}`;
    b.className = i === state.missionIdx ? 'active' : '';
    b.title = m.title;
    b.onclick = () => { hideOverlay(); state.demo = AUTOPLAY; startMission(i); };
    tabs.appendChild(b);
  });
}

function renderLog() {
  const log = $('log');
  log.innerHTML = state.log.slice(-30).map((l) => `<li>${l}</li>`).join('');
  log.scrollTop = log.scrollHeight;
}

function renderUnitCard(unit) {
  if (!unit) { $('unit-card').innerHTML = ''; return; }
  const cls = CLASSES[unit.cls];
  const ability = ABILITIES[unit.ability];
  const terr = terrainAt(state, unit.x, unit.y);
  $('unit-card').innerHTML = `
    <div class="uc-head">
      <span class="uc-dot" style="background:${cls.color}">${cls.glyph}</span>
      <div>
        <div class="uc-name">${unit.name} ${unit.side === 'enemy' ? '🏴' : '⚓'}</div>
        <div class="uc-class">${cls.name} · on ${terr.name}${terr.cover ? ` (cover -${terr.cover}% hit)` : ''}${terr.height ? ' (high ground)' : ''}</div>
      </div>
    </div>
    <div class="hpbar"><div class="hpfill" style="width:${Math.max(0, unit.hp / unit.maxHp * 100)}%"></div></div>
    <div class="uc-stats">
      <span>HP <b>${unit.hp}/${unit.maxHp}</b></span>
      <span>ATK <b>${unit.atk}${unit.buffRounds > 0 ? '+2' : ''}</b></span>
      <span>DEF <b>${unit.def}</b></span>
      <span>MOVE <b>${unit.move}</b></span>
      <span>RANGE <b>${unit.range[0]}-${unit.range[1]}</b></span>
      <span>SPEED <b>${unit.speed}</b></span>
      ${unit.markedRounds > 0 ? '<span>🎯 <b>MARKED</b></span>' : ''}
    </div>
    <p class="uc-blurb">${cls.blurb}${unit.ability !== 'none'
      ? `<br>✦ <b>${ability.name}</b>${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''}: ${ability.desc}` : ''}</p>`;
}

function showForecast(attacker, defender, kind) {
  const f = forecast(state, attacker, defender, kind);
  const name = kind === 'attack' ? 'Attack' : ABILITIES[kind].name;
  $('forecast').hidden = false;
  $('forecast').innerHTML = `
    <h2>⚔ Forecast — ${attacker.name} → ${defender.name}</h2>
    <table>
      <tr><td>${name} hit chance</td><td>${f.hit}%</td></tr>
      <tr><td>Damage${f.crit ? ` (crit ${f.crit}% ×1.5)` : ''}</td><td>${f.dmg}${f.kills ? ' — KILLS!' : ''}</td></tr>
      <tr><td>${defender.name} HP</td><td>${defender.hp} → ${Math.max(0, defender.hp - f.dmg)}</td></tr>
      ${f.cover ? `<tr><td>Cover</td><td>-${f.cover}% hit</td></tr>` : ''}
      ${f.heightEdge ? `<tr><td>Height edge</td><td>${f.heightEdge > 0 ? '+' : ''}${f.heightEdge * 5}% hit, ${f.heightEdge > 0 ? '+' : ''}${f.heightEdge} dmg</td></tr>` : ''}
      ${f.counter ? `<tr><td>Counterattack</td><td>${f.counter.dmg} dmg at ${f.counter.hit}%</td></tr>`
        : '<tr><td>Counterattack</td><td>none</td></tr>'}
    </table>
    <p class="fc-verdict">${f.kills ? '💀 A finishing blow — click to strike!'
      : f.counter && f.counter.dmg >= attacker.hp ? '⚠ The counter could down ' + attacker.name + '!'
      : 'Click the target to confirm, Esc to cancel.'}</p>`;
}

function hideForecast() {
  $('forecast').hidden = true;
}

function renderSide(focusUnit) {
  $('round-label').textContent = `Round ${state.round} · ${MISSIONS[state.missionIdx].title.split(' — ')[0]}`;
  $('score-label').textContent = `Score ${state.score}`;
  document.querySelectorAll('.tide-step').forEach((el) => {
    const t = el.dataset.tide;
    el.classList.toggle('now',
      (state.tide === 0 && t === '0') || (state.tide === 2 && t === '2') ||
      (state.tide === 1 && (t === '1' || t === '1b')));
  });
  const nextTide = TIDE_SCHEDULE[state.round % TIDE_SCHEDULE.length];
  const note = $('tide-note');
  note.textContent = state.tide === 2
    ? '🌊🌊🌊 HIGH TIDE: shallows are flooded and impassable this round.'
    : nextTide === 2
      ? '▲ WARNING: high tide next round floods every shallow (▲ tiles). Move to land!'
      : `${TIDE_NAMES[state.tide]}. Shallows are walkable (cost 2).`;
  note.className = nextTide === 2 && state.tide !== 2 ? 'warn' : '';

  $('queue').innerHTML = state.queue.map((u) => {
    const cls = CLASSES[u.cls];
    const status = u.dead ? 'dead' : u === state.active ? 'active' : state.queueDone.has(u.id) ? 'done' : '';
    return `<span class="qchip ${u.side} ${status}" title="${u.name} (${cls.name})">
      <span class="dot" style="background:${cls.color}">${cls.glyph}</span>${u.name.split(' ').pop()}
      <span class="qhp">${u.dead ? '✕' : u.hp + 'hp'}</span></span>`;
  }).join('');

  renderUnitCard(focusUnit || state.active);
  renderLog();

  const unit = state.active;
  const canAct = playerCanAct();
  const ability = unit ? ABILITIES[unit.ability] : ABILITIES.none;
  $('btn-attack').disabled = !canAct;
  $('btn-attack').classList.toggle('armed', state.targeting === 'attack');
  $('btn-ability').disabled = !canAct || !abilityReady(unit);
  $('btn-ability').textContent = unit && unit.ability !== 'none'
    ? `✦ ${ability.name}${unit.cooldown > 0 ? ` (${unit.cooldown})` : ''}` : '✦ Ability';
  $('btn-ability').classList.toggle('armed', state.targeting === 'ability');
  $('btn-undo').disabled = !canAct || !state.moved;
  $('btn-wait').disabled = !canAct;
  $('action-hint').textContent = state.over
    ? 'Mission over.'
    : state.demo
      ? '▶ Auto-play demo: the crew sails itself. Click a mission tab to take command.'
      : !unit ? ''
      : unit.side === 'enemy'
        ? `🏴 ${unit.name} is acting…`
        : state.targeting
          ? `Choose a target in the red ring for ${state.targeting === 'attack' ? 'your attack' : ability.name}. Esc cancels.`
          : state.moved
            ? `${unit.name} has moved. Attack, use ${ability.name}, undo, or wait.`
            : `${unit.name}'s turn: click a blue tile to move, or attack from here.`;
}

function showOverlay(title, text, buttons) {
  if (SHOT) return;
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = text;
  const box = $('overlay-buttons');
  box.innerHTML = '';
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = b.label;
    btn.onclick = () => { hideOverlay(); b.fn(); };
    box.appendChild(btn);
  }
  $('overlay').hidden = false;
}
function hideOverlay() { $('overlay').hidden = true; }

// ---------- buttons ----------
$('btn-attack').onclick = () => {
  if (!playerCanAct()) return;
  playSound('select');
  if (state.targeting === 'attack') {
    state.targeting = null; state.targetTiles = null; hideForecast(); renderSide();
  } else beginTargeting('attack');
};
$('btn-ability').onclick = async () => {
  if (!playerCanAct() || !abilityReady(state.active)) return;
  playSound('select');
  if (state.active.ability === 'rally') {
    const unit = state.active;
    state.busy = true;
    resolveRally(state, fx, unit);
    startCooldown(unit);
    await delay(520);
    state.busy = false;
    endTurn(unit);
  } else if (state.targeting === 'ability') {
    state.targeting = null; state.targetTiles = null; hideForecast(); renderSide();
  } else beginTargeting('ability');
};
$('btn-undo').onclick = () => {
  if (!playerCanAct() || !state.moved) return;
  const unit = state.active;
  unit.x = state.startPos.x; unit.y = state.startPos.y;
  unit.baseX = unit.x * TILE; unit.baseY = unit.y * TILE;
  state.moved = false;
  state.reachable = reachableTiles(state, unit);
  playSound('select');
  renderSide();
};
$('btn-wait').onclick = () => {
  if (!playerCanAct()) return;
  fx.log(`${state.active.name} waits, watching the tide.`);
  endTurn(state.active);
};
$('btn-demo').onclick = () => {
  state.demo = !state.demo;
  $('btn-demo').textContent = state.demo ? '⏸ Stop demo' : '▶ Auto-play demo';
  if (state.demo && state.phase === 'player' && state.active && !state.over) {
    state.phase = 'enemy';
    state.reachable = null;
    aiTurn(state.active);
  }
  renderSide();
};
let soundOn = true;
$('btn-sound').onclick = () => {
  soundOn = !soundOn;
  setSoundEnabled(soundOn);
  $('btn-sound').textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
};
$('btn-help').onclick = () => { $('help').hidden = false; };
$('btn-help-close').onclick = () => { $('help').hidden = true; };

// ---------- screenshot staging ----------
// Real board states, arranged mid-battle so each shot shows the game at its
// most complete: grid, move/range overlays, turn order, forecast, tide.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.baseX = x * TILE; unit.baseY = y * TILE;
  unit.px = unit.baseX; unit.py = unit.baseY;
  if (hp) unit.hp = hp;
}
function stageShot(name) {
  state.demo = false;
  state.busy = false;
  state.banner = null;
  const byCls = (cls, side = 'player') => state.units.find((u) => u.cls === cls && u.side === side);
  const foes = aliveUnits(state, 'enemy');
  if (name === 'cover') {
    state.round = 3; state.tide = 1; state.score = 340;
    place(byCls('captain'), 3, 5); place(byCls('harpooner'), 3, 6);
    place(byCls('tidecaller'), 2, 4); place(byCls('cannoneer'), 2, 7);
    place(byCls('surveyor'), 5, 6);
    place(foes[0], 8, 3, 15); place(foes[1], 8, 6, 22);
    place(foes[2], 10, 2, 18); place(foes[3], 9, 5, 12);
    place(foes[4], 7, 4, 14);
    foes[0].markedRounds = 2;
    byCls('captain').buffRounds = 2; byCls('harpooner').buffRounds = 2;
    setActiveForShot(byCls('captain'));
    state.hoverPath = pathTo(state.reachable, 6, 5);
    state.cursor = { x: 6, y: 5 };
    banner('Round 3 — Mid tide', '▲ Next round: HIGH TIDE floods the shallows!');
    fx.log('Pell marks the Ink Cutlass: +15% to be hit, -2 DEF.');
    fx.log('Mara Vane rallies 3 allies: +2 ATK for 2 rounds!');
  } else if (name === 'forecast') {
    state.round = 2; state.tide = 1; state.score = 120;
    place(byCls('captain'), 4, 5); place(byCls('harpooner'), 6, 4);
    place(byCls('tidecaller'), 3, 4); place(byCls('cannoneer'), 2, 6);
    place(byCls('surveyor'), 5, 7);
    place(foes[0], 8, 4, 16); place(foes[1], 9, 6, 22);
    place(foes[2], 9, 3, 18); place(foes[3], 10, 5, 18);
    place(foes[4], 7, 6, 14);
    foes[0].markedRounds = 2;
    setActiveForShot(byCls('harpooner'));
    state.targeting = 'ability';
    state.targetTiles = rangeTiles(state, state.active, ABILITIES.haul.range);
    state.cursor = { x: 8, y: 4 };
    showForecast(state.active, foes[0], 'haul');
    renderUnitCard(foes[0]);
  } else if (name === 'tide') {
    state.round = 4; state.tide = 2; state.score = 780;
    place(byCls('captain'), 4, 6); place(byCls('harpooner'), 5, 7);
    place(byCls('tidecaller'), 5, 4); place(byCls('cannoneer'), 3, 7);
    place(byCls('surveyor'), 6, 6);
    const brute = byCls('brute', 'enemy');
    place(brute, 7, 4, 26);
    const rest = foes.filter((f) => f !== brute);
    place(rest[0], 8, 2, 13); place(rest[1], 9, 6, 22);
    place(rest[2], 10, 3, 9); place(rest[3], 8, 7, 18);
    place(rest[4], 6, 3, 14);
    brute.markedRounds = 1;
    setActiveForShot(byCls('tidecaller'));
    state.targeting = 'ability';
    state.targetTiles = rangeTiles(state, state.active, ABILITIES.surge.range);
    state.cursor = { x: 7, y: 4 };
    showForecast(state.active, brute, 'surge');
    banner('Round 4 — HIGH TIDE', 'Shallows are flooded! Surge the Brute into the sea!');
    fx.log('🌊 High tide floods the shallows. The Reef Brute stands at the water\'s edge…');
  } else if (name === 'finale') {
    state.round = 5; state.tide = 1; state.score = 1640;
    place(byCls('captain'), 6, 5); place(byCls('harpooner'), 5, 6);
    place(byCls('tidecaller'), 4, 4); place(byCls('cannoneer'), 5, 4);
    place(byCls('surveyor'), 7, 7);
    const admiral = byCls('admiral', 'enemy');
    place(admiral, 9, 3, 24);
    const rest = foes.filter((f) => f !== admiral);
    place(rest[0], 8, 4, 19); place(rest[1], 8, 2, 8);
    place(rest[2], 9, 6, 22); place(rest[3], 10, 4, 18);
    place(rest[4], 7, 5, 14);
    admiral.markedRounds = 2;
    byCls('captain').buffRounds = 2; byCls('cannoneer').buffRounds = 2;
    setActiveForShot(byCls('cannoneer'));
    state.targeting = 'ability';
    state.targetTiles = rangeTiles(state, state.active, ABILITIES.mortar.range);
    state.cursor = { x: 9, y: 3 };
    showForecast(state.active, admiral, 'mortar');
    banner('Mission 3 — The Ink Admiral', 'Marked and rallied: mortar the Admiral\'s cluster!');
    fx.log('Pell marks the Ink Admiral. Bram\'s mortar is loaded…');
  }
  if (state.banner) state.banner.life = 99;
  state.queue = aliveUnits(state).sort((a, b) => b.speed - a.speed);
  state.queueDone = new Set(state.queue.slice(0, 2).map((u) => u.id).filter((id) => id !== state.active.id));
  renderSide(state.active);
  if (name === 'forecast') renderUnitCard(aliveUnits(state, 'enemy')[0]);
}
function setActiveForShot(unit) {
  state.active = unit;
  state.phase = 'player';
  state.moved = false;
  state.startPos = { x: unit.x, y: unit.y };
  state.reachable = reachableTiles(state, unit);
  state.cursor = { x: unit.x, y: unit.y };
}

// ---------- render loop ----------
let lastTime = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const unit of state.units) {
    if (!unit.animating) {
      unit.baseX += (unit.x * TILE - unit.baseX) * 0.22;
      unit.baseY += (unit.y * TILE - unit.baseY) * 0.22;
    }
    unit.lungeX *= 0.82;
    unit.lungeY *= 0.82;
    unit.px = unit.baseX + unit.lungeX;
    unit.py = unit.baseY + unit.lungeY;
  }
  for (const f of state.floaters) { f.y -= 34 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.banner) state.banner.life -= dt;
  drawBoard(ctx, state, SHOT ? 1200 : now);
  requestAnimationFrame(tick);
}

// ---------- boot ----------
const startIdx = SHOT === 'tide' ? 1 : SHOT === 'finale' ? 2 : 0;
startMission(startIdx);
if (SHOT) stageShot(SHOT);
if (AUTOPLAY) $('btn-demo').textContent = '⏸ Stop demo';
canvas.focus();
requestAnimationFrame(tick);
