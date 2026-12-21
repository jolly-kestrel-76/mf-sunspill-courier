// Chase-camera renderer: a projected 3D valley on a 2D canvas. Sky, layered peaks,
// a coloured terrain grid, the lake, runway, village, pines, rings and parcels —
// all painter-sorted by distance, all deterministic.
import { CONFIG, clamp, wrapAngle } from './config.js';
import { terrainHeight, groundColor, isWater, HOUSES, CLOUDS, treesNear } from './world.js';
import { RINGS, PADS } from './missions.js';
import { cellHash } from './random.js';

// Camera sits behind and above the mail plane, looking along her heading.
export function makeCamera(plane, w, h) {
  const yaw = plane.heading;
  const pitch = plane.pitch * 0.55 - 0.16;
  const roll = plane.roll * 0.55;
  const fwd = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right0 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up0 = [fwd[1] * right0[2] - fwd[2] * right0[1], fwd[2] * right0[0] - fwd[0] * right0[2],
    fwd[0] * right0[1] - fwd[1] * right0[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = right0.map((v, i) => v * cr - up0[i] * sr);
  const up = right0.map((v, i) => v * sr + up0[i] * cr);
  const back = 30, lift = 10.5;
  return {
    x: plane.x - Math.sin(yaw) * back, y: plane.y + lift, z: plane.z - Math.cos(yaw) * back,
    fwd, right, up, yaw, pitch, roll, cx: w / 2, cy: h * 0.46, focal: h * 1.12, w, h,
  };
}

// World point -> screen point, or null when behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
  if (cz < 4) return null;
  const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
  const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
  return { x: cam.cx + cam.focal * cx / cz, y: cam.cy - cam.focal * cy / cz, z: cz, s: cam.focal / cz };
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

export function drawWorld(ctx, w, h, plane, state, env) {
  const cam = makeCamera(plane, w, h);
  const storm = env.storm || 0;
  drawSky(ctx, w, h, cam, storm, env.time);
  drawPeakSilhouettes(ctx, w, h, cam, storm);
  drawGround(ctx, w, h, cam, plane, storm);
  drawLake(ctx, cam, env.time);
  drawRoads(ctx, cam);
  drawRunway(ctx, cam, env.time);
  drawPads(ctx, cam, state, env.time);
  drawHousesAndTrees(ctx, cam, plane);
  if (state.mission.id === 'rings') drawRings(ctx, cam, state, env.time);
  drawParcels(ctx, cam, state);
  drawClouds(ctx, cam, plane, env.time, storm);
  drawBirds(ctx, w, h, env.time);
  if (storm > 0.3) drawRain(ctx, w, h, env.time, plane.speed);
  return cam;
}

function drawSky(ctx, w, h, cam, storm, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (storm > 0.5) {
    g.addColorStop(0, '#3d4a63'); g.addColorStop(0.45, '#6b7a94'); g.addColorStop(0.72, '#a8a9a4'); g.addColorStop(1, '#8b9078');
  } else {
    g.addColorStop(0, '#3a74c4'); g.addColorStop(0.32, '#7db1e2'); g.addColorStop(0.54, '#f2d9ae');
    g.addColorStop(0.74, '#ffe3ae'); g.addColorStop(1, '#ffc98a');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // The low sun, fixed in the north-west so turning sweeps it across the sky.
  const rel = wrapAngle(-0.50 - cam.yaw);
  if (Math.abs(rel) < 1.2 && storm < 0.6) {
    const sx = cam.cx + Math.tan(rel) * cam.focal, sy = cam.cy - h * 0.21;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.42);
    glow.addColorStop(0, 'rgba(255,236,180,0.95)');
    glow.addColorStop(0.18, 'rgba(255,205,120,0.55)');
    glow.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - h * 0.42, sy - h * 0.42, h * 0.84, h * 0.84);
    ctx.beginPath(); ctx.arc(sx, sy, h * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf'; ctx.fill();
  }
  void time;
}

// Two parallax ranges of snow-capped peaks behind the modelled terrain.
function drawPeakSilhouettes(ctx, w, h, cam, storm) {
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal + h * 0.015;
  const layers = [
    { par: 260, base: 0.20, amp: 0.17, fill: storm ? '#5b6a86' : '#93aed2', snow: '#eef4fc', salt: 31 },
    { par: 520, base: 0.12, amp: 0.21, fill: storm ? '#47566f' : '#6d8cb4', snow: '#f7fbff', salt: 47 },
  ];
  ctx.save();
  ctx.translate(w / 2, horizonY);
  ctx.rotate(-cam.roll);
  ctx.translate(-w / 2, -horizonY);
  for (const layer of layers) {
    const offset = -cam.yaw * layer.par;
    const step = w / 13;
    const peaks = [];
    for (let i = -2; i <= 15; i++) {
      const idx = i + Math.floor(offset / step);
      const n = cellHash(idx, layer.salt, 3);
      const px = i * step + (offset % step);
      const py = horizonY - h * (layer.base + n * layer.amp);
      peaks.push({ x: px, y: py, n });
    }
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, horizonY + 4);
    peaks.forEach((p, i) => {
      if (i > 0) ctx.lineTo((p.x + peaks[i - 1].x) / 2, horizonY - h * 0.07 - p.n * h * 0.05);
      ctx.lineTo(p.x, p.y);
    });
    ctx.lineTo(w * 1.3, horizonY + 4);
    ctx.closePath();
    ctx.fillStyle = layer.fill;
    ctx.fill();
    // Snow caps on the taller summits.
    ctx.fillStyle = layer.snow;
    for (const p of peaks) {
      if (p.n < 0.42) continue;
      const cw = step * 0.16, ch = h * 0.038;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - cw, p.y + ch);
      ctx.lineTo(p.x - cw * 0.35, p.y + ch * 0.72);
      ctx.lineTo(p.x + cw * 0.1, p.y + ch);
      ctx.lineTo(p.x + cw * 0.55, p.y + ch * 0.66);
      ctx.lineTo(p.x + cw, p.y + ch);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

const heightCache = new Map();
function drawGround(ctx, w, h, cam, plane, storm) {
  // Valley haze below the horizon, so clipped near cells never show sky through the floor.
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal;
  ctx.save();
  ctx.translate(w / 2, horizonY);
  ctx.rotate(-cam.roll);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, storm ? '#6d7d63' : '#9db877');
  g.addColorStop(1, storm ? '#4c5f47' : '#5d8f4e');
  ctx.fillStyle = g;
  ctx.fillRect(-w, 0, w * 3, h * 1.6);
  ctx.restore();

  const step = 175, range = 3600;
  const cells = [];
  const ix0 = Math.floor((plane.x - range) / step), ix1 = Math.floor((plane.x + range) / step);
  const iz0 = Math.floor((plane.z - range) / step), iz1 = Math.floor((plane.z + range) / step);
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iz = iz0; iz <= iz1; iz++) {
      const x = ix * step, z = iz * step;
      const dx = x + step / 2 - cam.x, dz = z + step / 2 - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      // Only cells broadly ahead of the camera.
      if ((dx * cam.fwd[0] + dz * cam.fwd[2]) < -step) continue;
      cells.push({ x, z, dist });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  if (heightCache.size > 30000) heightCache.clear();
  const cornerH = (gx, gz) => {
    const key = gx * 100000 + gz;
    let v = heightCache.get(key);
    if (v === undefined) { v = terrainHeight(gx * step, gz * step); heightCache.set(key, v); }
    return v;
  };
  for (const cell of cells) {
    const { x, z } = cell;
    const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
    const pts = corners.map(([cx, cz]) => project(cam, cx, cornerH(cx / step, cz / step), cz));
    if (pts.some((p) => !p)) continue;
    if (pts.every((p) => p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80)) continue;
    const hc = terrainHeight(x + step / 2, z + step / 2);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = groundColor(x + step / 2, z + step / 2, hc);
    ctx.fill();
    // Warm light on sun-facing slopes, cool shade away from it: cheap relief.
    const slope = clamp((terrainHeight(x, z + step / 2) - terrainHeight(x + step, z + step / 2)) / 90, -1, 1);
    if (Math.abs(slope) > 0.08) {
      ctx.fillStyle = slope > 0 ? `rgba(255,214,150,${slope * 0.20})` : `rgba(38,52,96,${-slope * 0.22})`;
      ctx.fill();
    }
    if (storm) { ctx.fillStyle = `rgba(52,64,84,${storm * 0.22})`; ctx.fill(); }
  }
}

function ellipsePts(cam, cx, cy, cz, rx, rz, n = 44) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(project(cam, cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz));
  }
  return pts;
}

