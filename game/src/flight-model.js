// Flight model: one fixed-timestep step of the courier plane.
// Pure and deterministic — same inputs, same sky, every run.
import { PLANE, WORLD } from './config.js';
import { terrainHeight } from './world.js';

const KT_TO_MS = 0.514444;
const DEG = Math.PI / 180;

export function newFlight(mission) {
  const s = mission.start;
  return {
    x: s.x, y: s.y, altM: s.altM,
    heading: s.headingDeg * DEG,
    speedKt: s.speedKt,
    throttle: 0.62,
    bankDeg: 0, pitchDeg: 0, vspeedMs: 0,
    fuel: 1, hull: 1,
    crates: mission.crates ?? 0,
    time: 0, score: 0, objectiveIndex: 0,
    cratesFalling: [], particles: [],
    message: '', messageUntil: 0,
    finished: false, outcome: '', // '' | 'success' | 'crashed' | 'ditched' | 'fuel'
    landed: false, stallWarning: false, gust: 0,
    trail: [],
  };
}

export function headingDeg(f) {
  return ((f.heading / DEG) % 360 + 360) % 360;
}

export function groundClearanceM(f) {
  return f.altM - terrainHeight(f.x, f.y);
}

function say(f, text, seconds = 3.2) {
  f.message = text;
  f.messageUntil = f.time + seconds;
}

