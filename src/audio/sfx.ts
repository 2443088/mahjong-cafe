/** Procedural sound effects: no audio files to ship or license. */
let ctx: AudioContext | null = null;
let enabled = true;
let master = 0.8;

export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is optional */ }
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function setVolume(v: number): void {
  master = Math.min(1, Math.max(0, v));
}

function noiseBurst(ms: number, freq: number, q: number, gain: number): void {
  if (!ctx || !enabled) return;
  const len = Math.floor((ctx.sampleRate * ms) / 1000);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain * master;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start();
}

function tone(freq: number, ms: number, gain: number, type: OscillatorType = 'sine', delay = 0): void {
  if (!ctx || !enabled) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain * master + 0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + ms / 1000 + 0.02);
}

export const sfx = {
  clack() { noiseBurst(70, 1900, 1.2, 0.9); tone(140, 90, 0.25, 'triangle'); },
  dice() { for (let i = 0; i < 7; i++) setTimeout(() => { noiseBurst(55, 1500 + i * 120, 1.4, 0.6); tone(120 + i * 18, 60, 0.12, 'triangle'); }, i * 150); },
  draw() { noiseBurst(40, 1200, 0.9, 0.35); },
  flower() { tone(880, 140, 0.12); tone(1175, 180, 0.1, 'sine', 0.07); },
  claim() { tone(523, 140, 0.16, 'triangle'); tone(784, 220, 0.16, 'triangle', 0.09); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 420, 0.14, 'triangle', i * 0.11)); },
  draw_game() { tone(220, 380, 0.14, 'sine'); },
  error() { tone(180, 160, 0.14, 'square'); },
};
