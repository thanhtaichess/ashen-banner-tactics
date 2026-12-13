// Ashen Banner Tactics — flow and orchestration. Rules live in combat.js
// and ai.js, drawing in render.js; this file wires input to rules and
// plays the animations the rules report back as events.
import { createBattle, livingUnits, unitAt, unitById, logLine, snapshotState, restoreSnapshot, checkBattleEnd } from './state.js';
import { CLASSES, abilityById, basicAbility } from './classes.js';
import { MAPS } from './maps.js';
import { reachableTiles, pathTo, attackRangeTiles, canTargetFrom } from './pathfinding.js';
import { forecastAttack, applyAbility, moveUnitAlongPath, startPhase, abilityReady, aoeTargets } from './combat.js';
import { planUnitAction, executePlan, telegraphIntents } from './ai.js';
import { loadProgress, markCleared, campaignSummary } from './campaign.js';
import { playSound, toggleMute, isMuted, unlockAudio } from './audio.js';
import { drawScene, tileCenter } from './render.js';
import { attachInput, tileAtPoint, cursorDeltaForKey } from './input.js';
import { setupShot } from './shots.js';
import { isPassable } from './terrain.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || String(Math.floor(Math.random() * 90000) + 10000);
let progress = loadProgress();
let screen = 'title';
let helpReturn = 'title';
let state = createBattle(0, seed);
let undoSnapshot = null;
let undoUnitId = null;

