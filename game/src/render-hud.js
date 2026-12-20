// Lit cockpit instruments over the chase view: compass tape, altitude and
// speed tapes, artificial horizon, throttle/fuel/hull bars, mission card
// and a north-up minimap. Big, high-contrast, readable at a glance.
import { WORLD } from './config.js';
import { headingDeg, groundClearanceM, clamp } from './flight-model.js';
import { roundRect } from './render-scene.js';

const PANEL = 'rgba(7,18,32,0.78)';
const INK = '#eaf6ff';
const DIM = '#9fc3d9';
const ACCENT = '#7dffce';
const AMBER = '#ffd76a';
const RED = '#ff6b5e';

export function drawHud(ctx, w, h, flight, mission, world, muted) {
  drawCompass(ctx, w, flight);
  drawTape(ctx, 26, h * 0.30, h * 0.40, flight.altM * 3.281, 'ALT ft', 200, 40);
  drawTape(ctx, w - 96, h * 0.30, h * 0.40, flight.speedKt, 'SPD kt', 20, 5,
    flight.speedKt < 64 ? RED : INK);
  drawHorizonGauge(ctx, 118, h - 104, 52, flight);
  drawBars(ctx, w, h, flight, mission);
  drawMissionCard(ctx, w, flight, mission, world);
  drawMinimap(ctx, w, h, flight, world);
  drawObjectiveArrow(ctx, w, h, flight, world);
  if (flight.message && flight.time < flight.messageUntil) {
    banner(ctx, w, h * 0.19, flight.message, ACCENT);
  }
  if (flight.stallWarning && Math.sin(flight.time * 9) > -0.2) {
    banner(ctx, w, h * 0.252, 'STALL — nose down, add throttle', RED);
  } else if (groundClearanceM(flight) < 46 && flight.vspeedMs < -6 && !flight.landed) {
    banner(ctx, w, h * 0.252, 'PULL UP', RED);
  } else if (flight.fuel < 0.16 && !flight.landed) {
    banner(ctx, w, h * 0.252, 'LOW FUEL', AMBER);
  }
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234,246,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText(muted ? 'M sound off' : 'M sound on · H help · P pause', 26, h - 18);
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,206,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawCompass(ctx, w, flight) {
  const hdg = headingDeg(flight);
  const bw = Math.min(460, w * 0.42), x = w / 2 - bw / 2, y = 16;
  panel(ctx, x, y, bw, 46, 12);
  ctx.save();
  roundRect(ctx, x + 4, y + 4, bw - 8, 38, 9);
  ctx.clip();
  const pxPerDeg = bw / 110;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const sx = w / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (sx < x + 8 || sx > x + bw - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath(); ctx.moveTo(sx, y + 34); ctx.lineTo(sx, y + (major ? 22 : 28)); ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      ctx.fillStyle = deg === 0 ? ACCENT : INK;
      ctx.fillText(names[deg] ?? '', sx, y + 18);
    }
  }
  ctx.restore();
  // Centre lubber + digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, y + 46); ctx.lineTo(w / 2 + 7, y + 46); ctx.lineTo(w / 2, y + 56);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(7,18,32,0.85)';
  roundRect(ctx, w / 2 - 44, y + 58, 88, 28, 9); ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y + 78);
}

function drawTape(ctx, x, y, height, value, labelText, majorStep, minorStep, color = INK) {
  panel(ctx, x, y, 70, height, 12);
  ctx.save();
  roundRect(ctx, x + 3, y + 3, 64, height - 6, 9);
  ctx.clip();
  const pxPerUnit = height / (majorStep * 4.4);
  const centreY = y + height / 2;
  ctx.font = '600 12px system-ui, sans-serif';
  const start = Math.floor((value - majorStep * 2.4) / minorStep) * minorStep;
  for (let v = start; v < value + majorStep * 2.4; v += minorStep) {
    if (v < 0) continue;
    const sy = centreY - (v - value) * pxPerUnit;
    const major = Math.round(v) % majorStep === 0;
    ctx.strokeStyle = major ? INK : 'rgba(159,195,217,0.7)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + 8, sy); ctx.lineTo(x + (major ? 26 : 18), sy);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = DIM;
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.round(v)), x + 30, sy + 4);
    }
  }
  ctx.restore();
  // Digital readout box at tape centre.
  ctx.fillStyle = '#0d2c22';
  roundRect(ctx, x + 5, centreY - 17, 60, 34, 8); ctx.fill();
  ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + 35, centreY + 7);
  ctx.fillStyle = DIM;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(labelText, x + 35, y - 8);
}

function drawHorizonGauge(ctx, cx, cy, r, flight) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.bankDeg * Math.PI / 180);
  const pitchPx = flight.pitchDeg * 2.1;
  ctx.fillStyle = '#3f7fa8';
  ctx.fillRect(-r - 8, -r - 8 + pitchPx, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * 2.1;
    const len = Math.abs(d) === 10 ? 16 : 10;
    ctx.beginPath(); ctx.moveTo(-len, yy); ctx.lineTo(len, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bezel.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx - 10, cy + 7);
  ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 10, cy + 7);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(234,246,255,0.85)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cx, cy + r + 16);
}

