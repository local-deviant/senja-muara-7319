// Canvas renderer for Senja di Muara Kaca. Everything is drawn procedurally:
// layered estuary silhouettes, gradient water with caustics, a bending rod,
// vector fish per species, and a readable HUD. Render never mutates the sim.

import { BAITS, SPECIES, GEAR, baitById, speciesById, gearById } from './data.js';
import { WORLD, waterY, tide, weather, weatherId, clockLabel, phaseLabel, gearTier } from './sim.js';
import { clamp, lerp } from './rng.js';

const W = WORLD.w, H = WORLD.h;
const FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';

// Sky / water palettes keyed by day-clock stops; lerped between stops.
const SKY = [
  { t: 0.0, top: '#2c3e5e', mid: '#7a6a8e', low: '#e8956d', sun: '#ffb37a', waterTop: '#2e5f6b', waterDeep: '#12333d', hill: '#33455c', mangrove: '#22382f' },
  { t: 0.16, top: '#5f9fc4', mid: '#a8cdd8', low: '#f6ddae', sun: '#ffe9b0', waterTop: '#3d8b96', waterDeep: '#17424e', hill: '#5b7d8c', mangrove: '#2e5240' },
  { t: 0.42, top: '#4a90c2', mid: '#9fd0dd', low: '#eaf3e2', sun: '#fff3c4', waterTop: '#35a0a4', waterDeep: '#14505c', hill: '#6b93a0', mangrove: '#33604a' },
  { t: 0.66, top: '#5b6fa8', mid: '#c98a7a', low: '#f7b267', sun: '#ffcf87', waterTop: '#35707e', waterDeep: '#14333f', hill: '#4a5570', mangrove: '#274236' },
  { t: 0.8, top: '#33254f', mid: '#8e4a63', low: '#f08a4b', sun: '#ff9e57', waterTop: '#2a5a68', waterDeep: '#102a36', hill: '#382f4e', mangrove: '#1d3329' },
  { t: 1.0, top: '#0d1530', mid: '#233258', low: '#3c4a72', sun: '#e8ecf5', waterTop: '#1b4250', waterDeep: '#081c26', hill: '#1a2440', mangrove: '#12261e' },
];
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
const css = (rgb, alpha = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
function mixRgb(a, b, t) { return a.map((v, i) => Math.round(lerp(v, b[i], t))); }
export function paletteAt(t) {
  let i = 0;
  while (i < SKY.length - 2 && t > SKY[i + 1].t) i++;
  const a = SKY[i], b = SKY[i + 1], f = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const out = {};
  for (const k of Object.keys(a)) {
    if (k === 't') continue;
    out[k + 'Rgb'] = mixRgb(hexRgb(a[k]), hexRgb(b[k]), f);
    out[k] = css(out[k + 'Rgb']);
  }
  return out;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(10,26,34,${alpha})`;
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}
function text(ctx, s, x, y, size, color = '#f4ead2', align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// Deterministic decorative scatter (stars, clouds, caustics) from a fixed table.
const scatter = (i, salt) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function drawScene(ctx, g) {
  const pal = paletteAt(g.time);
  const wy = waterY(g);
  const tick = g.tick;
  ctx.save();
  if (g.shake > 0) ctx.translate(Math.sin(tick * 1.7) * g.shake * 7, Math.cos(tick * 2.3) * g.shake * 5);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, wy);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.55, pal.mid); sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky; ctx.fillRect(-10, -10, W + 20, wy + 10);

  // Stars fade in at night
  const night = clamp((g.time - 0.78) / 0.16, 0, 1);
  if (night > 0) {
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = night * (0.35 + scatter(i, 3) * 0.65);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(scatter(i, 1) * W, scatter(i, 2) * wy * 0.7, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
  }

  // Sun / moon travelling its arc
  const sunT = clamp(g.time / 0.86, 0, 1);
  const sunX = lerp(180, 1120, sunT), sunY = wy - 40 - Math.sin(sunT * Math.PI) * 300;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  glow.addColorStop(0, pal.sun); glow.addColorStop(0.25, css(pal.sunRgb, 0.33)); glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, g.time > 0.88 ? 24 : 34, 0, 6.29); ctx.fill();
  if (g.time > 0.88) { ctx.fillStyle = pal.top; ctx.beginPath(); ctx.arc(sunX + 12, sunY - 6, 20, 0, 6.29); ctx.fill(); }

  // Clouds drift with the wind
  const wid = weatherId(g);
  const cloudAlpha = wid === 'clear' ? 0.34 : wid === 'fog' ? 0.18 : 0.62;
  for (let i = 0; i < 9; i++) {
    const cx = ((scatter(i, 5) * 1500 + tick * (0.14 + Math.abs(g.wind) * 0.5)) % 1500) - 110;
    const cy = 52 + scatter(i, 6) * 130, s = 0.5 + scatter(i, 7) * 0.75;
    ctx.fillStyle = wid === 'rain' || wid === 'overcast' ? `rgba(70,84,98,${cloudAlpha})` : `rgba(255,244,226,${cloudAlpha})`;
    for (const [ox, oy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [8, -14, 26]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * 1.5 * s, r * 0.62 * s, 0, 0, 6.29); ctx.fill();
    }
  }

  // Far hills + mangrove shore
  ctx.fillStyle = pal.hill;
  ctx.beginPath(); ctx.moveTo(0, wy);
  for (let x = 0; x <= W; x += 64) ctx.lineTo(x, wy - 66 - Math.sin(x * 0.004 + 1.4) * 44 - Math.sin(x * 0.011) * 16);
  ctx.lineTo(W, wy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.mangrove;
  ctx.beginPath(); ctx.moveTo(0, wy + 2);
  for (let x = 0; x <= W; x += 32) ctx.lineTo(x, wy - 16 - Math.abs(Math.sin(x * 0.02 + 0.6)) * 30);
  ctx.lineTo(W, wy + 2); ctx.closePath(); ctx.fill();
  // Mangrove crowns on the right bank
  for (let i = 0; i < 7; i++) {
    const x = 1010 + i * 42, y = wy - 26 - scatter(i, 9) * 26;
    ctx.strokeStyle = pal.mangrove; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, wy + 6); ctx.quadraticCurveTo(x + 4, y + 22, x, y); ctx.stroke();
    ctx.fillStyle = pal.mangrove;
    ctx.beginPath(); ctx.ellipse(x, y - 8, 34, 17, 0, 0, 6.29); ctx.fill();
  }

  // Water body
  const water = ctx.createLinearGradient(0, wy, 0, H);
  water.addColorStop(0, pal.waterTop); water.addColorStop(0.45, css(mixRgb(pal.waterTopRgb, hexRgb('#0d2c38'), 0.45)));
  water.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = water; ctx.fillRect(-10, wy, W + 20, H - wy + 10);

  // Sun glitter path on the surface
  ctx.save();
  ctx.globalAlpha = 0.2 * (1 - night * 0.6);
  for (let i = 0; i < 30; i++) {
    const y = wy + 6 + scatter(i, 11) * 120;
    const spread = 26 + (y - wy) * 0.9;
    const x = sunX + (scatter(i, 12) - 0.5) * spread * 2 + Math.sin(tick * 0.05 + i) * 6;
    ctx.fillStyle = pal.sun;
    ctx.fillRect(x, y, 14 + scatter(i, 13) * 30, 2.2);
  }
  ctx.restore();

  // Depth bands + caustic arcs
  ctx.save();
  for (let band = 1; band <= 3; band++) {
    const y = lerp(wy + 30, WORLD.floorY, band / 3.4);
    ctx.strokeStyle = 'rgba(190,235,230,0.10)'; ctx.lineWidth = 1;
    ctx.setLineDash([7, 9]); ctx.beginPath(); ctx.moveTo(320, y); ctx.lineTo(W - 8, y); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#bfeee6'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 34; i++) {
    const x = 330 + scatter(i, 21) * 930, y = wy + 26 + scatter(i, 22) * (H - wy - 60);
    const r = 12 + scatter(i, 23) * 30, a = Math.sin(tick * 0.02 + i * 1.7) * 0.35;
    ctx.beginPath(); ctx.arc(x, y, r, a, a + 1.5); ctx.stroke();
  }
  ctx.restore();

  // Rocky snag reef, exposed at low tide
  const reefY = WORLD.floorY - 6 + tide(g) * 22;
  ctx.fillStyle = 'rgba(38,44,52,0.9)';
  for (const [x, w, h] of [[392, 90, 44], [462, 64, 30], [1090, 120, 52], [1180, 80, 34]]) {
    ctx.beginPath();
    ctx.moveTo(x, WORLD.floorY + 6); ctx.lineTo(x + w * 0.3, reefY - h); ctx.lineTo(x + w * 0.62, reefY - h * 0.72);
    ctx.lineTo(x + w, WORLD.floorY + 6); ctx.closePath(); ctx.fill();
  }
  text(ctx, 'snag reef', 436, reefY - 52, 12, 'rgba(220,240,235,0.55)', 'center', 600);

  drawShadows(ctx, g, wy);
  drawDock(ctx, g, wy, pal);
  drawLineAndLure(ctx, g, wy);
  if (g.hooked) drawHooked(ctx, g, wy);
  drawParticles(ctx, g);
  drawWeatherFx(ctx, g, wy);
  ctx.restore();

  drawHud(ctx, g, pal);
  if (g.overlay) drawOverlay(ctx, g);
  if (g.phase === 'card' && g.card) drawCard(ctx, g);
  if (g.phase === 'dayend' && g.score) drawDayEnd(ctx, g);
}

function drawShadows(ctx, g, wy) {
  const vis = weather(g).shadow;
  for (const s of g.shadows) {
    const sp = speciesById(s.species);
    const nearLure = g.lure && Math.hypot(g.lure.x - s.x, g.lure.y - s.y) < 190;
    const alpha = clamp((0.24 + s.interest * 0.5 + (nearLure ? 0.22 : 0)) * vis + (sp.body.glow ? 0.25 : 0), 0.06, 0.92);
    const isBiter = g.phase === 'bite' && g.biteFish === s;
    drawFish(ctx, s.x, s.y, sp, s.dir, g.tick * 0.09 + s.phase, isBiter ? 1 : alpha, s.size, !isBiter);
    if (s.interest > 0.55 && g.phase === 'wait') {
      text(ctx, '?', s.x, s.y - 30, 17, 'rgba(255,226,160,0.95)', 'center', 800);
    }
  }
}

// Procedural vector fish: body from the species recipe, animated tail and fins.
export function drawFish(ctx, x, y, sp, dir, t, alpha = 1, scale = 1, shadowy = false) {
  const b = sp.body, len = b.len * scale, deep = len * b.deep;
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  const wag = Math.sin(t * 3.2) * len * 0.05;
  if (b.glow) {
    const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.75);
    gl.addColorStop(0, 'rgba(140,255,235,0.5)'); gl.addColorStop(1, 'transparent');
    ctx.fillStyle = gl; ctx.fillRect(-len, -len * 0.7, len * 2, len * 1.4);
  }
  // Tail
  ctx.fillStyle = shadowy ? 'rgba(10,32,42,0.85)' : b.fin;
  ctx.beginPath();
  const tx = -len * 0.5;
  if (b.tail === 'fork' || b.tail === 'sickle') {
    ctx.moveTo(tx + 4, 0); ctx.lineTo(tx - len * 0.24, -deep * 0.62 + wag); ctx.lineTo(tx - len * 0.13, wag * 0.4);
    ctx.lineTo(tx - len * 0.24, deep * 0.62 + wag); ctx.closePath();
  } else if (b.tail === 'whip') {
    ctx.moveTo(tx + 4, -3); ctx.quadraticCurveTo(tx - len * 0.4, wag * 2, tx - len * 0.62, wag * 3);
    ctx.lineTo(tx - len * 0.6, wag * 3 + 4); ctx.quadraticCurveTo(tx - len * 0.38, wag * 2 + 4, tx + 4, 3); ctx.closePath();
  } else if (b.tail === 'ribbon') {
    ctx.moveTo(tx + 6, -deep * 0.32); ctx.quadraticCurveTo(tx - len * 0.22, wag * 1.8 - deep * 0.1, tx - len * 0.38, wag * 2.6);
    ctx.quadraticCurveTo(tx - len * 0.2, wag * 1.6 + deep * 0.12, tx + 6, deep * 0.32); ctx.closePath();
  } else {
    ctx.moveTo(tx + 4, 0); ctx.quadraticCurveTo(tx - len * 0.26, -deep * 0.55 + wag, tx - len * 0.2, wag);
    ctx.quadraticCurveTo(tx - len * 0.26, deep * 0.55 + wag, tx + 4, 0); ctx.closePath();
  }
  ctx.fill();
  // Body
  const grad = ctx.createLinearGradient(0, -deep / 2, 0, deep / 2);
  if (shadowy) { grad.addColorStop(0, 'rgba(12,38,50,0.92)'); grad.addColorStop(1, 'rgba(20,58,72,0.92)'); }
  else { grad.addColorStop(0, b.back); grad.addColorStop(0.55, b.stripe); grad.addColorStop(1, b.belly); }
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (b.ray) {
    ctx.moveTo(len * 0.52, 0);
    ctx.quadraticCurveTo(len * 0.1, -deep * 1.15 + wag * 0.6, -len * 0.42, -deep * 0.2);
    ctx.quadraticCurveTo(-len * 0.2, deep * 0.5, len * 0.52, 0);
  } else {
    ctx.moveTo(len * 0.52, 0);
    ctx.quadraticCurveTo(len * 0.18, -deep * 0.58, -len * 0.28, -deep * 0.3 + wag * 0.5);
    ctx.quadraticCurveTo(-len * 0.5, wag * 0.7, -len * 0.28, deep * 0.3 + wag * 0.5);
    ctx.quadraticCurveTo(len * 0.18, deep * 0.58, len * 0.52, 0);
  }
  ctx.closePath(); ctx.fill();
  if (!shadowy) {
    // Dorsal + pectoral fins, gill, eye, mouth
    ctx.fillStyle = b.fin;
    ctx.beginPath(); ctx.moveTo(-len * 0.05, -deep * 0.42);
    ctx.quadraticCurveTo(len * 0.08, -deep * 0.85, len * 0.24, -deep * 0.4); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(len * 0.16, deep * 0.18); ctx.rotate(0.7 + Math.sin(t * 4) * 0.25);
    ctx.beginPath(); ctx.ellipse(0, deep * 0.16, len * 0.05, deep * 0.24, 0, 0, 6.29); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(20,40,50,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(len * 0.3, 0, deep * 0.34, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#12222c';
    ctx.beginPath(); ctx.arc(len * 0.4, -deep * 0.12, Math.max(2.4, len * 0.028), 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(len * 0.41, -deep * 0.16, 1.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,50,0.5)';
    ctx.beginPath(); ctx.arc(len * 0.47, deep * 0.05, len * 0.045, 0.4, 2.2); ctx.stroke();
    if (b.spots) {
      ctx.fillStyle = 'rgba(90,64,20,0.55)';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.3 + scatter(i, 31) * len * 0.65, (scatter(i, 32) - 0.5) * deep * 0.7, 3 + scatter(i, 33) * 4, 0, 6.29);
        ctx.fill();
      }
    }
    if (b.whiskers) {
      ctx.strokeStyle = 'rgba(30,44,52,0.8)'; ctx.lineWidth = 2;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(len * 0.48, deep * 0.08 * s);
        ctx.quadraticCurveTo(len * 0.66, deep * 0.3 * s, len * 0.6, deep * 0.55 * s); ctx.stroke();
      }
    }
    if (b.threads) {
      ctx.strokeStyle = 'rgba(247,220,150,0.85)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(len * 0.2, deep * 0.3);
        ctx.quadraticCurveTo(len * 0.05, deep * (0.7 + i * 0.16), -len * 0.12, deep * (0.95 + i * 0.2) + Math.sin(t * 3 + i) * 4);
        ctx.stroke();
      }
    }
    if (b.shine) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(len * 0.05, -deep * 0.2, len * 0.3, deep * 0.13, -0.12, 0, 6.29); ctx.fill();
    }
  }
  ctx.restore();
}

function drawDock(ctx, g, wy, pal) {
  const deckY = WORLD.deckY;
  // Pilings into the water (the snag hazard near the dock)
  for (const x of [52, 150, 246, 318]) {
    ctx.fillStyle = '#4a3826';
    ctx.fillRect(x, deckY - 4, 17, WORLD.floorY - deckY + 8);
    ctx.fillStyle = 'rgba(255,220,170,0.16)';
    ctx.fillRect(x, deckY - 4, 4, WORLD.floorY - deckY + 8);
    ctx.strokeStyle = 'rgba(200,240,235,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x + 8, wy + 3, 22 + Math.sin(g.tick * 0.04 + x) * 4, 5, 0, 0, 6.29); ctx.stroke();
  }
  // Deck planks
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#7a5a38' : '#86643f';
    ctx.fillRect(-6 + i * 40, deckY, 38, 15);
    ctx.fillStyle = 'rgba(40,26,14,0.5)';
    ctx.fillRect(-6 + i * 40, deckY + 13, 38, 2);
  }
  ctx.fillStyle = '#5d4429'; ctx.fillRect(-6, deckY + 15, 356, 9);
  // Crates, basket, lantern post with wind flag
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(38, deckY - 42, 52, 42);
  ctx.strokeStyle = '#5d4429'; ctx.lineWidth = 3; ctx.strokeRect(38, deckY - 42, 52, 42);
  ctx.beginPath(); ctx.moveTo(38, deckY - 42); ctx.lineTo(90, deckY); ctx.moveTo(90, deckY - 42); ctx.lineTo(38, deckY); ctx.stroke();
  ctx.fillStyle = '#a97e4c';
  ctx.beginPath(); ctx.moveTo(108, deckY); ctx.lineTo(116, deckY - 30); ctx.lineTo(152, deckY - 30); ctx.lineTo(160, deckY); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(112 + i * 2, deckY - 8 - i * 9); ctx.lineTo(156 - i * 2, deckY - 8 - i * 9); ctx.stroke(); }
  if (g.catchCount > 0) { // fish tails poking out of the basket
    ctx.fillStyle = '#9fc4c9';
    for (let i = 0; i < Math.min(4, g.catchCount); i++) {
      ctx.save(); ctx.translate(122 + i * 9, deckY - 32); ctx.rotate(-0.5 + i * 0.3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-7, -16); ctx.lineTo(5, -13); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  ctx.fillStyle = '#4a3826'; ctx.fillRect(178, deckY - 128, 7, 128);
  const lampGlow = clamp((g.time - 0.6) / 0.25, 0, 1);
  if (lampGlow > 0) {
    const gl = ctx.createRadialGradient(182, deckY - 138, 2, 182, deckY - 138, 90);
    gl.addColorStop(0, `rgba(255,196,110,${0.75 * lampGlow})`); gl.addColorStop(1, 'transparent');
    ctx.fillStyle = gl; ctx.fillRect(92, deckY - 228, 180, 180);
  }
  ctx.fillStyle = '#2c2c34'; ctx.fillRect(170, deckY - 152, 24, 28);
  ctx.fillStyle = lampGlow > 0.1 ? '#ffd98a' : '#8fa3ad'; ctx.fillRect(175, deckY - 147, 14, 18);
  // Wind flag: direction + strength at a glance
  const flagWave = Math.sin(g.tick * 0.22) * (3 + Math.abs(g.wind) * 7);
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(185, deckY - 126);
  ctx.quadraticCurveTo(185 + g.wind * 52, deckY - 122 + flagWave, 185 + g.wind * 78, deckY - 116 + flagWave * 1.4);
  ctx.quadraticCurveTo(185 + g.wind * 40, deckY - 110, 185, deckY - 108);
  ctx.closePath(); ctx.fill();
  drawAngler(ctx, g, deckY);
}

function rodTip(g) {
  const deckY = WORLD.deckY;
  const tension = g.hooked ? g.hooked.tension : g.phase === 'charge' ? g.charge * 0.5 : 0.08;
  const bend = clamp(tension, 0, 1.1);
  const baseX = 252, baseY = deckY - 74;
  const tipX = baseX + 118 - bend * 34 + (g.phase === 'charge' ? -g.charge * 26 : 0);
  const tipY = baseY - 96 + bend * 52 + (g.phase === 'charge' ? g.charge * 30 : 0);
  return { baseX, baseY, tipX, tipY, bend };
}

function drawAngler(ctx, g, deckY) {
  const x = 238, feet = deckY;
  const lean = g.hooked ? g.hooked.tension * 9 : g.phase === 'charge' ? -g.charge * 6 : Math.sin(g.tick * 0.02) * 1.6;
  ctx.save(); ctx.translate(x, feet);
  // Legs + boots
  ctx.strokeStyle = '#33404f'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-13, -4); ctx.moveTo(2, -52); ctx.lineTo(16, -4); ctx.stroke();
  ctx.fillStyle = '#22303c';
  ctx.fillRect(-24, -7, 20, 7); ctx.fillRect(8, -7, 21, 7);
  // Coat body leaning into the fight
  ctx.save(); ctx.translate(0, -52); ctx.rotate(lean * 0.011);
  const coat = ctx.createLinearGradient(0, -64, 0, 4);
  coat.addColorStop(0, '#d97b3f'); coat.addColorStop(1, '#b85a2c');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-15, 4); ctx.quadraticCurveTo(-19, -38, -9, -58); ctx.lineTo(13, -58);
  ctx.quadraticCurveTo(20, -30, 16, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a4520'; ctx.fillRect(-16, -16, 33, 6); // belt
  // Head + wide hat
  ctx.fillStyle = '#c98a5e';
  ctx.beginPath(); ctx.arc(3, -70, 12.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.ellipse(3, -79, 25, 6.5, -0.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(3, -80, 13, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#b85a2c'; ctx.fillRect(-10, -84, 26, 5);
  // Arms to the rod grip
  ctx.strokeStyle = '#c96a34'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(8, -48); ctx.quadraticCurveTo(24, -38, 30, -24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -44); ctx.quadraticCurveTo(16, -30, 20, -16); ctx.stroke();
  ctx.fillStyle = '#c98a5e';
  ctx.beginPath(); ctx.arc(30, -23, 5.5, 0, 6.29); ctx.arc(20, -15, 5.5, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.restore();
  // Rod: quadratic curve bending with tension
  const { baseX, baseY, tipX, tipY, bend } = rodTip(g);
  ctx.strokeStyle = '#5d3d22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(baseX - 16, baseY + 14); ctx.lineTo(baseX, baseY); ctx.stroke();
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + 74, baseY - 88 + bend * 30, tipX, tipY); ctx.stroke();
  // Reel
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath(); ctx.arc(baseX + 8, baseY + 8, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8a6d2a';
  ctx.beginPath(); ctx.arc(baseX + 8, baseY + 8, 3.4, 0, 6.29); ctx.fill();
  if (g.phase === 'charge') { // aim arc preview
    ctx.save();
    ctx.strokeStyle = 'rgba(255,232,180,0.65)'; ctx.lineWidth = 2.4; ctx.setLineDash([2, 9]);
    ctx.beginPath();
    const reach = gearTier(g, 'rod').reach;
    const tx = WORLD.dockX + 90 + clamp(g.charge, 0.08, 1) * reach * 820 * (0.55 + g.aim * 0.55) + g.wind * 90;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const px = lerp(tipX, clamp(tx, 350, 1252), t);
      const py = lerp(tipY, waterY(g), t) - Math.sin(t * Math.PI) * (150 + g.aim * 90);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.restore();
  }
}

function drawLineAndLure(ctx, g, wy) {
  const { tipX, tipY } = rodTip(g);
  let end = null;
  if (g.lure) end = { x: g.lure.x, y: g.lure.y };
  else if (g.hooked) {
    const h = g.hooked, sp = speciesById(h.species);
    const leapY = h.state === 'leap' ? wy - 14 - Math.sin(clamp(h.leapT, 0, 1) * Math.PI) * 118 : h.y;
    const dir = h.state === 'run' ? 1 : -1;
    end = { x: h.x + dir * sp.body.len * 0.44, y: leapY - 4 };
  }
  else if (g.phase === 'aim' || g.phase === 'charge') end = { x: tipX + 6, y: tipY + 34 + Math.sin(g.tick * 0.05) * 3 };
  if (!end) return;
  const tension = g.hooked ? g.hooked.tension : 0.25;
  const sag = clamp(46 - tension * 52, 2, 46);
  ctx.strokeStyle = tension > 0.8 ? 'rgba(255,120,90,0.95)' : 'rgba(240,248,245,0.85)';
  ctx.lineWidth = tension > 0.8 ? 2.2 : 1.6;
  ctx.beginPath(); ctx.moveTo(tipX, tipY);
  ctx.quadraticCurveTo((tipX + end.x) / 2, Math.max(tipY, end.y) + sag * 0.4, end.x, end.y);
  ctx.stroke();
  if (g.lure) {
    const bait = baitById(g.baitId);
    const { x, y } = g.lure;
    if (bait.depth < 0.2 || g.phase === 'cast') { // bobber
      ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(x, Math.min(y, wy) - 2, 7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f6f1e3'; ctx.beginPath(); ctx.arc(x, Math.min(y, wy) - 2, 7, 0, Math.PI); ctx.fill();
    }
    // The bait itself
    ctx.save(); ctx.translate(x, y);
    if (bait.id === 'bread') { ctx.fillStyle = '#e9d8a6'; rr(ctx, -8, -5, 16, 10, 4); ctx.fill(); }
    else if (bait.id === 'worm') {
      ctx.strokeStyle = '#c96f5e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-9, 2);
      ctx.quadraticCurveTo(-3, -6 + Math.sin(g.tick * 0.2) * 2, 3, 2);
      ctx.quadraticCurveTo(7, 7, 11, 0); ctx.stroke();
    } else if (bait.id === 'shrimp') {
      ctx.strokeStyle = '#f2a65a'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0.6, 4.6); ctx.stroke();
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-4 + i * 4, 6); ctx.lineTo(-7 + i * 4, 12); ctx.stroke(); }
    } else if (bait.id === 'spoon') {
      ctx.rotate(Math.sin(g.tick * 0.16) * 0.7);
      const grad = ctx.createLinearGradient(-10, 0, 10, 0);
      grad.addColorStop(0, '#b87333'); grad.addColorStop(0.5, '#ffd98a'); grad.addColorStop(1, '#b87333');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 5.5, 0, 0, 6.29); ctx.fill();
    } else if (bait.id === 'glow') {
      const gl = ctx.createRadialGradient(0, 0, 1, 0, 0, 30);
      gl.addColorStop(0, 'rgba(150,255,230,0.95)'); gl.addColorStop(1, 'transparent');
      ctx.fillStyle = gl; ctx.fillRect(-30, -30, 60, 60);
      ctx.fillStyle = '#d8fff4'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 4.5, 0.5, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    if (g.phase === 'bite') {
      const pulse = 1 + Math.sin(g.tick * 0.55) * 0.12;
      ctx.save(); ctx.translate(x, wy - 58); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#e4572e'; rr(ctx, -74, -24, 148, 46, 12); ctx.fill();
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
      text(ctx, 'STRIKE!', 0, -6, 27, '#fff7e0', 'center', 900);
      text(ctx, 'click / SPACE now', 0, 14, 13, '#ffe2b0', 'center', 700);
      ctx.restore();
      // Hook window ring draining
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, wy - 58, 86, -Math.PI / 2, -Math.PI / 2 + clamp(g.biteTimer / 0.55, 0, 1) * 6.29); ctx.stroke();
    }
  }
}

function drawHooked(ctx, g, wy) {
  const h = g.hooked, sp = speciesById(h.species);
  const leaping = h.state === 'leap';
  const leapArc = leaping ? Math.sin(clamp(h.leapT, 0, 1) * Math.PI) : 0;
  const y = leaping ? wy - 14 - leapArc * 118 : h.y;
  const dir = h.state === 'run' ? 1 : -1;
  ctx.save();
  if (leaping) { ctx.translate(h.x, y); ctx.rotate(-0.55 + h.leapT * 1.15); ctx.translate(-h.x, -y); }
  const scale = 0.85 + Math.min(0.75, h.kg / sp.kg[1] * 0.8);
  drawFish(ctx, h.x, y, sp, dir, g.tick * 0.14, 1, scale, false);
  ctx.restore();
  if (leaping) text(ctx, 'IT LEAPS — EASE OFF!', h.x, y - 64, 19, '#ffd98a', 'center', 900);
  if (h.state === 'dive' && h.dist < 260) text(ctx, 'DIVING FOR THE PILINGS!', h.x, h.y - 52, 16, '#ffb09a', 'center', 800);
  // Net zone marker near the dock
  const netX = WORLD.dockX + gearTier(g, 'net').window + 60;
  ctx.save();
  ctx.strokeStyle = h.netReady ? 'rgba(140,255,190,0.95)' : 'rgba(190,235,230,0.3)';
  ctx.lineWidth = h.netReady ? 3 : 1.6; ctx.setLineDash([6, 7]);
  ctx.beginPath(); ctx.moveTo(netX, wy + 8); ctx.lineTo(netX, WORLD.floorY - 10); ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, h.netReady ? 'NET! click / SPACE' : 'net zone', netX, wy + 24, 14, h.netReady ? '#a9ffc9' : 'rgba(210,240,235,0.6)', 'center', 800);
  ctx.restore();
}

function drawParticles(ctx, g) {
  ctx.fillStyle = 'rgba(225,248,250,0.9)';
  for (const p of g.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(205,242,240,0.5)'; ctx.lineWidth = 1.8;
  for (const r of g.ripples) {
    ctx.globalAlpha = clamp(0.75 - r.t * 0.6, 0, 0.75);
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 2, r.r, r.r * 0.24, 0, 0, 6.29); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawWeatherFx(ctx, g, wy) {
  const wid = weatherId(g);
  if (wid === 'rain') {
    ctx.strokeStyle = 'rgba(190,225,245,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (scatter(i, 41) * 1400 + g.tick * (2.2 + g.wind * 3)) % 1400 - 60;
      const y = (scatter(i, 42) * 900 + g.tick * 13) % 860 - 30;
      ctx.moveTo(x, y); ctx.lineTo(x - 5 - g.wind * 9, y + 17);
    }
    ctx.stroke();
    for (let i = 0; i < 26; i++) {
      const x = 330 + scatter(i, 43) * 930;
      const ph = (g.tick * 0.045 + scatter(i, 44)) % 1;
      ctx.strokeStyle = `rgba(205,242,240,${0.5 - ph * 0.5})`;
      ctx.beginPath(); ctx.ellipse(x, wy + 4 + scatter(i, 45) * 26, 4 + ph * 15, 1.6 + ph * 4, 0, 0, 6.29); ctx.stroke();
    }
  }
  if (wid === 'fog') {
    for (let i = 0; i < 6; i++) {
      const y = wy - 90 + i * 42;
      const x = ((g.tick * 0.24 + i * 260) % 1600) - 320;
      const grad = ctx.createLinearGradient(x, 0, x + 620, 0);
      grad.addColorStop(0, 'transparent'); grad.addColorStop(0.5, 'rgba(226,238,240,0.30)'); grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad; ctx.fillRect(x, y, 620, 52);
    }
  }
}

// ---- HUD -------------------------------------------------------------------
const PROMPTS = {
  aim: 'Hold CLICK / SPACE to charge the cast · ← → aim · 1–5 bait · T shop · J journal · C contracts',
  charge: 'Release to cast — the red zone flies wild!',
  cast: '…',
  wait: 'Click / SPACE to jig · watch the shadows · R reel in',
  bite: 'STRIKE! Click / SPACE inside the ring!',
  fight: 'Hold CLICK / SPACE to reel · release to ease tension · net when it glows green',
  card: 'Choose: S sell · L release for luck · K keep for market',
  dayend: 'Press R for a new day',
};

function drawHud(ctx, g, pal) {
  // Title + day clock, top-left
  panel(ctx, 14, 12, 330, 78);
  text(ctx, 'SENJA DI MUARA KACA', 28, 34, 21, '#ffd98a', 'left', 900);
  text(ctx, 'the glass estuary · one day of fishing', 28, 56, 13, '#cfe3da');
  const dayFrac = clamp(g.time, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, 28, 68, 300, 8, 4); ctx.fill();
  const grad = ctx.createLinearGradient(28, 0, 328, 0);
  grad.addColorStop(0, '#f2a65a'); grad.addColorStop(0.55, '#ffe9b0'); grad.addColorStop(0.85, '#f08a4b'); grad.addColorStop(1, '#5b6fa8');
  ctx.fillStyle = grad; rr(ctx, 28, 68, 300 * dayFrac, 8, 4); ctx.fill();
  ctx.fillStyle = '#fff7e0'; ctx.beginPath(); ctx.arc(28 + 300 * dayFrac, 72, 6, 0, 6.29); ctx.fill();

  // Conditions, top-center
  panel(ctx, 362, 12, 430, 78);
  text(ctx, `${clockLabel(g)}  ·  ${phaseLabel(g)}`, 382, 34, 20, '#f4ead2', 'left', 800);
  const tideVal = tide(g);
  text(ctx, `Tide ${tideVal > 0.35 ? 'high ▲' : tideVal < -0.35 ? 'low ▼' : 'turning ◆'}`, 382, 58, 14.5, '#a9d8d2');
  text(ctx, weather(g).label, 512, 58, 14.5, '#a9d8d2');
  const windTxt = Math.abs(g.wind) < 0.12 ? 'calm' : g.wind > 0 ? 'wind →' : '← wind';
  text(ctx, windTxt, 632, 58, 14.5, '#ffd9a0');
  // Tide gauge
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, 700, 24, 72, 10, 5); ctx.fill();
  ctx.fillStyle = '#6fd3c9'; rr(ctx, 700, 24, 72 * (tideVal * 0.5 + 0.5), 10, 5); ctx.fill();
  text(ctx, 'tide', 736, 46, 11, '#9fc4c9', 'center');
  text(ctx, `Luck ${'★'.repeat(g.luck)}${'☆'.repeat(Math.max(0, 3 - g.luck))}`, 700, 66, 13, '#ffe9a8');

  // Coins + catch tally, top-right of centre block
  panel(ctx, 808, 12, 218, 78);
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(836, 36, 11, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a87c1e'; ctx.beginPath(); ctx.arc(836, 36, 7.5, 0, 6.29); ctx.fill();
  text(ctx, `${g.coins} coins`, 854, 37, 20, '#ffe9a8', 'left', 800);
  text(ctx, `Caught ${g.catchCount} · sold ${g.soldValue}c · released ${g.released}`, 824, 64, 12, '#cfe3da');

  // Contracts, right rail
  panel(ctx, 1042, 12, 224, 150);
  text(ctx, 'MARKET CONTRACTS', 1154, 32, 13.5, '#ffd98a', 'center', 900);
  g.contracts.forEach((c, i) => {
    const y = 58 + i * 34;
    const got = c.kind === 'weight' ? c.got.toFixed(1) : Math.floor(c.got);
    text(ctx, c.done ? '✓' : '○', 1058, y, 15, c.done ? '#8fe6ae' : '#cfe3da');
    wrapText(ctx, c.text, 1078, y - 7, 176, 12.5, c.done ? '#8fe6ae' : '#f4ead2');
    text(ctx, `${got}/${c.need} · +${c.reward}c`, 1078, y + 11, 11.5, '#9fc4c9');
  });

  // Bait bar, bottom-left
  BAITS.forEach((b, i) => {
    const x = 14 + i * 104, y = H - 92;
    const selected = g.baitId === b.id, stock = g.baitStock[b.id] ?? 0;
    ctx.fillStyle = selected ? 'rgba(122,74,26,0.92)' : 'rgba(10,26,34,0.78)';
    rr(ctx, x, y, 96, 56, 10); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd98a' : 'rgba(255,214,150,0.3)';
    ctx.lineWidth = selected ? 2.4 : 1.1; ctx.stroke();
    text(ctx, `${i + 1} ${b.short}`, x + 48, y + 17, 14.5, stock > 0 ? '#f4ead2' : '#7d8b90', 'center', 800);
    text(ctx, b.reusable ? `lure ×${stock}` : `×${stock}`, x + 48, y + 38, 12.5, stock > 0 ? '#a9d8d2' : '#c96f5e', 'center');
  });
  text(ctx, baitById(g.baitId).blurb, 14, H - 104, 13, 'rgba(244,234,210,0.9)');

  // Gear summary, bottom-right
  panel(ctx, 1036, H - 92, 230, 56, 0.7);
  text(ctx, GEAR.map((gear) => `${gear.name === 'Landing net' ? 'Net' : gear.name}${'●'.repeat(g.gear[gear.id] + 1)}${'○'.repeat(2 - g.gear[gear.id])}`).join('  '),
    1151, H - 72, 12, '#cfe3da', 'center', 700);
  text(ctx, 'T shop · J journal · C contracts · H help · M mute', 1151, H - 50, 10.5, '#9fc4c9', 'center');

  // Cast meter
  if (g.phase === 'charge' || g.phase === 'aim') {
    const x = 560, y = H - 92, w = 330;
    panel(ctx, x - 14, y - 12, w + 28, 68, 0.72);
    text(ctx, 'CAST POWER', x + w / 2, y + 2, 12.5, '#ffd98a', 'center', 900);
    const grad2 = ctx.createLinearGradient(x, 0, x + w, 0);
    grad2.addColorStop(0, '#6fd3c9'); grad2.addColorStop(0.62, '#a8d86f'); grad2.addColorStop(0.85, '#f2c14e'); grad2.addColorStop(1, '#e4572e');
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y + 14, w, 16, 8); ctx.fill();
    if (g.phase === 'charge') { ctx.fillStyle = grad2; rr(ctx, x, y + 14, w * g.charge, 16, 8); ctx.fill(); }
    ctx.fillStyle = '#e4572e'; ctx.fillRect(x + w * 0.93, y + 11, 2.4, 22);
    text(ctx, g.phase === 'charge' && g.charge > 0.93 ? 'WILD!' : 'aim ' + '◂'.repeat(1) + ' ' + Math.round(g.aim * 100) + '% ' + '▸',
      x + w / 2, y + 42, 12.5, '#cfe3da', 'center');
  }

  // Tension + stamina duel meter
  if (g.phase === 'fight' && g.hooked) {
    const h = g.hooked, x = 548, y = H - 126, w = 336;
    panel(ctx, x - 16, y - 16, w + 32, 84, 0.82);
    const sp = speciesById(h.species);
    text(ctx, `${sp.name} · ${h.kg.toFixed(2)} kg · ${Math.round(h.dist / 12)} m out`, x + w / 2, y, 15, '#f4ead2', 'center', 800);
    const line = gearTier(g, 'line').strength + gearTier(g, 'rod').forgive;
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y + 14, w, 18, 9); ctx.fill();
    const zones = [[0, 0.18, '#5b7d8c'], [0.18, 0.62, '#57b06a'], [0.62, 0.8, '#f2c14e'], [0.8, 1.0, '#e4572e']];
    for (const [a, b, c] of zones) { ctx.fillStyle = c; ctx.globalAlpha = 0.55; ctx.fillRect(x + w * a, y + 14, w * (b - a), 18); }
    ctx.globalAlpha = 1;
    const tx = x + w * clamp(h.tension / 1.15, 0, 1);
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.moveTo(tx, y + 34); ctx.lineTo(tx - 7, y + 44); ctx.lineTo(tx + 7, y + 44); ctx.closePath(); ctx.fill();
    ctx.fillRect(tx - 1.6, y + 12, 3.2, 22);
    text(ctx, 'slack', x + 4, y + 44, 11, '#9fc4c9');
    text(ctx, 'TENSION', x + w / 2, y + 44, 12, '#ffd98a', 'center', 900);
    text(ctx, `snap ≥ ${line.toFixed(2)}`, x + w - 4, y + 44, 11, '#ffb09a', 'right');
    // Fish stamina
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x, y + 54, w, 9, 4); ctx.fill();
    ctx.fillStyle = '#6fd3c9'; rr(ctx, x, y + 54, w * clamp(h.stamina / h.staminaMax, 0, 1), 9, 4); ctx.fill();
    text(ctx, 'fish stamina', x + w + 8, y + 58, 11, '#9fc4c9');
  }

  // Prompt + toast
  ctx.fillStyle = 'rgba(8,20,28,0.72)';
  rr(ctx, W / 2 - 470, H - 32, 940, 26, 13); ctx.fill();
  text(ctx, PROMPTS[g.phase] || '', W / 2, H - 19, 14, '#f4ead2', 'center', 700);
  if (g.toast && g.toastT > 0) {
    ctx.globalAlpha = clamp(g.toastT / 0.8, 0, 1);
    panel(ctx, W / 2 - 360, 104, 720, 38, 0.85);
    text(ctx, g.toast, W / 2, 123, 16, '#ffe9c9', 'center', 700);
    ctx.globalAlpha = 1;
  }
}

function wrapText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px ${FONT}`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const testLine = line ? line + ' ' + word : word;
    if (ctx.measureText(testLine).width > maxW && line) {
      text(ctx, line, x, yy, size, color); line = word; yy += size + 3;
    } else line = testLine;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy;
}

// ---- overlays ---------------------------------------------------------------
function drawOverlay(ctx, g) {
  ctx.fillStyle = 'rgba(6,16,24,0.55)'; ctx.fillRect(0, 0, W, H);
  if (g.overlay === 'shop') drawShop(ctx, g);
  else if (g.overlay === 'journal') drawJournal(ctx, g);
  else if (g.overlay === 'contracts') drawContracts(ctx, g);
  else if (g.overlay === 'help') drawHelp(ctx, g);
  else if (g.overlay === 'pause') {
    panel(ctx, W / 2 - 220, H / 2 - 90, 440, 180, 0.92);
    text(ctx, 'PAUSED', W / 2, H / 2 - 42, 34, '#ffd98a', 'center', 900);
    text(ctx, 'The tide waits for no one — except now.', W / 2, H / 2 + 2, 15, '#cfe3da', 'center');
    text(ctx, 'P / Esc resume · M mute · H help', W / 2, H / 2 + 38, 14, '#9fc4c9', 'center');
  }
}

function drawShop(ctx, g) {
  const x = 240, y = 96, w = 800, h = 560;
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, 'DOCK SHOP', x + 36, y + 44, 30, '#ffd98a', 'left', 900);
  text(ctx, `${g.coins} coins`, x + w - 36, y + 44, 22, '#ffe9a8', 'right', 800);
  text(ctx, 'Gear changes how the fight feels in your hands. Keys 1–4 buy gear, 5–9 buy bait ×5, T/Esc close.', x + 36, y + 76, 13.5, '#9fc4c9');
  GEAR.forEach((gear, i) => {
    const yy = y + 112 + i * 62, tier = g.gear[gear.id], cur = gear.tiers[tier], next = gear.tiers[tier + 1];
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(ctx, x + 28, yy, w - 56, 52, 10); ctx.fill();
    text(ctx, `${i + 1}`, x + 52, yy + 26, 17, '#ffd98a', 'center', 900);
    text(ctx, `${gear.name}: ${cur.name} ${'●'.repeat(tier + 1)}${'○'.repeat(2 - tier)}`, x + 80, yy + 19, 16.5, '#f4ead2', 'left', 800);
    text(ctx, next ? `→ ${next.name}` : 'best on the dock', x + 80, yy + 39, 13, '#a9d8d2');
    if (next) text(ctx, `${next.price}c`, x + w - 64, yy + 26, 18, g.coins >= next.price ? '#ffe9a8' : '#c96f5e', 'right', 800);
  });
  BAITS.forEach((b, i) => {
    const yy = y + 372 + i * 34;
    text(ctx, `${i + 5}`, x + 52, yy, 15, '#ffd98a', 'center', 900);
    text(ctx, `${b.name} ×5  (have ${g.baitStock[b.id]})`, x + 80, yy, 15, '#f4ead2');
    text(ctx, `${b.price * 5}c`, x + w - 64, yy, 15, g.coins >= b.price * 5 ? '#ffe9a8' : '#c96f5e', 'right', 800);
  });
}

