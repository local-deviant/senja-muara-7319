// Procedural WebAudio: every sound is synthesized, no audio files.
// Starts on the first user gesture; M mutes. Safe to call before init (no-op).

let ctx = null, master = null, muted = false, ambientNodes = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startAmbient();
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function noiseBuffer(seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) { // pinkish: integrate white noise
    const white = Math.sin(i * 12.9898) * 43758.5453 % 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 3.2;
  }
  return buf;
}
function startAmbient() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(3); src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const gain = ctx.createGain(); gain.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(); lfo.start();
  ambientNodes = { gain, filter };
}
export function setAmbientWeather(weatherId) {
  if (!ambientNodes) return;
  const map = { clear: [0.045, 380], overcast: [0.055, 460], rain: [0.11, 1500], fog: [0.03, 300] };
  const [vol, freq] = map[weatherId] || map.clear;
  ambientNodes.gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + 1.2);
  ambientNodes.filter.frequency.linearRampToValueAtTime(freq, ctx.currentTime + 1.2);
}

function tone(freq, dur, type = 'sine', vol = 0.18, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, freq, vol = 0.2, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(1);
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0); src.stop(t0 + dur + 0.02);
}

export function playEvent(type, data = {}) {
  if (!ctx || muted) return;
  switch (type) {
    case 'cast': noiseBurst(0.35, 900, 0.12); break;
    case 'plup': tone(420, 0.16, 'sine', 0.2, 140); noiseBurst(0.12, 700, 0.1); break;
    case 'jig': tone(660, 0.07, 'triangle', 0.06); break;
    case 'bite': tone(180, 0.14, 'sine', 0.3, 70); noiseBurst(0.2, 500, 0.22); break;
    case 'hook': tone(300, 0.2, 'triangle', 0.22, 620); noiseBurst(0.3, 600, 0.2); break;
    case 'leap': noiseBurst(0.4, 1100, 0.18); break;
    case 'reel': tone(1400 + (data.tension || 0) * 900, 0.03, 'square', 0.035); break;
    case 'creak': tone(95, 0.22, 'sawtooth', 0.05, 130); break;
    case 'snap': noiseBurst(0.1, 2400, 0.3); tone(900, 0.25, 'sawtooth', 0.08, 120); break;
    case 'miss': tone(320, 0.25, 'sine', 0.12, 180); break;
    case 'land': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.16, null, i * 0.09)); break;
    case 'coins': tone(1320, 0.09, 'square', 0.07); tone(1760, 0.14, 'square', 0.07, null, 0.07); break;
    case 'release': tone(587, 0.3, 'sine', 0.14, 880); noiseBurst(0.25, 800, 0.1, 0.1); break;
    case 'contract': [440, 554, 659, 880].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, null, i * 0.08)); break;
    case 'click': tone(880, 0.05, 'triangle', 0.07); break;
    case 'dayend': [392, 494, 587, 784].forEach((f, i) => tone(f, 0.6, 'sine', 0.14, null, i * 0.16)); break;
  }
}
