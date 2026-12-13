// Campaign progress: four maps in order, unlocks kept in local storage.
import { MAPS } from './maps.js';
const KEY = 'ashen-banner-progress-v1';
export function loadProgress() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { unlocked: 1, cleared: [], ...JSON.parse(raw) };
  } catch { /* private mode: progress just does not persist */ }
  return { unlocked: 1, cleared: [] };
}
export function saveProgress(progress) {
  try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* ignore */ }
}
export function markCleared(progress, mapIdx) {
  if (!progress.cleared.includes(mapIdx)) progress.cleared.push(mapIdx);
  progress.unlocked = Math.max(progress.unlocked, Math.min(MAPS.length, mapIdx + 2));
  saveProgress(progress);
  return progress;
}
export function campaignSummary(progress) {
  return progress.cleared.length + ' / ' + MAPS.length + ' maps cleared';
}
