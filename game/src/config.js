// config.js — Tidechart Tactics: classes, terrain, missions, tuning.
// The whole game is data-driven from here; rules.js/board.js read these tables.

export const GRID_W = 12;
export const GRID_H = 9;
export const TILE = 64;

// Tide schedule by round (index cycles): 0 low, 1 mid, 2 high, 1 mid, ...
export const TIDE_SCHEDULE = [0, 1, 2, 1];
export const TIDE_NAMES = ['Low tide — shallows walkable', 'Mid tide', 'HIGH TIDE — shallows flood!'];

// Terrain: moveCost (Infinity = impassable), def bonus, cover (hit% taken off),
// height (range/damage edge), floodable (shallows drown at high tide).
export const TERRAIN = {
  '.': { name: 'Grass',       cost: 1, def: 0, cover: 0,  height: 0 },
  's': { name: 'Sand',        cost: 1, def: 0, cover: 0,  height: 0 },
  'f': { name: 'Palm grove',  cost: 2, def: 1, cover: 15, height: 0 },
  'h': { name: 'Hill',        cost: 2, def: 1, cover: 0,  height: 1 },
  '~': { name: 'Shallows',    cost: 2, def: 0, cover: 0,  height: 0, floodable: true },
  'W': { name: 'Deep water',  cost: Infinity, def: 0, cover: 0, height: 0 },
  'r': { name: 'Reef rock',   cost: Infinity, def: 0, cover: 0, height: 0 },
  'p': { name: 'Pier planks', cost: 1, def: 0, cover: 0,  height: 0 },
  'c': { name: 'Chart table', cost: 1, def: 2, cover: 10, height: 0 },
};

// Unit classes. range is Manhattan [min, max]. ability ids are resolved in combat.js.
export const CLASSES = {
  captain:    { name: 'Captain',    hp: 32, move: 4, speed: 7, atk: 10, def: 3, range: [1, 1], hit: 90,
                ability: 'rally',  color: '#0e7c86', trim: '#ffd166', glyph: 'C',
                blurb: 'Cutlass. Rally: allies near her hit +2.' },
  harpooner:  { name: 'Harpooner',  hp: 26, move: 4, speed: 8, atk: 9,  def: 2, range: [2, 3], hit: 85,
                ability: 'haul',   color: '#1d6fb8', trim: '#caf0f8', glyph: 'H',
                blurb: 'Harpoon at range 2-3. Hook & Haul drags prey closer.' },
  tidecaller: { name: 'Tidecaller', hp: 24, move: 4, speed: 6, atk: 8,  def: 1, range: [1, 3], hit: 85,
                ability: 'surge',  color: '#5e60ce', trim: '#b8f1ff', glyph: 'T',
                blurb: 'Calls the sea. Surge shoves enemies into reef and flood.' },
  cannoneer:  { name: 'Cannoneer',  hp: 24, move: 3, speed: 5, atk: 11, def: 1, range: [3, 4], hit: 80,
                ability: 'mortar', color: '#b5651d', trim: '#ffe5b4', glyph: 'K',
                blurb: 'Deck cannon, range 3-4. Mortar splashes a cross.' },
  surveyor:   { name: 'Surveyor',   hp: 22, move: 6, speed: 9, atk: 7,  def: 1, range: [2, 3], hit: 90,
                ability: 'mark',   color: '#2a9d5c', trim: '#e9ffb4', glyph: 'S',
                blurb: 'Fast scout. Mark: target is easier to hit, softer.' },
  cutlass:    { name: 'Ink Cutlass', hp: 22, move: 4, speed: 7, atk: 8,  def: 2, range: [1, 1], hit: 85,
                ability: 'none',   color: '#8d2b3d', trim: '#f4a9b8', glyph: 'x',
                blurb: 'Corsair blade.' },
  musketeer:  { name: 'Musketeer',   hp: 18, move: 3, speed: 6, atk: 9,  def: 1, range: [2, 3], hit: 80,
                ability: 'none',   color: '#6d3b8a', trim: '#e0aaff', glyph: 'm',
                blurb: 'Corsair shot, range 2-3.' },
  brute:      { name: 'Reef Brute',  hp: 34, move: 3, speed: 4, atk: 11, def: 3, range: [1, 1], hit: 80,
                ability: 'slam',   color: '#5c4033', trim: '#ffb703', glyph: 'B',
                blurb: 'Huge. Slam shoves you back.' },
  powderimp:  { name: 'Powder Imp',  hp: 14, move: 5, speed: 9, atk: 7,  def: 0, range: [1, 1], hit: 85,
                ability: 'none',   color: '#c1121f', trim: '#ffd60a', glyph: '!',
                blurb: 'Explodes when killed — keep your distance!' },
  admiral:    { name: 'Ink Admiral', hp: 36, move: 4, speed: 8, atk: 11, def: 2, range: [1, 2], hit: 88,
                ability: 'rally',  color: '#212529', trim: '#e63946', glyph: 'A',
                blurb: 'Boss of the ink fleet. Rallies his corsairs.' },
};

