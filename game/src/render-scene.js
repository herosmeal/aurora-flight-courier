// Chase-view scene rendering: aurora sky, perspective island terrain,
// runway, rings, pads, scatter and the courier plane herself.
// A pinhole camera sits behind and above the aircraft; world points are
// rotated into heading space and projected. No images — all drawn shapes.
import { SKIES, WORLD } from './config.js';
import { terrainHeight, groundColor } from './world.js';
import { cellHash } from './random.js';
import { predictDropLanding } from './flight-model.js';

export function makeCamera(w, h, flight) {
  const horizon = h * 0.46 + flight.pitchDeg * h * 0.006;
  return { w, h, cx: w / 2, horizon, focal: h * 1.05, flight };
}

// Project a world point. Returns null behind the camera.
export function project(cam, x, y, altM) {
  const f = cam.flight;
  const dx = x - f.x, dy = y - f.y;
  const sin = Math.sin(f.heading), cos = Math.cos(f.heading);
  const forward = dx * sin - dy * cos;
  const right = dx * cos + dy * sin;
  if (forward < 14) return null;
  const scale = cam.focal / forward;
  return {
    x: cam.cx + right * scale,
    y: cam.horizon + (f.altM - altM) * scale,
    scale, forward, right,
  };
}

export function drawScene(ctx, cam, world, mission, time) {
  const sky = SKIES[mission.sky];
  drawSky(ctx, cam, sky, time);
  drawTerrain(ctx, cam, sky);
  drawRunway(ctx, cam, time);
  drawScatter(ctx, cam, world, sky, time);
  drawObjectives(ctx, cam, world, time);
  drawDropSight(ctx, cam, world);
  drawCrates(ctx, cam);
  drawParticles(ctx, cam);
  drawPlane(ctx, cam, time);
  if (sky.rain) drawRain(ctx, cam, time);
}

