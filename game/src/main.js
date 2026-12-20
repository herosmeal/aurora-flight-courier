// Aurora Flight Courier — game state machine and fixed-timestep loop.
// Screens: title (mission select) -> briefing -> flying -> debrief.
// The simulation always advances in 1/60 s steps from a seeded world,
// so a sortie replays identically; rendering only reads the state.
import { MISSIONS } from './config.js';
import { buildWorld } from './world.js';
import { newFlight, stepFlight } from './flight-model.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { makeCamera, drawScene } from './render-scene.js';
import { drawHud } from './render-hud.js';
import { drawTitle, drawBriefing, drawHelp, drawDebrief, drawPaused } from './render-screens.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 20261220) || 20261220;
const shot = params.get('shot');

const game = {
  screen: 'title',           // title | briefing | flying | paused | debrief | help
  helpFrom: 'title',
  selected: 0,
  mission: MISSIONS[0],
  world: null,
  flight: null,
  gustPhase: 0,
  best: loadBest(),
  isBest: false,
  clock: 0,
  lastStatus: '',
};

function loadBest() {
  try { return JSON.parse(localStorage.getItem('aurora-flight-best') ?? '{}'); }
  catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem('aurora-flight-best', JSON.stringify(game.best)); } catch { /* private mode */ }
}

function startMission(index, { briefing = true } = {}) {
  game.selected = index;
  game.mission = MISSIONS[index];
  game.world = buildWorld(seed, game.mission);
  game.flight = newFlight(game.mission);
  game.gustPhase = 0;
  game.isBest = false;
  game.screen = briefing ? 'briefing' : 'flying';
  announce(`${game.mission.name}. ${game.mission.brief}`);
}

function announce(text) {
  if (text && text !== game.lastStatus) {
    game.lastStatus = text;
    statusEl.textContent = text;
  }
}

// Gentle autopilot used only to stage deterministic screenshots and the
// title-screen backdrop: steer toward the current objective.
export function autopilotControls(flight, world) {
  const obj = world.objectives[flight.objectiveIndex];
  if (!obj) return { bank: 0, pitch: 0, throttleDelta: 0, drop: false };
  const bearing = Math.atan2(obj.x - flight.x, -(obj.y - flight.y));
  let rel = bearing - flight.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const targetAlt = obj.kind === 'ring' ? obj.altM : 190;
  return {
    bank: Math.max(-1, Math.min(1, rel * 1.6)),
    pitch: Math.max(-1, Math.min(1, (targetAlt - flight.altM) / 90)),
    throttleDelta: flight.speedKt < 116 ? 0.4 : flight.speedKt > 132 ? -0.4 : 0,
    drop: false,
  };
}

function stepSimulation(dt) {
  const events = [];
  game.gustPhase += dt;
  const controls = game.screen === 'title' || game.screen === 'briefing'
    ? autopilotControls(game.flight, game.world)
    : input.flightControls();
  stepFlight(game.flight, controls, dt, game.mission, game.world,
    { gustPhase: game.gustPhase }, events);
  for (const e of events) audio.event(e.type);
  if (game.flight.message) announce(game.flight.message);
  if (game.flight.finished && game.screen === 'flying') {
    game.screen = 'debrief';
    if (game.flight.outcome === 'success'
      && game.flight.score > (game.best[game.mission.id] ?? 0)) {
      game.best[game.mission.id] = game.flight.score;
      game.isBest = true;
      saveBest();
    }
    announce(game.flight.outcome === 'success'
      ? `Mission complete. Score ${game.flight.score}.`
      : 'Sortie over. Press R to try again.');
  }
  // Title backdrop loops forever: reset the demo flight when it ends.
  if ((game.screen === 'title' || game.screen === 'briefing') && game.flight.finished) {
    const keepScreen = game.screen;
    startMission(game.selected, { briefing: keepScreen === 'briefing' });
    game.screen = keepScreen;
  }
}

