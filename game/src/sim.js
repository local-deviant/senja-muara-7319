// Simulation for Senja di Muara Kaca: one full day on the dock, fixed-step and
// deterministic. No DOM, no wall clock — the same seed and the same inputs replay
// the same day, which is what the headless tests and the ?shot= scenes rely on.
//
// Phases: aim -> charge -> cast -> wait -> bite -> fight -> card -> aim ...
// Overlays (shop / journal / contracts / help / pause) freeze the day clock.

import { makeRng, clamp, lerp } from './rng.js';
import { BAITS, SPECIES, GEAR, CONTRACT_TEMPLATES, WEATHERS, baitById, speciesById,
  gearById, weatherScript, weatherAt, phaseAt, tideAt } from './data.js';

export const WORLD = { w: 1280, h: 800, dockX: 300, deckY: 438, waterY: 452, floorY: 768 };
export const DAY_SECONDS = 540; // one day ≈ 9 minutes of play

export function createGame(seed = 20261213) {
  const rng = makeRng(seed);
  const g = {
    seed, rng, tick: 0, time: 0.03, // day clock 0 dawn .. 1 late night
    phase: 'aim', overlay: null, frozen: false,
    coins: 24, baitId: 'worm',
    baitStock: Object.fromEntries(BAITS.map((b) => [b.id, b.stock])),
    gear: { rod: 0, reel: 0, line: 0, net: 0 },
    aim: 0.62, charge: 0, chargeDir: 1,
    lure: null, hooked: null, card: null, biteTimer: 0, biteFish: null,
    shadows: [], particles: [], ripples: [], events: [], toast: null, toastT: 0,
    journal: {}, records: {}, catchCount: 0, released: 0, soldValue: 0,
    contracts: drawContracts(rng), luck: 0, dayOver: false, score: null,
    weather: weatherScript(rng), wind: 0, shake: 0, message: '',
    stats: { casts: 0, bites: 0, hookedCount: 0, landed: 0, snapped: 0, escaped: 0 },
  };
  for (let i = 0; i < 15; i++) g.shadows.push(spawnShadow(g, true));
  say(g, 'Dawn on the glass estuary. Pick a bait, hold to cast.');
  return g;
}

function drawContracts(rng) {
  const pool = [...CONTRACT_TEMPLATES];
  const out = [];
  while (out.length < 3) {
    const t = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    if (t.kind === 'species') {
      const s = rng.pick(SPECIES.filter((x) => x.rare <= 1));
      out.push({ kind: t.kind, species: s.id, need: rng.int(2, 3), got: 0, reward: t.reward, done: false, text: t.text(0, s) });
      out[out.length - 1].text = t.text(out[out.length - 1].need, s);
    } else if (t.kind === 'weight') {
      const need = rng.pick([2.5, 3.5, 4.5]);
      out.push({ kind: t.kind, need, got: 0, reward: t.reward, done: false, text: t.text(need) });
    } else if (t.kind === 'value') {
      const need = rng.pick([120, 180, 240]);
      out.push({ kind: t.kind, need, got: 0, reward: t.reward, done: false, text: t.text(need) });
    } else {
      const need = rng.int(2, 4);
      out.push({ kind: t.kind, need, got: 0, reward: t.reward, done: false, text: t.text(need) });
    }
  }
  return out;
}

