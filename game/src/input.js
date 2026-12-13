// Mouse and keyboard translation. Converts browser events into canvas
// coordinates and named keys; main.js decides what they mean.
import { VIEW_W, VIEW_H, BOARD } from './render.js';

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}
export function tileAtPoint(point) {
  const x = Math.floor((point.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((point.y - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= 12 || y >= 9) return null;
  return { x, y };
}
export function attachInput(canvas, handlers) {
  canvas.addEventListener('pointermove', (event) => handlers.onHover(canvasPoint(canvas, event)));
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.focus();
    handlers.onClick(canvasPoint(canvas, event));
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(key)) event.preventDefault();
    handlers.onKey(key, event);
  });
}
export function cursorDeltaForKey(key) {
  switch (key) {
    case 'ArrowUp': case 'w': case 'W': return { dx: 0, dy: -1 };
    case 'ArrowDown': case 's': case 'S': return { dx: 0, dy: 1 };
    case 'ArrowLeft': case 'a': case 'A': return { dx: -1, dy: 0 };
    case 'ArrowRight': case 'd': case 'D': return { dx: 1, dy: 0 };
    default: return null;
  }
}