const ui = {
  buttons: [], hover: null, cursor: { x: 1, y: 4 }, selectedId: null,
  moveTiles: null, rangeTiles: null, targetTiles: null, pathPreview: null, aoePreview: null,
  pendingAbilityId: null, forecast: null, floaters: [], particles: [], projectiles: [],
  visualPos: new Map(), banner: null, message: null, busy: false, shake: 0, canUndo: false,
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function syncVisuals(snap = false) {
  for (const unit of state.units) {
    if (unit.hp <= 0) { if (snap) ui.visualPos.delete(unit.id); continue; }
    if (snap || !ui.visualPos.has(unit.id)) ui.visualPos.set(unit.id, { x: unit.x, y: unit.y });
  }
}
function showBanner(text, sub = '', ms = 1500) { ui.banner = { text, sub, until: performance.now() + ms }; }
function showMessage(text) { ui.message = { text, until: performance.now() + 2600 }; }
function announce(text) { if (statusEl) statusEl.textContent = text; }
function selectedUnit() { return unitById(state, ui.selectedId); }

function refreshOverlays() {
  ui.moveTiles = null; ui.rangeTiles = null; ui.targetTiles = null; ui.pathPreview = null; ui.aoePreview = null;
  const unit = selectedUnit();
  if (!unit || unit.hp <= 0 || screen !== 'battle' || state.phase !== 'player' || ui.busy) return;
  if (unit.side !== 'player' || unit.acted) return;
  if (!unit.moved) ui.moveTiles = reachableTiles(state, unit);
  const ability = ui.pendingAbilityId ? abilityById(unit.cls, ui.pendingAbilityId) : basicAbility(unit.cls);
  if (ability && (ability.kind === 'attack' || ability.kind === 'aoe' || ability.kind === 'dash')) {
    ui.rangeTiles = attackRangeTiles(state, unit, ability);
  }
  if (ui.pendingAbilityId && ability) {
    ui.targetTiles = validTargetTiles(unit, ability);
    if (ability.kind === 'aoe' && ui.forecast && ui.forecast.targetTile) {
      ui.aoePreview = { x: ui.forecast.targetTile.x, y: ui.forecast.targetTile.y, radius: ability.aoe || 0 };
    } else if (ability.kind === 'aoe' && ui.cursor && canTargetFrom(state, unit, ability, ui.cursor.x, ui.cursor.y)) {
      ui.aoePreview = { x: ui.cursor.x, y: ui.cursor.y, radius: ability.aoe || 0 };
    }
  }
  if (ui.moveTiles && ui.cursor && !ui.pendingAbilityId) {
    const path = pathTo(ui.moveTiles, ui.cursor.x, ui.cursor.y);
    if (path && path.length > 1) ui.pathPreview = path;
  }
}
function validTargetTiles(unit, ability) {
  const tiles = [];
  if (ability.target === 'enemy') {
    for (const foe of livingUnits(state, 'enemy')) {
      if (canTargetFrom(state, unit, ability, foe.x, foe.y)) tiles.push({ x: foe.x, y: foe.y });
    }
  } else if (ability.target === 'ally') {
    for (const ally of livingUnits(state, 'player')) {
      if (canTargetFrom(state, unit, ability, ally.x, ally.y)) tiles.push({ x: ally.x, y: ally.y });
    }
  } else if (ability.target === 'tile') {
    for (const tile of attackRangeTiles(state, unit, ability)) {
      if (ability.kind === 'dash' && (!isPassable(state.map, tile.x, tile.y) || unitAt(state, tile.x, tile.y))) continue;
      tiles.push(tile);
    }
  }
  return tiles;
}
function selectUnit(unit, silent = false) {
  ui.selectedId = unit ? unit.id : null;
  ui.pendingAbilityId = null; ui.forecast = null;
  if (unit) { ui.cursor = { x: unit.x, y: unit.y }; if (!silent) playSound('select'); }
  refreshOverlays();
}
function selectNextHero() {
  const heroes = livingUnits(state, 'player').filter((u) => !u.acted);
  if (heroes.length) selectUnit(heroes[0], true);
  else { refreshOverlays(); showMessage('All heroes have acted — press E to end the turn.'); }
}
function startBattle(mapIdx) {
  state = createBattle(mapIdx, seed);
  screen = 'battle';
  undoSnapshot = null; undoUnitId = null; ui.canUndo = false;
  ui.floaters = []; ui.particles = []; ui.projectiles = []; ui.busy = false;
  ui.visualPos.clear(); syncVisuals(true);
  telegraphIntents(state);
  selectUnit(livingUnits(state, 'player')[0], true);
  showBanner(state.map.name, state.map.objective, 2200);
  playSound('turn');
  announce(state.map.name + '. ' + state.map.objective);
}
function burst(x, y, color, count = 14, size = 3.4) {
  const c = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2, speed = 0.4 + Math.random() * 1.5;
    ui.particles.push({
      x: c.px, y: c.py - 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      size: size * (0.6 + Math.random() * 0.8), color, born: performance.now(), life: 620 + Math.random() * 380,
    });
  }
}
function addFloater(x, y, text, color, size = 21, sub = null, life = 1350) {
  const c = tileCenter(x, y);
  ui.floaters.push({ x: c.px, y: c.py - 34, text, color, size, sub, born: performance.now(), life });
}
async function animateEvents(events) {
  for (const event of events) {
    if (event.type === 'step') {
      ui.visualPos.set(event.unitId, { x: event.x, y: event.y });
      playSound('move');
      await sleep(105);
    } else if (event.type === 'strike' || event.type === 'overwatch') {
      const from = ui.visualPos.get(event.fromId);
      const to = tileCenter(event.x, event.y);
      if (from) {
        const fc = tileCenter(from.x, from.y);
        ui.projectiles.push({ x1: fc.px, y1: fc.py - 14, x2: to.px, y2: to.py - 14, color: '#ffcf6a', born: performance.now(), life: 230 });
      }
      await sleep(235);
    } else if (event.type === 'aoe') {
      burst(event.x, event.y, '#ffb060', 34, 4.6);
      burst(event.x, event.y, '#e05a4c', 22, 3.6);
      ui.shake = 9; playSound('aoe');
      addFloater(event.x, event.y, event.ability.toUpperCase(), '#ffb060', 20);
      await sleep(330);
    } else if (event.type === 'damage') {
      addFloater(event.x, event.y, event.text, '#ff8a76', 23);
      burst(event.x, event.y, '#e05a4c', 10, 3);
      ui.shake = Math.max(ui.shake, 4); playSound('hit');
      await sleep(190);
    } else if (event.type === 'miss') {
      addFloater(event.x, event.y, 'MISS', '#c8d2dc', 21, event.reason ? '— ' + event.reason : null, 1600);
      playSound('miss');
      await sleep(300);
    } else if (event.type === 'crit') {
      addFloater(event.x, event.y, 'CRIT!', '#ffcf6a', 25);
      playSound('crit');
    } else if (event.type === 'heal') {
      addFloater(event.x, event.y, event.text, '#5fc98a', 21);
      burst(event.x, event.y, '#5fc98a', 12, 3);
      playSound('heal');
      await sleep(220);
    } else if (event.type === 'death') {
      addFloater(event.x, event.y, 'FALLEN', '#ffffff', 20);
      burst(event.x, event.y, '#b8b0a0', 24, 3.8);
      playSound('death');
      await sleep(320);
      ui.visualPos.delete(event.unitId);
    } else if (event.type === 'buff' || event.type === 'poison' || event.type === 'stun' || event.type === 'push' || event.type === 'dash') {
      const colors = { buff: '#ffd0f0', poison: '#a8e05a', stun: '#ffcf6a', push: '#9fd8ff', dash: '#4cc3c9' };
      addFloater(event.x, event.y, event.text, colors[event.type], 17);
      if (event.type === 'buff') playSound('buff');
      if (event.type === 'dash') { ui.visualPos.set(event.unitId, { x: event.x, y: event.y }); burst(event.x, event.y, '#4cc3c9', 16, 3); }
      if (event.type === 'push') ui.visualPos.set(event.unitId, { x: event.x, y: event.y });
      await sleep(170);
    }
  }
  syncVisuals();
}
function finishIfEnded() {
  const end = checkBattleEnd(state);
  if (!end) return false;
  if (end === 'won') {
    progress = markCleared(progress, state.mapIdx);
    screen = 'victory'; playSound('victory');
    announce('Victory on ' + state.map.name);
  } else {
    screen = 'defeat'; playSound('defeat');
    announce('Defeat on ' + state.map.name);
  }
  ui.forecast = null; ui.pendingAbilityId = null;
  refreshOverlays();
  return true;
}
async function afterHeroAction() {
  undoSnapshot = null; ui.canUndo = false;
  if (finishIfEnded()) return;
  telegraphIntents(state);
  selectNextHero();
}
async function doMove(unit, tile) {
  const reachable = ui.moveTiles || reachableTiles(state, unit);
  const path = pathTo(reachable, tile.x, tile.y);
  if (!path || path.length < 2) return;
  undoSnapshot = snapshotState(state); undoUnitId = unit.id; ui.canUndo = true;
  ui.busy = true; ui.forecast = null; ui.pendingAbilityId = null; refreshOverlays();
  const events = moveUnitAlongPath(state, unit, path);
  logLine(state, unit.name + ' moves to ' + tile.x + ',' + tile.y + '.');
  await animateEvents(events);
  ui.busy = false;
  if (unit.hp <= 0) { undoSnapshot = null; ui.canUndo = false; if (!finishIfEnded()) selectNextHero(); return; }
  selectUnit(unit, true);
  announce(unit.name + ' moved. Choose an ability or click a foe.');
}
function buildForecast(unit, ability, target) {
  if (ability.kind === 'attack' && target.unit) {
    const fc = forecastAttack(state, unit, ability, target.unit);
    return {
      title: ability.name + ' → ' + target.unit.name + ' (' + target.unit.hp + ' HP)',
      fc, targetUnitId: target.unit.id, abilityId: ability.id, target,
    };
  }
  if (ability.kind === 'aoe') {
    const cx = ability.target === 'self' ? unit.x : target.x;
    const cy = ability.target === 'self' ? unit.y : target.y;
    const victims = aoeTargets(state, unit, ability, cx, cy);
    const lines = victims.length
      ? victims.map((v) => {
          const fc = forecastAttack(state, unit, ability, v);
          return (v.side === unit.side ? '⚠ ALLY ' : '') + v.name + ': ' + fc.hit + '% for ' + fc.dmgLo + '–' + fc.dmgHi + (fc.lethal ? ' (lethal?)' : '');
        })
      : ['Nobody is caught in the blast.'];
    return {
      title: ability.name + ' — ' + victims.filter((v) => v.side !== unit.side).length + ' foes caught',
      lines, abilityId: ability.id, target, targetTile: { x: cx, y: cy },
    };
  }
  const who = target.unit ? target.unit.name : 'the marked tile';
  const lines = ability.kind === 'heal' ? ['Restore up to ' + ability.power + ' HP to ' + who + '.']
    : ability.kind === 'cleanse' ? ['Cleanse poison/stun on ' + who + ', restore ' + ability.power + ' HP.']
    : ability.kind === 'dash' ? ['Slip to the marked tile, ignoring zone of control.']
    : [ability.desc];
  return { title: ability.name + ' → ' + who, lines, abilityId: ability.id, target, targetUnitId: target.unit?.id, targetTile: target.x !== undefined ? { x: target.x, y: target.y } : null };
}
function setForecast(unit, ability, target) {
  ui.pendingAbilityId = ability.id;
  ui.forecast = buildForecast(unit, ability, target);
  playSound('select');
  refreshOverlays();
}
async function confirmForecast() {
  const unit = selectedUnit();
  if (!unit || !ui.forecast || ui.busy) return;
  const ability = abilityById(unit.cls, ui.forecast.abilityId);
  const target = ui.forecast.target;
  ui.forecast = null; ui.pendingAbilityId = null; ui.busy = true; refreshOverlays();
  const events = applyAbility(state, unit, ability, target);
  await animateEvents(events);
  ui.busy = false;
  await afterHeroAction();
}
function chooseAbility(abilityId) {
  const unit = selectedUnit();
  if (!unit || unit.side !== 'player' || unit.acted || ui.busy || state.phase !== 'player') return;
  const ability = abilityById(unit.cls, abilityId);
  if (!ability || !abilityReady(unit, ability)) { playSound('error'); showMessage(ability.name + ' is on cooldown.'); return; }
  if (ability.kind === 'stance' || (ability.kind === 'buff' && ability.target === 'self')) {
    setForecast(unit, ability, { unit });
    return;
  }
  const targets = validTargetTiles(unit, ability);
  if (!targets.length) {
    playSound('error');
    showMessage(ability.name + ': no valid target in range — move first, or pick another ability.');
    return;
  }
  ui.pendingAbilityId = ability.id; ui.forecast = null;
  playSound('select');
  showMessage(ability.name + ': click a highlighted target.');
  refreshOverlays();
}
function cancelPending() {
  if (ui.forecast || ui.pendingAbilityId) {
    ui.forecast = null; ui.pendingAbilityId = null;
    refreshOverlays();
    return true;
  }
  return false;
}
async function endTurn() {
  if (ui.busy || state.phase !== 'player' || screen !== 'battle') return;
  cancelPending();
  undoSnapshot = null; ui.canUndo = false;
  ui.busy = true; state.phase = 'enemy'; state.turnsTaken++;
  showBanner('ENEMY TURN', 'Watch the red ! intents resolve.', 1100);
  playSound('turn');
  refreshOverlays();
  await sleep(650);
  await animateEvents(startPhase(state, 'enemy'));
  if (finishIfEnded()) { ui.busy = false; return; }
  for (const foe of livingUnits(state, 'enemy')) {
    if (state.phase === 'won' || state.phase === 'lost') break;
    if (foe.hp <= 0 || foe.acted) continue;
    ui.selectedId = foe.id; ui.cursor = { x: foe.x, y: foe.y };
    const plan = planUnitAction(state, foe, 1.5);
    const events = executePlan(state, foe, plan);
    await animateEvents(events);
    if (finishIfEnded()) { ui.busy = false; return; }
    await sleep(160);
  }
  state.round++;
  state.phase = 'player';
  await animateEvents(startPhase(state, 'player'));
  ui.busy = false;
  if (finishIfEnded()) return;
  telegraphIntents(state);
  showBanner('YOUR TURN', 'Round ' + state.round + (state.round > 18 ? ' — ashfall burns everyone!' : ''), 1300);
  playSound('turn');
  selectNextHero();
  announce('Your turn, round ' + state.round);
}
function doUndo() {
  if (!undoSnapshot || ui.busy) return;
  restoreSnapshot(state, undoSnapshot);
  undoSnapshot = null; ui.canUndo = false;
  ui.visualPos.clear(); syncVisuals(true);
  telegraphIntents(state);
  const unit = unitById(state, undoUnitId);
  if (unit) selectUnit(unit, true);
  showMessage('Move undone.');
  playSound('select');
}
function doWait() {
  const unit = selectedUnit();
  if (!unit || unit.side !== 'player' || unit.acted || ui.busy) return;
  unit.acted = true;
  logLine(state, unit.name + ' waits.');
  undoSnapshot = null; ui.canUndo = false;
  selectNextHero();
}
function clickTile(tile) {
  if (screen !== 'battle' || ui.busy || state.phase !== 'player') return;
  ui.cursor = { ...tile };
  const clicked = unitAt(state, tile.x, tile.y);
  const unit = selectedUnit();
  if (ui.forecast) {
    const f = ui.forecast;
    const sameTarget = (f.targetUnitId && clicked && clicked.id === f.targetUnitId)
      || (f.targetTile && f.targetTile.x === tile.x && f.targetTile.y === tile.y);
    if (sameTarget) { confirmForecast(); return; }
    cancelPending();
  }
  if (ui.pendingAbilityId && unit && unit.side === 'player' && !unit.acted) {
    const ability = abilityById(unit.cls, ui.pendingAbilityId);
    if (clicked && clicked.id === unit.id) { cancelPending(); return; }
    if (ability.target === 'enemy' && clicked && clicked.side === 'enemy' && canTargetFrom(state, unit, ability, tile.x, tile.y)) {
      setForecast(unit, ability, { unit: clicked }); return;
    }
    if (ability.target === 'ally' && clicked && clicked.side === 'player' && canTargetFrom(state, unit, ability, tile.x, tile.y)) {
      setForecast(unit, ability, { unit: clicked }); return;
    }
    if (ability.target === 'tile' && canTargetFrom(state, unit, ability, tile.x, tile.y)) {
      if (ability.kind === 'dash' && (!isPassable(state.map, tile.x, tile.y) || clicked)) {
        playSound('error'); showMessage('Shadowstep needs an empty, passable tile.'); return;
      }
      setForecast(unit, ability, { x: tile.x, y: tile.y }); return;
    }
    playSound('error');
    showMessage(ability.name + ': that is not a valid target (range ' + ability.range[0] + '–' + ability.range[1] + ').');
    refreshOverlays();
    return;
  }
  if (clicked && clicked.side === 'player') { selectUnit(clicked); return; }
  if (clicked && clicked.side === 'enemy' && unit && unit.side === 'player' && !unit.acted) {
    const basic = basicAbility(unit.cls);
    if (canTargetFrom(state, unit, basic, tile.x, tile.y)) { setForecast(unit, basic, { unit: clicked }); return; }
    selectUnit(clicked);
    showMessage(clicked.name + ' is out of ' + basic.name + ' range — move closer or use a longer ability.');
    return;
  }
  if (unit && unit.side === 'player' && !unit.acted && !unit.moved && ui.moveTiles && ui.moveTiles.has(tile.x + ',' + tile.y) && !clicked) {
    doMove(unit, tile);
    return;
  }
  refreshOverlays();
}
function handleAction(action, data) {
  unlockAudio();
  if (action === 'startMap') startBattle(data);
  else if (action === 'help') { helpReturn = screen; screen = 'help'; }
  else if (action === 'closeHelp') screen = helpReturn === 'help' ? 'title' : helpReturn;
  else if (action === 'mute') { toggleMute(); showMessage(isMuted() ? 'Sound off.' : 'Sound on.'); }
  else if (action === 'ability') chooseAbility(data);
  else if (action === 'confirm') confirmForecast();
  else if (action === 'cancel') cancelPending();
  else if (action === 'undo') doUndo();
  else if (action === 'wait') doWait();
  else if (action === 'endTurn') endTurn();
  else if (action === 'nextMap') startBattle(Math.min(MAPS.length - 1, state.mapIdx + 1));
  else if (action === 'replay') startBattle(state.mapIdx);
  else if (action === 'title') { screen = 'title'; state = createBattle(0, seed); syncVisuals(true); }
}
function onClick(point) {
  unlockAudio();
  const button = [...ui.buttons].reverse().find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  if (button) { handleAction(button.action, button.data); return; }
  const tile = tileAtPoint(point);
  if (tile) clickTile(tile);
}
function onKey(key) {
  unlockAudio();
  if (key === 'm' || key === 'M') { handleAction('mute'); return; }
  if (screen === 'help') {
    if (key === 'Escape' || key === 'h' || key === 'H' || key === 'Enter') handleAction('closeHelp');
    return;
  }
  if (key === 'h' || key === 'H') { handleAction('help'); return; }
  if (screen === 'title') {
    if (key === 'Enter' || key === ' ') {
      const next = MAPS.findIndex((_, i) => !progress.cleared.includes(i) && i + 1 <= progress.unlocked);
      startBattle(next === -1 ? 0 : next);
    }
    return;
  }
  if (screen === 'victory' || screen === 'defeat') {
    if (key === 'Enter' || key === ' ') handleAction(screen === 'victory' && state.mapIdx < MAPS.length - 1 ? 'nextMap' : 'replay');
    if (key === 'Escape') handleAction('title');
    return;
  }
  if (screen !== 'battle' || ui.busy) return;
  const delta = cursorDeltaForKey(key);
  if (delta) {
    ui.cursor = {
      x: Math.max(0, Math.min(state.map.w - 1, ui.cursor.x + delta.dx)),
      y: Math.max(0, Math.min(state.map.h - 1, ui.cursor.y + delta.dy)),
    };
    refreshOverlays();
    return;
  }
  if (key === 'Tab') {
    const heroes = livingUnits(state, 'player').filter((u) => !u.acted);
    if (heroes.length) {
      const idx = heroes.findIndex((u) => u.id === ui.selectedId);
      selectUnit(heroes[(idx + 1) % heroes.length]);
    }
  } else if (key === 'Enter' || key === ' ') {
    if (ui.forecast) confirmForecast();
    else clickTile({ ...ui.cursor });
  } else if (key === 'Escape') {
    if (!cancelPending()) selectNextHero();
  } else if (key >= '1' && key <= '4') {
    const unit = selectedUnit();
    if (unit && unit.side === 'player') {
      const ability = CLASSES[unit.cls].abilities[Number(key) - 1];
      if (ability) chooseAbility(ability.id);
    }
  } else if (key === 'e' || key === 'E') endTurn();
  else if (key === 'u' || key === 'U') doUndo();
}
// ---------- boot ----------
const shotName = params.get('shot');
if (shotName) {
  const shot = setupShot(shotName, seed);
  state = shot.state;
  screen = shot.screen || 'battle';
  if (screen === 'victory') progress = { unlocked: MAPS.length, cleared: [0, 1, 2, 3] };
  ui.visualPos.clear(); syncVisuals(true);
  if (shot.selectedId) selectUnit(unitById(state, shot.selectedId), true);
  if (shot.abilityId && shot.selectedId) {
    const unit = unitById(state, shot.selectedId);
    const ability = abilityById(unit.cls, shot.abilityId);
    if (shot.targetUnitId) setForecast(unit, ability, { unit: unitById(state, shot.targetUnitId) });
    else if (shot.targetTile) setForecast(unit, ability, { x: shot.targetTile.x, y: shot.targetTile.y });
  }
} else if (params.get('map')) {
  startBattle(Math.max(0, Math.min(MAPS.length - 1, Number(params.get('map')) || 0)));
} else {
  syncVisuals(true);
}
attachInput(canvas, {
  onClick,
  onHover: (point) => {
    ui.hover = point;
    const tile = tileAtPoint(point);
    if (tile && screen === 'battle' && !ui.busy && (tile.x !== ui.cursor.x || tile.y !== ui.cursor.y)) {
      ui.cursor = tile;
      refreshOverlays();
    }
  },
  onKey,
});
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  // Ease unit sprites toward their logical tiles (movement animation).
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const visual = ui.visualPos.get(unit.id);
    if (!visual) { ui.visualPos.set(unit.id, { x: unit.x, y: unit.y }); continue; }
    const speed = dt / 95;
    visual.x += Math.max(-speed, Math.min(speed, unit.x - visual.x));
    visual.y += Math.max(-speed, Math.min(speed, unit.y - visual.y));
  }
  ui.floaters = ui.floaters.filter((f) => now - f.born < f.life);
  ui.particles = ui.particles.filter((p) => now - p.born < p.life);
  ui.projectiles = ui.projectiles.filter((p) => now - p.born < p.life);
  ui.shake *= 0.86;
  drawScene(ctx, {
    screen, state, ui, progress, seed: state.seed, muted: isMuted(), now,
    progressText: campaignSummary(progress),
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.focus();
// Exposed for automated smoke tests; not used by the game itself.
window.__game = {
  get state() { return state; },
  get screen() { return screen; },
  get ui() { return ui; },
  startBattle, clickTile, chooseAbility, confirmForecast, endTurn, selectUnit,
};
