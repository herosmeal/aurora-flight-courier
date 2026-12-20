// Aurora Flight Courier — mission definitions and flight constants.
// You pilot the little courier plane "Sable" for the Northlight Post:
// thread aurora rings, drop cargo to harbor pads, and bring her home
// through a storm. Original world, names and art, drawn in code.

export const WORLD = {
  islandRadius: 4300,        // metres from island centre to open sea
  ceilingM: 900,             // soft service ceiling
  runway: { x: 0, y: 2350, length: 1100, width: 64, headingDeg: 0 },
  harbor: { x: -2100, y: 1500 },
  town: { x: 1500, y: 900 },
  lighthouse: { x: -3050, y: -1750 },
};

export const PLANE = {
  cruiseKt: 118,
  stallKt: 52,
  maxKt: 196,
  maxBankDeg: 58,
  climbMs: 13,
  sinkMs: 16,
  fuelSeconds: 420,
};

export const MISSIONS = [
  {
    id: 'rings',
    name: '1 · Aurora Ring Run',
    brief: 'The aurora is lit and the mail rings are up. Thread all 8 rings over the island, then the route is yours.',
    sky: 'dawn',
    windKt: 4,
    objectives: 'rings',
    count: 8,
    parSeconds: 150,
    start: { x: 0, y: 3300, altM: 190, headingDeg: 0, speedKt: 112 },
  },
  {
    id: 'cargo',
    name: '2 · Harbor Cargo Drop',
    brief: 'Three crates for three lit pads — harbor, town green and the lighthouse rock. Line up, mind your height, press SPACE to drop. You carry 5 crates.',
    sky: 'day',
    windKt: 9,
    objectives: 'pads',
    count: 3,
    crates: 5,
    parSeconds: 210,
    start: { x: -600, y: 3400, altM: 230, headingDeg: 345, speedKt: 108 },
  },
  {
    id: 'storm',
    name: '3 · Storm Return',
    brief: 'Weather is closing in. Collect the 3 storm beacons, then land on the runway: slow, lined up, gentle. Gusts will push you — correct early.',
    sky: 'storm',
    windKt: 26,
    objectives: 'storm',
    count: 3,
    parSeconds: 240,
    start: { x: 1900, y: -2600, altM: 330, headingDeg: 205, speedKt: 122 },
  },
  {
    id: 'free',
    name: 'Free Flight',
    brief: 'No manifest, no clock. Explore the island, buzz the lighthouse, land when you like. ESC returns to the hangar.',
    sky: 'dawn',
    windKt: 6,
    objectives: 'free',
    count: 0,
    parSeconds: 0,
    start: { x: 0, y: 3300, altM: 210, headingDeg: 0, speedKt: 114 },
  },
];

export const SKIES = {
  dawn:  { top: '#16264d', mid: '#3a5a8c', horizon: '#f2a65e', sun: '#ffd9a0', sea: '#1d4e6b', aurora: 0.85, stars: 0.55, rain: 0 },
  day:   { top: '#2b6cb8', mid: '#6fb3dd', horizon: '#dcefe8', sun: '#fff3cf', sea: '#1b6f8e', aurora: 0.0,  stars: 0.0,  rain: 0 },
  storm: { top: '#232c3d', mid: '#46536b', horizon: '#8d97a5', sun: '#cfd6dd', sea: '#274b5c', aurora: 0.25, stars: 0.0,  rain: 1 },
};