function drawJournal(ctx, g) {
  const x = 190, y = 84, w = 900, h = 592;
  panel(ctx, x, y, w, h, 0.95);
  const kinds = Object.keys(g.journal).length;
  text(ctx, 'ESTUARY JOURNAL', x + 36, y + 44, 30, '#ffd98a', 'left', 900);
  text(ctx, `${kinds} / ${SPECIES.length} species · caught ${g.catchCount} · released ${g.released}`, x + w - 36, y + 44, 16, '#a9d8d2', 'right', 700);
  SPECIES.forEach((sp, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const cx = x + 30 + col * 292, cy = y + 78 + row * 122;
    const seen = g.journal[sp.id] > 0;
    ctx.fillStyle = seen ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    rr(ctx, cx, cy, 278, 110, 10); ctx.fill();
    if (seen) drawFish(ctx, cx + 92, cy + 42, sp, 1, 2.2, 1, Math.min(1.15, 150 / sp.body.len), false);
    else {
      drawFish(ctx, cx + 92, cy + 42, sp, 1, 2.2, 0.5, Math.min(1.15, 150 / sp.body.len), true);
      text(ctx, '?', cx + 92, cy + 42, 30, 'rgba(220,240,235,0.8)', 'center', 900);
    }
    text(ctx, seen ? sp.name : 'Unknown shadow', cx + 16, cy + 82, 14.5, seen ? '#f4ead2' : '#8fa3ad', 'left', 800);
    text(ctx, seen
      ? `×${g.journal[sp.id]} · best ${g.records[sp.id].toFixed(2)} kg · ${'★'.repeat(sp.rare + 1)}`
      : `${['surface', 'mid-water', 'deep', 'channel floor'][sp.layer]} · loves ${sp.loves.map((id) => baitById(id).short).join('/')}`,
      cx + 16, cy + 100, 12, '#9fc4c9');
  });
  text(ctx, 'J / Esc close', x + w / 2, y + h - 18, 13, '#9fc4c9', 'center');
}

