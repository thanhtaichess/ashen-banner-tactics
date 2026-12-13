// Terrain rules: every tile type changes either movement, cover, elevation
// or line of sight, so the map itself is part of every plan.
export const TERRAIN = {
  '.': { name: 'Ashen plain', cost: 1, cover: 0, elev: 0 },
  'F': { name: 'Thornwood', cost: 2, cover: 25, elev: 0 },
  'H': { name: 'High ground', cost: 2, cover: 10, elev: 1 },
  'R': { name: 'Broken ruin', cost: 2, cover: 30, elev: 0 },
  '=': { name: 'Old bridge', cost: 1, cover: 0, elev: 0 },
  '*': { name: 'Ember shrine', cost: 1, cover: 10, elev: 0, shrine: true },
  'L': { name: 'Cinder flow', cost: 2, cover: 0, elev: 0, hazard: 4 },
  '~': { name: 'Black water', cost: 99, cover: 0, elev: 0, blocksMove: true },
  '#': { name: 'Basalt wall', cost: 99, cover: 0, elev: 0, blocksMove: true, blocksSight: true },
};
export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return TERRAIN['#'];
  return TERRAIN[map.rows[y][x]] || TERRAIN['.'];
}
export function terrainChar(map, x, y) { return map.rows[y]?.[x] ?? '#'; }
export function isPassable(map, x, y) { return !terrainAt(map, x, y).blocksMove; }
export function coverOf(map, x, y) { return terrainAt(map, x, y).cover; }
export function elevationOf(map, x, y) { return terrainAt(map, x, y).elev; }
export function manhattan(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
export function tileKey(x, y) { return x + ',' + y; }
export function inBounds(map, x, y) { return x >= 0 && y >= 0 && x < map.w && y < map.h; }
