// Headless logic tests: RNG, species tables, tension/stamina duel, economy,
// contracts, and full-loop determinism. Run: node tests/logic.test.mjs
import { makeRng } from '../game/src/rng.js';
import { SPECIES, BAITS, GEAR, tideAt, weatherAt, weatherScript, phaseAt } from '../game/src/data.js';
import { createGame, step, beginCharge, releaseCast, jig, hookSet, tryNet, resolveCard,
  selectBait, buyGear, buyBait, spawnWeight, rollSpecies, rollWeightKg, priceFor,
  fightStep, dayScore } from '../game/src/sim.js';

let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL:', name); } };
const eq = (name, a, b) => ok(`${name} (${a} === ${b})`, a === b);

// RNG determinism + range
{
  const a = makeRng(42), b = makeRng(42);
  let same = true, inRange = true;
  for (let i = 0; i < 1000; i++) { const x = a.next(), y = b.next(); if (x !== y) same = false; if (x < 0 || x >= 1) inRange = false; }
  ok('rng same seed same stream', same);
  ok('rng in [0,1)', inRange);
  const c = makeRng(7);
  ok('weightedIndex respects zero weights', Array.from({ length: 50 }, () => c.weightedIndex([0, 1, 0])).every((i) => i === 1));
  ok('bell in [0,1]', Array.from({ length: 200 }, () => c.bell()).every((v) => v >= 0 && v <= 1));
}

// Tables are complete and sane
eq('12 species', SPECIES.length, 12);
eq('5 baits', BAITS.length, 5);
eq('4 gear lines x3 tiers', GEAR.every((g) => g.tiers.length === 3), true);
ok('species ids unique', new Set(SPECIES.map((s) => s.id)).size === 12);
ok('every species loves a real bait', SPECIES.every((s) => s.loves.every((id) => BAITS.some((b) => b.id === id))));
ok('weight ranges ordered', SPECIES.every((s) => s.kg[0] > 0 && s.kg[1] > s.kg[0]));
ok('tide bounded', Array.from({ length: 101 }, (_, i) => tideAt(i / 100)).every((v) => v >= -1 && v <= 1));
ok('phaseAt covers day', phaseAt(0).id === 'dawn' && phaseAt(0.99).id === 'night');
ok('weatherAt covers day', ['clear', 'overcast', 'rain', 'fog'].includes(weatherAt(weatherScript(makeRng(3)), 0.5)));

// Spawn weights: bait, depth, legend terms
{
  const g = createGame(99);
  g.time = 0.3; g.weather = [{ until: 1.01, id: 'clear' }];
  const sardine = SPECIES.find((s) => s.id === 'sardine');
  ok('bread draws sardine more than spoon', spawnWeight(g, sardine, 'bread') > spawnWeight(g, sardine, 'spoon') * 5);
  const eel = SPECIES.find((s) => s.id === 'glasseel');
  g.time = 0.9;
  eq('glass eel absent without fog', spawnWeight(g, eel, 'glow'), 0);
  g.weather = [{ until: 1.01, id: 'fog' }];
  // find a high-tide moment at night
  let eelW = 0;
  for (let t = 0.75; t < 1; t += 0.01) { g.time = t; eelW = Math.max(eelW, spawnWeight(g, eel, 'glow')); }
  ok('glass eel possible in fog + high tide + glow', eelW > 0);
  ok('rollSpecies returns a species', SPECIES.includes(rollSpecies(g, 'worm')));
  const kg = rollWeightKg(g, sardine);
  ok('rolled weight in range', kg >= sardine.kg[0] && kg <= sardine.kg[1]);
  ok('trophy premium in price', priceFor(sardine, sardine.kg[1]) > sardine.price * sardine.kg[1]);
}

// Economy: shop respects coins
{
  const g = createGame(5);
  g.coins = 10;
  eq('cannot buy gear without coins', buyGear(g, 'rod'), false);
  g.coins = 500;
  eq('buy gear tier 1', buyGear(g, 'rod'), true);
  eq('rod tier advanced', g.gear.rod, 1);
  const before = g.baitStock.shrimp;
  eq('buy bait', buyBait(g, 'shrimp', 5), true);
  eq('bait stock +5', g.baitStock.shrimp, before + 5);
  eq('select bait', selectBait(g, 'shrimp'), true);
  g.baitStock.bread = 0;
  eq('cannot select empty bait', selectBait(g, 'bread'), false);
}