function drawContracts(ctx, g) {
  const x = 330, y = 140, w = 620, h = 430;
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, 'TODAY AT THE MARKET', x + w / 2, y + 48, 28, '#ffd98a', 'center', 900);
  text(ctx, 'Three contracts, posted at dawn. Finish them before night for the bonus.', x + w / 2, y + 80, 14, '#9fc4c9', 'center');
  g.contracts.forEach((c, i) => {
    const yy = y + 118 + i * 88;
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; rr(ctx, x + 32, yy, w - 64, 74, 10); ctx.fill();
    text(ctx, c.done ? '✓ DONE' : `+${c.reward} coins`, x + w - 56, yy + 24, 16, c.done ? '#8fe6ae' : '#ffe9a8', 'right', 800);
    wrapText(ctx, c.text, x + 56, yy + 24, 380, 17, '#f4ead2');
    const got = c.kind === 'weight' ? c.got.toFixed(1) : Math.floor(c.got);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x + 56, yy + 48, 380, 10, 5); ctx.fill();
    ctx.fillStyle = c.done ? '#57b06a' : '#f2c14e';
    rr(ctx, x + 56, yy + 48, 380 * clamp(c.got / c.need, 0, 1), 10, 5); ctx.fill();
    text(ctx, `${got} / ${c.need}`, x + 448, yy + 53, 13, '#cfe3da');
  });
  text(ctx, 'C / Esc close', x + w / 2, y + h - 24, 13, '#9fc4c9', 'center');
}