// input: { bank: -1..1, pitch: -1..1, throttleDelta, drop: bool }
// env:   { windKt, gustPhase } — gustPhase advances deterministically.
export function stepFlight(f, input, dt, mission, world, env, events) {
  if (f.finished) return;
  f.time += dt;

  // Throttle and engine.
  f.throttle = clamp(f.throttle + input.throttleDelta * dt, 0, 1);
  if (f.fuel > 0) f.fuel = Math.max(0, f.fuel - dt * (0.25 + f.throttle) / PLANE.fuelSeconds * 1.25);
  const thrustKt = f.fuel > 0 ? f.throttle * PLANE.maxKt : 0;

  // Bank: controls answer at every speed, lazier when slow.
  const authority = clamp(f.speedKt / 110, 0.45, 1.15);
  const targetBank = input.bank * PLANE.maxBankDeg * authority;
  f.bankDeg += (targetBank - f.bankDeg) * Math.min(1, dt * 3.4);
  const turnRate = Math.tan(f.bankDeg * DEG) * 9.81 / Math.max(18, f.speedKt * KT_TO_MS);
  f.heading += turnRate * dt;

  // Pitch trades speed for height; the stall bites if you haul back slow.
  const targetPitch = input.pitch * 16;
  f.pitchDeg += (targetPitch - f.pitchDeg) * Math.min(1, dt * 2.6);
  f.stallWarning = f.speedKt < PLANE.stallKt + 12 && f.pitchDeg > 4;
  const lift = clamp((f.speedKt - PLANE.stallKt) / 60, 0, 1);
  let vspeed = Math.sin(f.pitchDeg * DEG) * f.speedKt * KT_TO_MS * 0.62;
  if (lift < 1) vspeed -= (1 - lift) * 11;
  if (f.altM > WORLD.ceilingM) vspeed -= (f.altM - WORLD.ceilingM) * 0.05;
  f.vspeedMs += (vspeed - f.vspeedMs) * Math.min(1, dt * 2.2);

  // Speed chases thrust, bleeds in climbs and hard turns, gains in dives.
  const dragKt = Math.abs(f.bankDeg) * 0.22 + Math.max(0, f.pitchDeg) * 1.15 - Math.max(0, -f.pitchDeg) * 1.5;
  f.speedKt += ((thrustKt - dragKt) - f.speedKt) * Math.min(1, dt * 0.32);
  f.speedKt = clamp(f.speedKt, 24, PLANE.maxKt + 26);

  // Wind and storm gusts push the airframe sideways.
  f.gust = mission.windKt > 14
    ? Math.sin(env.gustPhase * 1.7) * 0.6 + Math.sin(env.gustPhase * 4.3 + 1.3) * 0.4
    : Math.sin(env.gustPhase * 0.9) * 0.25;
  const windMs = mission.windKt * KT_TO_MS;
  const vx = Math.sin(f.heading) * f.speedKt * KT_TO_MS + windMs * 0.55 + f.gust * windMs * 0.5;
  const vy = -Math.cos(f.heading) * f.speedKt * KT_TO_MS + windMs * 0.3;
  f.x += vx * dt;
  f.y += vy * dt;
  f.altM += f.vspeedMs * dt;

  // Wingtip trail for the chase camera.
  f.trail.push({ x: f.x, y: f.y, altM: f.altM, bankDeg: f.bankDeg });
  if (f.trail.length > 90) f.trail.shift();

  // Cargo drop.
  if (input.drop && f.crates > 0 && !f.landed) {
    f.crates--;
    f.cratesFalling.push({
      x: f.x, y: f.y, altM: f.altM - 4,
      vx: Math.sin(f.heading) * f.speedKt * KT_TO_MS * 0.82,
      vy: -Math.cos(f.heading) * f.speedKt * KT_TO_MS * 0.82,
      vspeed: -2, chute: false, landedAt: 0, hit: false,
    });
    events.push({ type: 'drop' });
    say(f, `Crate away — ${f.crates} left`);
  }
  stepCrates(f, dt, mission, world, events);
  stepParticles(f, dt);

  // Objectives, in order, so the route always teaches the next leg.
  const obj = world.objectives[f.objectiveIndex];
  if (obj && obj.kind === 'ring') {
    const d = Math.hypot(f.x - obj.x, f.y - obj.y);
    if (d < obj.radiusM && Math.abs(f.altM - obj.altM) < 52) {
      obj.done = true;
      f.objectiveIndex++;
      f.score += 1000;
      burst(f, '#7dffce', 26);
      events.push({ type: 'ring' });
      say(f, `${obj.label} threaded  +1000`);
      if (f.objectiveIndex >= world.objectives.length) finishMission(f, mission, events);
    }
  }

  // Ground contact: runway landing, rough field, water, or a crash.
  const ground = terrainHeight(f.x, f.y);
  if (f.altM <= ground + 2.2) {
    f.altM = ground + 2.2;
    const onRunway = Math.abs(f.x - WORLD.runway.x) < WORLD.runway.width / 2 + 14
      && Math.abs(f.y - WORLD.runway.y) < WORLD.runway.length / 2;
    const hdg = headingDeg(f);
    const aligned = hdg < 28 || hdg > 332 || Math.abs(hdg - 180) < 28;
    const gentle = f.vspeedMs > -4.2 && Math.abs(f.bankDeg) < 16;
    if (onRunway && aligned && gentle && f.speedKt < 102) {
      if (!f.landed) {
        f.landed = true;
        events.push({ type: 'touchdown' });
        say(f, 'Touchdown — roll out and brake with S');
        if (obj && obj.kind === 'land') {
          obj.done = true;
          f.objectiveIndex++;
          f.score += 1500;
          finishMission(f, mission, events);
        } else if (mission.objectives === 'free') {
          f.score += 500;
          say(f, 'Lovely landing  +500 — throttle up to go again', 4);
        }
      }
      f.vspeedMs = 0;
      f.speedKt = Math.max(0, f.speedKt - dt * (input.throttleDelta < 0 ? 34 : 13));
      if (f.throttle > 0.72 && f.speedKt > 74) { f.landed = false; f.altM += 3; say(f, 'Airborne again'); }
    } else if (ground < 3) {
      f.finished = true; f.outcome = 'ditched';
      events.push({ type: 'crash' });
      burst(f, '#bfe9ff', 40);
    } else if (gentle && f.speedKt < 72 && ground < 60) {
      f.hull = Math.max(0.15, f.hull - 0.3);
      f.speedKt *= 0.45; f.vspeedMs = 2.5; f.altM = ground + 16;
      say(f, 'Rough field bounce! Hull damaged — climb away');
      events.push({ type: 'bump' });
      burst(f, '#e8d9a8', 22);
    } else {
      f.finished = true; f.outcome = 'crashed';
      events.push({ type: 'crash' });
      burst(f, '#ffb27d', 46);
    }
  }
  if (f.fuel <= 0 && !f.finished && mission.objectives !== 'free') {
    say(f, 'Tanks dry — glide for the runway!');
  }
}