function drawLake(ctx, cam, time) {
  const L = CONFIG.lake;
  const shore = ellipsePts(cam, L.x, 1.5, L.z, L.rx * 0.98, L.rz * 0.98);
  if (!shore.some(Boolean)) return;
  poly(ctx, shore.filter(Boolean).length === shore.length ? shore : shore.map((p) => p || { x: cam.cx, y: cam.h + 200 }), '#e9dcb0');
  const water = ellipsePts(cam, L.x, 2.5, L.z, L.rx * 0.90, L.rz * 0.90);
  if (water.every(Boolean)) poly(ctx, water, '#27b3b8');
  const shine = ellipsePts(cam, L.x - L.rx * 0.22, 3.5, L.z + L.rz * 0.18, L.rx * 0.45, L.rz * 0.5);
  if (shine.every(Boolean)) {
    ctx.save(); ctx.globalAlpha = 0.35; poly(ctx, shine, '#aef0ea'); ctx.restore();
  }
  // Sun glitter: short bright strokes scattered on the water.
  ctx.strokeStyle = 'rgba(255,244,200,0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const n1 = cellHash(i, 77, 5), n2 = cellHash(i, 78, 5);
    const x = L.x + (n1 - 0.5) * L.rx * 1.4, z = L.z + (n2 - 0.5) * L.rz * 1.4;
    if (!isWater(x, z)) continue;
    const p = project(cam, x, 4, z);
    if (!p) continue;
    const len = clamp(p.s * 26, 3, 42) * (0.7 + 0.3 * Math.sin(time * 2 + i));
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
}

