// Movement and sight: Dijkstra over terrain costs, zone of control that
// stops a unit that steps next to a foe, and wall-blocked line of sight.
import { CLASSES } from './classes.js';
import { terrainAt, isPassable, tileKey, inBounds, manhattan } from './terrain.js';
import { unitAt } from './state.js';

export function inZoneOfControl(state, unit, x, y) {
  return state.units.some((u) => u.hp > 0 && u.side !== unit.side && manhattan(u.x, u.y, x, y) === 1);
}
export function reachableTiles(state, unit) {
  const map = state.map;
  const budget = CLASSES[unit.cls].move;
  const best = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const curNode = best.get(tileKey(cur.x, cur.y));
    if (!curNode || cur.cost > curNode.cost) continue;
    // Zone of control: stepping beside a foe ends the move there.
    const isStart = cur.x === unit.x && cur.y === unit.y;
    if (!isStart && inZoneOfControl(state, unit, cur.x, cur.y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(map, nx, ny) || !isPassable(map, nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block, allies let you pass
      const cost = cur.cost + terrainAt(map, nx, ny).cost;
      if (cost > budget) continue;
      const key = tileKey(nx, ny);
      if (!best.has(key) || cost < best.get(key).cost) {
        best.set(key, { x: nx, y: ny, cost, prev: tileKey(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end on an occupied tile (except staying put).
  for (const [key, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(key);
  }
  return best;
}
export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(tileKey(x, y));
  if (!node) return null;
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? reachable.get(node.prev) : null;
  }
  return path;
}
export function hasLineOfSight(map, ax, ay, bx, by) {
  // Bresenham walk; basalt walls between the two tiles block the shot.
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    if (!(x === ax && y === ay) && terrainAt(map, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return true;
}
export function attackRangeTiles(state, unit, ability, fromX = unit.x, fromY = unit.y) {
  // Tiles the ability could target from a position, for the range overlay.
  const tiles = [];
  const hillBonus = terrainAt(state.map, fromX, fromY).elev > 0 && ability.range[1] >= 3 ? 1 : 0;
  for (let y = 0; y < state.map.h; y++) for (let x = 0; x < state.map.w; x++) {
    const d = manhattan(fromX, fromY, x, y);
    if (d < ability.range[0] || d > ability.range[1] + hillBonus) continue;
    if (d > 1 && !hasLineOfSight(state.map, fromX, fromY, x, y)) continue;
    tiles.push({ x, y });
  }
  return tiles;
}
export function canTargetFrom(state, unit, ability, tx, ty, fromX = unit.x, fromY = unit.y) {
  const d = manhattan(fromX, fromY, tx, ty);
  const hillBonus = terrainAt(state.map, fromX, fromY).elev > 0 && ability.range[1] >= 3 ? 1 : 0;
  if (d < ability.range[0] || d > ability.range[1] + hillBonus) return false;
  if (d > 1 && !hasLineOfSight(state.map, fromX, fromY, tx, ty)) return false;
  return true;
}
