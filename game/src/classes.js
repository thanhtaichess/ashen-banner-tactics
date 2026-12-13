// The six banner-bearers and the ash-born they face. Every class has a
// distinct silhouette (drawn in render.js), a distinct job, and four
// abilities: a strike, a control tool, a combination piece and a stance.
// Ability kinds: attack, aoe (tile), heal, buff, cleanse, dash, stance.
function ab(id, name, icon, kind, range, extra = {}) {
  return { id, name, icon, kind, range, power: 0, acc: 90, cd: 0, target: 'enemy', desc: '', ...extra };
}
export const CLASSES = {
  vanguard: {
    name: 'Banner Vanguard', short: 'VG', side: 'player', hp: 36, move: 4, def: 3, evade: 0, speed: 5, color: '#e8b64c', dark: '#8a6420',
    role: 'Shield wall. Pushes foes into hazards.',
    abilities: [
      ab('oathblade', 'Oathblade', '⚔', 'attack', [1, 1], { power: 9, acc: 95, desc: 'Reliable melee strike.' }),
      ab('shieldslam', 'Shield Slam', '⛨', 'attack', [1, 1], { power: 5, acc: 90, push: 2, stun: 45, cd: 2, desc: 'Push 2 tiles, 45% stun. Walls and lava punish the pushed.' }),
      ab('bulwark', 'Bulwark', '✦', 'buff', [0, 0], { target: 'self', aoe: 1, buffDef: 3, buffTurns: 2, cd: 3, desc: 'Self and adjacent allies gain +3 DEF for 2 rounds.' }),
      ab('guard', 'Guard Stance', '⬢', 'stance', [0, 0], { target: 'self', stance: 'guard', desc: '+3 DEF and a stronger counter until next turn.' }),
    ],
  },
  lancer: {
    name: 'Ember Lancer', short: 'LN', side: 'player', hp: 30, move: 5, def: 2, evade: 5, speed: 7, color: '#e0643c', dark: '#8a3a20',
    role: 'Reach 2. Sweeps crowds, braces for charges.',
    abilities: [
      ab('emberlance', 'Ember Lance', '†', 'attack', [1, 2], { power: 8, acc: 92, desc: 'Reach 2: strike past the front line.' }),
      ab('piercingrush', 'Piercing Rush', '➤', 'attack', [1, 2], { power: 7, acc: 88, push: 1, cd: 2, desc: 'Drive the target back 1 tile.' }),
      ab('cindersweep', 'Cinder Sweep', '◎', 'aoe', [0, 0], { target: 'self', aoe: 1, power: 6, acc: 90, cd: 3, desc: 'Hit every foe around the lancer.' }),
      ab('brace', 'Brace', '⌖', 'stance', [0, 0], { target: 'self', stance: 'overwatch', desc: 'Overwatch reach 2: strike the first foe that moves in.' }),
    ],
  },
  archer: {
    name: 'Gale Archer', short: 'AR', side: 'player', hp: 24, move: 5, def: 1, evade: 10, speed: 8, color: '#5fc98a', dark: '#2c7a4c',
    role: 'Long bow. Hills extend range; volleys punish clusters.',
    abilities: [
      ab('longbow', 'Longbow', '➶', 'attack', [2, 4], { power: 8, acc: 92, desc: 'Range 2-4. Hills add range and accuracy.' }),
      ab('pinningshot', 'Pinning Shot', '⚓', 'attack', [2, 4], { power: 5, acc: 90, stun: 65, cd: 3, desc: '65% stun: the target loses its next turn.' }),
      ab('volley', 'Ember Volley', '☄', 'aoe', [2, 4], { target: 'tile', aoe: 1, power: 6, acc: 88, cd: 3, desc: 'Rain arrows on a tile and its neighbours. Foes only.' }),
      ab('overwatch', 'Overwatch', '◉', 'stance', [0, 0], { target: 'self', stance: 'overwatch', desc: 'Shoot the first foe that moves within range 4.' }),
    ],
  },
  mage: {
    name: 'Cinder Mage', short: 'MG', side: 'player', hp: 22, move: 4, def: 0, evade: 5, speed: 6, color: '#b07fe8', dark: '#6a3fa0',
    role: 'Area damage. Novas hurt friends too: aim well.',
    abilities: [
      ab('cinderbolt', 'Cinder Bolt', '✸', 'attack', [1, 3], { power: 10, acc: 90, desc: 'Heavy bolt, ignores half of DEF.', pierce: true }),
      ab('embernova', 'Ember Nova', '✺', 'aoe', [1, 3], { target: 'tile', aoe: 1, power: 8, acc: 88, cd: 2, friendlyFire: true, desc: 'Blast a tile and neighbours. Hurts allies too!' }),
      ab('ashenhex', 'Ashen Hex', '☠', 'attack', [1, 3], { power: 4, acc: 95, poison: 3, debuffAtk: 3, cd: 2, desc: 'Burns for 3 a round and weakens attacks.' }),
      ab('kindle', 'Kindle', '♨', 'buff', [0, 3], { target: 'ally', buffAtk: 3, buffTurns: 2, cd: 3, desc: 'An ally gains +3 attack for 2 rounds.' }),
    ],
  },
  medic: {
    name: 'Dawn Medic', short: 'MD', side: 'player', hp: 26, move: 5, def: 1, evade: 5, speed: 7, color: '#f2e3b3', dark: '#a08a4c',
    role: 'Heals, wards, cleanses poison and stun.',
    abilities: [
      ab('dawnmace', 'Dawn Mace', '✚', 'attack', [1, 1], { power: 7, acc: 92, desc: 'A mace, for when kindness runs out.' }),
      ab('mend', 'Mend', '♥', 'heal', [0, 3], { target: 'ally', power: 13, cd: 1, desc: 'Restore 13 HP to an ally.' }),
      ab('radiantward', 'Radiant Ward', '☀', 'buff', [0, 3], { target: 'ally', buffDef: 3, buffTurns: 2, power: 4, cd: 3, desc: '+3 DEF for 2 rounds and mend 4 HP.' }),
      ab('cleanse', 'Cleanse', '❋', 'cleanse', [0, 3], { target: 'ally', power: 6, cd: 2, desc: 'Remove poison and stun, restore 6 HP.' }),
    ],
  },
  rogue: {
    name: 'Shade Rogue', short: 'RG', side: 'player', hp: 25, move: 6, def: 1, evade: 18, speed: 9, color: '#4cc3c9', dark: '#256a70',
    role: 'Flanker. Opposite an ally = backstab.',
    abilities: [
      ab('twinfangs', 'Twin Fangs', '⚔', 'attack', [1, 1], { power: 8, acc: 95, crit: 20, desc: 'High crit. Backstabs crit far more.' }),
      ab('venomdart', 'Venom Dart', '☣', 'attack', [1, 3], { power: 4, acc: 95, poison: 3, cd: 2, desc: 'Poison: 3 damage at the start of each turn.' }),
      ab('shadowstep', 'Shadowstep', '➳', 'dash', [1, 3], { target: 'tile', cd: 3, desc: 'Slip to a tile within 3, ignoring zone of control.' }),
      ab('smokeveil', 'Smoke Veil', '≋', 'buff', [0, 0], { target: 'self', buffDef: 2, buffEvade: 25, buffTurns: 2, cd: 3, desc: '+2 DEF and +25 evade for 2 rounds.' }),
    ],
  },
  husk: {
    name: 'Cinder Husk', short: 'HK', side: 'enemy', hp: 22, move: 4, def: 1, evade: 0, speed: 4, color: '#9a8f85', dark: '#5c534b',
    role: 'Shambling ash brute.',
    abilities: [ab('rustclaw', 'Rust Claw', '⚔', 'attack', [1, 1], { power: 7, acc: 88 })],
  },
  skitter: {
    name: 'Thorn Skitter', short: 'SK', side: 'enemy', hp: 16, move: 6, def: 0, evade: 15, speed: 9, color: '#7fae4c', dark: '#47632a',
    role: 'Fast flanker with venom.',
    abilities: [
      ab('thornbite', 'Thorn Bite', '⚔', 'attack', [1, 1], { power: 6, acc: 92, poison: 2 }),
      ab('spit', 'Thorn Spit', '☣', 'attack', [1, 3], { power: 4, acc: 90, poison: 2, cd: 2 }),
    ],
  },
  gravearcher: {
    name: 'Grave Archer', short: 'GA', side: 'enemy', hp: 18, move: 4, def: 0, evade: 8, speed: 6, color: '#8f7fb8', dark: '#554a75',
    role: 'Keeps its distance and shoots from cover.',
    abilities: [
      ab('gravebow', 'Grave Bow', '➶', 'attack', [2, 4], { power: 7, acc: 90 }),
      ab('gravewatch', 'Gravewatch', '◉', 'stance', [0, 0], { target: 'self', stance: 'overwatch' }),
    ],
  },
  acolyte: {
    name: 'Hex Acolyte', short: 'HX', side: 'enemy', hp: 18, move: 4, def: 0, evade: 5, speed: 6, color: '#c94c7a', dark: '#7a2c4a',
    role: 'Hexes and blasts clustered heroes.',
    abilities: [
      ab('hexbolt', 'Hex Bolt', '✸', 'attack', [1, 3], { power: 8, acc: 90, pierce: true }),
      ab('hexnova', 'Hex Nova', '✺', 'aoe', [1, 3], { target: 'tile', aoe: 1, power: 6, acc: 86, cd: 3, friendlyFire: true }),
      ab('wither', 'Wither', '☠', 'attack', [1, 3], { power: 3, acc: 95, poison: 3, debuffAtk: 2, cd: 2 }),
    ],
  },
  revenant: {
    name: 'Iron Revenant', short: 'RV', side: 'enemy', hp: 34, move: 3, def: 4, evade: 0, speed: 3, color: '#7d8aa0', dark: '#46536a',
    role: 'Armoured wall that shoves heroes around.',
    abilities: [
      ab('ironslam', 'Iron Slam', '⛨', 'attack', [1, 1], { power: 9, acc: 88, push: 1 }),
      ab('ironstance', 'Iron Stance', '⬢', 'stance', [0, 0], { target: 'self', stance: 'guard' }),
    ],
  },
  spitter: {
    name: 'Spore Spitter', short: 'SP', side: 'enemy', hp: 20, move: 4, def: 1, evade: 5, speed: 5, color: '#a8b84c', dark: '#66702c',
    role: 'Lobs spore bursts that poison groups.',
    abilities: [
      ab('sporeburst', 'Spore Burst', '☄', 'aoe', [2, 4], { target: 'tile', aoe: 1, power: 5, acc: 88, poison: 2, cd: 2, friendlyFire: true }),
      ab('sporebite', 'Spore Bite', '⚔', 'attack', [1, 1], { power: 6, acc: 90, poison: 2 }),
    ],
  },
  warlord: {
    name: 'Ashen Warlord', short: 'WL', side: 'enemy', hp: 62, move: 4, def: 3, evade: 0, speed: 5, color: '#e03c3c', dark: '#7a1c1c', boss: true,
    role: 'The banner-thief. Enrages below half health.',
    abilities: [
      ab('banneraxe', 'Banner Axe', '⚔', 'attack', [1, 1], { power: 11, acc: 92, push: 1 }),
      ab('cinderwave', 'Cinder Wave', '✺', 'aoe', [1, 3], { target: 'tile', aoe: 1, power: 8, acc: 88, cd: 2, friendlyFire: true }),
      ab('warshout', 'War Shout', '♨', 'buff', [0, 0], { target: 'self', aoe: 2, buffAtk: 2, buffTurns: 2, cd: 4 }),
    ],
  },
};
export const PARTY = ['vanguard', 'lancer', 'archer', 'mage', 'medic', 'rogue'];
export function classOf(unit) { return CLASSES[unit.cls]; }
export function abilityById(cls, id) { return CLASSES[cls].abilities.find((a) => a.id === id); }
export function basicAbility(cls) { return CLASSES[cls].abilities[0]; }