// Dirt roads tying the strip to the village and the lake jetty.
function drawRoads(ctx, cam) {
  const routes = [
    [[90, -430], [240, -330], [360, -210], [420, -110]],
    [[-40, -200], [-220, 180], [-300, 520], [-330, 740]],
    [[430, -60], [560, 420], [700, 900], [760, 1220]],
  ];
  for (const route of routes) {
    for (let i = 0; i < route.length - 1; i++) {
      const [x1, z1] = route[i], [x2, z2] = route[i + 1];
      for (let t = 0; t < 1; t += 0.12) {
        const ax = x1 + (x2 - x1) * t, az = z1 + (z2 - z1) * t;
        const bx = x1 + (x2 - x1) * (t + 0.13), bz = z1 + (z2 - z1) * (t + 0.13);
        const a = project(cam, ax, terrainHeight(ax, az) + 2.5, az);
        const b = project(cam, bx, terrainHeight(bx, bz) + 2.5, bz);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(222,200,158,0.9)';
        ctx.lineWidth = clamp(a.s * 13, 1, 15);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }
}

function drawRunway(ctx, cam, time) {
  const R = CONFIG.runway;
  const corners = [[-R.halfWidth, R.zMin], [R.halfWidth, R.zMin], [R.halfWidth, R.zMax], [-R.halfWidth, R.zMax]]
    .map(([x, z]) => project(cam, x, 9, z));
  if (!corners.every(Boolean)) return;
  poly(ctx, corners, '#454b57');
  // Apron beside the threshold with a little hangar.
  const apron = [[R.halfWidth, -520], [R.halfWidth + 78, -520], [R.halfWidth + 78, -330], [R.halfWidth, -330]]
    .map(([x, z]) => project(cam, x, 9, z));
  if (apron.every(Boolean)) poly(ctx, apron, '#6a7078');
  // Threshold piano keys and centreline dashes.
  ctx.fillStyle = '#f5f7fa';
  for (let i = 0; i < 6; i++) {
    const x = -R.halfWidth + 5 + i * ((R.halfWidth * 2 - 10) / 6);
    const a = project(cam, x, 9.6, R.zMin + 14), b = project(cam, x + 4.6, 9.6, R.zMin + 74);
    if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y),
      Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
  }
  for (let z = R.zMin + 120; z < R.zMax - 60; z += 90) {
    const a = project(cam, -2.2, 9.6, z), b = project(cam, 2.2, 9.6, z + 46);
    if (a && b) poly(ctx, [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], '#f5f7fa');
  }
  // Edge lights, warm against the evening.
  for (let z = R.zMin; z <= R.zMax; z += 104) {
    for (const side of [-1, 1]) {
      const p = project(cam, side * (R.halfWidth + 4), 11, z);
      if (!p) continue;
      const r = clamp(p.s * 3.2, 1.2, 6);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,190,90,0.30)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd98a'; ctx.fill();
    }
  }
  // Windsock by the apron, streaming with the evening breeze.
  const pole = project(cam, 95, 9, -260), top = project(cam, 95, 34, -260);
  if (pole && top) {
    ctx.strokeStyle = '#e8ecf2'; ctx.lineWidth = Math.max(1.5, top.s * 1.6);
    ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const flap = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + top.s * 26, top.y + top.s * 4 + flap);
    ctx.lineTo(top.x, top.y + top.s * 8);
    ctx.closePath(); ctx.fill();
  }
}

