// Static tables for Senja di Muara Kaca: 12 species, 5 baits, gear upgrades,
// market contracts and the weather script. Pure data, no logic that touches the DOM.
//
// Species fields:
//   layer   preferred depth band 0 (surface) .. 3 (deep channel)
//   hours   active window on the day clock (0 = dawn .. 1 = late night)
//   loves   bait ids that draw it in; hates = bait ids that scare it off
//   kg      [min, max] weight range; price = coins per kg at the dock market
//   fight   pull strength, stamina, and how often it runs / leaps / dives for the snag
//   shy     how easily aggressive jigging spooks it (0 bold .. 1 very shy)
//   rare    journal rarity tier 0 common .. 3 legendary
//   body    procedural silhouette recipe used by the renderer

export const DAY_PHASES = [
  { id: 'dawn', label: 'Dawn', until: 0.14 },
  { id: 'morning', label: 'Morning', until: 0.38 },
  { id: 'midday', label: 'Midday', until: 0.58 },
  { id: 'dusk', label: 'Dusk', until: 0.8 },
  { id: 'night', label: 'Night', until: 1.01 },
];

export const BAITS = [
  { id: 'bread', name: 'Bread crust', short: 'Bread', depth: 0.06, price: 1, stock: 12,
    blurb: 'Floats on top. Small surface fish cannot resist it.', jig: 'gentle' },
  { id: 'worm', name: 'Mud worm', short: 'Worm', depth: 0.92, price: 2, stock: 10,
    blurb: 'Sinks to the mud. The honest all-rounder of the estuary.', jig: 'gentle' },
  { id: 'shrimp', name: 'Live shrimp', short: 'Shrimp', depth: 0.5, price: 4, stock: 6,
    blurb: 'Kicks mid-water. Almost everything hunts it — it is eaten fast.', jig: 'lively' },
  { id: 'spoon', name: 'Copper spoon', short: 'Spoon', depth: 0.45, price: 14, stock: 2,
    blurb: 'A flashing lure. Work it with jigs; predators strike the flash.', jig: 'active', reusable: true },
  { id: 'glow', name: 'Glow jig', short: 'Glow', depth: 0.7, price: 18, stock: 2,
    blurb: 'Painted with river-fire. Night and fog fish find it first.', jig: 'active', reusable: true },
];

