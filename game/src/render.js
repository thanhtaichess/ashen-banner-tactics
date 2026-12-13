// Canvas rendering: board, terrain art, class silhouettes, overlays, the
// forecast panel, turn-order strip and every screen. Pure drawing: game
// rules live in combat.js/ai.js, input in input.js, flow in main.js.
import { CLASSES } from './classes.js';
import { terrainAt, terrainChar } from './terrain.js';
import { turnOrder, livingUnits } from './state.js';
import { MAPS } from './maps.js';

export const VIEW_W = 1280, VIEW_H = 800;
export const BOARD = { x: 18, y: 74, tile: 66 };
export const PANEL = { x: 826, y: 74, w: 436, h: 594 };
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const INK = '#f3ead8', DIM = '#b8b0a0', GOLD = '#e8b64c', TEAL = '#4cc3c9', RED = '#e05a4c';

export function tileCenter(x, y) {
  return { px: BOARD.x + (x + 0.5) * BOARD.tile, py: BOARD.y + (y + 0.5) * BOARD.tile };
}
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = Math.imul(h ^ (h >> 13), 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 600) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrapText(ctx, str, x, y, maxW, size, color = DIM, lineH = null, weight = 500) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  const words = String(str).split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, cy, size, color, 'left', weight); cy += lineH || size + 5; line = word;
    } else line = test;
  }
  if (line) { text(ctx, line, x, cy, size, color, 'left', weight); cy += lineH || size + 5; }
  return cy;
}
function drawButton(ctx, ui, x, y, w, h, label, action, opts = {}) {
  const hover = ui.hover && ui.hover.x >= x && ui.hover.x <= x + w && ui.hover.y >= y && ui.hover.y <= y + h;
  ctx.fillStyle = opts.disabled ? '#2a2f38' : opts.primary ? (hover ? '#f0c35e' : GOLD) : hover ? '#3d4656' : '#2c333f';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffe1a0' : '#55607355'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 16, opts.disabled ? '#7a7f8a' : opts.primary ? '#2a1e08' : INK, 'center', 700);
  if (!opts.disabled) ui.buttons.push({ x, y, w, h, action, data: opts.data });
}
// ---------- terrain ----------
function drawTile(ctx, map, x, y, now) {
  const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile, t = BOARD.tile;
  const ch = terrainChar(map, x, y);
  const checker = (x + y) % 2 === 0;
  const base = { '.': checker ? '#33463b' : '#2e4036', 'F': '#24382c', 'H': checker ? '#4a5138' : '#434b33', 'R': '#3c4048', '=': '#5c4630', '*': '#4a4230', 'L': '#3a2018', '~': '#17384a', '#': '#2b2f38' }[ch];
  ctx.fillStyle = base; ctx.fillRect(px, py, t, t);
  const r1 = hash2(x, y), r2 = hash2(y, x + 9);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(px + 6 + r1 * 40, py + 8 + r2 * 40, 7, 3);
  ctx.fillRect(px + 10 + r2 * 36, py + 40 + r1 * 14, 5, 2);
  const cx = px + t / 2, cy = py + t / 2;
  if (ch === 'F') {
    for (const [ox, oy, s] of [[-16, 8, 1], [14, 10, 0.85], [0, -12, 1.1]]) {
      ctx.fillStyle = '#4a3421'; ctx.fillRect(cx + ox - 2, cy + oy + 8 * s, 4, 9 * s);
      ctx.fillStyle = '#1d4a30';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 22 * s); ctx.lineTo(cx + ox - 13 * s, cy + oy + 10 * s); ctx.lineTo(cx + ox + 13 * s, cy + oy + 10 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a6a44';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 22 * s); ctx.lineTo(cx + ox - 8 * s, cy + oy + 2 * s); ctx.lineTo(cx + ox + 8 * s, cy + oy + 2 * s); ctx.closePath(); ctx.fill();
    }
    text(ctx, 'COVER', px + t - 4, py + 9, 8, '#9fd8b4', 'right', 700);
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(232,214,160,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy + 16, 22, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + 16, 13, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    text(ctx, '▲ HIGH', px + t - 4, py + 9, 8, '#e8d6a0', 'right', 700);
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(120,200,230,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 17 + Math.sin(now / 700 + x + i) * 2;
      ctx.beginPath(); ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + t - 8, wy); ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#6e5439';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 6 + i * 16, t - 6, 11);
    ctx.fillStyle = '#4a3826'; ctx.fillRect(px + 3, py + 2, t - 6, 4); ctx.fillRect(px + 3, py + t - 6, t - 6, 4);
  } else if (ch === '#') {
    ctx.fillStyle = '#454c5c'; ctx.fillRect(px + 5, py + 8, t - 10, t - 16);
    ctx.fillStyle = '#59637a'; ctx.fillRect(px + 5, py + 8, t - 10, 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 5, py + 30); ctx.lineTo(px + t - 5, py + 30);
    ctx.moveTo(px + 5, py + 46); ctx.lineTo(px + t - 5, py + 46);
    ctx.moveTo(cx, py + 18); ctx.lineTo(cx, py + 30); ctx.moveTo(cx - 14, py + 30); ctx.lineTo(cx - 14, py + 46); ctx.stroke();
  } else if (ch === 'R') {
    ctx.fillStyle = '#6a707c';
    ctx.fillRect(px + 8, py + 14, 9, 38); ctx.fillRect(px + t - 17, py + 22, 9, 30);
    ctx.fillRect(px + 5, py + 8, 15, 8); ctx.fillRect(px + 22, py + t - 14, 24, 8);
    ctx.fillStyle = '#838a98'; ctx.fillRect(px + 8, py + 14, 9, 6);
    text(ctx, 'COVER', px + t - 4, py + 9, 8, '#c8ccd4', 'right', 700);
  } else if (ch === 'L') {
    const glow = 0.75 + Math.sin(now / 420 + x * 2 + y) * 0.25;
    ctx.fillStyle = 'rgba(224,90,40,' + (0.55 * glow) + ')';
    ctx.beginPath(); ctx.ellipse(cx, cy, 24, 15, r1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,180,60,' + (0.8 * glow) + ')';
    ctx.beginPath(); ctx.ellipse(cx - 4, cy - 2, 13, 7, r2, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'BURNS 4', px + t - 4, py + 9, 8, '#ffb060', 'right', 700);
  } else if (ch === '*') {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffcf6a';
    ctx.beginPath(); ctx.moveTo(cx, cy - 15); ctx.quadraticCurveTo(cx + 8, cy, cx, cy + 12);
    ctx.quadraticCurveTo(cx - 8, cy, cx, cy - 15); ctx.fill();
    text(ctx, 'SHRINE', px + t - 4, py + 9, 8, '#ffcf6a', 'right', 700);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
}
// ---------- unit figures ----------
export function drawFigure(ctx, cls, cx, cy, s, facing, now) {
  const c = CLASSES[cls];
  const bob = Math.sin(now / 480 + cx * 0.05) * 1.2 * s;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(facing * s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  const body = (w, h, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-w, 24); ctx.lineTo(-w * 0.55, 24 - h); ctx.lineTo(w * 0.55, 24 - h); ctx.lineTo(w, 24); ctx.closePath(); ctx.fill(); };
  const head = (y, r, color = '#e8c39a') => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, y, r, 0, Math.PI * 2); ctx.fill(); };
  const limb = (x1, y1, x2, y2, color, w = 5) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  if (cls === 'vanguard') {
    limb(-14, 20, -14, -30, '#6a4a28', 3);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(4, -24); ctx.lineTo(-14, -16); ctx.closePath(); ctx.fill();
    body(13, 34, c.dark); head(-14, 8);
    ctx.fillStyle = '#c8ccd4'; ctx.beginPath(); ctx.arc(0, -16, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = RED; ctx.fillRect(-2, -30, 5, 9);
    ctx.fillStyle = c.color; roundRect(ctx, 4, -12, 17, 30, 5); ctx.fill();
    ctx.strokeStyle = '#fff2cc'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#2a1e08'; ctx.beginPath(); ctx.moveTo(12, -6); ctx.lineTo(17, 4); ctx.lineTo(12, 13); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
  } else if (cls === 'lancer') {
    ctx.fillStyle = '#7a2c1c'; ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-20, 24); ctx.lineTo(-2, 24); ctx.closePath(); ctx.fill();
    body(11, 34, c.dark); head(-14, 8);
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(0, -32); ctx.lineTo(8, -18); ctx.closePath(); ctx.fill();
    limb(-16, 22, 24, -26, '#8a6a42', 3.5);
    ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.moveTo(24, -26); ctx.lineTo(15, -24); ctx.lineTo(21, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb060'; ctx.beginPath(); ctx.arc(17, -19, 4, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'archer') {
    body(11, 32, c.dark);
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.quadraticCurveTo(-11, -24, 0, -25); ctx.quadraticCurveTo(11, -24, 10, -4); ctx.quadraticCurveTo(0, -10, -10, -4); ctx.closePath(); ctx.fill();
    head(-13, 7);
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(10, -4, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(16, -21); ctx.lineTo(10, -4); ctx.lineTo(16, 13); ctx.stroke();
    limb(2, -4, 24, -4, '#d8c9a0', 2.5);
    ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.moveTo(27, -4); ctx.lineTo(20, -8); ctx.lineTo(20, 0); ctx.closePath(); ctx.fill();
  } else if (cls === 'mage') {
    body(14, 36, c.dark); head(-12, 8);
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.moveTo(-13, -16); ctx.lineTo(3, -40); ctx.lineTo(11, -16); ctx.closePath(); ctx.fill();
    ctx.fillRect(-15, -18, 28, 4);
    limb(14, 22, 18, -22, '#5c4028', 3.5);
    const pulse = 5 + Math.sin(now / 300) * 1.2;
    ctx.fillStyle = '#ffb060'; ctx.beginPath(); ctx.arc(18, -26, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff0cc'; ctx.beginPath(); ctx.arc(18, -26, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'medic') {
    body(12, 33, '#e8dfc8'); head(-13, 8);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, -15, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = RED; ctx.fillRect(-2, -6, 5, 15); ctx.fillRect(-7, -1, 15, 5);
    limb(10, -2, 18, 6, c.dark, 4);
    ctx.fillStyle = '#3a3f4a'; ctx.fillRect(14, 6, 10, 13);
    ctx.fillStyle = '#ffcf6a'; ctx.fillRect(16.5, 9, 5, 7);
  } else if (cls === 'rogue') {
    ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(-13, 24); ctx.lineTo(-6, -4); ctx.quadraticCurveTo(8, -14, 13, 2); ctx.lineTo(14, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.moveTo(-11, 10); ctx.quadraticCurveTo(-12, -10, 0, -11); ctx.quadraticCurveTo(12, -10, 11, 10); ctx.quadraticCurveTo(0, 3, -11, 10); ctx.closePath(); ctx.fill();
    head(1, 7, '#d8b088');
    limb(8, 8, 20, 16, '#c8ccd4', 3); limb(-8, 10, -19, 18, '#c8ccd4', 3);
    ctx.fillStyle = TEAL; ctx.fillRect(-3, 4, 7, 3);
  } else if (cls === 'husk') {
    ctx.fillStyle = c.dark; ctx.beginPath(); ctx.moveTo(-13, 24); ctx.lineTo(-9, -6); ctx.quadraticCurveTo(4, -16, 12, -4); ctx.lineTo(14, 24); ctx.closePath(); ctx.fill();
    head(-8, 9, '#b8a898');
    ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.arc(3, -9, 2, 0, Math.PI * 2); ctx.arc(-4, -9, 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-2, -16); ctx.lineTo(2, -6); ctx.lineTo(-1, 2); ctx.stroke();
    limb(10, 4, 22, 16, c.dark, 5); limb(-10, 4, -20, 18, c.dark, 5);
    ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 2;
    for (const dx of [19, 23, 26]) { ctx.beginPath(); ctx.moveTo(dx, 15); ctx.lineTo(dx + 3, 21); ctx.stroke(); }
  } else if (cls === 'skitter') {
    ctx.strokeStyle = c.dark; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (const [lx, ly] of [[-16, 22], [-6, 24], [6, 24], [16, 22], [-19, 12], [19, 12]]) {
      ctx.beginPath(); ctx.moveTo(lx * 0.4, 8); ctx.lineTo(lx, ly); ctx.stroke();
    }
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.ellipse(0, 6, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.dark;
    for (const tx of [-10, -3, 4, 11]) { ctx.beginPath(); ctx.moveTo(tx, -3); ctx.lineTo(tx + 3, -14); ctx.lineTo(tx + 6, -3); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#1c1408'; ctx.beginPath(); ctx.arc(9, 4, 2.4, 0, Math.PI * 2); ctx.arc(14, 7, 2, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'gravearcher') {
    ctx.fillStyle = '#5c6270'; roundRect(ctx, -18, -16, 13, 34, 6); ctx.fill();
    body(11, 32, c.dark); head(-13, 8, '#cbb8a8');
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(0, -14, 10, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#4a3a5c'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(10, -4, 19, -1.25, 1.25); ctx.stroke();
    limb(2, -4, 24, -4, '#b8a8d8', 2.5);
  } else if (cls === 'acolyte') {
    body(13, 35, c.dark); head(-13, 8, '#e0c0b0');
    ctx.strokeStyle = c.color; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -19); ctx.quadraticCurveTo(-16, -28, -13, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -19); ctx.quadraticCurveTo(16, -28, 13, -34); ctx.stroke();
    ctx.fillStyle = '#2a1420'; ctx.beginPath(); ctx.arc(0, -12, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7aa8'; ctx.beginPath(); ctx.arc(-3, -13, 1.8, 0, Math.PI * 2); ctx.arc(3, -13, 1.8, 0, Math.PI * 2); ctx.fill();
    const pulse = 5 + Math.sin(now / 260 + 2) * 1.4;
    ctx.fillStyle = '#c94c7a'; ctx.beginPath(); ctx.arc(17, -12, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd0e0'; ctx.beginPath(); ctx.arc(17, -12, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'revenant') {
    body(16, 36, c.dark);
    ctx.fillStyle = c.color; roundRect(ctx, -14, -12, 28, 22, 5); ctx.fill();
    head(-17, 8, '#a8b0bc');
    ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -22); ctx.quadraticCurveTo(-17, -26, -18, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -22); ctx.quadraticCurveTo(17, -26, 18, -34); ctx.stroke();
    ctx.fillStyle = '#ff5a4c'; ctx.fillRect(-5, -18, 3.4, 2.4); ctx.fillRect(2, -18, 3.4, 2.4);
    limb(13, -4, 24, 14, '#8a94a8', 5);
    ctx.fillStyle = '#c8d2e0'; ctx.beginPath(); ctx.moveTo(20, 8); ctx.lineTo(30, 22); ctx.lineTo(23, 24); ctx.lineTo(16, 12); ctx.closePath(); ctx.fill();
  } else if (cls === 'spitter') {
    body(12, 30, c.dark); head(-11, 8, '#c8cc9a');
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.ellipse(-9, -2, 11, 15, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,240,150,0.8)';
    for (const [bx, by, br] of [[-12, -10, 3.4], [-6, -2, 2.6], [-13, 5, 2.2]]) { ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = c.dark; ctx.beginPath(); ctx.ellipse(10, -8, 8, 5, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1408'; ctx.beginPath(); ctx.arc(3, -13, 2, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'warlord') {
    ctx.fillStyle = '#4a1010'; ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-26, 26); ctx.lineTo(2, 26); ctx.closePath(); ctx.fill();
    body(17, 40, '#2e2a30');
    ctx.fillStyle = c.dark; roundRect(ctx, -15, -14, 30, 24, 5); ctx.fill();
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    head(-20, 9, '#d8b8a0');
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -26); ctx.quadraticCurveTo(-20, -30, -21, -42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -26); ctx.quadraticCurveTo(20, -30, 21, -42); ctx.stroke();
    ctx.fillStyle = '#ffb060'; ctx.fillRect(-6, -21, 4, 2.6); ctx.fillRect(2, -21, 4, 2.6);
    limb(14, -6, 26, 12, '#5c4028', 5);
    ctx.fillStyle = '#d8dee8'; ctx.beginPath(); ctx.moveTo(22, -2); ctx.lineTo(36, 6); ctx.lineTo(30, 18); ctx.lineTo(20, 10); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// ---------- board ----------
function drawOverlays(ctx, view) {
  const { state, ui } = view;
  const t = BOARD.tile;
  if (ui.rangeTiles) for (const tile of ui.rangeTiles) {
    const px = BOARD.x + tile.x * t, py = BOARD.y + tile.y * t;
    ctx.fillStyle = 'rgba(224,90,76,0.13)'; ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
    ctx.strokeStyle = 'rgba(224,90,76,0.55)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 3, py + 3, t - 6, t - 6);
  }
  if (ui.moveTiles) for (const node of ui.moveTiles.values()) {
    if (node.cost === 0) continue;
    const px = BOARD.x + node.x * t, py = BOARD.y + node.y * t;
    ctx.fillStyle = 'rgba(76,195,201,0.30)'; ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
    ctx.fillStyle = 'rgba(210,250,255,0.9)';
    ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (ui.targetTiles) for (const tile of ui.targetTiles) {
    const px = BOARD.x + tile.x * t, py = BOARD.y + tile.y * t;
    ctx.strokeStyle = 'rgba(255,207,106,0.9)'; ctx.lineWidth = 2.4;
    ctx.strokeRect(px + 4, py + 4, t - 8, t - 8);
  }
  if (ui.pathPreview && ui.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ui.pathPreview.forEach((p, i) => { const c = tileCenter(p.x, p.y); i ? ctx.lineTo(c.px, c.py) : ctx.moveTo(c.px, c.py); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (ui.aoePreview) {
    const { x, y, radius } = ui.aoePreview;
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius) continue;
      const px = BOARD.x + (x + dx) * t, py = BOARD.y + (y + dy) * t;
      ctx.fillStyle = 'rgba(255,150,50,0.42)'; ctx.fillRect(px + 1, py + 1, t - 2, t - 2);
      ctx.strokeStyle = '#ffb060'; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, t - 4, t - 4);
    }
  }
  // Enemy intent: dashed line from foe to its planned target.
  if (state.phase === 'player') for (const foe of livingUnits(state, 'enemy')) {
    if (!foe.intent || foe.intent.kind !== 'attack') continue;
    const target = state.units.find((u) => u.id === foe.intent.targetId && u.hp > 0);
    if (!target) continue;
    const a = tileCenter(foe.x, foe.y), b = tileCenter(target.x, target.y);
    ctx.strokeStyle = 'rgba(255,90,76,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(a.px, a.py - 18); ctx.lineTo(b.px, b.py - 18); ctx.stroke(); ctx.setLineDash([]);
  }
  if (ui.cursor) {
    const px = BOARD.x + ui.cursor.x * t, py = BOARD.y + ui.cursor.y * t;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    const L = 14;
    for (const [cx, cy, sx, sy] of [[px, py, 1, 1], [px + t, py, -1, 1], [px, py + t, 1, -1], [px + t, py + t, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L); ctx.stroke();
    }
  }
}
function drawUnit(ctx, view, unit, now) {
  const { ui } = view;
  const visual = ui.visualPos.get(unit.id) || { x: unit.x, y: unit.y };
  const px = BOARD.x + (visual.x + 0.5) * BOARD.tile;
  const py = BOARD.y + (visual.y + 0.5) * BOARD.tile;
  const c = CLASSES[unit.cls];
  const selected = ui.selectedId === unit.id;
  const targeted = ui.forecast && ui.forecast.targetUnitId === unit.id;
  ctx.fillStyle = unit.side === 'player' ? 'rgba(76,195,201,0.30)' : 'rgba(224,90,76,0.30)';
  ctx.beginPath(); ctx.ellipse(px, py + 25, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  if (selected) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(px, py + 25, 27 + Math.sin(now / 240) * 2, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(px - 8, py - 52); ctx.lineTo(px + 8, py - 52); ctx.lineTo(px, py - 40); ctx.closePath(); ctx.fill();
  }
  if (targeted) {
    ctx.strokeStyle = '#ff5a4c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py - 2, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px - 36, py - 2); ctx.lineTo(px - 24, py - 2); ctx.moveTo(px + 24, py - 2); ctx.lineTo(px + 36, py - 2);
    ctx.moveTo(px, py - 38); ctx.lineTo(px, py - 26); ctx.stroke();
  }
  const dimmed = unit.side === 'player' && unit.acted && view.state.phase === 'player';
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  drawFigure(ctx, unit.cls, px, py - 2, c.boss ? 1.28 : 1.02, unit.facing, now);
  ctx.restore();
  // HP bar + label
  const bw = 46, bx = px - bw / 2, by = py + 27;
  ctx.fillStyle = 'rgba(10,12,16,0.75)'; roundRect(ctx, bx - 1, by - 1, bw + 2, 13, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5fc98a' : frac > 0.25 ? '#e8b64c' : '#e05a4c';
  if (unit.side === 'enemy') ctx.fillStyle = frac > 0.35 ? '#e07a5a' : '#e03c3c';
  ctx.fillRect(bx, by, bw * frac, 5);
  text(ctx, c.short + ' ' + unit.hp, px, by + 11.5, 9.5, '#e8e2d0', 'center', 700);
  // status pips
  const pips = [];
  if (unit.poison > 0) pips.push(['☠', '#a8e05a']);
  if (unit.overwatch) pips.push(['◉', '#ffcf6a']);
  if (unit.guard) pips.push(['⬢', '#9fd8ff']);
  if (unit.buffs.length) pips.push(['✦', '#ffd0f0']);
  if (dimmed) pips.push(['✓', '#9fd8b4']);
  pips.forEach(([glyph, color], i) => text(ctx, glyph, px - 24 + i * 13, py - 30, 13, color, 'center', 700));
  if (unit.side === 'enemy' && unit.intent && view.state.phase === 'player') {
    const attack = unit.intent.kind === 'attack';
    ctx.fillStyle = attack ? '#e03c3c' : '#5c6470';
    ctx.beginPath(); ctx.arc(px + 24, py - 30, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, attack ? '!' : '»', px + 24, py - 29, 14, '#fff', 'center', 800);
  }
}
function drawTopBar(ctx, view) {
  const { state, ui } = view;
  ctx.fillStyle = 'rgba(16,20,27,0.92)'; ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 64, VIEW_W, 2);
  text(ctx, 'ASHEN BANNER', 18, 20, 19, GOLD, 'left', 800);
  text(ctx, state.map.name + '  ·  Round ' + state.round, 18, 44, 14.5, INK, 'left', 600);
  const phaseLabel = state.phase === 'player' ? 'YOUR TURN' : state.phase === 'enemy' ? 'ENEMY TURN' : state.phase === 'won' ? 'VICTORY' : 'DEFEAT';
  ctx.fillStyle = state.phase === 'player' ? '#1d4a44' : '#5c241e';
  roundRect(ctx, 300, 14, 128, 36, 9); ctx.fill();
  text(ctx, phaseLabel, 364, 33, 15, state.phase === 'player' ? '#9ff0e8' : '#ffb0a0', 'center', 800);
  // Turn order strip
  text(ctx, 'TURN ORDER', 448, 13, 9.5, DIM, 'left', 700);
  const order = turnOrder(state);
  order.forEach((unit, i) => {
    const x = 448 + i * 40, y = 20;
    const c = CLASSES[unit.cls];
    ctx.fillStyle = unit.side === 'player' ? '#1d3a44' : '#44201d';
    if (ui.selectedId === unit.id) ctx.fillStyle = '#5c4a1c';
    roundRect(ctx, x, y, 36, 38, 6); ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? TEAL : RED; ctx.lineWidth = 1.4; ctx.stroke();
    if (unit.side === 'player' && unit.acted) ctx.globalAlpha = 0.45;
    drawFigure(ctx, unit.cls, x + 18, y + 17, 0.42, unit.side === 'player' ? 1 : -1, view.now);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 3, y + 31, 30, 4);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.35 ? '#5fc98a' : '#e05a4c';
    ctx.fillRect(x + 3, y + 31, 30 * Math.max(0, unit.hp / unit.maxHp), 4);
  });
  drawButton(ctx, ui, 1096, 14, 76, 36, view.muted ? '🔇 M' : '🔊 M', 'mute', { size: 14 });
  drawButton(ctx, ui, 1180, 14, 82, 36, '? Help H', 'help', { size: 14 });
}
// ---------- side panel ----------
function drawPanel(ctx, view) {
  const { state, ui } = view;
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = 'rgba(22,27,36,0.96)'; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = '#3d4656'; ctx.lineWidth = 1.6; ctx.stroke();
  const unit = state.units.find((u) => u.id === ui.selectedId && u.hp > 0)
    || livingUnits(state, 'player').find((u) => !u.acted) || livingUnits(state, 'player')[0];
  let cy = y + 14;
  if (unit) {
    const c = CLASSES[unit.cls];
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(ctx, x + 12, cy, w - 24, 104, 10); ctx.fill();
    drawFigure(ctx, unit.cls, x + 58, cy + 56, 1.35, 1, view.now);
    text(ctx, unit.name, x + 104, cy + 20, 21, INK, 'left', 800);
    text(ctx, c.role, x + 104, cy + 42, 12.5, DIM, 'left', 500);
    // wrap role manually into second line if long
    const hpFrac = unit.hp / unit.maxHp;
    ctx.fillStyle = '#14181f'; roundRect(ctx, x + 104, cy + 54, 200, 15, 4); ctx.fill();
    ctx.fillStyle = hpFrac > 0.35 ? '#5fc98a' : '#e05a4c';
    if (hpFrac > 0) { roundRect(ctx, x + 104, cy + 54, Math.max(10, 200 * hpFrac), 15, 4); ctx.fill(); }
    ctx.font = '800 13px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(10,14,10,0.9)';
    ctx.strokeText('HP ' + unit.hp + ' / ' + unit.maxHp, x + 204, cy + 62);
    ctx.fillStyle = '#fff'; ctx.fillText('HP ' + unit.hp + ' / ' + unit.maxHp, x + 204, cy + 62);
    const status = [unit.poison > 0 ? '☠ poison ' + unit.poison : '', unit.overwatch ? '◉ overwatch' : '', unit.guard ? '⬢ guard' : '',
      ...unit.buffs.map((b) => '✦ ' + b.name)].filter(Boolean).join('   ');
    text(ctx, 'MOV ' + c.move + '   DEF ' + c.def + '   EVA ' + c.evade + '   SPD ' + c.speed + (unit.moved ? '   · moved' : '') + (unit.acted ? '   · acted ✓' : ''),
      x + 104, cy + 84, 13, '#cfe8e2', 'left', 700);
    if (status) text(ctx, status, x + 16, cy + 96, 12, '#ffd0f0', 'left', 600);
    cy += 114;
    // ability buttons
    c.abilities.forEach((ability, i) => {
      const cd = unit.cds[ability.id] || 0;
      const ready = unit.side === 'player' && state.phase === 'player' && !unit.acted && cd === 0 && !ui.busy;
      const chosen = ui.pendingAbilityId === ability.id;
      const bx = x + 12, bw = w - 24, bh = 50;
      ctx.fillStyle = chosen ? '#5c4a1c' : ready ? '#2c333f' : '#22262f';
      roundRect(ctx, bx, cy, bw, bh, 9); ctx.fill();
      ctx.strokeStyle = chosen ? GOLD : '#465064'; ctx.lineWidth = chosen ? 2.4 : 1.3; ctx.stroke();
      text(ctx, String(i + 1), bx + 18, cy + 26, 15, GOLD, 'center', 800);
      text(ctx, ability.icon + '  ' + ability.name, bx + 40, cy + 17, 16.5, ready || chosen ? INK : '#8a8f9a', 'left', 750);
      const meta = ability.kind === 'attack' || ability.kind === 'aoe'
        ? 'range ' + ability.range[0] + '–' + ability.range[1] + ' · power ' + ability.power + (ability.cd ? ' · cd ' + ability.cd : '')
        : ability.kind === 'heal' || ability.kind === 'cleanse' ? 'heal ' + ability.power + ' · range 0–' + ability.range[1]
        : ability.kind === 'dash' ? 'range 1–3 · cd ' + ability.cd
        : ability.kind === 'stance' ? 'stance until next turn'
        : (ability.target === 'self' ? 'self' : 'ally range 0–' + ability.range[1]) + (ability.cd ? ' · cd ' + ability.cd : '');
      text(ctx, meta, bx + bw - 12, cy + 17, 12, DIM, 'right', 600);
      text(ctx, ability.desc, bx + 40, cy + 38, 12, '#a8b4c0', 'left', 500);
      if (cd > 0) text(ctx, 'CD ' + cd, bx + bw - 34, cy + 38, 13, '#e08a5a', 'right', 800);
      if (ready) ui.buttons.push({ x: bx, y: cy, w: bw, h: bh, action: 'ability', data: ability.id });
      cy += bh + 6;
    });
  }
  // forecast / objective box
  const boxH = 188;
  ctx.fillStyle = ui.forecast ? 'rgba(92,36,30,0.55)' : 'rgba(255,255,255,0.045)';
  roundRect(ctx, x + 12, cy, w - 24, boxH, 10); ctx.fill();
  ctx.strokeStyle = ui.forecast ? '#e08a5a' : '#3d4656'; ctx.lineWidth = 1.6; ctx.stroke();
  if (ui.forecast) drawForecast(ctx, view, x + 24, cy + 12, w - 48);
  else {
    text(ctx, 'OBJECTIVE', x + 24, cy + 18, 12, GOLD, 'left', 800);
    let ly = wrapText(ctx, state.map.objective, x + 24, cy + 38, w - 48, 14.5, INK, 19, 600);
    const foes = livingUnits(state, 'enemy');
    text(ctx, 'Foes left: ' + foes.length + '    Heroes standing: ' + livingUnits(state, 'player').length + ' / 6', x + 24, ly + 4, 13.5, DIM, 'left', 600);
    ly += 26;
    text(ctx, 'ENEMY INTENT  (! = will attack that hero)', x + 24, ly, 11, '#ff9a8a', 'left', 800);
    ly += 18;
    const intents = foes.filter((f) => f.intent).slice(0, 3);
    for (const foe of intents) {
      const target = state.units.find((u) => u.id === foe.intent.targetId);
      text(ctx, (foe.intent.kind === 'attack' ? '! ' : '» ') + foe.name + ': ' + foe.intent.ability + (target ? ' → ' + target.name : ''),
        x + 24, ly, 13, foe.intent.kind === 'attack' ? '#ffb0a0' : DIM, 'left', 600);
      ly += 18;
    }
    if (ui.cursor) {
      const terr = terrainAt(state.map, ui.cursor.x, ui.cursor.y);
      text(ctx, 'Tile: ' + terr.name + (terr.cover ? ' · cover -' + terr.cover + '% to be hit' : '') + (terr.elev ? ' · high ground' : '') + (terr.hazard ? ' · burns ' + terr.hazard : ''),
        x + 24, cy + boxH - 14, 12.5, '#9fd8d2', 'left', 600);
    }
  }
  cy += boxH + 10;
  const bw3 = (w - 24 - 16) / 3;
  drawButton(ctx, ui, x + 12, cy, bw3, 44, '↩ Undo U', 'undo', { disabled: !ui.canUndo || ui.busy, size: 15 });
  drawButton(ctx, ui, x + 20 + bw3, cy, bw3, 44, 'Wait', 'wait', { disabled: ui.busy || state.phase !== 'player' || !unit || unit.acted, size: 15 });
  drawButton(ctx, ui, x + 28 + bw3 * 2, cy, bw3, 44, 'End Turn E', 'endTurn', { primary: true, disabled: ui.busy || state.phase !== 'player', size: 15 });
}
function drawForecast(ctx, view, x, y, w) {
  const f = view.ui.forecast;
  text(ctx, '» DAMAGE FORECAST', x, y + 6, 13, '#ffb060', 'left', 800);
  text(ctx, f.title, x, y + 28, 17, INK, 'left', 800);
  if (f.lines) {
    let ly = y + 52;
    for (const line of f.lines.slice(0, 4)) { text(ctx, line, x, ly, 14.5, '#ffd8c8', 'left', 650); ly += 20; }
  } else {
    const fc = f.fc;
    text(ctx, fc.hit + '%', x + 6, y + 66, 40, fc.hit >= 75 ? '#5fc98a' : fc.hit >= 55 ? '#e8b64c' : '#e05a4c', 'left', 800);
    text(ctx, 'to hit', x + 8, y + 92, 12, DIM, 'left', 600);
    text(ctx, fc.dmgLo + '–' + fc.dmgHi + ' dmg', x + 118, y + 58, 21, INK, 'left', 800);
    text(ctx, 'crit ' + fc.crit + '%' + (fc.flank ? '  ·  FLANK!' : '') + (fc.lethal ? '  ·  LETHAL?' : ''), x + 118, y + 82, 13.5, fc.flank ? '#ffcf6a' : DIM, 'left', 700);
    const reasonText = fc.reasons.length
      ? fc.reasons.map((r) => r.label + ' ' + (r.delta > 0 ? '+' : '') + r.delta).join('   ')
      : 'Clear shot, no cover.';
    wrapText(ctx, reasonText, x + 118, y + 102, w - 118, 12, '#c8d2dc', 15, 600);
    if (fc.counter) text(ctx, 'Counter: ' + fc.counter.name + ' ' + fc.counter.hit + '% for ' + fc.counter.dmg, x, y + 124, 13, '#ff9a8a', 'left', 700);
    else text(ctx, 'No counterattack.', x, y + 124, 13, '#9fd8b4', 'left', 600);
  }
  const bw = (w - 10) / 2;
  drawButton(ctx, view.ui, x, y + 140, bw, 34, '✓ Confirm (Enter)', 'confirm', { primary: true, size: 15 });
  drawButton(ctx, view.ui, x + bw + 10, y + 140, bw, 34, '✕ Cancel (Esc)', 'cancel', { size: 15 });
}
// ---------- log, banner, effects ----------
function drawBottomBar(ctx, view) {
  const { state } = view;
  ctx.fillStyle = 'rgba(16,20,27,0.94)'; roundRect(ctx, 18, 678, 792, 108, 10); ctx.fill();
  ctx.strokeStyle = '#3d4656'; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, 'BATTLE LOG', 34, 694, 11, GOLD, 'left', 800);
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, line, 34, 714 + i * 18, 13.5, i === lines.length - 1 ? INK : DIM, 'left', 550);
  });
  ctx.fillStyle = 'rgba(16,20,27,0.94)'; roundRect(ctx, PANEL.x, 678, PANEL.w, 108, 10); ctx.fill();
  ctx.strokeStyle = '#3d4656'; ctx.stroke();
  text(ctx, 'Click hero → blue tile moves → click foe for forecast → Confirm', PANEL.x + 16, 698, 13, '#cfe8e2', 'left', 650);
  text(ctx, 'Arrows/WASD cursor · Enter select · Tab next hero · 1–4 abilities', PANEL.x + 16, 720, 12.5, DIM, 'left', 550);
  text(ctx, 'E end turn · U undo move · H help · M mute · Esc cancel', PANEL.x + 16, 741, 12.5, DIM, 'left', 550);
  text(ctx, 'Seed ' + state.seed + '  ·  ' + view.progressText + '  ·  blue = move, red = range', PANEL.x + 16, 764, 12.5, '#8a94a4', 'left', 550);
}
function drawEffects(ctx, view) {
  const { ui, now } = view;
  for (const p of ui.particles) {
    const age = (now - p.born) / p.life;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 - age * age * 30, p.size * (1 - age * 0.5), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const proj of ui.projectiles) {
    const age = Math.min(1, (now - proj.born) / proj.life);
    const px = proj.x1 + (proj.x2 - proj.x1) * age;
    const py = proj.y1 + (proj.y2 - proj.y1) * age - Math.sin(age * Math.PI) * 26;
    ctx.strokeStyle = proj.color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px - (proj.x2 - proj.x1) * 0.06, py + 4); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#fff2cc'; ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of ui.floaters) {
    const age = (now - f.born) / f.life;
    if (age > 1) continue;
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) * 4;
    const fy = f.y - age * 44;
    ctx.font = '800 ' + f.size + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,10,14,0.85)';
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, fy);
    if (f.sub) {
      ctx.font = '700 12.5px ' + FONT;
      ctx.strokeText(f.sub, f.x, fy + 20);
      ctx.fillStyle = '#ffd8c8'; ctx.fillText(f.sub, f.x, fy + 20);
    }
  }
  ctx.globalAlpha = 1;
  if (ui.banner && now < ui.banner.until) {
    const remain = ui.banner.until - now;
    ctx.globalAlpha = Math.min(1, remain / 350);
    ctx.fillStyle = 'rgba(12,14,20,0.72)';
    roundRect(ctx, 190, 300, 448, 92, 14); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, ui.banner.text, 414, 332, 34, GOLD, 'center', 800);
    if (ui.banner.sub) text(ctx, ui.banner.sub, 414, 364, 15, INK, 'center', 600);
    ctx.globalAlpha = 1;
  }
  if (ui.message && now < ui.message.until) {
    ctx.fillStyle = 'rgba(12,14,20,0.85)';
    const w = Math.max(280, ui.message.text.length * 8.4 + 36);
    roundRect(ctx, 414 - w / 2, 622, w, 38, 10); ctx.fill();
    ctx.strokeStyle = '#e08a5a'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, ui.message.text, 414, 642, 15, '#ffd8c8', 'center', 700);
  }
}
// ---------- screens ----------
function drawBackdrop(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#141a24'); grad.addColorStop(0.55, '#10151d'); grad.addColorStop(1, '#1a1410');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 42; i++) {
    const ex = (hash2(i, 7) * VIEW_W + now * 0.012 * (1 + hash2(i, 3))) % VIEW_W;
    const ey = VIEW_H - ((hash2(i, 11) * VIEW_H + now * 0.03 * (0.5 + hash2(i, 5))) % VIEW_H);
    ctx.fillStyle = 'rgba(255,170,80,' + (0.25 + hash2(i, 13) * 0.5) + ')';
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash2(i, 17) * 2.2, 0, Math.PI * 2); ctx.fill();
  }
}
function drawTitle(ctx, view) {
  const { ui, progress } = view;
  drawBackdrop(ctx, view.now);
  // distant banner silhouette
  ctx.fillStyle = 'rgba(232,182,76,0.10)';
  ctx.beginPath(); ctx.moveTo(980, 60); ctx.lineTo(1240, 130); ctx.lineTo(980, 220); ctx.closePath(); ctx.fill();
  ctx.fillRect(972, 40, 7, 420);
  text(ctx, 'ASHEN BANNER', 640, 104, 76, GOLD, 'center', 800);
  text(ctx, 'T A C T I C S', 640, 156, 30, TEAL, 'center', 700);
  text(ctx, 'Six banner-bearers. Four ash-choked maps. Every tile is a decision:', 640, 198, 18, INK, 'center', 600);
  text(ctx, 'cover, high ground, flanks, pushes into cinder — and a forecast before every strike.', 640, 224, 18, INK, 'center', 600);
  const party = ['vanguard', 'lancer', 'archer', 'mage', 'medic', 'rogue'];
  party.forEach((cls, i) => {
    const cx = 340 + i * 120;
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(ctx, cx - 52, 252, 104, 118, 12); ctx.fill();
    ctx.strokeStyle = '#3d4656'; ctx.lineWidth = 1.4; ctx.stroke();
    drawFigure(ctx, cls, cx, 312, 1.25, 1, view.now + i * 300);
    text(ctx, CLASSES[cls].name.replace('Banner ', '').replace('Ember ', '').replace('Gale ', '').replace('Cinder ', '').replace('Dawn ', '').replace('Shade ', ''),
      cx, 356, 14, INK, 'center', 750);
  });
  text(ctx, 'CAMPAIGN — ' + view.progressText + '   ·   seed ' + view.seed, 640, 402, 15, DIM, 'center', 700);
  MAPS.forEach((map, i) => {
    const x = 150 + i * 252, y = 424, w = 236, h = 118;
    const locked = i + 1 > progress.unlocked;
    const cleared = progress.cleared.includes(i);
    ctx.fillStyle = locked ? 'rgba(30,34,44,0.8)' : 'rgba(38,48,58,0.95)';
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = cleared ? '#5fc98a' : locked ? '#333a48' : GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, map.name, x + w / 2, y + 28, 18, locked ? '#7a7f8a' : INK, 'center', 800);
    wrapText(ctx, locked ? 'Clear the previous map to unlock.' : map.intro, x + 16, y + 54, w - 32, 12.5, locked ? '#6a6f7a' : DIM, 16, 550);
    text(ctx, cleared ? '✓ CLEARED — play again' : locked ? '🔒 LOCKED' : '▶ PLAY', x + w / 2, y + h - 18, 14, cleared ? '#5fc98a' : locked ? '#7a7f8a' : GOLD, 'center', 800);
    if (!locked) ui.buttons.push({ x, y, w, h, action: 'startMap', data: i });
  });
  drawButton(ctx, ui, 440, 574, 190, 52, '? How to Play', 'help', { size: 17 });
  drawButton(ctx, ui, 650, 574, 190, 52, view.muted ? '🔇 Sound Off' : '🔊 Sound On', 'mute', { size: 17 });
  text(ctx, 'Mouse + keyboard · Tab cycles heroes · E ends turn · U undoes a move · ?seed=123 replays a battle', 640, 664, 14.5, DIM, 'center', 550);
  text(ctx, 'Defeat the ash-born on each map; on the last, bring down the Ashen Warlord. After round 18, ashfall burns everyone.', 640, 690, 14.5, DIM, 'center', 550);
}
function drawHelp(ctx, view) {
  const { ui } = view;
  ctx.fillStyle = 'rgba(8,10,14,0.78)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#1a2029'; roundRect(ctx, 150, 56, 980, 688, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO PLAY — ASHEN BANNER TACTICS', 640, 96, 27, GOLD, 'center', 800);
  const left = [
    ['Your turn', 'Each hero may move once (blue tiles) and use one ability. Click a hero, click a blue tile, then click a foe or press 1–4. The forecast shows hit %, damage, crit, cover/flank reasons and the counterattack before you confirm.'],
    ['Positioning', 'Thornwood and ruins give cover (-25/-30% to be hit at range). High ground: +10% hit and +1 range for long weapons. Attacking opposite an ally is a flank (+15% hit, +damage; the Rogue backstabs). Stepping beside a foe ends movement (zone of control).'],
    ['Terrain', 'Black water and basalt walls block movement; walls also block sight. Bridges are chokepoints. Cinder flows burn 4 — push foes in! Ember shrines mend 4 HP at turn start.'],
    ['Combinations', 'Pin/stun, then strike. Kindle the Lancer, sweep the crowd. Volley clusters, nova chokepoints (friendly fire!), overwatch the bridge, guard the Vanguard in the gap.'],
  ];
  const right = [
    ['Enemy intent', 'A red ! over a foe means it plans to attack that hero next turn — the dashed line shows who. Break line of sight, take cover, stun it or kill it first. » means it will advance.'],
    ['Status', '☠ poison ticks each turn · ◉ overwatch fires on movers · ⬢ guard +3 DEF · ✦ buffs. The Medic cleanses poison and stun. Ashfall after round 18 burns everyone, harder each round.'],
    ['Controls', 'Mouse: select / move / target / confirm. Arrows or WASD: cursor. Enter/Space: select & confirm. Tab: next hero. 1–4: abilities. E: end turn. U: undo move. H: help. M: mute. Esc: cancel.'],
    ['Campaign', 'Four maps, rising difficulty, ending at the Ashen Warlord (kill him to win, even if his guard remains). Progress saves locally. Add ?seed=123 to the address for a repeatable battle.'],
  ];
  const column = (items, x) => {
    let y = 140;
    for (const [head, body] of items) {
      text(ctx, head, x, y, 17, TEAL, 'left', 800); y += 24;
      y = wrapText(ctx, body, x, y, 440, 14, INK, 19, 500) + 18;
    }
  };
  column(left, 190); column(right, 680);
  drawButton(ctx, ui, 540, 676, 200, 48, 'Back  (Esc)', 'closeHelp', { primary: true, size: 17 });
}
function drawEndScreen(ctx, view) {
  const { state, ui } = view;
  const won = state.phase === 'won';
  ctx.fillStyle = won ? 'rgba(20,34,26,0.72)' : 'rgba(40,16,14,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#1a2029'; roundRect(ctx, 340, 170, 600, 430, 18); ctx.fill();
  ctx.strokeStyle = won ? GOLD : RED; ctx.lineWidth = 2.6; ctx.stroke();
  text(ctx, won ? (state.mapIdx === MAPS.length - 1 ? '★ THE BANNER IS YOURS ★' : '★ VICTORY ★') : 'THE BANNER FALLS', 640, 232, 40, won ? GOLD : RED, 'center', 800);
  text(ctx, state.map.name, 640, 276, 19, INK, 'center', 700);
  const heroes = livingUnits(state, 'player');
  const stats = [
    'Rounds fought: ' + state.round,
    'Foes defeated: ' + state.kills,
    'Heroes standing: ' + heroes.length + ' / 6' + (heroes.length ? '  (' + heroes.map((u) => CLASSES[u.cls].short).join(' ') + ')' : ''),
    'Campaign: ' + view.progressText,
  ];
  stats.forEach((line, i) => text(ctx, line, 640, 322 + i * 30, 17, DIM, 'center', 600));
  if (won && state.mapIdx < MAPS.length - 1) {
    drawButton(ctx, ui, 430, 466, 200, 54, '▶ Next Map', 'nextMap', { primary: true, size: 18 });
    drawButton(ctx, ui, 650, 466, 200, 54, '↻ Replay Map', 'replay', { size: 18 });
  } else {
    drawButton(ctx, ui, 430, 466, 200, 54, won ? '↻ Play Again' : '↻ Try Again', 'replay', { primary: true, size: 18 });
    drawButton(ctx, ui, 650, 466, 200, 54, 'Campaign Map', 'title', { size: 18 });
  }
  text(ctx, 'Enter: continue · Esc: campaign map', 640, 552, 13.5, DIM, 'center', 550);
}
export function drawScene(ctx, view) {
  const { state, ui } = view;
  ui.buttons = [];
  ctx.save();
  if (ui.shake > 0.2) ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  if (view.screen === 'title') { drawTitle(ctx, view); ctx.restore(); return; }
  drawBackdrop(ctx, view.now);
  for (let y = 0; y < state.map.h; y++) for (let x = 0; x < state.map.w; x++) drawTile(ctx, state.map, x, y, view.now);
  ctx.strokeStyle = '#556073'; ctx.lineWidth = 2.4;
  ctx.strokeRect(BOARD.x, BOARD.y, state.map.w * BOARD.tile, state.map.h * BOARD.tile);
  drawOverlays(ctx, view);
  const sorted = livingUnits(state).slice().sort((a, b) => {
    const va = ui.visualPos.get(a.id) || a, vb = ui.visualPos.get(b.id) || b;
    return va.y - vb.y;
  });
  for (const unit of sorted) drawUnit(ctx, view, unit, view.now);
  drawTopBar(ctx, view);
  drawPanel(ctx, view);
  drawBottomBar(ctx, view);
  drawEffects(ctx, view);
  if (view.screen === 'help') drawHelp(ctx, view);
  if (view.screen === 'victory' || view.screen === 'defeat') drawEndScreen(ctx, view);
  ctx.restore();
}
