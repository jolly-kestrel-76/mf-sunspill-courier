// The mail plane herself: a red-and-cream high-wing courier drawn large in chase view,
// banking and pitching with the controls, prop blurred, sacks aboard, lights lit.
import { clamp } from './config.js';
import { terrainHeight } from './world.js';
import { project } from './render-world.js';

export function drawPlane(ctx, w, h, plane, cam, time) {
  drawGroundShadow(ctx, plane, cam);
  const scale = Math.min(w, 1280) / 1280;
  const shake = plane.buffet * 5;
  const cx = w / 2 + Math.sin(time * 47) * shake;
  const cy = h * 0.60 - plane.pitch * h * 0.10 + Math.cos(time * 39) * shake * 0.7;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(scale, scale);
  const wingY = -26 - plane.pitch * 26;
  drawWing(ctx, wingY, plane);
  drawTail(ctx, plane);
  drawFuselage(ctx, plane, time);
  drawPropeller(ctx, plane, time);
  ctx.restore();
}

function drawGroundShadow(ctx, plane, cam) {
  const ground = terrainHeight(plane.x, plane.z);
  const heightAbove = plane.y - ground;
  if (heightAbove > 420) return;
  const p = project(cam, plane.x + 14, ground + 2, plane.z + 10);
  if (!p) return;
  const r = clamp(p.s * 46, 6, 130);
  ctx.save();
  ctx.globalAlpha = clamp(0.42 - heightAbove / 1100, 0.08, 0.42);
  ctx.fillStyle = '#17301e';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.30, -cam.roll, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function wingPath(ctx, side, wingY) {
  // One tapered wing with a rounded tip and a touch of dihedral.
  ctx.beginPath();
  ctx.moveTo(side * 26, wingY - 30);
  ctx.lineTo(side * 252, wingY - 52);
  ctx.quadraticCurveTo(side * 292, wingY - 50, side * 290, wingY - 22);
  ctx.quadraticCurveTo(side * 288, wingY + 2, side * 250, wingY + 6);
  ctx.lineTo(side * 30, wingY + 34);
  ctx.closePath();
}

function drawWing(ctx, wingY, plane) {
  for (const side of [-1, 1]) {
    wingPath(ctx, side, wingY);
    const grad = ctx.createLinearGradient(0, wingY - 56, 0, wingY + 36);
    grad.addColorStop(0, '#fff6e2');
    grad.addColorStop(0.55, '#f7e3bc');
    grad.addColorStop(1, '#e8c890');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Red tip band and a gold sun roundel.
    ctx.save();
    wingPath(ctx, side, wingY);
    ctx.clip();
    ctx.fillStyle = '#c93a2e';
    ctx.fillRect(side > 0 ? 224 : -292, wingY - 60, 68, 104);
    ctx.fillStyle = 'rgba(160,90,40,0.35)';
    for (let i = 0; i < 5; i++) ctx.fillRect(side * (58 + i * 40), wingY - 58, 2.5, 100);
    ctx.restore();
    const rx = side * 112, ry = wingY - 12;
    ctx.beginPath(); ctx.arc(rx, ry, 27, 0, Math.PI * 2);
    ctx.fillStyle = '#f2a81d'; ctx.fill();
    ctx.strokeStyle = '#c93a2e'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(rx, ry, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3d0'; ctx.fill();
    // Aileron hinge line, deflected a little against the bank.
    ctx.strokeStyle = 'rgba(110,64,36,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(side * 168, wingY + 12 - plane.roll * side * 7);
    ctx.lineTo(side * 262, wingY - 2 - plane.roll * side * 7);
    ctx.stroke();
    // Navigation light: red to port, green to starboard.
    ctx.beginPath(); ctx.arc(side * 288, wingY - 24, 7, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? 'rgba(255,60,50,0.35)' : 'rgba(60,255,140,0.35)';
    ctx.fill();
    ctx.beginPath(); ctx.arc(side * 288, wingY - 24, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4038' : '#38e88a';
    ctx.fill();
    // Landing-gear strut and wheel tucked under each wing root.
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(side * 44, wingY + 26);
    ctx.lineTo(side * 66, wingY + 74);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 68, wingY + 84, 13, 19, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c2c30'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 68, wingY + 84, 6, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c8ccd4'; ctx.fill();
  }
  // POST lettering across the starboard wing.
  ctx.save();
  ctx.translate(202, wingY - 14);
  ctx.rotate(-0.055);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(150,44,34,0.92)';
  ctx.fillText('POST', 0, 0);
  ctx.restore();
}

function drawTail(ctx, plane) {
  // Horizontal stabiliser with red tips and a deflecting elevator.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 12, 118);
    ctx.lineTo(side * 118, 102);
    ctx.quadraticCurveTo(side * 136, 104, side * 132, 122);
    ctx.lineTo(side * 16, 142);
    ctx.closePath();
    ctx.fillStyle = '#f7e3bc';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#c93a2e';
    ctx.fillRect(side > 0 ? 96 : -136, 96, 40, 52);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(110,64,36,0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-118, 126 - plane.pitch * 14);
  ctx.lineTo(118, 126 - plane.pitch * 14);
  ctx.stroke();
  // Vertical fin rising toward the camera, rudder kicked with the turn.
  const kick = plane.roll * 16;
  ctx.beginPath();
  ctx.moveTo(-7, 92);
  ctx.quadraticCurveTo(-9, 138, -4 + kick * 0.3, 168);
  ctx.lineTo(16 + kick, 168);
  ctx.quadraticCurveTo(14, 128, 9, 92);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-10, 0, 18, 0);
  grad.addColorStop(0, '#a82c22');
  grad.addColorStop(0.5, '#d64535');
  grad.addColorStop(1, '#8f241c');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath(); ctx.arc(5 + kick * 0.55, 132, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#f2a81d'; ctx.fill();
  ctx.beginPath(); ctx.arc(5 + kick * 0.55, 132, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3d0'; ctx.fill();
}

function drawFuselage(ctx, plane, time) {
  // Tapered body from engine cowling (top) to tail cone (bottom).
  ctx.beginPath();
  ctx.moveTo(-30, -118);
  ctx.quadraticCurveTo(-40, -60, -36, -6);
  ctx.quadraticCurveTo(-30, 62, -13, 122);
  ctx.quadraticCurveTo(0, 140, 13, 122);
  ctx.quadraticCurveTo(30, 62, 36, -6);
  ctx.quadraticCurveTo(40, -60, 30, -118);
  ctx.quadraticCurveTo(0, -134, -30, -118);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-40, 0, 40, 0);
  grad.addColorStop(0, '#d9b57e');
  grad.addColorStop(0.32, '#fff3da');
  grad.addColorStop(0.62, '#f7e3bc');
  grad.addColorStop(1, '#cfa96e');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // Red cheatline sweeping down both flanks.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 33, -96);
    ctx.quadraticCurveTo(side * 38, -20, side * 24, 66);
    ctx.quadraticCurveTo(side * 18, 104, side * 10, 126);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#c93a2e';
    ctx.stroke();
  }
  // Engine cowling with cooling slots and exhaust stubs.
  ctx.beginPath();
  ctx.ellipse(0, -116, 31, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b33127'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,25,18,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(70,20,14,0.65)'; ctx.lineWidth = 3;
  for (const dx of [-19, -10, 10, 19]) {
    ctx.beginPath(); ctx.moveTo(dx, -128); ctx.lineTo(dx * 1.08, -104); ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#6b5a48';
    ctx.fillRect(side * 34 - 3, -84, 7, 18);
  }
  // Cockpit glass with a sky reflection and the pilot's helmet inside.
  ctx.beginPath();
  ctx.ellipse(0, -58, 24, 40, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-24, -98, 24, -18);
  glass.addColorStop(0, '#bfe6f7');
  glass.addColorStop(0.45, '#4f93c4');
  glass.addColorStop(1, '#2c5f8f');
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = '#7a4a2c'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -52, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a3b'; ctx.fill();               // leather helmet
  ctx.beginPath(); ctx.ellipse(0, -56, 11, 5, 0, Math.PI, 0);
  ctx.fillStyle = '#f2a81d'; ctx.fill();               // helmet stripe
  ctx.beginPath();
  ctx.ellipse(-9, -76, 7, 16, 0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,28,0.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-24, -58); ctx.lineTo(24, -58); ctx.stroke();
  // Mail sacks lashed behind the cockpit, stencilled and bulging.
  for (const [dx, dy, r] of [[-15, 8, 17], [14, 14, 19], [0, 36, 16]]) {
    ctx.beginPath(); ctx.ellipse(dx, dy, r, r * 0.82, dx * 0.01, 0, Math.PI * 2);
    ctx.fillStyle = '#c8a165'; ctx.fill();
    ctx.strokeStyle = 'rgba(110,76,40,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dx - r * 0.7, dy - r * 0.25);
    ctx.quadraticCurveTo(dx, dy + r * 0.1, dx + r * 0.7, dy - r * 0.25);
    ctx.strokeStyle = 'rgba(110,76,40,0.55)'; ctx.stroke();
  }
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a4a22';
  ctx.fillText('MAIL', 14, 19);
  // Tail skid and a blinking beacon.
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 132); ctx.lineTo(0, 152); ctx.stroke();
  if (Math.sin(time * 6) > 0.2) {
    ctx.beginPath(); ctx.arc(0, 74, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,70,50,0.35)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 74, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4632'; ctx.fill();
  }
  void plane;
}

function drawPropeller(ctx, plane, time) {
  const spin = time * (14 + plane.throttle * 46);
  ctx.save();
  ctx.translate(0, -132);
  // Translucent prop disc.
  ctx.beginPath(); ctx.ellipse(0, 0, 104, 19, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,240,245,0.27)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Two blurred blades sweeping the disc.
  for (const offset of [0, Math.PI]) {
    const a = spin + offset;
    const bx = Math.cos(a) * 100, by = Math.sin(a) * 17;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(bx * 0.55, by * 0.55 - 7, bx, by);
    ctx.quadraticCurveTo(bx * 0.55, by * 0.55 + 7, 0, 0);
    ctx.fillStyle = 'rgba(70,48,32,0.55)';
    ctx.fill();
    ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(242,168,29,0.8)'; ctx.fill();
  }
  // Spinner cone.
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d64535'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-3, -3, 4, 3, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
  ctx.restore();
}
