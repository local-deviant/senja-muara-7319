// Deterministic ?shot= scenes for screenshots: each composes a real game state
// (same sim objects the player produces) and freezes it, so captures are
// byte-identical between runs at the same viewport.

import { createGame, splash, WORLD } from './sim.js';
import { speciesById } from './data.js';

function base(seed, time, weatherId) {
  const g = createGame(seed);
  g.time = time;
  g.weather = [{ until: 1.01, id: weatherId }];
  g.frozen = true;
  g.toast = null; g.toastT = 0;
  return g;
}
function shadow(g, species, x, y, dir = 1, interest = 0, size = 1.05) {
  return { species, x, y, dir, speed: 0, phase: x * 0.01, size, interest };
}

export const SHOTS = {
  // Cover: golden dusk, rod bent double, a barramundi leaping on the line,
  // tension in the yellow, contracts/coins/tide HUD all live.
  cover() {
    const g = base(7319, 0.74, 'clear');
    g.coins = 137; g.catchCount = 6; g.soldValue = 214; g.released = 2; g.luck = 2;
    g.baitId = 'spoon'; g.gear = { rod: 1, reel: 1, line: 1, net: 1 };
    g.journal = { sardine: 2, mullet: 1, snapper: 1, trevally: 1, croaker: 1 };
    g.records = { snapper: 2.4, trevally: 3.1 };
    g.contracts[0].got = Math.min(g.contracts[0].need, 2);
    g.shadows = [
      shadow(g, 'mullet', 520, 512, 1, 0.2), shadow(g, 'snapper', 880, 612, -1, 0.3, 1.15),
      shadow(g, 'sardine', 690, 492, 1, 0, 0.9), shadow(g, 'croaker', 1080, 712, -1, 0, 1.2),
      shadow(g, 'threadfin', 990, 648, 1, 0.15, 1.1),
    ];
    const sp = speciesById('barramundi');
    g.phase = 'fight';
    g.hooked = { species: sp.id, kg: 4.62, len: 96, x: 812, y: 470, dist: 512,
      stamina: 41, staminaMax: 96, tension: 0.72, slack: 0, state: 'leap', stateT: 0.4,
      leapT: 0.42, dir: 1, netReady: false };
    g.tick = 4200;
    splash(g, 812, 452, 30, 1.5);
    for (const p of g.particles) { p.t = p.life * 0.35; p.y -= 26; }
    g.toast = 'Hooked! Something heavy — hold to reel, ease off when it runs.';
    g.toastT = 4;
    return g;
  },
  // Morning cast: charge meter + aim arc + wind, shadows at three depths.
  cast() {
    const g = base(4102, 0.2, 'clear');
    g.coins = 58; g.catchCount = 2; g.soldValue = 47;
    g.baitId = 'shrimp'; g.aim = 0.72; g.phase = 'charge'; g.charge = 0.68; g.wind = 0.34;
    g.shadows = [
      shadow(g, 'sardine', 610, 500, 1, 0.1, 0.9), shadow(g, 'mullet', 760, 516, -1, 0.2),
      shadow(g, 'trevally', 930, 576, 1, 0.35, 1.15), shadow(g, 'snapper', 1060, 640, -1, 0, 1.1),
      shadow(g, 'croaker', 840, 716, 1, 0, 1.2), shadow(g, 'puffer', 520, 590, 1, 0, 0.95),
    ];
    g.tick = 1500;
    return g;
  },
  // Rain bite: bobber down, STRIKE ring, a trevally clear under the surface.
  bite() {
    const g = base(9021, 0.5, 'rain');
    g.coins = 96; g.catchCount = 4; g.soldValue = 128; g.released = 1; g.luck = 1;
    g.baitId = 'spoon'; g.gear = { rod: 1, reel: 0, line: 1, net: 0 };
    g.phase = 'bite'; g.biteTimer = 0.38;
    g.lure = { x: 872, y: 566, vx: 0, vy: 0, t: 1, state: 'soak', fromX: 294, fromY: 320,
      toX: 872, depth: 0.45, jigT: 0, jigPower: 0.4, waitT: 6 };
    const biter = shadow(g, 'trevally', 872, 574, -1, 1, 1.35);
    g.biteFish = biter;
    g.shadows = [biter,
      shadow(g, 'mullet', 560, 512, 1, 0.2), shadow(g, 'snapper', 1050, 648, -1, 0.3, 1.15),
      shadow(g, 'catfish', 700, 722, 1, 0, 1.2), shadow(g, 'sardine', 1120, 500, -1, 0, 0.9)];
    g.tick = 2600;
    splash(g, 872, 446, 24, 1.25);
    for (const p of g.particles) { p.t = p.life * 0.3; p.y -= 18; }
    return g;
  },
  // Foggy night: the Glass Eel on the catch card, journal progress behind it.
  card() {
    const g = base(5150, 0.93, 'fog');
    g.coins = 211; g.catchCount = 9; g.soldValue = 386; g.released = 3; g.luck = 3;
    g.baitId = 'glow'; g.gear = { rod: 2, reel: 1, line: 2, net: 1 };
    g.journal = { sardine: 3, mullet: 2, croaker: 1, snapper: 2, trevally: 1, puffer: 1, tarpon: 1, glasseel: 1 };
    g.records = { tarpon: 5.8, glasseel: 1.84, snapper: 3.0 };
    g.contracts[0].done = true; g.contracts[0].got = g.contracts[0].need;
    g.shadows = [
      shadow(g, 'tarpon', 940, 512, -1, 0.2, 1.2), shadow(g, 'catfish', 660, 724, 1, 0, 1.15),
      shadow(g, 'ray', 1080, 716, -1, 0, 1.1),
    ];
    g.phase = 'card';
    g.card = { species: 'glasseel', kg: 1.84, len: 132, value: 322, isRecord: true, isNew: true, rare: 3 };
    g.tick = 5100;
    return g;
  },
};

export function shotFromQuery(search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot');
  if (name && SHOTS[name]) return SHOTS[name]();
  return null;
}
export { WORLD };
