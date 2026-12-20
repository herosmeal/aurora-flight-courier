// Deterministic screenshot staging (?shot=cover|cargo|storm|debrief).
// Each shot sets an honest mid-sortie state, then advances the real
// simulation with the autopilot so trails, gauges and weather are the
// game's own. Same seed, same frame, every time.
const DEG = Math.PI / 180;

export function stageShot(game, shot, seed, startMission, stepSimulation) {
  const step = (seconds) => {
    const wasScreen = game.screen;
    game.screen = 'title'; // autopilot flies the staging leg
    for (let i = 0; i < Math.round(seconds * 60); i++) stepSimulation(1 / 60);
    game.screen = wasScreen;
  };
  if (shot === 'cover') {
    startMission(0, { briefing: false });
    Object.assign(game.flight, {
      x: 150, y: 2980, altM: 232, heading: 4 * DEG, speedKt: 124,
      throttle: 0.68, bankDeg: -9, pitchDeg: 2, score: 0,
    });
    step(1.6);
    Object.assign(game.flight, { speedKt: 124, throttle: 0.68, bankDeg: -13 });
    game.flight.message = 'Thread the aurora rings';
    game.flight.messageUntil = game.flight.time + 99;
    game.screen = 'flying';
  } else if (shot === 'cargo') {
    startMission(1, { briefing: false });
    Object.assign(game.flight, {
      x: -1560, y: 2380, altM: 188, heading: 336 * DEG, speedKt: 106,
      throttle: 0.58, bankDeg: 12, pitchDeg: -1, crates: 4, score: 0,
    });
    game.flight.cratesFalling.push({
      x: -1960, y: 1720, altM: 118, vx: -18, vy: -30, vspeed: -6.5,
      chute: true, landedAt: 0, hit: false,
    });
    step(1.2);
    Object.assign(game.flight, { speedKt: 104, throttle: 0.55, bankDeg: 10 });
    game.flight.message = 'Crate away — harbor pad below';
    game.flight.messageUntil = game.flight.time + 99;
    game.screen = 'flying';
  } else if (shot === 'storm') {
    startMission(2, { briefing: false });
    for (let i = 0; i < 3; i++) game.world.objectives[i].done = true;
    Object.assign(game.flight, {
      x: 330, y: 4050, altM: 248, heading: 352 * DEG, speedKt: 92,
      throttle: 0.44, bankDeg: 14, pitchDeg: -4, objectiveIndex: 3,
      score: 3000, fuel: 0.38, gust: 0.8,
    });
    step(1.4);
    Object.assign(game.flight, { speedKt: 90, throttle: 0.42, bankDeg: -12, pitchDeg: -4 });
    game.flight.message = 'Final approach — slow, lined up, gentle';
    game.flight.messageUntil = game.flight.time + 99;
    game.screen = 'flying';
  } else if (shot === 'debrief') {
    startMission(0, { briefing: false });
    for (const o of game.world.objectives) o.done = true;
    Object.assign(game.flight, {
      x: -900, y: 700, altM: 260, heading: 318 * DEG, speedKt: 121,
      throttle: 0.62, bankDeg: -16, pitchDeg: 3, objectiveIndex: 8,
      score: 8876, time: 132, fuel: 0.68, hull: 1,
      finished: true, outcome: 'success',
    });
    game.isBest = true;
    game.screen = 'debrief';
  } else {
    game.screen = 'title';
  }
  game.clock = 12.5;
}
