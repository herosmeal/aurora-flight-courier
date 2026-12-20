// Title, briefing, help and debrief screens, drawn over the live scene
// so the island is always behind the words.
import { MISSIONS } from './config.js';
import { starRating } from './flight-model.js';
import { roundRect } from './render-scene.js';

const PANEL = 'rgba(7,18,32,0.86)';
const INK = '#eaf6ff';
const DIM = '#a9cadd';
const ACCENT = '#7dffce';
const AMBER = '#ffd76a';

function card(ctx, w, h, cw, ch) {
  const x = w / 2 - cw / 2, y = h / 2 - ch / 2;
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, cw, ch, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,206,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  return { x, y };
}

function wrap(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

export function drawTitle(ctx, w, h, selected, best, time) {
  // Title block, top centre, over the dawn scene.
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(4,12,24,0.75)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = AMBER;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('N O R T H L I G H T   P O S T   P R E S E N T S', w / 2, h * 0.115);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.min(76, w * 0.062)}px system-ui, sans-serif`;
  ctx.fillText('AURORA FLIGHT COURIER', w / 2, h * 0.115 + 62);
  ctx.fillStyle = ACCENT;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Rings to thread · cargo to drop · one storm to come home through', w / 2, h * 0.115 + 98);
  ctx.shadowBlur = 0;

  // Mission cards.
  const cw = Math.min(880, w * 0.86);
  const x = w / 2 - cw / 2;
  let y = h * 0.40;
  MISSIONS.forEach((mission, i) => {
    const ch = 74;
    const active = i === selected;
    ctx.fillStyle = active ? 'rgba(13,44,54,0.94)' : 'rgba(7,18,32,0.78)';
    roundRect(ctx, x, y, cw, ch, 16);
    ctx.fill();
    ctx.strokeStyle = active ? ACCENT : 'rgba(169,202,221,0.35)';
    ctx.lineWidth = active ? 2.6 : 1.2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? '#ffffff' : INK;
    ctx.font = '800 23px system-ui, sans-serif';
    ctx.fillText(mission.name, x + 26, y + 34);
    ctx.fillStyle = DIM;
    ctx.font = '500 15.5px system-ui, sans-serif';
    const brief = mission.brief.length > 96 ? mission.brief.slice(0, mission.brief.lastIndexOf(' ', 96)) + '…' : mission.brief;
    ctx.fillText(brief, x + 26, y + 59);
    if (best[mission.id]) {
      ctx.textAlign = 'right';
      ctx.fillStyle = AMBER;
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText(`BEST ${best[mission.id]}`, x + cw - 24, y + 34);
      ctx.textAlign = 'left';
    }
    if (active) {
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      const bob = Math.sin(time * 5) * 4;
      ctx.moveTo(x - 26 + bob, y + ch / 2 - 11);
      ctx.lineTo(x - 8 + bob, y + ch / 2);
      ctx.lineTo(x - 26 + bob, y + ch / 2 + 11);
      ctx.closePath(); ctx.fill();
    }
    y += ch + 13;
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(4,12,24,0.8)'; ctx.shadowBlur = 10;
  ctx.fillText('↑ ↓ choose · ENTER or click to fly · H help', w / 2, y + 26);
  ctx.shadowBlur = 0;
}

export function drawBriefing(ctx, w, h, mission) {
  const { x, y } = card(ctx, w, h, Math.min(720, w * 0.88), 360);
  const cw = Math.min(720, w * 0.88);
  ctx.textAlign = 'left';
  ctx.fillStyle = ACCENT;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('FLIGHT MANIFEST', x + 42, y + 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(mission.name, x + 42, y + 102);
  ctx.fillStyle = INK;
  ctx.font = '500 19px system-ui, sans-serif';
  wrap(ctx, mission.brief, x + 42, y + 146, cw - 84, 28);
  ctx.fillStyle = DIM;
  ctx.font = '600 16px system-ui, sans-serif';
  const facts = [
    `Wind ${mission.windKt} kt`,
    mission.parSeconds ? `Par ${Math.floor(mission.parSeconds / 60)}:${String(mission.parSeconds % 60).padStart(2, '0')}` : 'No clock',
    mission.crates ? `${mission.crates} crates aboard` : 'Fuel and hull count toward score',
  ];
  ctx.fillText(facts.join('   ·   '), x + 42, y + 252);
  ctx.fillStyle = AMBER;
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTER — wheels up', w / 2, y + 312);
}

export function drawHelp(ctx, w, h) {
  const { x, y } = card(ctx, w, h, Math.min(760, w * 0.9), 470);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('How to fly Sable', x + 42, y + 58);
  const rows = [
    ['← →  or  A / D', 'Bank and turn (mouse left/right also steers)'],
    ['↑ / ↓', 'Climb / descend (mouse up/down also pitches)'],
    ['W / S  or  wheel', 'Throttle up / down — brake on the runway with S'],
    ['SPACE  or  click', 'Drop a cargo crate (lead the pad, mind the chute)'],
    ['P', 'Pause'], ['M', 'Sound on/off'], ['R', 'Restart the sortie'], ['ESC', 'Back to the hangar'],
  ];
  ctx.font = '600 18px system-ui, sans-serif';
  rows.forEach(([key, what], i) => {
    const yy = y + 104 + i * 36;
    ctx.fillStyle = AMBER;
    ctx.fillText(key, x + 42, yy);
    ctx.fillStyle = INK;
    ctx.fillText(what, x + 268, yy);
  });
  ctx.fillStyle = DIM;
  ctx.font = '500 16.5px system-ui, sans-serif';
  wrap(ctx, 'Flying well: throttle is energy. Climbing bleeds speed, diving buys it back. Below 64 kt she stalls and sinks. Land slow, lined up with the strip, wings level — and watch fuel: the gauge is part of every decision.',
    x + 42, y + 104 + rows.length * 36 + 16, Math.min(760, w * 0.9) - 84, 24);
  ctx.fillStyle = ACCENT;
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('H or ESC — back', w / 2, y + 438);
}

export function drawDebrief(ctx, w, h, flight, mission, isBest) {
  const { x, y } = card(ctx, w, h, Math.min(680, w * 0.88), 420);
  const cw = Math.min(680, w * 0.88);
  const success = flight.outcome === 'success';
  ctx.textAlign = 'center';
  ctx.fillStyle = success ? ACCENT : '#ff8a7a';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(mission.name.toUpperCase() + ' — DEBRIEF', w / 2, y + 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px system-ui, sans-serif';
  const headline = success ? 'Mail delivered!'
    : flight.outcome === 'ditched' ? 'Down in the sea'
    : flight.outcome === 'fuel' ? 'Out of fuel'
    : 'Sable is bent';
  ctx.fillText(headline, w / 2, y + 102);
  // Stars.
  const stars = starRating(flight, mission);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < stars ? AMBER : 'rgba(255,255,255,0.22)';
    starPath(ctx, w / 2 + (i - 1) * 64, y + 152, i === 1 ? 27 : 22);
    ctx.fill();
  }
  const mm = String(Math.floor(flight.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(flight.time % 60)).padStart(2, '0');
  const rows = [
    ['Objectives', `${flight.objectiveIndex} / ${mission.count || '—'}`],
    ['Time', `${mm}:${ss}${mission.parSeconds ? `  (par ${Math.floor(mission.parSeconds / 60)}:${String(mission.parSeconds % 60).padStart(2, '0')})` : ''}`],
    ['Fuel left', `${Math.round(flight.fuel * 100)}%`],
    ['Hull', `${Math.round(flight.hull * 100)}%`],
    ['Score', `${flight.score}${isBest && success ? '  — new best!' : ''}`],
  ];
  ctx.font = '600 19px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    const yy = y + 206 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText(k, x + 90, yy);
    ctx.textAlign = 'right';
    ctx.fillStyle = k === 'Score' ? AMBER : INK;
    if (k === 'Score') ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(v, x + cw - 90, yy);
    ctx.font = '600 19px system-ui, sans-serif';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(success ? 'ENTER — next sortie · R — fly it again · ESC — hangar'
    : 'R — try again · ESC — hangar', w / 2, y + 392);
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(5,12,22,0.45)';
  ctx.fillRect(0, 0, w, h);
  const { y } = card(ctx, w, h, 420, 190);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText('Paused', w / 2, y + 74);
  ctx.fillStyle = DIM;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('P or ENTER — resume · ESC — hangar', w / 2, y + 122);
}

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? r : r * 0.46;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
}