function drawHelp(ctx, g) {
  const x = 300, y = 92, w = 680, h = 580;
  panel(ctx, x, y, w, h, 0.96);
  text(ctx, 'HOW TO FISH THE MUARA', x + w / 2, y + 46, 27, '#ffd98a', 'center', 900);
  const lines = [
    ['1 · Choose', 'Bait decides who visits: bread for surface fish, worm for the channel floor,'],
    ['', 'shrimp mid-water, the spoon for predators, the glow jig after dark. Keys 1–5.'],
    ['2 · Cast', 'Hold click / SPACE: the meter fills. Release to cast; ← → or mouse aims.'],
    ['', 'Red zone = wild cast. The dock flag shows the wind pushing your lure.'],
    ['3 · Read the water', 'Shadows cruise their depth band. A "?" means one is interested.'],
    ['', 'Jig (click / SPACE) to flash a lure — but shy fish spook at rough jigging.'],
    ['4 · Strike', 'When it bites, STRIKE inside the ring — about half a second.'],
    ['5 · The duel', 'Hold to reel, release to ease. Green tension tires the fish; red snaps'],
    ['', 'the line; slack lets it shake free. Leaps spike tension — ease off!'],
    ['', 'Divers run for the pilings and the snag reef. Net it in the green zone.'],
    ['6 · Decide', 'Sell for coins, release rare fish for luck, or keep for the market.'],
    ['', 'Spend coins at the dock shop (T) between casts.'],
    ['', ''],
    ['', 'Rain wakes rare fish but hides shadows. Fog + high tide + glow jig'],
    ['', 'is when the Glass Eel — the legend of the muara — comes out.'],
  ];
  lines.forEach(([a, b], i) => {
    const yy = y + 92 + i * 29;
    if (a) text(ctx, a, x + 40, yy, 15.5, '#ffd98a', 'left', 800);
    text(ctx, b, x + 196, yy, 14.5, '#e8e2cf');
  });
  text(ctx, 'H / Esc close · M mute · P pause', x + w / 2, y + h - 26, 13, '#9fc4c9', 'center');
}

