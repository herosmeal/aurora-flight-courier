// The island of Northlight: seeded terrain, scatter, objectives.
// Pure data + queries; rendering lives in render-scene.js.
import { WORLD } from './config.js';
import { makeRng, valueNoise, cellHash } from './random.js';

// Terrain height in metres. Sea is 0; the island rises to snowy ridges.
export function terrainHeight(x, y) {
  const d = Math.hypot(x, y) / WORLD.islandRadius;
  if (d > 1.25) return 0;
  const coast = Math.max(0, 1 - d * d);
  const hills = valueNoise(x / 1500 + 9, y / 1500 + 3, 11);
  const ridge = valueNoise(x / 620 + 31, y / 620 + 17, 23);
  let h = coast * (30 + hills * 150 + Math.max(0, ridge - 0.55) * 420);
  // Flatten the airfield shelf and the harbor shore so landings read fair.
  const flat = (cx, cy, r, target) => {
    const t = Math.min(1, Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r));
    h = h * (1 - t * t) + target * t * t;
  };
  flat(WORLD.runway.x, WORLD.runway.y, 950, 14);
  flat(WORLD.harbor.x, WORLD.harbor.y, 700, 8);
  flat(WORLD.town.x, WORLD.town.y, 650, 22);
  return h;
}

export function isWater(x, y) {
  return terrainHeight(x, y) < 3;
}

// Ground colour for a world cell, by height and a patchwork hash.
export function groundColor(x, y, sky) {
  const h = terrainHeight(x, y);
  if (h < 3) {
    const sparkle = cellHash(Math.floor(x / 180), Math.floor(y / 180), 41);
    return sparkle > 0.86 ? '#2a7d9c' : sky.sea;
  }
  if (h < 12) return '#d9c08a';                       // sand shore
  if (h > 235) return '#eef3f7';                      // snow
  if (h > 150) return '#7d8894';                      // rock
  const patch = cellHash(Math.floor(x / 420), Math.floor(y / 420), 53);
  if (patch > 0.78) return '#c9a94e';                 // wheat field
  if (patch > 0.6) return '#5d9455';                  // meadow
  if (patch > 0.34) return '#3e7a4a';                 // pasture
  return '#2c5f43';                                   // pine forest floor
}

// Build the scatter + objectives for one mission from the seed.
export function buildWorld(seed, mission) {
  const rng = makeRng(seed * 7919 + 13);
  const trees = [], houses = [], boats = [], clouds = [], peaks = [];
  for (let i = 0; i < 520; i++) {
    const a = rng.next() * Math.PI * 2, r = Math.sqrt(rng.next()) * 3900;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const h = terrainHeight(x, y);
    if (h > 10 && h < 170) trees.push({ x, y, h, s: rng.range(0.7, 1.5) });
  }
  for (let i = 0; i < 46; i++) {
    const cx = i < 30 ? WORLD.town.x : WORLD.harbor.x;
    const cy = i < 30 ? WORLD.town.y : WORLD.harbor.y;
    const x = cx + rng.range(-420, 420), y = cy + rng.range(-330, 330);
    houses.push({ x, y, h: terrainHeight(x, y), s: rng.range(0.8, 1.6), tone: rng.next(), rot: rng.range(0, Math.PI) });
  }
  for (let i = 0; i < 16; i++) {
    const a = rng.next() * Math.PI * 2, r = rng.range(4400, 6200);
    boats.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, rot: rng.range(0, Math.PI * 2), tone: rng.next() });
  }
  for (let i = 0; i < 60; i++) {
    clouds.push({
      x: rng.range(-6500, 6500), y: rng.range(-6500, 6500),
      altM: rng.range(430, 720), s: rng.range(0.7, 2.1), tone: rng.next(),
    });
  }
  for (let i = 0; i < 26; i++) {
    const a = rng.next() * Math.PI * 2, r = rng.range(500, 3300);
    const x = Math.cos(a) * r, y = Math.sin(a) * r, h = terrainHeight(x, y);
    if (h > 120) peaks.push({ x, y, h, s: rng.range(0.8, 1.5) });
  }

  // Ring route: a flowing circuit over coast, town, ridge and harbor.
  const ringRoute = [
    [0, 1500, 200], [950, 350, 250], [1750, -650, 310], [900, -1750, 360],
    [-250, -2250, 330], [-1500, -1450, 290], [-2250, -150, 240], [-1450, 1050, 210],
  ];
  const rings = ringRoute.map(([x, y, altM], i) => ({
    kind: 'ring', x, y, altM, radiusM: 78, done: false, index: i,
    label: `Ring ${i + 1}`,
  }));
  const pads = [
    { kind: 'pad', x: WORLD.harbor.x + 120, y: WORLD.harbor.y - 60, altM: 0, radiusM: 95, done: false, index: 0, label: 'Harbor pad' },
    { kind: 'pad', x: WORLD.town.x - 80, y: WORLD.town.y + 140, altM: 0, radiusM: 95, done: false, index: 1, label: 'Town green pad' },
    { kind: 'pad', x: WORLD.lighthouse.x + 260, y: WORLD.lighthouse.y + 320, altM: 0, radiusM: 95, done: false, index: 2, label: 'Lighthouse pad' },
  ];
  const beacons = [
    { kind: 'ring', x: 600, y: -1500, altM: 340, radiusM: 85, done: false, index: 0, label: 'Beacon 1' },
    { kind: 'ring', x: -500, y: -350, altM: 290, radiusM: 85, done: false, index: 1, label: 'Beacon 2' },
    { kind: 'ring', x: -350, y: 1050, altM: 230, radiusM: 85, done: false, index: 2, label: 'Beacon 3' },
  ];

  let objectives = [];
  if (mission.objectives === 'rings') objectives = rings;
  else if (mission.objectives === 'pads') objectives = pads;
  else if (mission.objectives === 'storm') {
    objectives = [...beacons, {
      kind: 'land', x: WORLD.runway.x, y: WORLD.runway.y, altM: 0,
      radiusM: 0, done: false, index: 3, label: 'Land on the runway',
    }];
  }
  return { trees, houses, boats, clouds, peaks, objectives };
}
