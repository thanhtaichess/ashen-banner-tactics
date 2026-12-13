// Synthesised WebAudio sounds: no audio files, everything is an oscillator
// envelope. M toggles mute; the context starts on the first user gesture.
let ctx = null;
let muted = false;
export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }
function ensureContext() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
export function playSound(name) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.06); break;
    case 'move': tone(220, 0.12, 'sine', 0.05, 330); break;
    case 'hit': tone(160, 0.16, 'square', 0.10, 70); tone(90, 0.2, 'sine', 0.14, 45); break;
    case 'crit': tone(880, 0.18, 'square', 0.10, 220); tone(1320, 0.22, 'triangle', 0.08, 440, 0.05); break;
    case 'miss': tone(520, 0.14, 'sine', 0.06, 240); break;
    case 'heal': tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.09); break;
    case 'buff': tone(440, 0.16, 'triangle', 0.08); tone(660, 0.2, 'triangle', 0.08, null, 0.08); break;
    case 'aoe': tone(110, 0.4, 'sawtooth', 0.12, 40); tone(60, 0.5, 'sine', 0.16, 30); break;
    case 'death': tone(300, 0.35, 'triangle', 0.10, 60); break;
    case 'turn': tone(392, 0.14, 'triangle', 0.08); tone(587, 0.18, 'triangle', 0.08, null, 0.1); break;
    case 'victory': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.13)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.1, null, i * 0.16)); break;
    case 'error': tone(180, 0.12, 'square', 0.06); break;
    default: break;
  }
}
export function unlockAudio() { ensureContext(); }