// Fight duel: reeling in green tires fish; red snaps; slack escapes
{
  const mk = (tension) => {
    const g = createGame(11);
    g.phase = 'fight';
    g.hooked = { species: 'snapper', kg: 2, len: 70, x: 800, y: 600, dist: 500,
      stamina: 60, staminaMax: 66, tension, slack: 0, state: 'rest', stateT: 99, leapT: 0, dir: 1, netReady: false };
    return g;
  };
  const g1 = mk(0.45);
  for (let i = 0; i < 300; i++) fightStep(g1, 1 / 60, i % 90 < 45); // pulse reeling
  ok('pulsed reeling tires the fish', g1.hooked.stamina < 60);
  ok('pulsed reeling gains line', g1.hooked.dist < 500);
  const g2 = mk(0.8);
  let result = null;
  for (let i = 0; i < 600 && !result; i++) { g2.hooked.state = 'run'; g2.hooked.stateT = 99; result = fightStep(g2, 1 / 60, true); }
  eq('holding through a run snaps the line', result, 'snapped');
  const g3 = mk(0.02);
  result = null;
  for (let i = 0; i < 600 && !result; i++) { g3.hooked.state = 'run'; g3.hooked.stateT = 99; g3.hooked.tension = 0.02; result = fightStep(g3, 1 / 60, false); }
  eq('dead slack lets it escape', result, 'escaped');
  const g4 = mk(0.5);
  g4.gear.line = 2; g4.gear.rod = 2;
  let r4 = null;
  for (let i = 0; i < 480 && !r4; i++) r4 = fightStep(g4, 1 / 60, g4.hooked.tension < 0.85);
  ok('top gear + easing survives 8s duel', r4 === null);
}

// Full loop headless: cast -> wait -> bite -> hook -> fight -> net -> sell.
// Drives the sim with a simple competent policy; must land a fish.
function playDay(seed, seconds) {
  const g = createGame(seed);
  const log = [];
  let holdT = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const input = { reeling: false };
    if (g.phase === 'aim') { beginCharge(g); holdT = 0; }
    else if (g.phase === 'charge') { holdT += 1 / 60; if (g.charge > 0.72) releaseCast(g); }
    else if (g.phase === 'wait' && i % 150 === 0) jig(g);
    else if (g.phase === 'bite') hookSet(g);
    else if (g.phase === 'fight' && g.hooked) {
      input.reeling = g.hooked.tension < 0.62 && g.hooked.state !== 'leap';
      if (g.hooked.netReady) tryNet(g);
    } else if (g.phase === 'card') resolveCard(g, g.card.rare >= 2 ? 'release' : 'sell');
    step(g, 1 / 60, input);
    if (g.dayOver) break;
  }
  log.push(g.stats.casts, g.stats.bites, g.stats.hookedCount, g.stats.landed,
    g.catchCount, g.coins, g.soldValue, g.released, dayScore(g).total);
  return { g, log };
}
{
  const { g, log } = playDay(20261213, 560);
  console.log('full-day policy run:', log.join(' '), 'phase', g.phase, 'time', g.time.toFixed(2));
  ok('policy casts repeatedly', g.stats.casts >= 8);
  ok('fish bite', g.stats.bites >= 5);
  ok('fish get hooked', g.stats.hookedCount >= 4);
  ok('fish get landed', g.stats.landed >= 3);
  ok('coins earned', g.soldValue > 0);
  ok('day ends with a score', g.dayOver && g.score.total > 0);
  const again = playDay(20261213, 560);
  eq('same seed + same policy = identical day', JSON.stringify(again.log), JSON.stringify(log));
  const other = playDay(777, 560);
  ok('different seed, still lands fish', other.g.stats.landed >= 2);
}

// Contracts complete and pay
{
  const g = createGame(21);
  g.contracts = [{ kind: 'release', need: 1, got: 0, reward: 45, done: false, text: 'Release 1 fish unharmed' }];
  g.phase = 'card';
  g.card = { species: 'mullet', kg: 0.8, len: 50, value: 13, isRecord: false, isNew: false, rare: 0 };
  const coinsBefore = g.coins;
  resolveCard(g, 'release');
  ok('release contract pays reward + goodwill', g.coins >= coinsBefore + 45);
  ok('luck rises on release', g.luck === 1);
}

console.log(`\nlogic tests: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