function drawBars(ctx, w, h, flight, mission) {
  const bw = Math.min(430, w * 0.4), x = w / 2 - bw / 2, y = h - 64;
  panel(ctx, x - 14, y - 16, bw + 28, 76, 14);
  const bar = (yy, labelText, frac, color, text) => {
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText(labelText, x, yy + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, x + 52, yy - 8, bw - 130, 15, 7); ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, x + 52, yy - 8, Math.max(8, (bw - 130) * clamp(frac, 0, 1)), 15, 7); ctx.fill();
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(text, x + bw, yy + 4);
  };
  bar(y, 'THR', flight.throttle, '#57c7ff', `${Math.round(flight.throttle * 100)}%`);
  bar(y + 24, 'FUEL', flight.fuel, flight.fuel < 0.16 ? RED : AMBER, `${Math.round(flight.fuel * 100)}%`);
  bar(y + 48, 'HULL', flight.hull, flight.hull < 0.45 ? RED : ACCENT, `${Math.round(flight.hull * 100)}%`);
}

function drawMissionCard(ctx, w, flight, mission, world) {
  const x = 26, y = 16, bw = 272;
  panel(ctx, x, y, bw, 104, 14);
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(mission.name.toUpperCase(), x + 16, y + 28);
  const obj = world.objectives[flight.objectiveIndex];
  ctx.fillStyle = INK;
  ctx.font = '600 15px system-ui, sans-serif';
  const line = obj ? `Next: ${obj.label}${mission.objectives === 'pads' ? ` · ${flight.crates} crates` : ''}` : mission.objectives === 'free' ? 'Free flight — explore!' : 'Route complete';
  ctx.fillText(line, x + 16, y + 53);
  // Objective pips.
  world.objectives.forEach((o, i) => {
    ctx.beginPath();
    ctx.arc(x + 24 + i * 26, y + 76, 8, 0, Math.PI * 2);
    ctx.fillStyle = o.done ? ACCENT : i === flight.objectiveIndex ? AMBER : 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.fillStyle = '#0a1a2c';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(o.kind === 'land' ? 'L' : String(i + 1), x + 24 + i * 26, y + 80);
    ctx.textAlign = 'left';
  });
  const mm = String(Math.floor(flight.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(flight.time % 60)).padStart(2, '0');
  ctx.fillStyle = DIM;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${mm}:${ss}`, x + bw - 16, y + 28);
  ctx.fillStyle = AMBER;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(`${flight.score}`, x + bw - 16, y + 53);
  ctx.fillStyle = DIM;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('SCORE', x + bw - 16, y + 68);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, w, h, flight, world) {
  const size = 150, x = w - size - 26, y = 16;
  panel(ctx, x, y, size, size, 16);
  const scale = (size - 18) / 11000;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wy) => y + size / 2 + wy * scale;
  // Island blob + sea ring.
  ctx.fillStyle = '#1d4e6b';
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2 - 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3e7a4a';
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = (WORLD.islandRadius * (0.88 + 0.1 * Math.sin(a * 3 + 1))) * scale;
    const px = x + size / 2 + Math.cos(a) * r, py = y + size / 2 + Math.sin(a) * r;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  // Runway tick.
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(mx(WORLD.runway.x) - 2, my(WORLD.runway.y) - 9, 4, 18);
  // Objectives.
  world.objectives.forEach((o, i) => {
    ctx.beginPath();
    ctx.arc(mx(o.x), my(o.y), i === flight.objectiveIndex ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = o.done ? ACCENT : i === flight.objectiveIndex ? AMBER : '#cfe8f5';
    ctx.fill();
  });
  // Plane arrow.
  ctx.save();
  ctx.translate(mx(flight.x), my(flight.y));
  ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0a1a2c'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = DIM;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', x + size / 2, y + 15);
}

// Edge arrow + distance to the current objective.
function drawObjectiveArrow(ctx, w, h, flight, world) {
  const obj = world.objectives[flight.objectiveIndex];
  if (!obj) return;
  const dx = obj.x - flight.x, dy = obj.y - flight.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dx, -dy);
  let rel = bearing - flight.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const cx = w / 2, cy = h * 0.40;
  const ax = cx + Math.sin(rel) * Math.min(w * 0.34, 430);
  const ay = cy - Math.cos(rel) * h * 0.17;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.shadowColor = 'rgba(255,215,106,0.8)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const altHint = obj.kind === 'ring'
    ? ` · ${Math.round(obj.altM * 3.281)} ft` : '';
  const text = `${(dist / 1000).toFixed(1)} km${altHint}`;
  const tw = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(7,18,32,0.78)';
  roundRect(ctx, ax - tw / 2, ay + 16, tw, 25, 12); ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.fillText(text, ax, ay + 33);
}

export function banner(ctx, w, y, text, color) {
  ctx.font = '800 21px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 36;
  ctx.fillStyle = 'rgba(7,18,32,0.82)';
  roundRect(ctx, w / 2 - tw / 2, y - 20, tw, 38, 19);
  ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, y + 6);
}