function stepCrates(f, dt, mission, world, events) {
  for (const c of f.cratesFalling) {
    if (c.landedAt) continue;
    c.vspeed -= (c.chute ? 3.2 : 16) * dt;
    if (!c.chute && c.altM < 130) { c.chute = true; c.vspeed = Math.max(c.vspeed, -7); }
    c.vspeed = Math.max(c.vspeed, c.chute ? -6.5 : -42);
    c.x += c.vx * dt; c.y += c.vy * dt; c.altM += c.vspeed * dt;
    c.vx *= (1 - dt * (c.chute ? 0.9 : 0.12));
    c.vy *= (1 - dt * (c.chute ? 0.9 : 0.12));
    const ground = terrainHeight(c.x, c.y);
    if (c.altM <= ground + 1) {
      c.altM = ground + 1;
      c.landedAt = f.time;
      const obj = world.objectives[f.objectiveIndex];
      if (obj && obj.kind === 'pad' && Math.hypot(c.x - obj.x, c.y - obj.y) < obj.radiusM) {
        c.hit = true;
        obj.done = true;
        f.objectiveIndex++;
        f.score += 1000;
        burstAt(f, c.x, c.y, c.altM + 14, '#ffe27d', 30);
        events.push({ type: 'pad' });
        say(f, `${obj.label} delivered  +1000`);
        if (f.objectiveIndex >= world.objectives.length) finishMission(f, mission, events);
      } else {
        events.push({ type: 'splash' });
        say(f, ground < 3 ? 'Crate in the sea — lead the pad less' : 'Crate missed the pad — adjust your run');
      }
    }
  }
}

export function finishMission(f, mission, events) {
  if (f.finished) return;
  f.finished = true;
  f.outcome = 'success';
  const par = mission?.parSeconds ?? 0;
  if (par && f.time < par) f.score += Math.round((par - f.time) * 6);
  f.score += Math.round(f.fuel * 600) + Math.round(f.hull * 400);
  events.push({ type: 'success' });
}

export function starRating(f, mission) {
  if (f.outcome !== 'success') return 0;
  let stars = 1;
  if (f.hull > 0.85) stars++;
  if (!mission.parSeconds || f.time < mission.parSeconds) stars++;
  return stars;
}

function burst(f, color, n) { burstAt(f, f.x, f.y, f.altM, color, n); }
function burstAt(f, x, y, altM, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    f.particles.push({
      x, y, altM, color, life: 1,
      vx: Math.cos(a) * (8 + (i % 5) * 3), vy: Math.sin(a) * (8 + (i % 5) * 3),
      vz: 4 + (i % 4) * 2,
    });
  }
}
function stepParticles(f, dt) {
  for (const p of f.particles) {
    p.life -= dt * 0.8;
    p.x += p.vx * dt; p.y += p.vy * dt; p.altM += p.vz * dt;
    p.vz -= 6 * dt;
  }
  f.particles = f.particles.filter((p) => p.life > 0);
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

// Where a crate dropped right now would land — the pilot's drop sight.
// Mirrors stepCrates exactly, so the marker is honest.
export function predictDropLanding(f) {
  let x = f.x, y = f.y, altM = f.altM - 4;
  let vx = Math.sin(f.heading) * f.speedKt * KT_TO_MS * 0.82;
  let vy = -Math.cos(f.heading) * f.speedKt * KT_TO_MS * 0.82;
  let vspeed = -2, chute = false;
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 40; i++) {
    vspeed -= (chute ? 3.2 : 16) * dt;
    if (!chute && altM < 130) { chute = true; vspeed = Math.max(vspeed, -7); }
    vspeed = Math.max(vspeed, chute ? -6.5 : -42);
    x += vx * dt; y += vy * dt; altM += vspeed * dt;
    vx *= (1 - dt * (chute ? 0.9 : 0.12));
    vy *= (1 - dt * (chute ? 0.9 : 0.12));
    if (altM <= terrainHeight(x, y) + 1) break;
  }
  return { x, y };
}
