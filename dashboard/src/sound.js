// A simple "ding" for new orders and alerts, so the dashboard can sit
// on a shop monitor and still get noticed. Browsers only allow sound
// after someone has tapped or clicked the page once, so the very
// first tap after opening the dashboard "unlocks" it.
let ctx = null;
let muted = false;
try {
  muted = localStorage.getItem('muted') === '1';
} catch (e) {}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem('muted', value ? '1' : '0');
  } catch (e) {}
}

export function unlockAudio() {
  try {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  } catch (e) {}
}

export function beep(times = 2) {
  if (muted || !ctx || ctx.state !== 'running') return;
  for (let i = 0; i < times; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const start = ctx.currentTime + i * 0.3;
    osc.start(start);
    osc.stop(start + 0.18);
  }
}
