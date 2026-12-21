// Instruments lit like a real panel: big speed and altitude readouts, a compass strip,
// artificial horizon, fuel and hull bars, a radar with the target, and the mission banner.
import { CONFIG, KT, FT, clamp, headingDeg, wrapAngle } from './config.js';
import { missionProgress } from './missions.js';
import { project } from './render-world.js';

const PANEL = 'rgba(16,24,38,0.72)';
const AMBER = '#ffc44d';
const INK = '#f4f8ff';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,77,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

export function drawHud(ctx, w, h, plane, state, cam, objective, time) {
  drawCompass(ctx, w, plane);
  drawMissionBanner(ctx, w, plane, state);
  drawSpeedTape(ctx, h, plane);
  drawAltitudeTape(ctx, w, h, plane);
  drawHorizon(ctx, w, h, plane);
  drawBars(ctx, h, plane);
  drawRadar(ctx, w, h, plane, objective);
  drawTargetMarker(ctx, w, h, plane, cam, objective, time);
  drawWarnings(ctx, w, h, plane, state, time);
}

function drawCompass(ctx, w, plane) {
  const cw = Math.min(560, w * 0.46), x = (w - cw) / 2, y = 14;
  panel(ctx, x, y, cw, 46);
  const hdg = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, cw - 6, 40, 9); ctx.clip();
  ctx.textAlign = 'center';
  const pxPerDeg = cw / 90;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const sx = w / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : 'rgba(244,248,255,0.5)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, y + 34);
    ctx.lineTo(sx, y + (major ? 22 : 28));
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg).padStart(3, '0');
      ctx.font = `800 ${label.length === 1 ? 21 : 15}px system-ui, sans-serif`;
      ctx.fillStyle = label === 'N' ? '#ff6a55' : INK;
      ctx.fillText(label, sx, y + 20);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 46); ctx.lineTo(w / 2 + 8, y + 46); ctx.lineTo(w / 2, y + 58);
  ctx.closePath(); ctx.fill();
  panel(ctx, w / 2 - 52, y + 58, 104, 36, 9);
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y + 85);
}

function drawMissionBanner(ctx, w, plane, state) {
  const bw = Math.min(620, w * 0.52), x = (w - bw) / 2, y = 116;
  panel(ctx, x, y, bw, 62);
  ctx.textAlign = 'center';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(state.mission.name.toUpperCase(), w / 2, y + 27);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const line = state.messageTime > 0 ? state.message : missionProgress({ ...state, _fuel: plane.fuel });
  ctx.fillText(line, w / 2, y + 52);
  // Score, top-left.
  panel(ctx, 16, 14, 168, 62);
  ctx.textAlign = 'left';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,248,255,0.75)';
  ctx.fillText('SCORE', 32, 38);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(String(state.score), 32, 68);
  // Clock, top-right.
  panel(ctx, w - 184, 14, 168, 62);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,248,255,0.75)';
  ctx.fillText('SORTIE TIME', w - 168, 38);
  const t = Math.floor(state.time);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, w - 168, 68);
}

function tape(ctx, x, y, tw, th, value, step, format, label, unit, warn) {
  panel(ctx, x, y, tw, th);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, tw - 6, th - 6, 9); ctx.clip();
  ctx.textAlign = 'center';
  const pxPerUnit = th / (step * 6);
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const sy = y + th / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(244,248,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 8, sy); ctx.lineTo(x + 24, sy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + tw - 24, sy); ctx.lineTo(x + tw - 8, sy); ctx.stroke();
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,248,255,0.8)';
    ctx.fillText(format(v), x + tw / 2, sy + 6);
  }
  ctx.restore();
  // Current value, big, in the middle window.
  ctx.beginPath(); ctx.roundRect(x + 6, y + th / 2 - 27, tw - 12, 54, 9);
  ctx.fillStyle = warn ? '#a32318' : '#0d1626';
  ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(format(Math.round(value)), x + tw / 2, y + th / 2 + 12);
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(`${label} ${unit}`, x + tw / 2, y - 10);
}

function drawSpeedTape(ctx, h, plane) {
  const kt = plane.speed * KT;
  tape(ctx, 18, h * 0.30, 118, h * 0.40, kt, 20, (v) => String(v), 'SPD', 'kt', plane.stalling);
}

function drawAltitudeTape(ctx, w, h, plane) {
  const ft = Math.max(0, plane.y * FT);
  tape(ctx, w - 136, h * 0.30, 118, h * 0.40, ft, 200, (v) => String(v), 'ALT', 'ft', false);
  // Vertical speed under the altitude tape.
  const fpm = Math.round(plane.vy * FT * 60 / 50) * 50;
  panel(ctx, w - 136, h * 0.30 + h * 0.40 + 12, 118, 44, 9);
  ctx.textAlign = 'center';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = fpm < -700 ? '#ff8a70' : INK;
  ctx.fillText(`${fpm > 0 ? '+' : ''}${fpm} fpm`, w - 77, h * 0.30 + h * 0.40 + 40);
}

function drawHorizon(ctx, w, h, plane) {
  const cx = w / 2, cy = h - 88, r = 56;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 90;
  ctx.fillStyle = '#3f7fd0';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3d0'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.8;
  for (const d of [-20, -10, 10, 20]) {
    const y = pitchPx - d * 1.55, half = d % 20 === 0 ? 26 : 16;
    ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,196,77,0.8)'; ctx.lineWidth = 2.6; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy); ctx.lineTo(cx - 13, cy); ctx.lineTo(cx - 13, cy + 9);
  ctx.moveTo(cx + 38, cy); ctx.lineTo(cx + 13, cy); ctx.lineTo(cx + 13, cy + 9);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = AMBER; ctx.fill();
}