function drawCard(ctx, g) {
  const c = g.card, sp = speciesById(c.species);
  ctx.fillStyle = 'rgba(6,16,24,0.42)'; ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 300, y = 150, w = 600, h = 400;
  panel(ctx, x, y, w, h, 0.96);
  text(ctx, c.isNew ? 'NEW SPECIES FOR THE JOURNAL!' : 'LANDED!', W / 2, y + 44, 26, '#ffd98a', 'center', 900);
  // Water tank backdrop for the fish portrait
  const grad = ctx.createLinearGradient(0, y + 70, 0, y + 230);
  grad.addColorStop(0, '#2a6a7a'); grad.addColorStop(1, '#12333d');
  ctx.fillStyle = grad; rr(ctx, x + 36, y + 70, w - 72, 158, 12); ctx.fill();
  drawFish(ctx, W / 2 + 24, y + 150, sp, 1, 1.4, 1, Math.min(1.9, 330 / sp.body.len), false);
  text(ctx, `${sp.name}  ${'★'.repeat(c.rare + 1)}`, W / 2, y + 258, 25, '#f4ead2', 'center', 900);
  text(ctx, `${c.kg.toFixed(2)} kg · ${c.len} cm · worth ${c.value} coins${c.isRecord ? ' · NEW RECORD!' : ''}`,
    W / 2, y + 292, 17, c.isRecord ? '#ffe9a8' : '#a9d8d2', 'center', 700);
  const opts = [
    ['S', `Sell · +${c.value}c`],
    ['L', `Release · luck + goodwill`],
    ['K', `Keep · market basket`],
  ];
  opts.forEach(([key, label], i) => {
    const bx = x + 36 + i * 182;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, bx, y + 322, 168, 54, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,150,0.4)'; ctx.stroke();
    text(ctx, key, bx + 84, y + 340, 17, '#ffd98a', 'center', 900);
    text(ctx, label, bx + 84, y + 362, 12.5, '#f4ead2', 'center', 700);
  });
}

