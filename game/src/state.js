// Battle state creation and queries. No DOM here: the simulator imports this.
import { CLASSES, PARTY } from './classes.js';
import { MAPS } from './maps.js';
import { seedFromString } from './rng.js';

let nextId = 1;
export function makeUnit(cls, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side: c.side, name: c.name, x, y,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false, facing: c.side === 'player' ? 1 : -1,
    poison: 0, poisonTurns: 0, stunned: false, overwatch: false, guard: false,
    buffs: [], cds: {}, intent: null, enraged: false,
  };
}
export function createBattle(mapIdx, seedText) {
  nextId = 1;
  const map = MAPS[mapIdx];
  const units = [];
  PARTY.forEach((cls, i) => units.push(makeUnit(cls, map.party[i][0], map.party[i][1])));
  for (const [cls, x, y] of map.foes) units.push(makeUnit(cls, x, y));
  const state = {
    mapIdx, map, seed: String(seedText ?? '1'), rngState: seedFromString(seedText ?? '1') ^ (mapIdx * 2654435761),
    round: 1, phase: 'player', units, log: [], kills: 0, losses: 0, turnsTaken: 0,
  };
  logLine(state, map.name + ' — ' + map.objective);
  return state;
}
export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}
export function livingUnits(state, side) {
  return state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function unitById(state, id) { return state.units.find((u) => u.id === id) || null; }
export function foesOf(state, unit) { return livingUnits(state, unit.side === 'player' ? 'enemy' : 'player'); }
export function alliesOf(state, unit) { return livingUnits(state, unit.side); }
export function buffSum(unit, key) {
  return unit.buffs.reduce((sum, b) => sum + (b[key] || 0), 0);
}
export function effectiveDef(unit) {
  return Math.max(0, CLASSES[unit.cls].def + buffSum(unit, 'def') + (unit.guard ? 3 : 0));
}
export function effectiveEvade(unit) { return CLASSES[unit.cls].evade + buffSum(unit, 'evade'); }
export function effectiveAtkBonus(unit) {
  return buffSum(unit, 'atk') + (unit.enraged ? 3 : 0);
}
export function snapshotState(state) {
  return JSON.stringify({ units: state.units, rngState: state.rngState, round: state.round, log: state.log, kills: state.kills, losses: state.losses });
}
export function restoreSnapshot(state, snap) {
  const data = JSON.parse(snap);
  state.units = data.units; state.rngState = data.rngState; state.round = data.round;
  state.log = data.log; state.kills = data.kills; state.losses = data.losses; state.phase = 'player';
}
export function checkBattleEnd(state) {
  const players = livingUnits(state, 'player').length;
  const enemies = livingUnits(state, 'enemy');
  const boss = enemies.find((u) => CLASSES[u.cls].boss);
  if (players === 0) { state.phase = 'lost'; return 'lost'; }
  if (state.map.bossMap) {
    const bossAlive = state.units.some((u) => CLASSES[u.cls].boss && u.hp > 0);
    if (!bossAlive) { state.phase = 'won'; return 'won'; }
  } else if (enemies.length === 0) { state.phase = 'won'; return 'won'; }
  return null;
}
export function turnOrder(state) {
  // Initiative strip: fastest first, players before foes on ties.
  return livingUnits(state).slice().sort((a, b) =>
    CLASSES[b.cls].speed - CLASSES[a.cls].speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
}