function bar(ctx, x, y, bw, label, value, color) {
  ctx.textAlign = 'left';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(label, x, y + 15);
  ctx.beginPath(); ctx.roundRect(x + 74, y, bw, 17, 6);
  ctx.fillStyle = 'rgba(10,16,28,0.75)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  const fillW = bw * clamp(value / 100, 0, 1);
  if (fillW > 4) {
    ctx.beginPath(); ctx.roundRect(x + 76, y + 2, fillW - 4, 13, 5);
    ctx.fillStyle = value < 22 ? '#ff5040' : color;
    ctx.fill();
  }
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`${Math.round(value)}%`, x + 82 + bw, y + 15);
}

function drawBars(ctx, h, plane) {
  const y = h - 112;
  panel(ctx, 16, y, 330, 96);
  bar(ctx, 32, y + 14, 168, 'FUEL', plane.fuel, '#ffb020');
  bar(ctx, 32, y + 44, 168, 'HULL', plane.hull, '#5adc8c');
  bar(ctx, 32, y + 74, 168, 'THR', plane.throttle * 100, '#6ec3ff');
}

function drawRadar(ctx, w, h, plane, objective) {
  const r = 82, cx = w - 112, cy = h - 112;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,26,24,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(110,255,190,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(110,255,190,0.28)'; ctx.lineWidth = 1.2;
  for (const rr of [r * 0.36, r * 0.68]) {
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.stroke();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fe8c0';
  ctx.fillText('N', cx, cy - r + 17);
  const scale = r / 3200;   // 3.2 km to the rim
  const plot = (x, z, color, size, diamond = false) => {
    let dx = (x - plane.x) * scale, dz = (z - plane.z) * scale;
    const d = Math.hypot(dx, dz);
    if (d > r - 7) { dx *= (r - 7) / d; dz *= (r - 7) / d; }
    ctx.fillStyle = color;
    if (diamond) {
      ctx.beginPath();
      ctx.moveTo(cx + dx, cy - dz - size);
      ctx.lineTo(cx + dx + size, cy - dz);
      ctx.lineTo(cx + dx, cy - dz + size);
      ctx.lineTo(cx + dx - size, cy - dz);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(cx + dx, cy - dz, size, 0, Math.PI * 2); ctx.fill();
    }
  };
  plot(CONFIG.runway.x, 0, '#f4f8ff', 5);
  plot(CONFIG.lake.x, CONFIG.lake.z, '#39c6c9', 6);
  plot(CONFIG.village.x, CONFIG.village.z, '#ffd873', 5);
  plot(objective.x, objective.z, AMBER, 9, true);
  // Own ship: a little arrow turned to heading.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 10); ctx.lineTo(0, 5); ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#c93a2e'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(200,240,215,0.85)';
  ctx.fillText('RADAR', cx, cy + r + 17);
}

function drawTargetMarker(ctx, w, h, plane, cam, objective, time) {
  const dist = Math.hypot(objective.x - plane.x, objective.z - plane.z);
  const p = project(cam, objective.x, objective.y ?? 60, objective.z);
  const label = objective.runway ? 'RUNWAY' : 'TARGET';
  ctx.textAlign = 'center';
  if (p && p.x > 70 && p.x < w - 70 && p.y > 190 && p.y < h - 60) {
    const r = 24 + Math.sin(time * 4) * 4;
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = AMBER; ctx.fill();
    panel(ctx, p.x - 74, p.y + r + 8, 148, 34, 8);
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`${label} ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`, p.x, p.y + r + 31);
  } else {
    // Off-screen: a gold arrow at the edge pointing the way to turn.
    const bearing = Math.atan2(objective.x - plane.x, objective.z - plane.z);
    const rel = wrapAngle(bearing - plane.heading);
    const cx = w / 2, cy = h * 0.44;
    const ex = cx + Math.sin(rel) * w * 0.34;
    const ey = cy - Math.cos(rel) * h * 0.20;
    ctx.save();
    ctx.translate(clamp(ex, 90, w - 90), clamp(ey, 215, h - 150));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(19, 14); ctx.lineTo(0, 4); ctx.lineTo(-19, 14);
    ctx.closePath();
    ctx.fillStyle = AMBER; ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,0,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.strokeStyle = 'rgba(10,16,28,0.8)'; ctx.lineWidth = 4;
    const tx = clamp(ex, 90, w - 90), ty = clamp(ey, 215, h - 150) + 46;
    ctx.strokeText(`${label} ${(dist / 1000).toFixed(1)} km`, tx, ty);
    ctx.fillText(`${label} ${(dist / 1000).toFixed(1)} km`, tx, ty);
  }
}

function drawWarnings(ctx, w, h, plane, state, time) {
  const warnings = [];
  if (plane.stalling && !plane.landed) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff5040']);
  if (plane.fuel <= 0) warnings.push(['ENGINE OUT — GLIDE TO THE STRIP', '#ff5040']);
  else if (plane.fuel < 18) warnings.push(['LOW FUEL', '#ffb020']);
  if (plane.hull < 35) warnings.push(['AIRFRAME DAMAGED — LAND GENTLY', '#ffb020']);
  if (state.mission.storm && !plane.landed) warnings.push(['CROSSWIND GUSTS', '#9fd0ff']);
  warnings.slice(0, 2).forEach(([text, color], i) => {
    if (Math.sin(time * 7) < -0.55 && i === 0) return;   // blink the worst one
    const bw = 430, x = (w - bw) / 2, y = h * 0.685 + i * 48;
    ctx.beginPath(); ctx.roundRect(x, y, bw, 40, 9);
    ctx.fillStyle = 'rgba(30,10,8,0.72)'; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, y + 28);
  });
}