function drawPads(ctx, cam, state, time) {
  PADS.forEach((pad, i) => {
    const done = state.padsHit[i];
    const pts = ellipsePts(cam, pad.x, pad.y + 3, pad.z, pad.radius, pad.radius, 36);
    if (pts.every(Boolean)) {
      ctx.beginPath();
      pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = done ? 'rgba(90,220,140,0.20)' : 'rgba(255,190,70,0.20)';
      ctx.fill();
      ctx.strokeStyle = done ? '#5adc8c' : '#ffc44d';
      ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -time * 30;
      ctx.stroke(); ctx.setLineDash([]);
    }
    // Beacon pillar so the bay reads from altitude.
    const base = project(cam, pad.x, pad.y + 3, pad.z);
    const top = project(cam, pad.x, pad.y + 190, pad.z);
    if (base && top) {
      const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
      grad.addColorStop(0, 'rgba(255,196,77,0)');
      grad.addColorStop(1, done ? 'rgba(90,220,140,0.4)' : 'rgba(255,196,77,0.45)');
      ctx.fillStyle = grad;
      const half = clamp(base.s * 14, 3, 26);
      ctx.fillRect(base.x - half, top.y, half * 2, base.y - top.y);
    }
  });
}

function drawHousesAndTrees(ctx, cam, plane) {
  const items = [];
  for (const house of HOUSES) {
    const dist = Math.hypot(house.x - cam.x, house.z - cam.z);
    if (dist < 4200) items.push({ kind: 'house', ...house, dist });
  }
  for (const tree of treesNear(plane.x, plane.z, 2100)) {
    const dist = Math.hypot(tree.x - cam.x, tree.z - cam.z);
    items.push({ kind: 'tree', ...tree, dist });
  }
  items.sort((a, b) => b.dist - a.dist);
  for (const item of items) {
    if (item.kind === 'tree') drawPine(ctx, cam, item);
    else drawHouse(ctx, cam, item);
  }
}

function drawPine(ctx, cam, tree) {
  const base = project(cam, tree.x, tree.h, tree.z);
  const top = project(cam, tree.x, tree.h + tree.s, tree.z);
  if (!base || !top) return;
  const heightPx = base.y - top.y;
  if (heightPx < 3) return;
  const half = heightPx * 0.30;
  const greens = ['#1f5136', '#276343', '#2f7350'];
  for (let layer = 0; layer < 3; layer++) {
    const yBase = base.y - heightPx * layer * 0.26;
    const yTip = base.y - heightPx * (0.45 + layer * 0.27);
    const wHalf = half * (1 - layer * 0.24);
    ctx.beginPath();
    ctx.moveTo(base.x - wHalf, yBase);
    ctx.lineTo(base.x, yTip);
    ctx.lineTo(base.x + wHalf, yBase);
    ctx.closePath();
    ctx.fillStyle = greens[layer];
    ctx.fill();
  }
}

