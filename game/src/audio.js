// audio.js — synthesized WebAudio effects. No files, no network.
let ctx = null;
let enabled = true;

export function setSoundEnabled(on) {
  enabled = on;
}

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.15, delay = 0) {
  if (!enabled) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const g = ac.createGain();
  g.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export function playSound(name) {
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.06); break;
    case 'step': tone(220, 0.05, 'triangle', 0.04); break;
    case 'hit': noise(0.12, 0.18); tone(160, 0.12, 'square', 0.08, 70); break;
    case 'miss': tone(900, 0.16, 'sine', 0.06, 300); break;
    case 'boom': noise(0.45, 0.3); tone(90, 0.4, 'sine', 0.22, 40); break;
    case 'splash': noise(0.25, 0.1); tone(400, 0.2, 'sine', 0.05, 120); break;
    case 'down': tone(320, 0.3, 'triangle', 0.12, 80); break;
    case 'horn': tone(392, 0.18, 'sawtooth', 0.05); tone(523, 0.24, 'sawtooth', 0.05, null, 0.12); break;
    case 'round': tone(523, 0.12, 'triangle', 0.07); tone(784, 0.16, 'triangle', 0.07, null, 0.1); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, null, i * 0.14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.26, 'triangle', 0.1, null, i * 0.16)); break;
    default: break;
  }
}
