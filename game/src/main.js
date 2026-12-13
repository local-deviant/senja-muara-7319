// Browser bootstrap: canvas scaling, fixed-step loop, keyboard + mouse input,
// overlay routing, and the ?shot= deterministic screenshot mode.

import { createGame, step, beginCharge, releaseCast, jig, hookSet, tryNet,
  resolveCard, selectBait, buyGear, buyBait, retrieve, weatherId, WORLD } from './sim.js';
import { BAITS, GEAR } from './data.js';
import { drawScene } from './render.js';
import { shotFromQuery } from './shots.js';
import { initAudio, playEvent, toggleMute, setAmbientWeather } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let game = shotFromQuery(window.location.search) || createGame(seedFromQuery());
const shotMode = game.frozen;

function seedFromQuery() {
  const s = new URLSearchParams(window.location.search).get('seed');
  const n = s === null ? NaN : Number(s);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 20261213;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function render() {
  const scale = Math.min(canvas.width / WORLD.w, canvas.height / WORLD.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a1a24';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - WORLD.w * scale) / 2, (canvas.height - WORLD.h * scale) / 2);
  drawScene(ctx, game);
  if (status) {
    status.textContent = `${game.phase} · coins ${game.coins} · caught ${game.catchCount}` +
      (game.toast && game.toastT > 0 ? ` · ${game.toast}` : '');
  }
}

// ---- input ------------------------------------------------------------------
const input = { reeling: false, held: false };
let lastWeather = weatherId(game);

function press() {
  initAudio();
  if (shotMode) return;
  if (game.overlay) return;
  input.held = true;
  if (game.phase === 'aim') beginCharge(game);
  else if (game.phase === 'bite') hookSet(game);
  else if (game.phase === 'wait') jig(game);
  else if (game.phase === 'fight') { input.reeling = true; if (game.hooked && game.hooked.netReady) tryNet(game); }
}
function release() {
  input.held = false;
  input.reeling = false;
  if (shotMode || game.overlay) return;
  if (game.phase === 'charge') releaseCast(game);
}

canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); press(); });
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  game.aim = Math.min(1, Math.max(0, (x - 0.22) / 0.72));
});

const OVERLAY_KEYS = { t: 'shop', j: 'journal', c: 'contracts', h: 'help' };
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === ' ') e.preventDefault();
  if (e.repeat) return;
  initAudio();
  if (shotMode) return;
  if (key === 'm') { const muted = toggleMute(); game.toast = muted ? 'Sound off.' : 'Sound on.'; game.toastT = 2; return; }
  if (key === 'escape' || key === 'p') {
    game.overlay = game.overlay ? null : 'pause';
    input.reeling = false;
    return;
  }
  if (OVERLAY_KEYS[key]) {
    game.overlay = game.overlay === OVERLAY_KEYS[key] ? null : OVERLAY_KEYS[key];
    input.reeling = false;
    return;
  }
  if (game.overlay === 'shop') {
    const n = Number(key);
    if (n >= 1 && n <= 4) buyGear(game, GEAR[n - 1].id);
    else if (n >= 5 && n <= 9) buyBait(game, BAITS[n - 5].id);
    return;
  }
  if (game.overlay) return;
  if (key === ' ') press();
  else if (key === 'arrowleft' || key === 'a') game.aim = Math.max(0, game.aim - 0.07);
  else if (key === 'arrowright' || key === 'd') game.aim = Math.min(1, game.aim + 0.07);
  else if (key >= '1' && key <= '5') selectBait(game, BAITS[Number(key) - 1].id);
  else if (key === 'r') {
    if (game.phase === 'dayend') { game = createGame(game.seed + 1); lastWeather = weatherId(game); }
    else retrieve(game);
  }
  else if (game.phase === 'card') {
    if (key === 's') resolveCard(game, 'sell');
    else if (key === 'l') resolveCard(game, 'release');
    else if (key === 'k') resolveCard(game, 'keep');
  }
  else if (key === 'n' && game.phase === 'fight') tryNet(game);
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') release();
});

// Card buttons are clickable too (canvas coordinates of the three options).
canvas.addEventListener('click', (e) => {
  if (game.phase !== 'card' || shotMode) return;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / WORLD.w, rect.height / WORLD.h);
  const x = (e.clientX - rect.left - (rect.width - WORLD.w * scale) / 2) / scale;
  const y = (e.clientY - rect.top - (rect.height - WORLD.h * scale) / 2) / scale;
  if (y < 472 || y > 526) return;
  const choices = ['sell', 'release', 'keep'];
  for (let i = 0; i < 3; i++) {
    const bx = WORLD.w / 2 - 300 + 36 + i * 182;
    if (x >= bx && x <= bx + 168) resolveCard(game, choices[i]);
  }
});

// ---- loop: fixed 60 Hz sim, render each animation frame --------------------
let last = null, acc = 0;
function frame(now) {
  if (last === null) last = now;
  acc += Math.min(0.25, (now - last) / 1000);
  last = now;
  const dt = 1 / 60;
  while (acc >= dt) {
    step(game, dt, input);
    for (const ev of game.events) playEvent(ev.type, ev);
    acc -= dt;
  }
  const wid = weatherId(game);
  if (wid !== lastWeather) { lastWeather = wid; setAmbientWeather(wid); }
  render();
  window.requestAnimationFrame(frame);
}
render();
window.requestAnimationFrame(frame);

// Test/debug handle (also handy for curious players in the console).
window.__SENJA__ = { get game() { return game; }, press, release, input };
