// Combat resolution and the damage forecast. The forecast is the contract:
// it shows hit chance, damage range, crit, cover/elevation/flank reasons and
// the counterattack, and applyAbility resolves exactly those numbers.
import { CLASSES, basicAbility } from './classes.js';
import { terrainAt, coverOf, elevationOf, manhattan, isPassable, inBounds } from './terrain.js';
import { unitAt, livingUnits, logLine, effectiveDef, effectiveEvade, effectiveAtkBonus, checkBattleEnd } from './state.js';
import { canTargetFrom } from './pathfinding.js';
import { rollPercent, randomInt } from './rng.js';

export function isFlanking(state, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  // An ally of the attacker stands on the opposite side of the target.
  const dx = Math.sign(fromX - target.x), dy = Math.sign(fromY - target.y);
  if (dx === 0 && dy === 0) return false;
  if (Math.abs(fromX - target.x) + Math.abs(fromY - target.y) > 1) {
    // Ranged flank: an ally adjacent to the target still pins it.
    return state.units.some((u) => u.hp > 0 && u.side === attacker.side && u.id !== attacker.id &&
      manhattan(u.x, u.y, target.x, target.y) === 1);
  }
  const ox = target.x - dx, oy = target.y - dy;
  const other = unitAt(state, ox, oy);
  return !!(other && other.side === attacker.side && other.id !== attacker.id);
}
export function forecastAttack(state, attacker, ability, target, fromX = attacker.x, fromY = attacker.y) {
  const reasons = [];
  let hit = ability.acc;
  const dist = manhattan(fromX, fromY, target.x, target.y);
  const ranged = dist > 1;
  const cover = ranged ? coverOf(state.map, target.x, target.y) : Math.floor(coverOf(state.map, target.x, target.y) / 2);
  if (cover > 0) { hit -= cover; reasons.push({ label: terrainAt(state.map, target.x, target.y).name + ' cover', delta: -cover }); }
  const elevDiff = elevationOf(state.map, fromX, fromY) - elevationOf(state.map, target.x, target.y);
  if (elevDiff > 0) { hit += 10; reasons.push({ label: 'High ground', delta: +10 }); }
  if (elevDiff < 0) { hit -= 10; reasons.push({ label: 'Target above you', delta: -10 }); }
  const evade = effectiveEvade(target);
  if (evade > 0) { hit -= evade; reasons.push({ label: 'Target evade', delta: -evade }); }
  if (ranged && dist > 3) { const fall = (dist - 3) * 5; hit -= fall; reasons.push({ label: 'Long range', delta: -fall }); }
  const flank = isFlanking(state, attacker, target, fromX, fromY);
  if (flank) { hit += 15; reasons.push({ label: attacker.cls === 'rogue' ? 'Backstab flank' : 'Flanking', delta: +15 }); }
  hit = Math.max(30, Math.min(98, hit));
  const defUsed = ability.pierce ? Math.floor(effectiveDef(target) / 2) : effectiveDef(target);
  let dmg = ability.power + effectiveAtkBonus(attacker) - defUsed;
  if (flank && attacker.cls === 'rogue') dmg += 4;
  else if (flank) dmg += 2;
  dmg = Math.max(1, dmg);
  let crit = ability.crit || 5;
  if (flank && attacker.cls === 'rogue') crit += 25;
  else if (flank) crit += 10;
  // Counterattack: a surviving target strikes back with its basic attack.
  let counter = null;
  const basic = basicAbility(target.cls);
  if (dmg < target.hp && canTargetFrom(state, target, basic, fromX, fromY, target.x, target.y)) {
    const back = forecastNoCounter(state, target, basic, attacker, target.x, target.y, fromX, fromY);
    counter = { hit: back.hit, dmg: Math.max(1, Math.floor(back.dmg / 2)), name: basic.name };
  }
  const missReason = reasons.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta)[0]?.label || 'a quick dodge';
  return { hit, dmgLo: Math.max(1, dmg - 1), dmgHi: dmg + 1, dmg, crit, flank, reasons, counter, missReason, lethal: dmg + 1 >= target.hp };
}
function forecastNoCounter(state, attacker, ability, target, fromX, fromY, tx, ty) {
  const ghost = { ...target, x: tx, y: ty };
  let hit = ability.acc;
  const dist = manhattan(fromX, fromY, tx, ty);
  if (dist > 1) hit -= coverOf(state.map, tx, ty);
  hit -= effectiveEvade(ghost);
  hit = Math.max(30, Math.min(98, hit));
  const dmg = Math.max(1, ability.power + effectiveAtkBonus(attacker) - effectiveDef(ghost));
  return { hit, dmg };
}
export function aoeTargets(state, caster, ability, tx, ty) {
  const radius = ability.aoe || 0;
  return livingUnits(state).filter((u) => {
    if (manhattan(u.x, u.y, tx, ty) > radius) return false;
    if (u.id === caster.id && ability.kind === 'aoe' && ability.target === 'tile') return false;
    if (ability.kind === 'buff') return u.side === caster.side;
    if (ability.friendlyFire) return true;
    return u.side !== caster.side;
  });
}
function hurtUnit(state, unit, amount, events, sourceName) {
  unit.hp -= amount;
  events.push({ type: 'damage', unitId: unit.id, x: unit.x, y: unit.y, amount, text: '-' + amount });
  if (unit.hp <= 0) {
    unit.hp = 0;
    if (unit.side === 'enemy') state.kills++; else state.losses++;
    events.push({ type: 'death', unitId: unit.id, x: unit.x, y: unit.y, text: 'FALLEN' });
    logLine(state, unit.name + ' falls' + (sourceName ? ' to ' + sourceName : '') + '.');
    if (CLASSES[unit.cls].boss) logLine(state, 'The Ashen Warlord is broken. The banner is yours!');
  } else if (CLASSES[unit.cls].boss && !unit.enraged && unit.hp <= unit.maxHp / 2) {
    unit.enraged = true;
    events.push({ type: 'buff', unitId: unit.id, x: unit.x, y: unit.y, text: 'ENRAGED!' });
    logLine(state, 'The Ashen Warlord enrages: +3 attack!');
  }
}
function pushUnit(state, attacker, target, tiles, events) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  const stepX = dx !== 0 ? dx : 0, stepY = dx !== 0 ? 0 : dy;
  for (let i = 0; i < tiles; i++) {
    const nx = target.x + stepX, ny = target.y + stepY;
    if (!inBounds(state.map, nx, ny) || !isPassable(state.map, nx, ny) || unitAt(state, nx, ny)) {
      events.push({ type: 'damage', unitId: target.id, x: target.x, y: target.y, amount: 3, text: 'SLAM -3' });
      logLine(state, target.name + ' slams into an obstacle (+3 damage).');
      hurtUnit(state, target, 3, events, 'the slam');
      return;
    }
    target.x = nx; target.y = ny;
    events.push({ type: 'push', unitId: target.id, x: nx, y: ny, text: 'PUSHED' });
    const terr = terrainAt(state.map, nx, ny);
    if (terr.hazard) {
      logLine(state, target.name + ' is shoved into the cinder flow!');
      hurtUnit(state, target, terr.hazard, events, 'the cinders');
      if (target.hp <= 0) return;
    }
  }
}
function strikeOne(state, attacker, ability, target, events, isCounter = false) {
  const fc = forecastAttack(state, attacker, ability, target);
  const roll = rollPercent(state);
  events.push({ type: 'strike', fromId: attacker.id, unitId: target.id, x: target.x, y: target.y, ability: ability.name });
  if (roll > fc.hit) {
    events.push({ type: 'miss', unitId: target.id, x: target.x, y: target.y, text: 'MISS', reason: fc.missReason });
    logLine(state, attacker.name + "'s " + ability.name + ' misses ' + target.name + ' (' + fc.hit + '% — ' + fc.missReason + ').');
    return false;
  }
  let dmg = Math.max(1, fc.dmg + randomInt(state, -1, 1));
  if (isCounter) dmg = Math.max(1, Math.floor(dmg / 2));
  const crit = rollPercent(state) <= fc.crit;
  if (crit) dmg = Math.round(dmg * 1.5);
  logLine(state, attacker.name + ' hits ' + target.name + ' with ' + ability.name + ' for ' + dmg + (crit ? ' (CRIT!)' : '') + (fc.flank ? ' [flank]' : '') + '.');
  if (crit) events.push({ type: 'crit', unitId: target.id, x: target.x, y: target.y, text: 'CRIT!' });
  hurtUnit(state, target, dmg, events, ability.name);
  if (target.hp > 0) {
    if (ability.poison) { target.poison = ability.poison; target.poisonTurns = 3; events.push({ type: 'poison', unitId: target.id, x: target.x, y: target.y, text: 'POISONED' }); }
    if (ability.stun && rollPercent(state) <= ability.stun) {
      target.stunned = true;
      events.push({ type: 'stun', unitId: target.id, x: target.x, y: target.y, text: 'STUNNED' });
      logLine(state, target.name + ' is stunned and will lose its next turn.');
    }
    if (ability.debuffAtk) target.buffs.push({ atk: -ability.debuffAtk, turns: 2, name: 'Withered' });
    if (ability.push) pushUnit(state, attacker, target, ability.push, events);
  }
  return true;
}
export function applyAbility(state, unit, ability, target) {
  // target: {unit} or {x, y}. Returns animation/log events.
  const events = [];
  unit.acted = true;
  if (ability.cd) unit.cds[ability.id] = ability.cd + 1;
  unit.facing = target.unit ? Math.sign(target.unit.x - unit.x) || unit.facing : Math.sign(target.x - unit.x) || unit.facing;
  if (ability.kind === 'stance') {
    if (ability.stance === 'overwatch') { unit.overwatch = true; logLine(state, unit.name + ' sets overwatch.'); }
    else { unit.guard = true; logLine(state, unit.name + ' guards (+3 DEF, strong counter).'); }
    events.push({ type: 'buff', unitId: unit.id, x: unit.x, y: unit.y, text: ability.name.toUpperCase() });
    return events;
  }
  if (ability.kind === 'dash') {
    unit.x = target.x; unit.y = target.y; unit.moved = true;
    events.push({ type: 'dash', unitId: unit.id, x: target.x, y: target.y, text: 'SHADOWSTEP' });
    logLine(state, unit.name + ' shadowsteps across the ash.');
    return events;
  }
  if (ability.kind === 'heal' || ability.kind === 'cleanse') {
    const ally = target.unit;
    if (ability.kind === 'cleanse') { ally.poison = 0; ally.poisonTurns = 0; ally.stunned = false; }
    const healed = Math.min(ability.power, ally.maxHp - ally.hp);
    ally.hp += healed;
    events.push({ type: 'heal', unitId: ally.id, x: ally.x, y: ally.y, amount: healed, text: '+' + healed });
    logLine(state, unit.name + ' uses ' + ability.name + ' on ' + ally.name + ' (+' + healed + ' HP).');
    return events;
  }
  if (ability.kind === 'buff') {
    const targets = ability.aoe ? aoeTargets(state, unit, ability, unit.x, unit.y) : [target.unit || unit];
    for (const ally of targets) {
      ally.buffs.push({ atk: ability.buffAtk || 0, def: ability.buffDef || 0, evade: ability.buffEvade || 0, turns: ability.buffTurns || 2, name: ability.name });
      if (ability.power) ally.hp = Math.min(ally.maxHp, ally.hp + ability.power);
      events.push({ type: 'buff', unitId: ally.id, x: ally.x, y: ally.y, text: ability.name.toUpperCase() });
    }
    logLine(state, unit.name + ' uses ' + ability.name + (targets.length > 1 ? ' on ' + targets.length + ' allies.' : ' on ' + targets[0].name + '.'));
    return events;
  }
  if (ability.kind === 'aoe') {
    const cx = ability.target === 'self' ? unit.x : target.x;
    const cy = ability.target === 'self' ? unit.y : target.y;
    events.push({ type: 'aoe', x: cx, y: cy, radius: ability.aoe || 0, ability: ability.name, fromId: unit.id });
    const victims = aoeTargets(state, unit, ability, cx, cy);
    logLine(state, unit.name + ' unleashes ' + ability.name + ' (' + victims.length + ' caught).');
    for (const victim of victims) if (victim.hp > 0) strikeOne(state, unit, ability, victim, events);
    checkBattleEnd(state);
    return events;
  }
  // Single-target attack, then a possible counter.
  const foe = target.unit;
  strikeOne(state, unit, ability, foe, events);
  if (foe.hp > 0 && unit.hp > 0) {
    const basic = basicAbility(foe.cls);
    if (canTargetFrom(state, foe, basic, unit.x, unit.y)) {
      logLine(state, foe.name + ' counters with ' + basic.name + '.');
      strikeOne(state, foe, basic, unit, events, true);
    }
  }
  checkBattleEnd(state);
  return events;
}
export function moveUnitAlongPath(state, unit, path) {
  // Walks the path tile by tile; overwatching foes fire as it crosses.
  const events = [];
  unit.moved = true;
  for (const step of path.slice(1)) {
    unit.facing = Math.sign(step.x - unit.x) || unit.facing;
    unit.x = step.x; unit.y = step.y;
    events.push({ type: 'step', unitId: unit.id, x: step.x, y: step.y });
    for (const watcher of livingUnits(state)) {
      if (watcher.side === unit.side || !watcher.overwatch || unit.hp <= 0) continue;
      const basic = basicAbility(watcher.cls);
      const reach = watcher.cls === 'lancer' ? { ...basic, range: [1, 2] } : basic;
      if (canTargetFrom(state, watcher, reach, unit.x, unit.y)) {
        watcher.overwatch = false;
        logLine(state, watcher.name + "'s overwatch fires on " + unit.name + '!');
        events.push({ type: 'overwatch', fromId: watcher.id, unitId: unit.id, x: unit.x, y: unit.y });
        strikeOne(state, watcher, reach, unit, events);
      }
    }
    if (unit.hp <= 0) break;
  }
  const terr = terrainAt(state.map, unit.x, unit.y);
  if (unit.hp > 0 && terr.hazard) {
    logLine(state, unit.name + ' ends in the cinder flow and burns.');
    hurtUnit(state, unit, terr.hazard, events, 'the cinders');
  }
  checkBattleEnd(state);
  return events;
}
export function startPhase(state, side) {
  // Poison ticks, shrines mend, stuns eat the turn, cooldowns and buffs age.
  const events = [];
  if (state.round > 18) {
    // Ashfall: the sky itself ends stalemates, harder every round.
    const ash = Math.min(8, state.round - 18);
    logLine(state, 'Ashfall burns everyone for ' + ash + '!');
    for (const unit of livingUnits(state, side)) hurtUnit(state, unit, ash, events, 'the ashfall');
    if (checkBattleEnd(state)) return events;
  }
  for (const unit of livingUnits(state, side)) {
    unit.moved = false; unit.acted = false; unit.overwatch = false; unit.guard = false;
    for (const id of Object.keys(unit.cds)) if (unit.cds[id] > 0) unit.cds[id]--;
    unit.buffs = unit.buffs.filter((b) => --b.turns > 0);
    if (unit.poisonTurns > 0 && unit.poison > 0) {
      unit.poisonTurns--;
      logLine(state, unit.name + ' suffers ' + unit.poison + ' poison damage.');
      hurtUnit(state, unit, unit.poison, events, 'poison');
      if (unit.poisonTurns === 0) unit.poison = 0;
    }
    if (unit.hp > 0 && terrainAt(state.map, unit.x, unit.y).shrine) {
      const healed = Math.min(4, unit.maxHp - unit.hp);
      if (healed > 0) {
        unit.hp += healed;
        events.push({ type: 'heal', unitId: unit.id, x: unit.x, y: unit.y, amount: healed, text: 'SHRINE +' + healed });
        logLine(state, 'The ember shrine mends ' + unit.name + ' (+' + healed + ').');
      }
    }
    if (unit.hp > 0 && unit.stunned) {
      unit.stunned = false; unit.moved = true; unit.acted = true;
      events.push({ type: 'stun', unitId: unit.id, x: unit.x, y: unit.y, text: 'STUNNED' });
      logLine(state, unit.name + ' is stunned and loses the turn.');
    }
  }
  checkBattleEnd(state);
  return events;
}
export function abilityReady(unit, ability) { return !(unit.cds[ability.id] > 0); }