export const SPECIES = [
  { id: 'sardine', name: 'Silver Sardine', layer: 0, hours: [0.02, 0.72], loves: ['bread'], hates: ['spoon'],
    kg: [0.08, 0.35], price: 14, fight: { pull: 0.35, stamina: 22, run: 0.2, leap: 0.05, dive: 0.05 },
    shy: 0.35, rare: 0, body: { len: 46, deep: 0.34, tail: 'fork', back: '#7fa8b8', belly: '#e8f2f0', stripe: '#cfe3e2', fin: '#5d8896' } },
  { id: 'mullet', name: 'Glass Mullet', layer: 0, hours: [0.0, 0.62], loves: ['bread', 'worm'], hates: [],
    kg: [0.3, 1.4], price: 16, fight: { pull: 0.55, stamina: 38, run: 0.45, leap: 0.3, dive: 0.1 },
    shy: 0.55, rare: 0, body: { len: 72, deep: 0.36, tail: 'fork', back: '#5f8f7a', belly: '#eef3df', stripe: '#b9d3ae', fin: '#47705e' } },
  { id: 'croaker', name: 'Mud Croaker', layer: 3, hours: [0.05, 0.95], loves: ['worm', 'shrimp'], hates: ['bread'],
    kg: [0.5, 2.6], price: 18, fight: { pull: 0.7, stamina: 52, run: 0.3, leap: 0.02, dive: 0.55 },
    shy: 0.2, rare: 0, body: { len: 84, deep: 0.42, tail: 'round', back: '#8a6f4d', belly: '#e6d7b8', stripe: '#6e573a', fin: '#715c3e' } },
  { id: 'catfish', name: 'Whisker Catfish', layer: 3, hours: [0.35, 1.0], loves: ['worm'], hates: ['spoon', 'glow'],
    kg: [0.8, 4.2], price: 20, fight: { pull: 0.95, stamina: 78, run: 0.25, leap: 0.0, dive: 0.7 },
    shy: 0.15, rare: 1, body: { len: 104, deep: 0.4, tail: 'round', back: '#4c5a63', belly: '#cfd4cd', stripe: '#39464e', fin: '#39464e', whiskers: true } },
  { id: 'snapper', name: 'Coral Snapper', layer: 2, hours: [0.12, 0.85], loves: ['shrimp', 'spoon'], hates: ['bread'],
    kg: [0.6, 3.4], price: 30, fight: { pull: 0.9, stamina: 66, run: 0.6, leap: 0.15, dive: 0.4 },
    shy: 0.3, rare: 1, body: { len: 92, deep: 0.5, tail: 'fork', back: '#c65b4a', belly: '#f6ddc4', stripe: '#a03f31', fin: '#a03f31' } },
  { id: 'trevally', name: 'Ember Trevally', layer: 1, hours: [0.1, 0.78], loves: ['spoon', 'shrimp'], hates: ['bread', 'worm'],
    kg: [0.7, 4.8], price: 34, fight: { pull: 1.1, stamina: 74, run: 0.85, leap: 0.35, dive: 0.15 },
    shy: 0.1, rare: 1, body: { len: 100, deep: 0.46, tail: 'sickle', back: '#3e6f8e', belly: '#f2e3c2', stripe: '#e08a3c', fin: '#2c546e' } },
  { id: 'barramundi', name: 'Dusk Barramundi', layer: 1, hours: [0.45, 0.98], loves: ['spoon', 'shrimp'], hates: ['bread'],
    kg: [1.2, 6.5], price: 42, fight: { pull: 1.25, stamina: 96, run: 0.6, leap: 0.55, dive: 0.25 },
    shy: 0.25, rare: 2, body: { len: 122, deep: 0.44, tail: 'round', back: '#6d7f6a', belly: '#eef0d8', stripe: '#55654f', fin: '#4a5a44' } },
  { id: 'threadfin', name: 'Golden Threadfin', layer: 2, hours: [0.2, 0.82], loves: ['shrimp', 'glow'], hates: ['bread'],
    kg: [0.9, 5.2], price: 48, fight: { pull: 1.05, stamina: 84, run: 0.7, leap: 0.25, dive: 0.35 },
    shy: 0.45, rare: 2, body: { len: 112, deep: 0.4, tail: 'fork', back: '#b98a3e', belly: '#f7e8bd', stripe: '#8f6526', fin: '#8f6526', threads: true } },
  { id: 'puffer', name: 'Lantern Puffer', layer: 1, hours: [0.3, 1.0], loves: ['worm', 'shrimp'], hates: ['spoon'],
    kg: [0.4, 1.8], price: 12, fight: { pull: 0.5, stamina: 34, run: 0.2, leap: 0.1, dive: 0.3 },
    shy: 0.05, rare: 1, body: { len: 62, deep: 0.78, tail: 'fan', back: '#c9a13f', belly: '#f6ecc9', stripe: '#7a5c22', fin: '#a8842f', spots: true } },
  { id: 'ray', name: 'Velvet Ray', layer: 3, hours: [0.5, 1.0], loves: ['worm', 'shrimp'], hates: ['bread', 'spoon'],
    kg: [2.0, 9.0], price: 36, fight: { pull: 1.45, stamina: 130, run: 0.35, leap: 0.0, dive: 0.85 },
    shy: 0.2, rare: 2, body: { len: 138, deep: 0.3, tail: 'whip', back: '#5b4a68', belly: '#d9cfe0', stripe: '#463a52', fin: '#463a52', ray: true } },
  { id: 'tarpon', name: 'Moon Tarpon', layer: 0, hours: [0.62, 1.0], loves: ['glow', 'spoon'], hates: ['bread', 'worm'],
    kg: [1.5, 8.5], price: 58, fight: { pull: 1.35, stamina: 112, run: 0.8, leap: 0.8, dive: 0.1 },
    shy: 0.4, rare: 2, body: { len: 130, deep: 0.42, tail: 'fork', back: '#7d93a8', belly: '#f4f7f2', stripe: '#a9bfce', fin: '#5f768c', shine: true } },
  { id: 'glasseel', name: 'The Glass Eel', layer: 2, hours: [0.72, 1.0], loves: ['glow'], hates: ['bread', 'worm', 'spoon'],
    kg: [0.6, 2.2], price: 140, fight: { pull: 1.15, stamina: 92, run: 0.75, leap: 0.45, dive: 0.5 },
    shy: 0.85, rare: 3, body: { len: 150, deep: 0.16, tail: 'ribbon', back: '#bfe8e2', belly: '#f2fffc', stripe: '#7fd4c8', fin: '#9fe0d6', glow: true } },
];

