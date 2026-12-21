// The Sunspill valley: a golden-hour alpine bowl with a lake, a village and one runway.
// Terrain is a pure function of position, so physics, rendering and tests agree exactly.
import { CONFIG, clamp } from './config.js';
import { mulberry32, cellHash } from './random.js';

const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ridge = (x, z, s) => Math.abs(Math.sin(x * 0.0016 * s + Math.sin(z * 0.0011 * s) * 2.1)) *
  Math.abs(Math.cos(z * 0.0013 * s - Math.sin(x * 0.0009 * s) * 1.7));

// Height in metres. Valley floor near 0, walls rising east and west, peaks closing the north.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  let h = 14 + 26 * ridge(x, z, 1) + 9 * Math.sin(x * 0.004) * Math.cos(z * 0.003);
  h += 620 * Math.pow(smooth((ax - 950) / 1500), 1.6);            // east / west walls
  h += 700 * Math.pow(smooth((z - 2600) / 1500), 1.5);            // northern peaks
  h += 380 * Math.pow(smooth((-z - 2900) / 1400), 1.5);           // southern shoulder
  h += 240 * ridge(x + 900, z - 400, 2.2) * smooth((ax - 700) / 900);
  // Lake basin: flatten to water level inside the ellipse.
  const L = CONFIG.lake;
  const ld = ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2;
  if (ld < 1.6) h = h * smooth((ld - 0.72) / 0.8) + (-3) * (1 - smooth((ld - 0.72) / 0.8));
  // Village bench and the runway strip are graded flat.
  const V = CONFIG.village;
  const vd = Math.hypot(x - V.x, z - V.z) / V.radius;
  if (vd < 1.5) h = h * smooth((vd - 0.75) / 0.7) + 16 * (1 - smooth((vd - 0.75) / 0.7));
  const R = CONFIG.runway;
  const rd = Math.max(Math.abs(x - R.x) / 150, Math.max(R.zMin - 260 - z, z - (R.zMax + 260)) / 260);
  if (rd < 1.4) h = h * smooth((rd - 0.55) / 0.8) + 8 * (1 - smooth((rd - 0.55) / 0.8));
  return h;
}

export function isWater(x, z) {
  const L = CONFIG.lake;
  return ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2 < 0.86;
}
export function onRunway(x, z) {
  const R = CONFIG.runway;
  return Math.abs(x - R.x) <= R.halfWidth && z >= R.zMin && z <= R.zMax;
}

// Ground colour for a cell: patchwork fields on the floor, pine forest on the slopes,
// rock and snow up high, turquoise water and a pale shore around the lake.
export function groundColor(x, z, h) {
  if (isWater(x, z)) return '#2fb7b2';
  const L = CONFIG.lake;
  const ld = ((x - L.x) / (L.rx * 1.12)) ** 2 + ((z - L.z) / (L.rz * 1.12)) ** 2;
  if (ld < 1 && h < 14) return '#e8d9a8';
  const n = cellHash(Math.round(x / 190), Math.round(z / 190), 7);
  if (h > 430) return n > 0.35 ? '#f4f7fb' : '#dfe8f2';
  if (h > 300) return n > 0.5 ? '#8d93a3' : '#7c8496';
  if (h > 150) return n > 0.45 ? '#2e6b46' : '#265c3c';
  if (h > 62) return n > 0.5 ? '#3d7d4a' : '#356f42';
  const fields = ['#74ad58', '#83b45c', '#a9b95e', '#6da352', '#93b45c', '#7cab5e'];
  if (Math.abs(x) < 900 && z > -1900 && z < 2300) return fields[Math.floor(n * fields.length) % fields.length];
  return n > 0.5 ? '#5da254' : '#54984c';
}

// Village houses: seeded once, each with a roof colour and lit windows for the evening.
export const HOUSES = (() => {
  const rnd = mulberry32(CONFIG.worldSeed ^ 0x51ab);
  const roofs = ['#b5523c', '#96503e', '#c46a45', '#7d4a3a', '#a85f43'];
  const walls = ['#f3e5c8', '#eed9b8', '#f7ecd4', '#e8d3ae'];
  const out = [];
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * 250;
    const x = CONFIG.village.x + Math.cos(a) * d, z = CONFIG.village.z + Math.sin(a) * d * 0.8;
    out.push({ x, z, w: 22 + rnd() * 20, d: 18 + rnd() * 16, h: 13 + rnd() * 12,
      rot: Math.round(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.3,
      roof: roofs[i % roofs.length], wall: walls[i % walls.length], seed: i });
  }
  // The post office anchors the village: taller, red roof, beside the drop pad.
  out.push({ x: CONFIG.village.x - 30, z: CONFIG.village.z + 60, w: 46, d: 34, h: 30, rot: 0.1,
    roof: '#c0392b', wall: '#fff3d6', seed: 99, postOffice: true });
  return out;
})();

// Pine trees on forested cells near a point; deterministic per cell so they stand still.
const treeCache = new Map();
export function treesNear(cx, cz, radius) {
  const key = `${Math.round(cx / 400)},${Math.round(cz / 400)},${radius}`;
  if (treeCache.has(key)) return treeCache.get(key);
  const out = [];
  const step = 95;
  for (let ix = Math.floor((cx - radius) / step); ix <= Math.floor((cx + radius) / step); ix++) {
    for (let iz = Math.floor((cz - radius) / step); iz <= Math.floor((cz + radius) / step); iz++) {
      const n = cellHash(ix, iz, 21);
      if (n < 0.42) continue;
      const x = ix * step + cellHash(ix, iz, 22) * step;
      const z = iz * step + cellHash(ix, iz, 23) * step;
      const h = terrainHeight(x, z);
      if (h < 34 || h > 330 || isWater(x, z) || onRunway(x, z)) continue;
      if (Math.hypot(x - CONFIG.village.x, z - CONFIG.village.z) < 300) continue;
      out.push({ x, z, h, s: 15 + n * 17, tone: n });
    }
  }
  if (treeCache.size > 24) treeCache.clear();
  treeCache.set(key, out);
  return out;
}

// Clouds drift slowly over the valley; positions wrap in a big box around the plane.
export const CLOUDS = (() => {
  const rnd = mulberry32(CONFIG.worldSeed ^ 0xc10d);
  return Array.from({ length: 42 }, () => ({
    x: (rnd() - 0.5) * 9000, z: (rnd() - 0.5) * 9000,
    y: 760 + rnd() * 460, s: 120 + rnd() * 220, puff: 3 + Math.floor(rnd() * 3),
  }));
})();
