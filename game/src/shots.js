// Screenshot states (?shot=cover|ability|boss|victory). Each one is a real
// battle produced by the game's own bot-vs-AI simulation, stopped at a
// readable moment: a hero selected, overlays up, a forecast on screen.
import { createBattle, livingUnits } from './state.js';
import { CLASSES } from './classes.js';
import { runPhaseInstant, telegraphIntents } from './ai.js';
import { forecastAttack, aoeTargets, startPhase } from './combat.js';
import { canTargetFrom } from './pathfinding.js';

function playRounds(state, rounds) {
  for (let i = 0; i < rounds; i++) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    state.phase = 'player';
    runPhaseInstant(state, 'player', 0);
    if (state.phase === 'won' || state.phase === 'lost') break;
    state.phase = 'enemy';
    runPhaseInstant(state, 'enemy', 1.5);
    state.round++;
  }
  if (state.phase !== 'won' && state.phase !== 'lost') {
    state.phase = 'player';
    startPhase(state, 'player');
    telegraphIntents(state);
  }
  return state;
}
function bestForecast(state, preferCls = null) {
  let best = null;
  for (const hero of livingUnits(state, 'player')) {
    if (hero.acted) continue;
    for (const ability of CLASSES[hero.cls].abilities) {
      if (ability.kind !== 'attack' || (hero.cds[ability.id] || 0) > 0) continue;
      for (const foe of livingUnits(state, 'enemy')) {
        if (!canTargetFrom(state, hero, ability, foe.x, foe.y)) continue;
        const fc = forecastAttack(state, hero, ability, foe);
        let score = fc.hit + fc.dmg * 4 + (CLASSES[foe.cls].boss ? 60 : 0) + (hero.cls === preferCls ? 25 : 0);
        if (!best || score > best.score) best = { hero, ability, foe, fc, score };
      }
    }
  }
  return best;
}
function shotCover(seed) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const state = playRounds(createBattle(0, seed + '-cover-' + attempt), 2);
    const pick = bestForecast(state, 'lancer');
    if (pick && livingUnits(state, 'enemy').length >= 4 && livingUnits(state, 'player').length >= 5) {
      return { state, selectedId: pick.hero.id, abilityId: pick.ability.id, targetUnitId: pick.foe.id };
    }
  }
  const state = playRounds(createBattle(0, seed), 2);
  const hero = livingUnits(state, 'player')[0];
  return { state, selectedId: hero.id };
}
function shotAbility(seed) {
  // Prefer a mage nova or archer volley catching 2+ foes; accept 1 foe
  // (the AoE preview + forecast lines still tell the story) after searching.
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const state = playRounds(createBattle(1, seed + '-ability-' + attempt), 1 + (attempt % 4));
    for (const [cls, abilityId] of [['mage', 'embernova'], ['archer', 'volley'], ['lancer', 'cindersweep']]) {
      const hero = livingUnits(state, 'player').find((u) => u.cls === cls && !u.acted);
      if (!hero) continue;
      const ability = CLASSES[cls].abilities.find((a) => a.id === abilityId);
      if ((hero.cds[ability.id] || 0) > 0) continue;
      let bestTile = null;
      for (let ty = 0; ty < state.map.h; ty++) for (let tx = 0; tx < state.map.w; tx++) {
        if (ability.target === 'self' && (tx !== hero.x || ty !== hero.y)) continue;
        if (ability.target === 'tile' && !canTargetFrom(state, hero, ability, tx, ty)) continue;
        const victims = aoeTargets(state, hero, ability, tx, ty);
        const foesHit = victims.filter((v) => v.side === 'enemy').length;
        const alliesHit = victims.filter((v) => v.side === 'player').length;
        const score = foesHit * 10 - alliesHit * 14 + (cls === 'mage' ? 3 : 0);
        if (foesHit >= 1 && (!bestTile || score > bestTile.score)) bestTile = { x: tx, y: ty, score, foesHit };
      }
      if (bestTile && bestTile.foesHit >= 2) {
        return { state, selectedId: hero.id, abilityId, targetTile: { x: bestTile.x, y: bestTile.y } };
      }
      if (bestTile && !fallback) {
        fallback = { state, selectedId: hero.id, abilityId, targetTile: { x: bestTile.x, y: bestTile.y } };
      }
    }
  }
  return fallback || shotCover(seed);
}
function shotBoss(seed) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const state = playRounds(createBattle(3, seed + '-boss-' + attempt), 3);
    const boss = livingUnits(state, 'enemy').find((u) => CLASSES[u.cls].boss);
    const pick = bestForecast(state);
    if (boss && pick && livingUnits(state, 'player').length >= 4) {
      return { state, selectedId: pick.hero.id, abilityId: pick.ability.id, targetUnitId: pick.foe.id };
    }
  }
  const state = playRounds(createBattle(3, seed), 2);
  const hero = livingUnits(state, 'player')[0];
  return { state, selectedId: hero.id };
}
function shotVictory(seed) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const state = createBattle(3, seed + '-victory-' + attempt);
    let guard = 0;
    while (state.phase !== 'won' && state.phase !== 'lost' && guard++ < 40) {
      state.phase = 'player';
      runPhaseInstant(state, 'player', 0);
      if (state.phase === 'won' || state.phase === 'lost') break;
      state.phase = 'enemy';
      runPhaseInstant(state, 'enemy', 1.5);
      state.round++;
    }
    if (state.phase === 'won') return { state, screen: 'victory' };
  }
  // Fallback: a won first map still shows the real victory screen.
  const state = createBattle(0, seed + '-victory-fallback');
  let guard = 0;
  while (state.phase !== 'won' && state.phase !== 'lost' && guard++ < 40) {
    state.phase = 'player'; runPhaseInstant(state, 'player', 0);
    if (state.phase === 'won' || state.phase === 'lost') break;
    state.phase = 'enemy'; runPhaseInstant(state, 'enemy', 1.5); state.round++;
  }
  return { state, screen: 'victory' };
}
export function setupShot(name, seed) {
  if (name === 'ability') return shotAbility(seed);
  if (name === 'boss') return shotBoss(seed);
  if (name === 'victory') return shotVictory(seed);
  return shotCover(seed);
}