export const ABILITIES = {
  rally:  { name: 'Rally',       cooldown: 3, target: 'self',  desc: 'Allies within 2 tiles gain +2 ATK for 2 rounds.' },
  haul:   { name: 'Hook & Haul', cooldown: 2, target: 'enemy', range: [2, 3], desc: '70% damage, then drag the target 1 tile toward you.' },
  surge:  { name: 'Surge',       cooldown: 2, target: 'enemy', range: [1, 3], desc: 'Shove the target 2 tiles away. Reef, rock and flood hurt.' },
  mortar: { name: 'Mortar',      cooldown: 3, target: 'enemy', range: [3, 4], desc: '80% damage to the target and enemies beside it. No counter.' },
  mark:   { name: 'Mark',        cooldown: 2, target: 'enemy', range: [1, 4], desc: 'Mark for 2 rounds: +15% to be hit, -2 DEF. Always lands.' },
  slam:   { name: 'Slam',        cooldown: 2, target: 'enemy', range: [1, 1], desc: 'Heavy blow that shoves the target 1 tile back.' },
  none:   { name: '—',           cooldown: 0, target: 'none',  desc: '' },
};

const CREW = [
  { cls: 'captain', name: 'Mara Vane' },
  { cls: 'harpooner', name: 'Joss' },
  { cls: 'tidecaller', name: 'Nixie' },
  { cls: 'cannoneer', name: 'Bram' },
  { cls: 'surveyor', name: 'Pell' },
];

export const MISSIONS = [
  {
    title: 'Mission 1 — The Drowned Chart',
    objective: 'Defeat the ink corsairs guarding the chart table. Watch the tide!',
    par: 6,
    map: [
      'WW~~..ff..rW',
      'W~..ss..h...',
      '~..s.cc..f.~',
      '..pp....ss..',
      '.f..~~rr..h.',
      '..s.~~..ff..',
      'h...pp...s.~',
      '..f...cc..~~',
      'W~~..h...~WW',
    ],
    crewAt: [[1, 7], [3, 8], [0, 6], [1, 5], [3, 7]],
    foes: [
      { cls: 'cutlass', name: 'Ink Cutlass', at: [9, 2] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [8, 5] },
      { cls: 'musketeer', name: 'Musketeer', at: [10, 1] },
      { cls: 'musketeer', name: 'Musketeer', at: [9, 6] },
      { cls: 'powderimp', name: 'Powder Imp', at: [7, 3] },
    ],
  },
  {
    title: 'Mission 2 — Reef of Bells',
    objective: 'Cross the reef causeway. The Brute holds the bell pier — shove him into the flood.',
    par: 9,
    map: [
      'WWr~~..ff.WW',
      'W..ss.h...~W',
      '~.f..cc..s.~',
      '..pp.rr.pp..',
      '.h.~~~~~~.f.',
      '..s.rr..rr..',
      'f...ppcc...h',
      '.~..ss..f.~.',
      'WW~~.h...~WW',
    ],
    crewAt: [[4, 8], [4, 7], [1, 6], [5, 7], [2, 6]],
    foes: [
      { cls: 'brute', name: 'Reef Brute', at: [7, 3] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [8, 2] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [9, 6] },
      { cls: 'musketeer', name: 'Musketeer', at: [10, 3] },
      { cls: 'musketeer', name: 'Musketeer', at: [8, 7] },
      { cls: 'powderimp', name: 'Powder Imp', at: [6, 6] },
    ],
  },
  {
    title: 'Mission 3 — The Ink Admiral',
    objective: 'Board the Admiral\'s chart-island and end the ink fleet. He rallies his crew — mark him first.',
    par: 8,
    map: [
      'WW~~.ffh.~WW',
      'W..s..cc..~W',
      '~.f...rr..f~',
      '..pp....pp..',
      '.h.~~cc~~.h.',
      '..s.~~~~..s.',
      'f...pp.pp..f',
      '.~..h..s..~.',
      'WW~~....~~WW',
    ],
    crewAt: [[2, 7], [4, 8], [0, 6], [1, 5], [5, 7]],
    foes: [
      { cls: 'admiral', name: 'Ink Admiral', at: [9, 2] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [8, 4] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [8, 2] },
      { cls: 'cutlass', name: 'Ink Cutlass', at: [9, 6] },
      { cls: 'musketeer', name: 'Musketeer', at: [10, 4] },
      { cls: 'powderimp', name: 'Powder Imp', at: [6, 5] },
    ],
  },
];

export function crewRoster() {
  return CREW.map((c) => ({ ...c }));
}

// Deterministic RNG so a mission plays the same for play-tests and screenshots.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