export const speciesById = (id) => SPECIES.find((s) => s.id === id);
export const baitById = (id) => BAITS.find((b) => b.id === id);

// Gear: three tiers each. The numbers change how the fight feels in the hand:
// rod = cast reach + tension forgiveness, reel = retrieve speed, line = break point,
// net = width of the landing window.
export const GEAR = [
  { id: 'rod', name: 'Rod', tiers: [
    { name: 'Bamboo pole', reach: 0.78, forgive: 0 },
    { name: 'Mangrove rod', reach: 0.92, forgive: 0.06, price: 45 },
    { name: 'Glass-fibre rod', reach: 1.05, forgive: 0.12, price: 110 } ] },
  { id: 'reel', name: 'Reel', tiers: [
    { name: 'Hand spool', speed: 0.8 },
    { name: 'Brass reel', speed: 1.05, price: 40 },
    { name: 'Tide-runner reel', speed: 1.35, price: 100 } ] },
  { id: 'line', name: 'Line', tiers: [
    { name: 'Cotton line', strength: 0.82 },
    { name: 'Braided line', strength: 0.95, price: 35 },
    { name: 'Spider-silk line', strength: 1.1, price: 90 } ] },
  { id: 'net', name: 'Landing net', tiers: [
    { name: 'Small hoop net', window: 70 },
    { name: 'Wide dock net', window: 105, price: 30 },
    { name: 'Harbour seine net', window: 145, price: 75 } ] },
];
export const gearById = (id) => GEAR.find((g) => g.id === id);

// Market contracts: three are drawn each dawn from these templates.
export const CONTRACT_TEMPLATES = [
  { kind: 'species', text: (n, s) => `Land ${n} × ${s.name}`, reward: 55 },
  { kind: 'weight', text: (n) => `One fish of ${n} kg or more`, reward: 60 },
  { kind: 'silver', text: (n) => `Land ${n} silver fish`, reward: 50 },
  { kind: 'deep', text: (n) => `Land ${n} deep-channel fish`, reward: 65 },
  { kind: 'release', text: (n) => `Release ${n} fish unharmed`, reward: 45 },
  { kind: 'value', text: (n) => `Sell ${n} coins of fish today`, reward: 70 },
];

export const WEATHERS = {
  clear: { label: 'Clear', wind: 0.25, shadow: 1.0, bite: 1.0 },
  overcast: { label: 'Overcast', wind: 0.45, shadow: 0.85, bite: 1.1 },
  rain: { label: 'Drizzle', wind: 0.7, shadow: 0.55, bite: 1.3 },
  fog: { label: 'Estuary fog', wind: 0.1, shadow: 0.4, bite: 1.15 },
};

// The weather script for a day: segments of the day clock, chosen from the seed.
export function weatherScript(rng) {
  const mid = rng.pick(['clear', 'overcast', 'rain', 'overcast']);
  const late = rng.pick(['clear', 'fog', 'rain', 'clear']);
  return [
    { until: 0.22, id: rng.pick(['clear', 'overcast', 'fog']) },
    { until: 0.55, id: mid },
    { until: 0.8, id: rng.pick(['clear', 'overcast', 'rain']) },
    { until: 1.01, id: late },
  ];
}
export function weatherAt(script, t) {
  for (const seg of script) if (t < seg.until) return seg.id;
  return script[script.length - 1].id;
}
export function phaseAt(t) {
  for (const p of DAY_PHASES) if (t < p.until) return p;
  return DAY_PHASES[DAY_PHASES.length - 1];
}
// Tide height -1 (low, rocks bare) .. 1 (high, channel full). Two swells a day.
export const tideAt = (t) => Math.sin(t * Math.PI * 4 - 1.2);