function handleKeys() {
  const pressed = (code) => input.wasPressed(code);
  if (pressed('KeyM')) { audio.wake(); announce(audio.toggleMute() ? 'Sound off' : 'Sound on'); }
  if (game.screen === 'help') {
    if (pressed('KeyH') || pressed('Escape') || pressed('Enter')) game.screen = game.helpFrom;
    return;
  }
  if (pressed('KeyH') && game.screen !== 'flying') {
    game.helpFrom = game.screen;
    game.screen = 'help';
    return;
  }
  if (game.screen === 'title') {
    if (pressed('ArrowDown') || pressed('KeyS')) { game.selected = (game.selected + 1) % MISSIONS.length; audio.event('click'); }
    if (pressed('ArrowUp') || pressed('KeyW')) { game.selected = (game.selected + MISSIONS.length - 1) % MISSIONS.length; audio.event('click'); }
    if (pressed('Enter') || pressed('Space')) { audio.wake(); startMission(game.selected); }
    if (pressed('Pointer')) {
      audio.wake();
      const { y } = input.pointer();
      const startY = 0.40, cardH = 87 / innerHeight;
      const index = Math.floor((y - startY) / cardH);
      if (index >= 0 && index < MISSIONS.length) {
        if (index === game.selected) startMission(index);
        else game.selected = index;
      }
    }
  } else if (game.screen === 'briefing') {
    if (pressed('Enter') || pressed('Space') || pressed('Pointer')) {
      audio.wake();
      startMission(game.selected, { briefing: false });
    }
    if (pressed('Escape')) { game.screen = 'title'; startMission(game.selected); game.screen = 'title'; }
  } else if (game.screen === 'flying') {
    if (pressed('KeyP')) game.screen = 'paused';
    if (pressed('KeyR')) startMission(game.selected, { briefing: false });
    if (pressed('Escape')) { startMission(game.selected); game.screen = 'title'; }
    if (pressed('KeyH')) { game.helpFrom = 'paused'; game.screen = 'help'; }
  } else if (game.screen === 'paused') {
    if (pressed('KeyP') || pressed('Enter')) game.screen = 'flying';
    if (pressed('Escape')) { startMission(game.selected); game.screen = 'title'; }
  } else if (game.screen === 'debrief') {
    if (pressed('KeyR')) startMission(game.selected, { briefing: false });
    if (pressed('Enter') && game.flight.outcome === 'success') {
      startMission(Math.min(game.selected + 1, MISSIONS.length - 1));
    }
    if (pressed('Escape')) { startMission(game.selected); game.screen = 'title'; }
  }
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

// Boot: title over a live dawn demo flight, or a staged screenshot.
startMission(0);
game.screen = 'title';
if (shot) stageShot(game, shot, seed, startMission, stepSimulation);

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const w = innerWidth, h = innerHeight;
  let elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (shot) elapsed = 0; // staged frames are frozen and reproducible
  game.clock += elapsed;
  handleKeys();
  if (game.screen !== 'paused' && game.screen !== 'help') {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard++ < 8) {
      stepSimulation(STEP);
      accumulator -= STEP;
    }
  }
  input.endFrame();
  audio.engine(game.flight.throttle, game.flight.speedKt,
    game.screen === 'flying' || game.screen === 'title');

  const cam = makeCamera(w, h, game.flight);
  drawScene(ctx, cam, game.world, game.mission, shot ? 12.5 : game.clock);
  if (game.screen === 'title') drawTitle(ctx, w, h, game.selected, shot ? {} : game.best, game.clock);
  else if (game.screen === 'briefing') {
    drawHud(ctx, w, h, game.flight, game.mission, game.world, audio.muted);
    drawBriefing(ctx, w, h, game.mission);
  } else if (game.screen === 'help') {
    drawHud(ctx, w, h, game.flight, game.mission, game.world, audio.muted);
    drawHelp(ctx, w, h);
  } else {
    drawHud(ctx, w, h, game.flight, game.mission, game.world, audio.muted);
    if (game.screen === 'paused') drawPaused(ctx, w, h);
    if (game.screen === 'debrief') drawDebrief(ctx, w, h, game.flight, game.mission, game.isBest);
  }
}
requestAnimationFrame(frame);

// Handle for automated playthrough checks in a headless browser.
globalThis.__auroraFlight = { game, startMission, stepSimulation, MISSIONS };
