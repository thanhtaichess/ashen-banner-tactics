// Enemy AI (and the simulator's player bot): score every reachable tile
// against every ready ability and target, then take the best plan. It uses
// cover and high ground, focuses wounded heroes, heals, sets overwatch and
// avoids ending in cinder flows or in front of the whole enemy line.
import { CLASSES, basicAbility } from './classes.js';
import { terrainAt, coverOf, manhattan } from './terrain.js';
import { livingUnits, foesOf, alliesOf, logLine } from './state.js';
import { reachableTiles, pathTo, canTargetFrom } from './pathfinding.js';
import { forecastAttack, applyAbility, moveUnitAlongPath, abilityReady, aoeTargets, startPhase } from './combat.js';
import { nextRandom } from './rng.js';

function positionScore(state, unit, x, y) {
  const terr = terrainAt(state.map, x, y);
  let score = coverOf(state.map, x, y) * 0.07 + terr.elev * 1.6;
  if (terr.shrine && unit.hp < unit.maxHp) score += 2.2;
  if (terr.hazard) score -= 7;
  let nearest = 99;
  for (const foe of foesOf(state, unit)) {
    const d = manhattan(x, y, foe.x, foe.y);
    nearest = Math.min(nearest, d);
    const basic = basicAbility(foe.cls);
    if (d <= CLASSES[foe.cls].move + basic.range[1]) score -= basic.power * 0.10; // exposure
    if (foe.overwatch && d <= basic.range[1]) score -= 2.5;
  }
  score -= nearest * (0.55 + Math.min(1.5, state.round * 0.07)); // pressure grows: no camping forever
  return score;
}
function attackValue(state, unit, ability, target, fromX, fromY) {
  const fc = forecastAttack(state, unit, ability, target, fromX, fromY);
  const expected = (fc.hit / 100) * Math.min(fc.dmg, target.hp);
  let value = expected + (fc.dmg >= target.hp ? 9 * (fc.hit / 100) : 0);
  value += (1 - target.hp / target.maxHp) * 3; // focus the wounded
  if (target.cls === 'medic' || target.cls === 'mage' || target.cls === 'acolyte') value += 1.6;
  if (CLASSES[target.cls].boss) value += 1.2;
  if (ability.stun) value += (ability.stun / 100) * 4 * (fc.hit / 100);
  if (ability.poison) value += 2.4 * (fc.hit / 100);
  if (ability.push) value += 1.2;
  if (fc.counter) value -= (fc.counter.hit / 100) * fc.counter.dmg * 0.75;
  return value;
}
export function planUnitAction(state, unit, noise = 0) {
  const reachable = unit.moved
    ? new Map([[unit.x + ',' + unit.y, { x: unit.x, y: unit.y, cost: 0, prev: null }]])
    : reachableTiles(state, unit);
  const foes = foesOf(state, unit);
  const allies = alliesOf(state, unit);
  let best = null;
  const consider = (plan) => {
    plan.score += noise ? nextRandom(state) * noise : 0;
    if (!best || plan.score > best.score) best = plan;
  };
  for (const dest of reachable.values()) {
    const base = positionScore(state, unit, dest.x, dest.y) - dest.cost * 0.04;
    for (const ability of CLASSES[unit.cls].abilities) {
      if (!abilityReady(unit, ability) || ability.kind === 'dash') continue;
      if (ability.kind === 'attack') {
        for (const foe of foes) {
          if (!canTargetFrom(state, unit, ability, foe.x, foe.y, dest.x, dest.y)) continue;
          consider({ dest, ability, target: { unit: foe }, score: base + attackValue(state, unit, ability, foe, dest.x, dest.y) });
        }
      } else if (ability.kind === 'aoe' && ability.target === 'tile') {
        const tiles = new Set();
        for (const foe of foes) {
          tiles.add(foe.x + ',' + foe.y);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tiles.add((foe.x + dx) + ',' + (foe.y + dy));
        }
        for (const key of tiles) {
          const [tx, ty] = key.split(',').map(Number);
          if (!canTargetFrom(state, unit, ability, tx, ty, dest.x, dest.y)) continue;
          let value = 0, hits = 0;
          for (const victim of aoeTargets(state, unit, ability, tx, ty)) {
            const v = attackValue(state, unit, ability, victim, dest.x, dest.y);
            value += victim.side === unit.side ? -v * 1.5 : v;
            if (victim.side !== unit.side) hits++;
          }
          if (hits) consider({ dest, ability, target: { x: tx, y: ty }, score: base + value - 0.5 });
        }
      } else if (ability.kind === 'aoe' && ability.target === 'self') {
        let value = 0, hits = 0;
        for (const victim of aoeTargets(state, unit, ability, dest.x, dest.y)) {
          if (victim.side === unit.side) continue;
          value += attackValue(state, unit, ability, victim, dest.x, dest.y); hits++;
        }
        if (hits) consider({ dest, ability, target: { x: dest.x, y: dest.y }, score: base + value });
      } else if (ability.kind === 'heal' || ability.kind === 'cleanse') {
        for (const ally of allies) {
          if (!canTargetFrom(state, unit, ability, ally.x, ally.y, dest.x, dest.y)) continue;
          const missing = ally.maxHp - ally.hp;
          let value = Math.min(ability.power, missing) * 0.95;
          if (ability.kind === 'cleanse' && (ally.poison > 0 || ally.stunned)) value += 5;
          if (missing > 3 || value > 5) consider({ dest, ability, target: { unit: ally }, score: base + value });
        }
      } else if (ability.kind === 'buff') {
        const near = foes.some((f) => manhattan(dest.x, dest.y, f.x, f.y) <= 6);
        if (!near) continue;
        if (ability.target === 'ally') {
          for (const ally of allies) {
            if (ally.id === unit.id) continue;
            if (!canTargetFrom(state, unit, ability, ally.x, ally.y, dest.x, dest.y)) continue;
            consider({ dest, ability, target: { unit: ally }, score: base + 4.5 });
          }
        } else {
          const affected = ability.aoe ? allies.filter((a) => manhattan(a.x, a.y, dest.x, dest.y) <= ability.aoe).length : 1;
          consider({ dest, ability, target: { unit }, score: base + 2.5 + affected * 1.8 });
        }
      } else if (ability.kind === 'stance') {
        const threat = foes.some((f) => manhattan(dest.x, dest.y, f.x, f.y) <= CLASSES[f.cls].move + 4);
        if (threat) consider({ dest, ability, target: { unit }, score: base + Math.max(0.5, (ability.stance === 'overwatch' ? 4.6 : 3.8) - state.round * 0.22) });
      }
    }
    // Plain advance / wait is always an option.
    consider({ dest, ability: null, target: null, score: base });
  }
  best.reachable = reachable;
  return best;
}
export function executePlan(state, unit, plan) {
  const events = [];
  if (!plan || unit.hp <= 0 || unit.acted) return events;
  if (plan.dest && (plan.dest.x !== unit.x || plan.dest.y !== unit.y)) {
    const path = pathTo(plan.reachable, plan.dest.x, plan.dest.y);
    if (path) events.push(...moveUnitAlongPath(state, unit, path));
  }
  if (unit.hp <= 0) { unit.acted = true; return events; }
  if (plan.ability) {
    const t = plan.target;
    const tx = t.unit ? t.unit.x : t.x, ty = t.unit ? t.unit.y : t.y;
    const stillValid = plan.ability.target === 'self' || (t.unit ? t.unit.hp > 0 && canTargetFrom(state, unit, plan.ability, tx, ty)
      : canTargetFrom(state, unit, plan.ability, tx, ty));
    if (stillValid) events.push(...applyAbility(state, unit, plan.ability, t));
    else unit.acted = true;
  } else unit.acted = true;
  return events;
}
export function telegraphIntents(state) {
  // What each foe plans to do next, shown as a marker + dashed line so the
  // player can break line of sight, take cover or kill the threat first.
  for (const foe of livingUnits(state, 'enemy')) {
    let bestTarget = null, bestValue = -1, bestAbility = null;
    for (const ability of CLASSES[foe.cls].abilities) {
      if (ability.kind !== 'attack' || !abilityReady(foe, ability)) continue;
      for (const hero of livingUnits(state, 'player')) {
        if (!canTargetFrom(state, foe, ability, hero.x, hero.y)) continue;
        const v = attackValue(state, foe, ability, hero, foe.x, foe.y);
        if (v > bestValue) { bestValue = v; bestTarget = hero; bestAbility = ability; }
      }
    }
    if (bestTarget) foe.intent = { targetId: bestTarget.id, ability: bestAbility.name, kind: 'attack' };
    else {
      const heroes = livingUnits(state, 'player');
      heroes.sort((a, b) => manhattan(foe.x, foe.y, a.x, a.y) - manhattan(foe.x, foe.y, b.x, b.y));
      foe.intent = heroes[0] ? { targetId: heroes[0].id, ability: 'Advance', kind: 'advance' } : null;
    }
  }
}
export function runPhaseInstant(state, side, noise = 0) {
  // Whole phase with no animation: the simulator's engine.
  const events = [...startPhase(state, side)];
  if (state.phase === 'won' || state.phase === 'lost') return events;
  for (const unit of livingUnits(state, side)) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    if (unit.hp <= 0 || unit.acted) continue;
    const plan = planUnitAction(state, unit, noise);
    events.push(...executePlan(state, unit, plan));
  }
  return events;
}
export function describeIntent(state, foe) {
  if (!foe.intent) return '';
  const target = state.units.find((u) => u.id === foe.intent.targetId);
  return foe.name + ': ' + foe.intent.ability + (target ? ' → ' + target.name : '');
}
export { logLine };