function drawHouse(ctx, cam, house) {
  const gy = terrainHeight(house.x, house.z);
  const hw = house.w / 2, hd = house.d / 2;
  const c = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const base = c.map(([dx, dz]) => project(cam, house.x + dx, gy, house.z + dz));
  const top = c.map(([dx, dz]) => project(cam, house.x + dx, gy + house.h, house.z + dz));
  if (!base.every(Boolean) || !top.every(Boolean)) return;
  // Walls: the two faces turned toward the camera.
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const midX = house.x + (c[i][0] + c[j][0]) / 2, midZ = house.z + (c[i][1] + c[j][1]) / 2;
    const facing = (cam.x - midX) * (midX - house.x) + (cam.z - midZ) * (midZ - house.z);
    if (facing <= 0) continue;
    poly(ctx, [base[i], base[j], top[j], top[i]], i % 2 ? shade(house.wall, -14) : house.wall);
    // Lit windows on the visible wall.
    const cols = Math.max(2, Math.round(house.w / 13));
    for (let k = 0; k < cols; k++) {
      if (cellHash(house.seed, i * 10 + k, 9) < 0.3) continue;
      const t = (k + 0.5) / cols;
      const wx = base[i].x + (base[j].x - base[i].x) * t;
      const wyTop = top[i].y + (top[j].y - top[i].y) * t;
      const wyBase = base[i].y + (base[j].y - base[i].y) * t;
      const size = clamp((wyBase - wyTop) * 0.16, 1, 7);
      ctx.fillStyle = '#ffd873';
      ctx.fillRect(wx - size / 2, wyTop + (wyBase - wyTop) * 0.38, size, size * 1.25);
    }
  }
  // Pitched roof: two slabs meeting at a ridge along the long axis.
  const ridgeY = gy + house.h + house.w * 0.34;
  const r1 = project(cam, house.x - hw * 1.12, ridgeY, house.z);
  const r2 = project(cam, house.x + hw * 1.12, ridgeY, house.z);
  const e = [[-hw * 1.12, -hd * 1.12], [hw * 1.12, -hd * 1.12], [hw * 1.12, hd * 1.12], [-hw * 1.12, hd * 1.12]]
    .map(([dx, dz]) => project(cam, house.x + dx, gy + house.h, house.z + dz));
  if (r1 && r2 && e.every(Boolean)) {
    poly(ctx, [e[0], e[1], r2, r1], house.roof);
    poly(ctx, [e[3], e[2], r2, r1], shade(house.roof, -22));
    poly(ctx, [e[1], e[2], r2], shade(house.wall, -8));
    poly(ctx, [e[0], e[3], r1], shade(house.wall, -18));
  }
  if (house.postOffice) {
    const sign = project(cam, house.x, gy + house.h + 16, house.z - hd);
    if (sign && sign.s > 0.25) {
      ctx.font = `700 ${clamp(sign.s * 22, 9, 26)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff7e0';
      ctx.strokeStyle = 'rgba(90,30,20,0.85)'; ctx.lineWidth = 3;
      ctx.strokeText('POST', sign.x, sign.y);
      ctx.fillText('POST', sign.x, sign.y);
    }
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawRings(ctx, cam, state, time) {
  // Far rings first so the next one glows on top.
  for (let i = RINGS.length - 1; i >= state.ringIndex; i--) {
    const ring = RINGS[i];
    const active = i === state.ringIndex;
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      pts.push(project(cam, ring.x + Math.cos(a) * CONFIG.ringRadius,
        ring.y + Math.sin(a) * CONFIG.ringRadius, ring.z));
    }
    if (!pts.every(Boolean)) continue;
    const centre = project(cam, ring.x, ring.y, ring.z);
    const pulse = active ? 1 + Math.sin(time * 4) * 0.12 : 1;
    ctx.beginPath();
    pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = active ? 'rgba(255,176,32,0.35)' : 'rgba(255,210,110,0.20)';
    ctx.lineWidth = clamp(centre.s * 15 * pulse, 3, 30);
    ctx.stroke();
    ctx.strokeStyle = active ? '#ffb020' : 'rgba(255,205,105,0.75)';
    ctx.lineWidth = clamp(centre.s * 6.5 * pulse, 2, 14);
    ctx.stroke();
    ctx.strokeStyle = active ? '#fff3d0' : 'rgba(255,243,208,0.7)';
    ctx.lineWidth = clamp(centre.s * 2.2, 1, 5);
    ctx.stroke();
    // Lanterns strung around the hoop.
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + time * (active ? 0.7 : 0.15);
      const p = project(cam, ring.x + Math.cos(a) * CONFIG.ringRadius,
        ring.y + Math.sin(a) * CONFIG.ringRadius, ring.z);
      if (!p) continue;
      const r = clamp(p.s * 4.5, 1.5, 9);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,190,80,0.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9b0'; ctx.fill();
    }
    if (active) {
      // A soft pillar of light down to the valley floor marks the target from afar.
      const foot = project(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (foot && centre) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        grad.addColorStop(0, 'rgba(255,190,70,0.28)');
        grad.addColorStop(1, 'rgba(255,190,70,0)');
        ctx.fillStyle = grad;
        const half = clamp(centre.s * 20, 4, 40);
        ctx.fillRect(centre.x - half, centre.y, half * 2, foot.y - centre.y);
      }
    }
  }
}

function drawParcels(ctx, cam, state) {
  for (const parcel of state.parcels) {
    const p = project(cam, parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = clamp(p.s, 0.06, 1.7);
    if (parcel.chute && !parcel.settled) {
      ctx.beginPath();
      ctx.arc(p.x, p.y - 34 * s, 30 * s, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#e84f3d'; ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y - 34 * s, 30 * s, Math.PI * 1.25, Math.PI * 1.75);
      ctx.lineTo(p.x, p.y - 34 * s);
      ctx.closePath();
      ctx.fillStyle = '#fff3d6'; ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,30,0.8)'; ctx.lineWidth = Math.max(1, s);
      for (const dx of [-28, -10, 10, 28]) {
        ctx.beginPath();
        ctx.moveTo(p.x + dx * s, p.y - 34 * s);
        ctx.lineTo(p.x, p.y - 8 * s);
        ctx.stroke();
      }
    }
    // The parcel itself: brown box, string cross, red fragile stripe.
    const bw = 17 * s, bh = 14 * s;
    ctx.fillStyle = '#b07a45';
    ctx.fillRect(p.x - bw / 2, p.y - bh / 2, bw, bh);
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(p.x - bw / 2, p.y - bh / 2, bw, bh * 0.3);
    ctx.strokeStyle = '#f3e2c2'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - bh / 2); ctx.lineTo(p.x, p.y + bh / 2);
    ctx.moveTo(p.x - bw / 2, p.y); ctx.lineTo(p.x + bw / 2, p.y);
    ctx.stroke();
  }
}

function drawClouds(ctx, cam, plane, time, storm) {
  const items = CLOUDS.map((cloud) => {
    // Wrap clouds in a box around the plane so the sky is never empty.
    const wrap = (v, c) => c + ((((v - c) % 9000) + 13500) % 9000) - 4500;
    const x = wrap(cloud.x + time * 7, plane.x), z = wrap(cloud.z, plane.z);
    return { ...cloud, x, z, dist: Math.hypot(x - cam.x, z - cam.z) };
  }).sort((a, b) => b.dist - a.dist);
  for (const cloud of items) {
    const p = project(cam, cloud.x, cloud.y, cloud.z);
    if (!p) continue;
    const s = cloud.s * p.s;
    if (s < 14 || p.x < -s * 2 || p.x > cam.w + s * 2) continue;
    ctx.save();
    ctx.globalAlpha = storm ? 0.78 : 0.72;
    for (let i = 0; i < cloud.puff; i++) {
      const n = cellHash(i, Math.round(cloud.s), 13);
      const px = p.x + (i - (cloud.puff - 1) / 2) * s * 0.52;
      const py = p.y + (n - 0.5) * s * 0.22;
      const r = s * (0.34 + n * 0.22);
      const grad = ctx.createRadialGradient(px, py - r * 0.35, r * 0.1, px, py, r);
      grad.addColorStop(0, storm ? '#c3cad6' : '#ffffff');
      grad.addColorStop(0.75, storm ? '#7e8aa0' : '#ffe9cf');
      grad.addColorStop(1, storm ? 'rgba(110,122,142,0)' : 'rgba(255,220,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(px, py, r * 1.25, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawBirds(ctx, w, h, time) {
  ctx.strokeStyle = 'rgba(40,50,80,0.75)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 7; i++) {
    const speed = 26 + i * 4;
    const x = ((time * speed + i * 211) % (w + 240)) - 120;
    const y = h * 0.16 + Math.sin(time * 0.7 + i * 1.7) * 22 + (i % 3) * 26;
    const flap = Math.sin(time * 9 + i * 2.1) * 5;
    const s = 9 + (i % 3) * 3;
    ctx.beginPath();
    ctx.moveTo(x - s, y + flap);
    ctx.quadraticCurveTo(x - s * 0.4, y - 3, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - 3, x + s, y + flap);
    ctx.stroke();
  }
}

function drawRain(ctx, w, h, time, speed) {
  ctx.strokeStyle = 'rgba(210,225,245,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = (cellHash(i, 5, 2) * w + time * (240 + speed * 4)) % w;
    const y = (cellHash(i, 6, 2) * h + time * 720) % h;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// Streaks past the camera when the little plane is really moving.
export function drawSpeedLines(ctx, w, h, plane, time) {
  if (plane.speed < 56) return;
  const alpha = clamp((plane.speed - 56) / 90, 0, 0.4);
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = cellHash(i, Math.floor(time * 7), 4) * Math.PI * 2;
    const r0 = Math.min(w, h) * (0.34 + cellHash(i, 8, 4) * 0.2);
    const cx = w / 2 + Math.cos(a) * r0, cy = h * 0.46 + Math.sin(a) * r0 * 0.72;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 38);
    ctx.stroke();
  }
}