function drawSky(ctx, cam, sky, time) {
  const { w, h, horizon } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Stars fading toward the horizon.
  if (sky.stars > 0) {
    for (let i = 0; i < 150; i++) {
      const sx = cellHash(i, 3, 91) * w;
      const sy = cellHash(i, 8, 97) * horizon * 0.82;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
      ctx.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * tw) * sky.stars})`;
      const r = cellHash(i, 5, 83) > 0.9 ? 2 : 1.2;
      ctx.fillRect(sx, sy, r, r);
    }
  }
  // Sun low over the sea, offset by heading so it swings as you turn.
  const sunX = cam.cx - Math.sin(cam.flight.heading) * w * 0.55;
  const sunY = horizon - h * 0.13;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.34);
  glow.addColorStop(0, sky.sun);
  glow.addColorStop(0.18, 'rgba(255,205,140,0.55)');
  glow.addColorStop(1, 'rgba(255,205,140,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - h * 0.34, sunY - h * 0.34, h * 0.68, h * 0.68);
  ctx.fillStyle = sky.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.032, 0, Math.PI * 2); ctx.fill();
  // Aurora curtains: three translucent ribbons waving over the ridge.
  if (sky.aurora > 0) {
    const bands = [
      ['rgba(84,255,190,', 0.30, 0.08],
      ['rgba(64,200,255,', 0.22, 0.15],
      ['rgba(190,120,255,', 0.16, 0.22],
    ];
    bands.forEach(([color, alpha, base], bi) => {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const wave = Math.sin(x / w * 5.2 + time * 0.35 + bi * 1.4) * h * 0.045
          + Math.sin(x / w * 11 + time * 0.6) * h * 0.016;
        const y = h * base + wave;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let x = w; x >= 0; x -= 24) {
        const wave = Math.sin(x / w * 5.2 + time * 0.35 + bi * 1.4) * h * 0.045;
        ctx.lineTo(x, h * base + wave + h * (0.13 - bi * 0.02));
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, h * base, 0, h * (base + 0.14));
      g.addColorStop(0, color + '0)');
      g.addColorStop(0.35, color + (alpha * sky.aurora) + ')');
      g.addColorStop(1, color + '0)');
      ctx.fillStyle = g;
      ctx.fill();
    });
  }
  // Distant mountain silhouette ring.
  ctx.fillStyle = 'rgba(38,58,86,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, horizon + 2);
  for (let x = 0; x <= w; x += 32) {
    const bearing = cam.flight.heading + (x / w - 0.5) * 1.9;
    const peak = valueAtBearing(bearing);
    ctx.lineTo(x, horizon - peak * h * 0.16 + 2);
  }
  ctx.lineTo(w, horizon + 2);
  ctx.closePath();
  ctx.fill();
}

function valueAtBearing(bearing) {
  const i = Math.floor(((bearing % (Math.PI * 2)) + Math.PI * 2) / (Math.PI * 2) * 72);
  const frac = ((bearing / (Math.PI * 2) * 72) % 1 + 1) % 1;
  const a = cellHash(i % 72, 21, 67), b = cellHash((i + 1) % 72, 21, 67);
  return 0.25 + (a + (b - a) * frac) * 0.85;
}

// Perspective ground mesh: rows of quads in heading space, coloured by
// the terrain cell beneath each quad centre.
function drawTerrain(ctx, cam, sky) {
  const f = cam.flight;
  const sin = Math.sin(f.heading), cos = Math.cos(f.heading);
  const rows = [];
  let depth = 60;
  for (let i = 0; i < 30; i++) { rows.push(depth); depth *= 1.24; }
  const cols = 25, halfSpan = 1.15; // lateral span as a multiple of depth
  const pointAt = (forward, right) => {
    // heading-space -> world
    const x = f.x + sin * forward + cos * right;
    const y = f.y - cos * forward + sin * right;
    return { x, y };
  };
  for (let r = rows.length - 2; r >= 0; r--) {
    const d0 = rows[r], d1 = rows[r + 1];
    for (let c = 0; c < cols; c++) {
      const t0 = -halfSpan + (2 * halfSpan * c) / cols;
      const t1 = -halfSpan + (2 * halfSpan * (c + 1)) / cols;
      const corners = [
        [d0, t0 * d0], [d0, t1 * d0], [d1, t1 * d1], [d1, t0 * d1],
      ].map(([fwd, right]) => {
        const wp = pointAt(fwd, right);
        const alt = terrainHeight(wp.x, wp.y);
        const scale = cam.focal / fwd;
        return { sx: cam.cx + right * scale, sy: cam.horizon + (f.altM - alt) * scale, wp };
      });
      const centre = pointAt((d0 + d1) / 2, ((t0 + t1) / 2) * (d0 + d1) / 2);
      ctx.fillStyle = groundColor(centre.x, centre.y, sky);
      ctx.beginPath();
      corners.forEach((p, i) => i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  // Sea haze at the horizon line.
  const haze = ctx.createLinearGradient(0, cam.horizon - 6, 0, cam.horizon + cam.h * 0.1);
  haze.addColorStop(0, 'rgba(220,235,240,0.35)');
  haze.addColorStop(1, 'rgba(220,235,240,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, cam.horizon - 6, cam.w, cam.h * 0.1 + 6);
}

function quad(ctx, cam, pts, fill) {
  const projected = pts.map(([x, y, alt]) => project(cam, x, y, alt));
  if (projected.some((p) => !p)) return false;
  ctx.fillStyle = fill;
  ctx.beginPath();
  projected.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
  ctx.fill();
  return true;
}

function drawRunway(ctx, cam, time) {
  const r = WORLD.runway;
  const alt = terrainHeight(r.x, r.y) + 1;
  const hw = r.width / 2, hl = r.length / 2;
  // Apron, strip, threshold bars and centreline dashes.
  quad(ctx, cam, [[r.x - hw - 46, r.y - hl - 30, alt], [r.x + hw + 46, r.y - hl - 30, alt],
    [r.x + hw + 46, r.y + hl + 30, alt], [r.x - hw - 46, r.y + hl + 30, alt]], '#5b6670');
  quad(ctx, cam, [[r.x - hw, r.y - hl, alt + 0.4], [r.x + hw, r.y - hl, alt + 0.4],
    [r.x + hw, r.y + hl, alt + 0.4], [r.x - hw, r.y + hl, alt + 0.4]], '#39424c');
  for (let i = 0; i < 9; i++) {
    const y = r.y - hl + 70 + i * 118;
    quad(ctx, cam, [[r.x - 3, y, alt + 0.8], [r.x + 3, y, alt + 0.8],
      [r.x + 3, y + 52, alt + 0.8], [r.x - 3, y + 52, alt + 0.8]], '#f4f6f8');
  }
  for (const endY of [r.y - hl + 26, r.y + hl - 26]) {
    for (let i = -2; i <= 2; i++) {
      quad(ctx, cam, [[r.x + i * 13 - 4, endY - 16, alt + 0.8], [r.x + i * 13 + 4, endY - 16, alt + 0.8],
        [r.x + i * 13 + 4, endY + 16, alt + 0.8], [r.x + i * 13 - 4, endY + 16, alt + 0.8]], '#f4f6f8');
    }
  }
  // Edge lights, lit and blinking in sequence toward the threshold.
  for (let i = 0; i <= 12; i++) {
    const y = r.y - hl + (i / 12) * r.length;
    for (const side of [-1, 1]) {
      const p = project(cam, r.x + side * (hw + 7), y, alt + 2);
      if (!p) continue;
      const on = Math.sin(time * 5 - i * 0.7) > -0.2;
      ctx.fillStyle = on ? '#ffd76a' : '#8a7434';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 2.4), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hangar + tower beside the strip.
  drawBuilding(ctx, cam, r.x + 190, r.y + 240, 120, 70, 26, '#b8543f', '#7e3828');
  drawBuilding(ctx, cam, r.x - 210, r.y - 120, 54, 54, 64, '#e8e2d4', '#31506e');
  const beacon = project(cam, r.x - 210, r.y - 120, terrainHeight(r.x - 210, r.y - 120) + 70);
  if (beacon && Math.sin(time * 4) > 0) {
    ctx.fillStyle = '#7dffce';
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y, Math.max(2, beacon.scale * 4), 0, Math.PI * 2); ctx.fill();
  }
}

function drawBuilding(ctx, cam, x, y, wdt, dep, height, wall, roof) {
  const base = terrainHeight(x, y);
  const hw = wdt / 2, hd = dep / 2;
  // Two visible faces + roof; good enough at chase distance, reads solid.
  quad(ctx, cam, [[x - hw, y + hd, base], [x + hw, y + hd, base],
    [x + hw, y + hd, base + height], [x - hw, y + hd, base + height]], wall);
  quad(ctx, cam, [[x + hw, y - hd, base], [x + hw, y + hd, base],
    [x + hw, y + hd, base + height], [x + hw, y - hd, base + height]], shade(wall, 0.78));
  quad(ctx, cam, [[x - hw - 4, y - hd - 4, base + height], [x + hw + 4, y - hd - 4, base + height],
    [x + hw + 4, y + hd + 4, base + height], [x - hw - 4, y + hd + 4, base + height]], roof);
  // Lit windows on the south face.
  const cols = Math.max(2, Math.floor(wdt / 26));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < Math.max(1, Math.floor(height / 20)); j++) {
      const wx = x - hw + (i + 0.5) * (wdt / cols);
      const wz = base + 8 + j * 19;
      quad(ctx, cam, [[wx - 4, y + hd + 0.6, wz], [wx + 4, y + hd + 0.6, wz],
        [wx + 4, y + hd + 0.6, wz + 7], [wx - 4, y + hd + 0.6, wz + 7]], '#ffd76a');
    }
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

function drawScatter(ctx, cam, world, sky, time) {
  const items = [];
  const collect = (list, kind) => {
    for (const o of list) {
      const p = project(cam, o.x, o.y, o.h ?? 0);
      if (p && p.forward < 7500) items.push({ ...o, kind, p });
    }
  };
  collect(world.peaks, 'peak');
  collect(world.trees, 'tree');
  collect(world.houses, 'house');
  collect(world.boats, 'boat');
  items.sort((a, b) => b.p.forward - a.p.forward);
  for (const o of items) {
    const s = o.p.scale;
    if (o.kind === 'peak') {
      const wdt = 340 * o.s * s, hgt = (o.h + 130) * s;
      ctx.fillStyle = '#5d6d7d';
      ctx.beginPath();
      ctx.moveTo(o.p.x - wdt / 2, o.p.y);
      ctx.lineTo(o.p.x, o.p.y - hgt);
      ctx.lineTo(o.p.x + wdt / 2, o.p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2f6fa';
      ctx.beginPath();
      ctx.moveTo(o.p.x - wdt * 0.16, o.p.y - hgt * 0.68);
      ctx.lineTo(o.p.x, o.p.y - hgt);
      ctx.lineTo(o.p.x + wdt * 0.16, o.p.y - hgt * 0.68);
      ctx.lineTo(o.p.x + wdt * 0.05, o.p.y - hgt * 0.6);
      ctx.lineTo(o.p.x - wdt * 0.04, o.p.y - hgt * 0.66);
      ctx.closePath(); ctx.fill();
    } else if (o.kind === 'tree') {
      const hgt = 26 * o.s * s;
      if (hgt < 2.5) continue;
      ctx.fillStyle = '#1f4d33';
      ctx.beginPath();
      ctx.moveTo(o.p.x - hgt * 0.32, o.p.y);
      ctx.lineTo(o.p.x, o.p.y - hgt);
      ctx.lineTo(o.p.x + hgt * 0.32, o.p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c6b47';
      ctx.beginPath();
      ctx.moveTo(o.p.x - hgt * 0.24, o.p.y - hgt * 0.42);
      ctx.lineTo(o.p.x, o.p.y - hgt * 1.12);
      ctx.lineTo(o.p.x + hgt * 0.24, o.p.y - hgt * 0.42);
      ctx.closePath(); ctx.fill();
    } else if (o.kind === 'house') {
      if (s < 0.012) continue;
      const walls = ['#e8dcc4', '#d9b48f', '#c4d4de', '#e5c9c9'][Math.floor(o.tone * 4)];
      const roofs = ['#8c4632', '#31506e', '#5d6d7d', '#7a4a2b'][Math.floor(o.tone * 4)];
      drawBuilding(ctx, cam, o.x, o.y, 34 * o.s, 28 * o.s, 17 * o.s, walls, roofs);
    } else if (o.kind === 'boat') {
      const len = 42 * s;
      if (len < 3) continue;
      ctx.fillStyle = o.tone > 0.5 ? '#e8e2d4' : '#b8543f';
      ctx.beginPath();
      ctx.ellipse(o.p.x, o.p.y, len / 2, Math.max(1.5, len * 0.12), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(o.p.x, o.p.y - len * 0.5);
      ctx.lineTo(o.p.x, o.p.y);
      ctx.lineTo(o.p.x + len * 0.3, o.p.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // Lighthouse with a sweeping beam.
  const lh = WORLD.lighthouse;
  const base = terrainHeight(lh.x, lh.y);
  drawBuilding(ctx, cam, lh.x, lh.y, 30, 30, 78, '#f0ead8', '#b83a2e');
  const lamp = project(cam, lh.x, lh.y, base + 84);
  if (lamp) {
    const sweep = Math.sin(time * 0.7) * cam.w * 0.16;
    const g = ctx.createLinearGradient(lamp.x, lamp.y, lamp.x + sweep, lamp.y + 30);
    g.addColorStop(0, 'rgba(255,240,180,0.5)');
    g.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y);
    ctx.lineTo(lamp.x + sweep, lamp.y + 44);
    ctx.lineTo(lamp.x + sweep, lamp.y - 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, lamp.scale * 5), 0, Math.PI * 2); ctx.fill();
  }
  // Clouds drift slowly east; billboards with soft stacked puffs.
  for (const c of world.clouds) {
    const driftX = c.x + ((time * 14) % 13000);
    const wrappedX = driftX > 6500 ? driftX - 13000 : driftX;
    const p = project(cam, wrappedX, c.y, c.altM);
    if (!p || p.forward > 9000 || p.forward < 850) continue;
    const wdt = Math.min(330, 300 * c.s * p.scale), hgt = wdt * 0.24;
    if (wdt < 14) continue;
    ctx.fillStyle = sky.rain ? 'rgba(96,108,124,0.78)' : 'rgba(255,255,255,0.62)';
    for (const [ox, oy, rr] of [[-0.3, 0.1, 0.3], [0, -0.12, 0.42], [0.32, 0.08, 0.3], [0.05, 0.16, 0.36]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * wdt, p.y + oy * hgt, rr * wdt, rr * hgt * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawObjectives(ctx, cam, world, time) {
  const current = cam.flight.objectiveIndex;
  world.objectives.forEach((obj, i) => {
    if (obj.kind === 'ring') {
      const p = project(cam, obj.x, obj.y, obj.altM);
      if (!p) return;
      const r = Math.max(7, obj.radiusM * p.scale);
      const active = i === current, done = obj.done;
      const pulse = active ? 1 + Math.sin(time * 4) * 0.05 : 1;
      ctx.lineWidth = Math.max(2.5, r * 0.09);
      ctx.strokeStyle = done ? 'rgba(125,255,206,0.35)' : active ? '#7dffce' : 'rgba(160,220,255,0.55)';
      ctx.shadowColor = active ? '#2ee6a8' : 'transparent';
      ctx.shadowBlur = active ? 18 : 0;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * pulse, r * 0.92 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      // Guide lights around the rim.
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + time * 0.8;
        ctx.fillStyle = active ? '#d8fff0' : 'rgba(200,235,255,0.7)';
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * r * pulse, p.y + Math.sin(a) * r * 0.92 * pulse,
          Math.max(1.6, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      if (active) label(ctx, p.x, p.y - r - 14, obj.label.toUpperCase(), '#7dffce');
    } else if (obj.kind === 'pad') {
      const alt = terrainHeight(obj.x, obj.y) + 1.5;
      const active = i === current;
      const ringPts = [];
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        ringPts.push([obj.x + Math.cos(a) * obj.radiusM, obj.y + Math.sin(a) * obj.radiusM, alt]);
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = obj.done ? 'rgba(125,255,206,0.5)' : active ? '#ffe27d' : 'rgba(255,226,125,0.45)';
      ctx.beginPath();
      let started = false;
      for (const [x, y, a2] of ringPts) {
        const p = project(cam, x, y, a2);
        if (!p) { started = false; continue; }
        started ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
        started = true;
      }
      ctx.closePath(); ctx.stroke();
      // Light pillar so the pad reads from altitude.
      if (active && !obj.done) {
        const baseP = project(cam, obj.x, obj.y, alt);
        const topP = project(cam, obj.x, obj.y, alt + 260);
        if (baseP && topP) {
          const g = ctx.createLinearGradient(0, topP.y, 0, baseP.y);
          g.addColorStop(0, 'rgba(255,226,125,0)');
          g.addColorStop(1, 'rgba(255,226,125,0.34)');
          ctx.fillStyle = g;
          const wdt = Math.max(6, obj.radiusM * baseP.scale * 0.7);
          ctx.fillRect(baseP.x - wdt / 2, topP.y, wdt, baseP.y - topP.y);
          label(ctx, baseP.x, topP.y - 10, obj.label.toUpperCase(), '#ffe27d');
        }
      }
    }
  });
  // Landing objective: glide-path chevrons to the threshold.
  const obj = world.objectives[current];
  if (obj && obj.kind === 'land') {
    for (let i = 0; i < 5; i++) {
      const y = WORLD.runway.y + WORLD.runway.length / 2 + 240 + i * 300;
      const p = project(cam, WORLD.runway.x, y, 60 + i * 46);
      if (!p) continue;
      const s = Math.max(8, 46 * p.scale);
      ctx.strokeStyle = i === 0 ? '#7dffce' : 'rgba(125,255,206,0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - s * 0.5);
      ctx.lineTo(p.x, p.y + s * 0.4);
      ctx.lineTo(p.x + s, p.y - s * 0.5);
      ctx.stroke();
    }
    const p = project(cam, WORLD.runway.x, WORLD.runway.y, 40);
    if (p) label(ctx, p.x, p.y - 70, 'LAND ON THE RUNWAY', '#7dffce');
  }
}

function label(ctx, x, y, text, color) {
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const wdt = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(8,20,34,0.72)';
  roundRect(ctx, x - wdt / 2, y - 13, wdt, 24, 12);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y + 4);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrates(ctx, cam) {
  for (const c of cam.flight.cratesFalling) {
    const p = project(cam, c.x, c.y, c.altM);
    if (!p) continue;
    const s = Math.max(4, 9 * p.scale);
    if (c.chute && !c.landedAt) {
      ctx.fillStyle = '#ff8a5c';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - s * 1.7, s * 1.5, s * 0.62, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
      ctx.moveTo(p.x + s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = c.hit ? '#7dffce' : '#c98d4b';
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.strokeStyle = '#7a5326';
    ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
  }
}

function drawParticles(ctx, cam) {
  for (const p of cam.flight.particles) {
    const s = project(cam, p.x, p.y, p.altM);
    if (!s) continue;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1.6, 3.4 * s.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The courier plane "Sable", seen from behind-above, banking with the turn.
function drawPlane(ctx, cam, time) {
  const f = cam.flight;
  const w = cam.w, h = cam.h;
  const size = Math.min(w, h) * 0.30;
  const cx = cam.cx + f.bankDeg * w * 0.0016;
  const cy = h * 0.665 - f.pitchDeg * h * 0.004;
  const roll = -f.bankDeg * Math.PI / 180 * 0.82;

  // Contrails from the wingtips when fast or pulling.
  if (f.speedKt > 96 && !f.landed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < f.trail.length; i += 3) {
        const t = f.trail[i];
        const p = project(cam, t.x, t.y, t.altM);
        if (!p) continue;
        const spread = side * size * 0.52 * Math.min(1, p.scale * 26);
        const x = p.x + spread, y = p.y + size * 0.05;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  const u = size / 100; // design units
  // Shadow-soft ellipse under the airframe.
  ctx.fillStyle = 'rgba(6,18,30,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 16 * u, 58 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();
  // Main wing (high-wing courier) with orange tips and aileron lines.
  const wing = (side) => {
    ctx.fillStyle = '#f2ede0';
    ctx.beginPath();
    ctx.moveTo(side * 6 * u, -8 * u);
    ctx.lineTo(side * 56 * u, 2 * u);
    ctx.lineTo(side * 58 * u, 9 * u);
    ctx.lineTo(side * 8 * u, 6 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e86a33';
    ctx.beginPath();
    ctx.moveTo(side * 44 * u, -0.5 * u);
    ctx.lineTo(side * 56 * u, 2 * u);
    ctx.lineTo(side * 58 * u, 9 * u);
    ctx.lineTo(side * 45 * u, 6.5 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,80,95,0.5)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.moveTo(side * 20 * u, 4.5 * u); ctx.lineTo(side * 43 * u, 5.5 * u);
    ctx.stroke();
  };
  wing(-1); wing(1);
  // Fuselage tapering to the tail.
  const bodyGrad = ctx.createLinearGradient(-10 * u, 0, 10 * u, 0);
  bodyGrad.addColorStop(0, '#cfd8de');
  bodyGrad.addColorStop(0.5, '#fdfbf4');
  bodyGrad.addColorStop(1, '#b9c6cf');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -34 * u);
  ctx.bezierCurveTo(9 * u, -30 * u, 10 * u, -12 * u, 7 * u, 8 * u);
  ctx.bezierCurveTo(5 * u, 22 * u, 3 * u, 30 * u, 0, 33 * u);
  ctx.bezierCurveTo(-3 * u, 30 * u, -5 * u, 22 * u, -7 * u, 8 * u);
  ctx.bezierCurveTo(-10 * u, -12 * u, -9 * u, -30 * u, 0, -34 * u);
  ctx.fill();
  // Courier stripe + cargo pod.
  ctx.fillStyle = '#e86a33';
  ctx.beginPath();
  ctx.moveTo(-7.6 * u, -2 * u); ctx.lineTo(7.6 * u, -2 * u);
  ctx.lineTo(6.4 * u, 4 * u); ctx.lineTo(-6.4 * u, 4 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#31506e';
  roundRect(ctx, -6 * u, 8 * u, 12 * u, 13 * u, 4 * u);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${7 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('POST', 0, 17.5 * u);
  // Canopy glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -30 * u, 0, -8 * u);
  glass.addColorStop(0, '#bfe6f5');
  glass.addColorStop(0.55, '#3f7fa8');
  glass.addColorStop(1, '#1d4258');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -31 * u);
  ctx.bezierCurveTo(6.5 * u, -28 * u, 7 * u, -16 * u, 5.5 * u, -9 * u);
  ctx.lineTo(-5.5 * u, -9 * u);
  ctx.bezierCurveTo(-7 * u, -16 * u, -6.5 * u, -28 * u, 0, -31 * u);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-2.4 * u, -22 * u, 1.7 * u, 5.5 * u, 0.25, 0, Math.PI * 2);
  ctx.fill();
  // Tailplane + fin with the Northlight star.
  ctx.fillStyle = '#f2ede0';
  ctx.beginPath();
  ctx.moveTo(-20 * u, 27 * u); ctx.lineTo(20 * u, 27 * u);
  ctx.lineTo(17 * u, 33 * u); ctx.lineTo(-17 * u, 33 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e86a33';
  ctx.beginPath();
  ctx.moveTo(-2.6 * u, 33 * u); ctx.lineTo(0, 14 * u); ctx.lineTo(2.6 * u, 33 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  star(ctx, 0, 25 * u, 3.4 * u);
  // Propeller blur disc + spinner, spinning with throttle.
  const propR = 15 * u;
  ctx.fillStyle = 'rgba(220,232,240,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -35 * u, propR, propR * 0.30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,248,252,0.5)';
  ctx.lineWidth = 1.6 * u;
  const spin = time * (14 + f.throttle * 40);
  for (let i = 0; i < 3; i++) {
    const a = spin + i * Math.PI * 2 / 3;
    ctx.beginPath();
    ctx.moveTo(0, -35 * u);
    ctx.lineTo(Math.cos(a) * propR, -35 * u + Math.sin(a) * propR * 0.30);
    ctx.stroke();
  }
  ctx.fillStyle = '#e86a33';
  ctx.beginPath(); ctx.ellipse(0, -35 * u, 3 * u, 2.2 * u, 0, 0, Math.PI * 2); ctx.fill();
  // Navigation lights: red left, green right, white tail strobe.
  const light = (x, y, color, on = true) => {
    if (!on) return;
    ctx.fillStyle = color;
    ctx.shadowColor = color; ctx.shadowBlur = 12 * u;
    ctx.beginPath(); ctx.arc(x, y, 2.1 * u, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  };
  light(-57 * u, 6 * u, '#ff4d4d');
  light(57 * u, 6 * u, '#3dff7a');
  light(0, 33 * u, '#ffffff', Math.sin(time * 6) > 0.55);
  ctx.restore();
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

function drawRain(ctx, cam, time) {
  ctx.strokeStyle = 'rgba(190,215,235,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const speed = 620 + cellHash(i, 2, 31) * 380;
    const x = (cellHash(i, 1, 29) * (cam.w + 240) + time * 130) % (cam.w + 240) - 120;
    const y = (cellHash(i, 4, 37) * cam.h + time * speed) % cam.h;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
  // Gust vignette pulsing with the wind.
  const gust = Math.abs(cam.flight.gust);
  if (gust > 0.55) {
    const g = ctx.createRadialGradient(cam.cx, cam.h / 2, cam.h * 0.36, cam.cx, cam.h / 2, cam.h * 0.85);
    g.addColorStop(0, 'rgba(20,30,45,0)');
    g.addColorStop(1, `rgba(20,30,45,${(gust - 0.55) * 0.5})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.w, cam.h);
  }
}

// Amber X where a crate dropped now would land, when a pad is next.
function drawDropSight(ctx, cam, world) {
  const f = cam.flight;
  const obj = world.objectives[f.objectiveIndex];
  if (!obj || obj.kind !== 'pad' || f.crates <= 0 || f.landed) return;
  const spot = predictDropLanding(f);
  const p = project(cam, spot.x, spot.y, terrainHeight(spot.x, spot.y) + 2);
  if (!p) return;
  const onTarget = Math.hypot(spot.x - obj.x, spot.y - obj.y) < obj.radiusM;
  const s = Math.max(10, 26 * p.scale);
  ctx.strokeStyle = onTarget ? '#7dffce' : '#ffd76a';
  ctx.lineWidth = 3.4;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(p.x - s, p.y - s * 0.45); ctx.lineTo(p.x + s, p.y + s * 0.45);
  ctx.moveTo(p.x + s, p.y - s * 0.45); ctx.lineTo(p.x - s, p.y + s * 0.45);
  ctx.stroke();
  ctx.shadowBlur = 0;
  label(ctx, p.x, p.y - s - 12, onTarget ? 'DROP!' : 'DROP SIGHT', onTarget ? '#7dffce' : '#ffd76a');
}