// ---- derived environment -------------------------------------------------
export const weatherId = (g) => weatherAt(g.weather, g.time);
export const weather = (g) => WEATHERS[weatherId(g)];
export const tide = (g) => tideAt(g.time);
export const waterY = (g) => WORLD.waterY - tide(g) * 16;
export const phaseLabel = (g) => phaseAt(g.time).label;
export const gearTier = (g, id) => gearById(id).tiers[g.gear[id]];
export function clockLabel(g) {
  const mins = 5 * 60 + g.time * 15 * 60; // 05:00 dawn .. 20:00 night
  const hh = Math.floor(mins / 60), mm = Math.floor(mins % 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// How likely a species is to be the fish that finds the lure right now.
export function spawnWeight(g, sp, baitId) {
  const t = g.time;
  if (t < sp.hours[0] - 0.06 || t > sp.hours[1] + 0.06) return 0;
  let w = [10, 5.5, 2.6, 0.55][sp.rare];
  if (sp.loves.includes(baitId)) w *= 3.2;
  if (sp.hates.includes(baitId)) w *= 0.08;
  const baitDepth = baitById(baitId).depth;
  const layerDepth = [0.08, 0.38, 0.66, 0.92][sp.layer];
  w *= 1.25 - Math.abs(baitDepth - layerDepth) * 0.9; // depth match matters
  const wid = weatherId(g);
  if (wid === 'rain' && sp.rare >= 2) w *= 1.9;       // rain wakes the rare ones
  if (wid === 'fog' && (sp.id === 'glasseel' || sp.id === 'tarpon')) w *= 3.4;
  if (sp.id === 'glasseel' && !(wid === 'fog' && tide(g) > 0.25)) w = 0; // the legend's terms
  if (tide(g) < -0.55 && sp.layer === 3) w *= 0.45;   // low tide empties the channel
  w *= 1 + g.luck * 0.12;                              // released fish bring luck
  return Math.max(0, w);
}

export function rollSpecies(g, baitId) {
  const weights = SPECIES.map((sp) => spawnWeight(g, sp, baitId));
  return SPECIES[g.rng.weightedIndex(weights)];
}

export function rollWeightKg(g, sp) {
  const [lo, hi] = sp.kg;
  return Math.round((lo + (hi - lo) * Math.pow(g.rng.bell(), 1.25)) * 100) / 100;
}
export const priceFor = (sp, kg) => Math.max(1, Math.round(sp.price * kg * (kg > sp.kg[1] * 0.8 ? 1.35 : 1)));
export const lengthFor = (sp, kg) => Math.round(sp.body.len * (0.55 + 0.65 * Math.sqrt(kg / sp.kg[1])));

function spawnShadow(g, anywhere = false) {
  const sp = rollSpecies(g, g.baitId) || SPECIES[0];
  const layerY = [0.1, 0.4, 0.68, 0.92][sp.layer];
  return {
    species: sp.id,
    x: anywhere ? g.rng.range(380, 1230) : g.rng.range(1050, 1260),
    y: lerp(waterY(g) + 34, WORLD.floorY - 26, layerY) + g.rng.range(-16, 16),
    dir: g.rng.chance(0.5) ? -1 : 1,
    speed: g.rng.range(9, 30) * (sp.rare >= 2 ? 0.7 : 1),
    phase: g.rng.range(0, 6.28), size: g.rng.range(0.75, 1.25), interest: 0,
  };
}

function say(g, text) { g.toast = text; g.toastT = 4.2; }
function emit(g, type, data = {}) { g.events.push({ type, ...data }); }
export function splash(g, x, y, n = 14, power = 1) {
  for (let i = 0; i < n; i++) {
    g.particles.push({ x, y, vx: g.rng.range(-70, 70) * power, vy: g.rng.range(-190, -40) * power,
      life: g.rng.range(0.35, 0.8), t: 0, r: g.rng.range(1.4, 3.4) });
  }
  g.ripples.push({ x, y, r: 4, t: 0 });
}

// ---- player actions --------------------------------------------------------
export function selectBait(g, id) {
  if (!baitById(id)) return false;
  if ((g.baitStock[id] ?? 0) <= 0) { say(g, `No ${baitById(id).name} left — the dock shop sells more (T).`); return false; }
  g.baitId = id;
  emit(g, 'click');
  return true;
}

export function beginCharge(g) {
  if (g.phase !== 'aim' || g.overlay) return false;
  if ((g.baitStock[g.baitId] ?? 0) <= 0) { say(g, 'Out of that bait — press T for the dock shop.'); return false; }
  g.phase = 'charge'; g.charge = 0; g.chargeDir = 1;
  return true;
}

export function releaseCast(g) {
  if (g.phase !== 'charge') return false;
  const bait = baitById(g.baitId);
  if (!bait.reusable) g.baitStock[g.baitId]--;
  g.stats.casts++;
  const reach = gearTier(g, 'rod').reach;
  const wild = g.charge > 0.93; // overcooked cast flies wild
  const power = clamp(g.charge, 0.08, 1) * (wild ? g.rng.range(0.55, 1.12) : 1);
  const targetX = WORLD.dockX + 90 + power * reach * 820 * (0.55 + g.aim * 0.55);
  const windPush = g.wind * 90;
  g.lure = {
    x: WORLD.dockX - 6, y: WORLD.deckY - 118, vx: 0, vy: 0, t: 0, state: 'fly',
    fromX: WORLD.dockX - 6, fromY: WORLD.deckY - 118,
    toX: clamp(targetX + windPush, 350, 1252), depth: bait.depth, jigT: 0, jigPower: 0, waitT: 0,
  };
  g.phase = 'cast';
  emit(g, 'cast');
  if (wild) say(g, 'Wild cast! The meter was in the red.');
  return true;
}

export function jig(g) {
  if (g.phase !== 'wait' || !g.lure) return false;
  const bait = baitById(g.baitId);
  g.lure.jigT = 0.45;
  g.lure.jigPower = bait.jig === 'active' ? 1 : bait.jig === 'lively' ? 0.65 : 0.35;
  g.ripples.push({ x: g.lure.x, y: waterY(g), r: 3, t: 0 });
  emit(g, 'jig');
  // Aggressive jigging spooks shy fish that were closing in.
  for (const s of g.shadows) {
    const sp = speciesById(s.species);
    if (s.interest > 0.3 && g.lure.jigPower > 0.6 && g.rng.chance(sp.shy * 0.55)) {
      s.interest = 0; s.dir = s.x < g.lure.x ? -1 : 1;
    }
  }
  return true;
}

export function hookSet(g) {
  if (g.phase !== 'bite' || !g.biteFish) return false;
  const sp = speciesById(g.biteFish.species);
  const kg = rollWeightKg(g, sp);
  g.hooked = {
    species: sp.id, kg, len: lengthFor(sp, kg),
    x: g.lure.x, y: g.lure.y, dist: Math.max(120, g.lure.x - WORLD.dockX),
    stamina: sp.fight.stamina * (0.7 + kg / sp.kg[1] * 0.7), staminaMax: 0,
    tension: 0.42, slack: 0, state: 'run', stateT: g.rng.range(0.7, 1.4),
    leapT: 0, dir: 1, netReady: false,
  };
  g.hooked.staminaMax = g.hooked.stamina;
  g.shadows = g.shadows.filter((s) => s !== g.biteFish);
  g.biteFish = null; g.lure = null;
  g.phase = 'fight'; g.stats.hookedCount++;
  splash(g, g.hooked.x, waterY(g), 22, 1.3);
  emit(g, 'hook');
  say(g, `Hooked! Something ${kg > 3 ? 'heavy' : 'lively'} — hold to reel, ease off when it runs.`);
  return true;
}

// One tension/stamina step of the fight. Pure enough to unit-test directly.
export function fightStep(g, dt, reeling) {
  const h = g.hooked, sp = speciesById(h.species);
  const line = gearTier(g, 'line').strength, forgive = gearTier(g, 'rod').forgive;
  const tired = 1 - h.stamina / h.staminaMax;
  h.stateT -= dt;
  if (h.stateT <= 0) {
    const f = sp.fight;
    const roll = g.rng.next();
    const leapW = f.leap * (h.dist < 520 ? 1 : 0.35);
    if (h.stamina <= 4) h.state = 'rest';
    else if (roll < leapW) { h.state = 'leap'; h.leapT = 0; emit(g, 'leap'); }
    else if (roll < leapW + f.dive * 0.5) h.state = 'dive';
    else if (roll < leapW + f.dive * 0.5 + f.run * 0.55) h.state = 'run';
    else h.state = 'rest';
    h.stateT = h.state === 'leap' ? 0.85 : g.rng.range(0.8, 1.9) * (h.state === 'rest' ? 1 + tired : 1);
  }
  const pull = sp.fight.pull * (1 - tired * 0.55);
  let tensionDelta = -0.55 * dt;                    // line naturally relaxes
  if (reeling) tensionDelta += (0.85 + pull * 0.35) * dt;
  if (h.state === 'run') tensionDelta += pull * 0.62 * dt;
  if (h.state === 'dive') tensionDelta += pull * 0.5 * dt;
  if (h.state === 'leap') tensionDelta += (reeling ? pull * 1.5 : pull * 0.25) * dt; // ease off mid-leap!
  if (h.state === 'rest') tensionDelta -= 0.35 * dt;
  h.tension = clamp(h.tension + tensionDelta, 0, 1.25);

  const reelSpeed = gearTier(g, 'reel').speed;
  if (reeling && h.tension > 0.18 && h.tension < 0.92) {
    h.dist -= (46 + tired * 70) * reelSpeed * dt;
    h.stamina -= (7 + h.tension * 9) * dt;
  }
  if (h.state === 'run') { h.dist += pull * 95 * dt; h.stamina -= 5.5 * dt; }
  if (h.state === 'dive') { h.dist += pull * 40 * dt; h.stamina -= 4 * dt; }
  if (h.state === 'rest' && !reeling) h.stamina = Math.min(h.staminaMax, h.stamina + 3.2 * dt);
  h.dist = clamp(h.dist, 40, 980);
  h.x = WORLD.dockX + h.dist;
  const layerY = [0.12, 0.4, 0.68, 0.92][sp.layer];
  const targetY = h.state === 'leap' ? waterY(g) - 8
    : lerp(waterY(g) + 40, WORLD.floorY - 30, h.state === 'dive' ? 0.95 : layerY);
  h.y = lerp(h.y, targetY, Math.min(1, dt * (h.state === 'leap' ? 7 : 2.2)));
  if (h.state === 'leap') { h.leapT += dt / 0.85; if (h.leapT >= 1) splash(g, h.x, waterY(g), 18, 1.2); }

  // Snag: a diving fish near the dock pilings can wrap the line.
  if (h.state === 'dive' && h.dist < 190 && g.rng.chance(dt * 0.35 * (1 - tired))) {
    return 'snagged';
  }
  if (h.tension >= line + forgive) return 'snapped';
  if (h.tension < 0.07 && h.state !== 'rest') { h.slack += dt; if (h.slack > 1.6) return 'escaped'; }
  else h.slack = Math.max(0, h.slack - dt * 2);
  h.netReady = h.dist <= gearTier(g, 'net').window + 60 && h.stamina < h.staminaMax * 0.55;
  return null;
}

export function tryNet(g) {
  if (g.phase !== 'fight' || !g.hooked) return false;
  const h = g.hooked;
  if (!h.netReady) {
    say(g, h.dist > gearTier(g, 'net').window + 60 ? 'Too far for the net — reel it closer.' : 'It still has too much fight for the net.');
    return false;
  }
  landFish(g);
  return true;
}

function landFish(g) {
  const h = g.hooked, sp = speciesById(h.species);
  const isRecord = (g.records[sp.id] ?? 0) < h.kg;
  if (isRecord) g.records[sp.id] = h.kg;
  const isNew = !g.journal[sp.id];
  g.journal[sp.id] = (g.journal[sp.id] ?? 0) + 1;
  g.catchCount++; g.stats.landed++;
  g.card = { species: sp.id, kg: h.kg, len: h.len, value: priceFor(sp, h.kg), isRecord, isNew, rare: sp.rare };
  g.hooked = null; g.phase = 'card';
  splash(g, WORLD.dockX + 40, waterY(g), 26, 1.4);
  emit(g, 'land', { rare: sp.rare });
  updateContracts(g, 'land', sp, h.kg);
}

export function resolveCard(g, choice) {
  if (g.phase !== 'card' || !g.card) return false;
  const c = g.card, sp = speciesById(c.species);
  if (choice === 'sell') {
    g.coins += c.value; g.soldValue += c.value;
    updateContracts(g, 'sell', sp, c.kg, c.value);
    say(g, `Sold the ${sp.name} for ${c.value} coins.`);
    emit(g, 'coins');
  } else if (choice === 'release') {
    const bonus = 4 + c.rare * 7;
    g.coins += bonus; g.released++; g.luck = Math.min(6, g.luck + 1);
    updateContracts(g, 'release', sp, c.kg);
    say(g, `Released. The estuary remembers (+${bonus} goodwill coins, luck rises).`);
    emit(g, 'release');
  } else if (choice === 'keep') {
    // Kept for the market basket: counts toward contracts, sells at day end at full value.
    g.soldValue += c.value; g.coins += c.value;
    updateContracts(g, 'sell', sp, c.kg, c.value);
    say(g, `Into the basket — ${c.value} coins at market.`);
    emit(g, 'coins');
  }
  g.card = null; g.phase = 'aim';
  return true;
}

function updateContracts(g, event, sp, kg, value = 0) {
  for (const c of g.contracts) {
    if (c.done) continue;
    if (event === 'land') {
      if (c.kind === 'species' && c.species === sp.id) c.got++;
      if (c.kind === 'weight') c.got = Math.max(c.got, kg);
      if (c.kind === 'silver' && ['sardine', 'mullet', 'tarpon'].includes(sp.id)) c.got++;
      if (c.kind === 'deep' && sp.layer === 3) c.got++;
    }
    if (event === 'release' && c.kind === 'release') c.got++;
    if (event === 'sell' && c.kind === 'value') c.got += value;
    if (c.got >= c.need) {
      c.done = true; g.coins += c.reward;
      say(g, `Contract complete: ${c.text} (+${c.reward} coins)`);
      emit(g, 'contract');
    }
  }
}

export function buyGear(g, id) {
  const gear = gearById(id), tier = g.gear[id];
  if (tier >= 2) { say(g, `${gear.name} is already the best the dock sells.`); return false; }
  const next = gear.tiers[tier + 1];
  if (g.coins < next.price) { say(g, `Need ${next.price} coins for the ${next.name}.`); return false; }
  g.coins -= next.price; g.gear[id]++;
  say(g, `Bought the ${next.name}.`);
  emit(g, 'coins');
  return true;
}
export function buyBait(g, id, n = 5) {
  const bait = baitById(id), cost = bait.price * n;
  if (g.coins < cost) { say(g, `Need ${cost} coins for ${n} × ${bait.name}.`); return false; }
  g.coins -= cost; g.baitStock[id] += n;
  say(g, `Bought ${n} × ${bait.name}.`);
  emit(g, 'coins');
  return true;
}

export function dayScore(g) {
  const contracts = g.contracts.filter((c) => c.done).length;
  const journalKinds = Object.keys(g.journal).length;
  const best = Math.max(0, ...Object.values(g.records));
  const total = g.soldValue + contracts * 60 + g.released * 12 + journalKinds * 25 + Math.round(best * 18) + g.coins;
  const title = total >= 900 ? 'Legend of the Glass Estuary' : total >= 650 ? 'Master of the Muara'
    : total >= 450 ? 'Dockside Professional' : total >= 280 ? 'Steady Hand' : total >= 150 ? 'Promising Fisher' : 'Still Learning the Tide';
  return { total, contracts, journalKinds, best, title };
}

// ---- fixed-step update -----------------------------------------------------
export function step(g, dt, input = {}) {
  g.events.length = 0;
  if (g.frozen || g.overlay) return;
  g.tick++;
  if (g.toastT > 0) g.toastT -= dt;
  g.shake = Math.max(0, g.shake - dt * 2.2);
  if (!g.dayOver) {
    g.time += dt / DAY_SECONDS;
    if (g.time >= 1) {
      g.time = 1; g.dayOver = true; g.score = dayScore(g); g.phase = 'dayend';
      emit(g, 'dayend');
    }
  }
  const w = weather(g);
  g.wind = Math.sin(g.tick * 0.004 + g.seed % 7) * w.wind;

  // Ambient shadows drift; interested ones close on the lure.
  for (const s of g.shadows) {
    const sp = speciesById(s.species);
    if (g.phase === 'wait' && g.lure && g.lure.state === 'soak') {
      const dx = g.lure.x - s.x, dy = g.lure.y - s.y;
      const dist = Math.hypot(dx, dy);
      const lureDepth = g.lure.depth;
      const layerDepth = [0.08, 0.38, 0.66, 0.92][sp.layer];
      const depthMatch = 1 - Math.abs(lureDepth - layerDepth);
      if (dist < 340 && depthMatch > 0.45 && !sp.hates.includes(g.baitId)) {
        const draw = (sp.loves.includes(g.baitId) ? 1.6 : 0.7) * (1 + (g.lure.jigPower || 0) * (sp.shy > 0.6 ? -0.4 : 0.9));
        s.interest = clamp(s.interest + dt * 0.22 * draw * w.bite, 0, 1);
        if (s.interest > 0.25) {
          s.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx), 55 * dt * (0.5 + s.interest));
          s.y += clamp(dy, -1, 1) * Math.min(Math.abs(dy), 34 * dt);
          s.dir = dx >= 0 ? 1 : -1;
          if (dist < 46 && s.interest > 0.72 && g.rng.chance(dt * 1.5 * w.bite)) {
            startBite(g, s);
          }
        }
      } else s.interest = Math.max(0, s.interest - dt * 0.1);
    }
    if (g.phase !== 'bite' || g.biteFish !== s) {
      s.x += s.dir * s.speed * dt * (s.interest > 0.25 ? 0.25 : 1);
      s.y += Math.sin(g.tick * 0.02 + s.phase) * 6 * dt;
      if (s.x < 340) { s.x = 340; s.dir = 1; }
      if (s.x > 1252) { s.x = 1252; s.dir = -1; }
      const wy = waterY(g);
      s.y = clamp(s.y, wy + 26, WORLD.floorY - 18);
    }
  }
  while (g.shadows.length < 15) g.shadows.push(spawnShadow(g));

  if (g.phase === 'charge') {
    g.charge += g.chargeDir * dt * 0.85;
    if (g.charge >= 1) { g.charge = 1; g.chargeDir = -1; }
    if (g.charge <= 0) { g.charge = 0; g.chargeDir = 1; }
  }

  if (g.phase === 'cast' && g.lure) {
    const l = g.lure;
    l.t += dt / 0.95;
    const t = Math.min(1, l.t);
    l.x = lerp(l.fromX, l.toX, t);
    l.y = lerp(l.fromY, waterY(g), t) - Math.sin(t * Math.PI) * (150 + g.aim * 90);
    if (t >= 1) {
      l.state = 'soak'; l.y = waterY(g);
      g.phase = 'wait';
      splash(g, l.x, waterY(g), 12, 0.8);
      emit(g, 'plup');
      // A fresh cast re-rolls who is nearby: shadows near the splash get curious.
      for (const s of g.shadows) if (Math.abs(s.x - l.x) < 200) s.interest = Math.max(s.interest, 0.3);
    }
  }

  if (g.phase === 'wait' && g.lure) {
    const l = g.lure;
    l.waitT += dt;
    l.jigT = Math.max(0, l.jigT - dt);
    l.jigPower = Math.max(0, l.jigPower - dt * 1.4);
    const targetY = lerp(waterY(g) + 14, WORLD.floorY - 24, l.depth) - (l.jigT > 0 ? 26 * l.jigPower : 0);
    l.y = lerp(l.y, targetY, Math.min(1, dt * (l.depth < 0.2 ? 3.5 : 1.1)));
    l.x += g.wind * 7 * dt + Math.sin(g.tick * 0.03) * 2.4 * dt;
    l.x = clamp(l.x, 345, 1252);
    if (g.rng.chance(dt * 0.5)) g.ripples.push({ x: l.x + g.rng.range(-8, 8), y: waterY(g), r: 2, t: 0 });
    // Nobody home? After a long soak the estuary sends someone eventually.
    if (l.waitT > 16 && g.rng.chance(dt * 0.25)) {
      const s = spawnShadow(g);
      s.x = clamp(l.x + g.rng.range(-160, 160), 350, 1240);
      s.interest = 0.65;
      g.shadows.push(s);
      l.waitT = 8;
    }
  }

  if (g.phase === 'bite') {
    g.biteTimer -= dt;
    if (g.biteFish) { g.biteFish.x = g.lure.x; g.biteFish.y = g.lure.y + 8; }
    if (g.biteTimer <= 0) {
      say(g, 'Too slow — it felt the hook and slipped away.');
      if (g.biteFish) { g.biteFish.interest = 0.1; g.biteFish.dir = 1; }
      g.biteFish = null;
      const bait = baitById(g.baitId);
      if (!bait.reusable && g.rng.chance(0.6)) { say(g, 'Too slow — and it took the bait with it.'); g.phase = 'aim'; g.lure = null; }
      else { g.phase = 'wait'; if (g.lure) g.lure.waitT = 6; }
      emit(g, 'miss');
    }
  }

  if (g.phase === 'fight' && g.hooked) {
    const result = fightStep(g, dt, !!input.reeling);
    if (input.reeling && g.tick % 7 === 0) emit(g, 'reel', { tension: g.hooked.tension });
    if (g.hooked && g.hooked.tension > 0.78 && g.tick % 20 === 0) emit(g, 'creak');
    if (result) {
      const sp = speciesById(g.hooked.species);
      if (result === 'snapped') { g.stats.snapped++; g.shake = 0.7; say(g, `The line snapped! The ${sp.name} keeps your ${baitById(g.baitId).short.toLowerCase()}.`); emit(g, 'snap'); }
      if (result === 'escaped') { g.stats.escaped++; say(g, `Slack line — the ${sp.name} shook the hook free.`); emit(g, 'miss'); }
      if (result === 'snagged') { g.stats.escaped++; say(g, `Snagged on a dock piling — the ${sp.name} is gone.`); emit(g, 'snap'); }
      g.hooked = null; g.phase = 'aim';
    }
  }

  for (const p of g.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; }
  g.particles = g.particles.filter((p) => p.t < p.life);
  for (const r of g.ripples) { r.t += dt; r.r += 46 * dt; }
  g.ripples = g.ripples.filter((r) => r.t < 1.1);
}

function startBite(g, shadow) {
  g.phase = 'bite';
  g.biteFish = shadow;
  g.biteTimer = 0.55; // the hook-set window
  g.stats.bites++;
  splash(g, g.lure.x, waterY(g), 16, 1.1);
  emit(g, 'bite');
}

export function retrieve(g) {
  if (g.phase === 'wait' || g.phase === 'cast') {
    g.lure = null; g.phase = 'aim';
    say(g, 'Reeled in. Cast again when ready.');
    return true;
  }
  return false;
}
export { phaseAt, tideAt };