function drawDayEnd(ctx, g) {
  const s = g.score;
  ctx.fillStyle = 'rgba(6,12,26,0.62)'; ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 320, y = 110, w = 640, h = 520;
  panel(ctx, x, y, w, h, 0.97);
  text(ctx, 'THE DAY IS DONE', W / 2, y + 52, 34, '#ffd98a', 'center', 900);
  text(ctx, s.title, W / 2, y + 94, 21, '#a9e8dd', 'center', 800);
  const rows = [
    ['Fish caught', `${g.catchCount}  (landed ${g.stats.landed} of ${g.stats.hookedCount} hooked)`],
    ['Sold at market', `${g.soldValue} coins`],
    ['Contracts finished', `${s.contracts} / 3`],
    ['Journal species', `${s.journalKinds} / ${SPECIES.length}`],
    ['Released with thanks', `${g.released}`],
    ['Biggest fish', s.best > 0 ? `${s.best.toFixed(2)} kg` : '—'],
    ['Coins in pocket', `${g.coins}`],
  ];
  rows.forEach(([a, b], i) => {
    const yy = y + 146 + i * 40;
    text(ctx, a, x + 70, yy, 17, '#cfe3da');
    text(ctx, b, x + w - 70, yy, 17, '#f4ead2', 'right', 800);
  });
  ctx.strokeStyle = 'rgba(255,214,150,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 60, y + 440); ctx.lineTo(x + w - 60, y + 440); ctx.stroke();
  text(ctx, `DAY SCORE  ${s.total}`, W / 2, y + 472, 30, '#ffe9a8', 'center', 900);
  text(ctx, 'Press R — a new dawn, a new tide, three new contracts', W / 2, y + h - 24, 14, '#9fc4c9', 'center');
}
