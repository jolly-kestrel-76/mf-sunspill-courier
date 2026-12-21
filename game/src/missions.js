// Three sorties over the valley: thread the lantern rings, drop parcels by parachute,
// then bring her home through a gusting crosswind on the last of the fuel.
import { CONFIG, clamp } from './config.js';
import { terrainHeight } from './world.js';

export const MISSIONS = [
  {
    id: 'rings', name: 'Sortie 1 · Lantern Rings', short: 'Lantern Rings',
    brief: 'Thread all 6 glowing rings over the valley. Follow the gold arrow.',
    start: { x: 0, z: -1750, y: 300, heading: 0, speed: 48, throttle: 0.74, fuel: 100 },
    wind: { x: 1.5, z: 0 }, storm: 0,
  },
  {
    id: 'parcels', name: 'Sortie 2 · Parcel Drops', short: 'Parcel Drops',
    brief: 'Press SPACE to drop a parcel. Land one in each of the 3 glowing bays.',
    start: { x: -650, z: -1250, y: 360, heading: 0.5, speed: 46, throttle: 0.7, fuel: 100 },
    wind: { x: 3, z: 1 }, storm: 0,
  },
  {
    id: 'storm', name: 'Sortie 3 · Storm Return', short: 'Storm Return',
    brief: 'Crosswind gusts, low fuel. Land on the runway — gently, for the grade.',
    start: { x: 1250, z: 2150, y: 430, heading: Math.PI + 0.55, speed: 50, throttle: 0.66, fuel: 34 },
    wind: { x: -13, z: 3 }, storm: 1,
  },
];

// Rings strung down the valley: over the runway, past the village, across the lake.
export const RINGS = [
  { x: 0, z: -650, y: 270 }, { x: 260, z: 150, y: 310 }, { x: 60, z: 950, y: 260 },
  { x: -520, z: 1550, y: 330 }, { x: -180, z: 2350, y: 300 }, { x: 420, z: 3050, y: 380 },
];
// Parcel bays: the post office yard, the lake jetty and the hill farm.
export const PADS = [
  { x: 400, z: -80, name: 'Post office yard' },
  { x: -330, z: 760, name: 'Lake jetty' },
  { x: 760, z: 1250, name: 'Hill farm' },
].map((p) => ({ ...p, y: terrainHeight(p.x, p.z), radius: 85 }));

export function newMissionState(mission) {
  return {
    mission, score: 0, time: 0, done: false, failed: false, grade: null,
    ringIndex: 0, ringsHit: 0, parcelsLeft: CONFIG.parcelCount, parcels: [], padsHit: PADS.map(() => false),
    message: mission.brief, messageTime: 6,
  };
}

// The current objective point, for the HUD arrow, radar and target marker.
export function objectivePoint(state, plane) {
  if (state.mission.id === 'rings' && state.ringIndex < RINGS.length) return RINGS[state.ringIndex];
  if (state.mission.id === 'parcels') {
    const i = state.padsHit.findIndex((h) => !h);
    if (i >= 0) return PADS[i];
  }
  return { x: CONFIG.runway.x, z: 0, y: 20, runway: true };
}

// Advance objectives. Returns event strings for sound and banners.
export function stepMission(state, plane, dt) {
  const events = [];
  if (state.done || state.failed) return events;
  state.time += dt;
  state.messageTime = Math.max(0, state.messageTime - dt);

  if (state.mission.id === 'rings' && state.ringIndex < RINGS.length) {
    const r = RINGS[state.ringIndex];
    const d = Math.hypot(plane.x - r.x, plane.y - r.y, plane.z - r.z);
    if (d < CONFIG.ringRadius) {
      const centred = d < CONFIG.ringRadius * 0.45;
      state.ringsHit++; state.ringIndex++;
      state.score += centred ? 300 : 200;
      events.push(centred ? 'ring-perfect' : 'ring');
      state.message = centred ? 'Dead centre! +300' : 'Through the ring! +200';
      state.messageTime = 2.4;
      if (state.ringIndex >= RINGS.length) finish(state, plane, events, 'All six rings threaded');
    }
  }

  // Parcels fall, open a parachute, drift with the wind and settle where they land.
  for (const parcel of state.parcels) {
    if (parcel.settled) continue;
    parcel.vy = Math.max(parcel.vy - 9.81 * dt * (parcel.chute ? 0.12 : 1), parcel.chute ? -6.5 : -55);
    if (!parcel.chute && parcel.vy < -14) { parcel.chute = true; events.push('chute'); }
    const drift = parcel.chute ? 0.85 : 0.12;
    parcel.x += (parcel.vx * (parcel.chute ? Math.max(0, 1 - dt * 1.6) : 1) + state.mission.wind.x * drift) * dt;
    parcel.z += (parcel.vz * (parcel.chute ? Math.max(0, 1 - dt * 1.6) : 1) + state.mission.wind.z * drift) * dt;
    parcel.vx *= parcel.chute ? Math.max(0, 1 - dt * 1.6) : 1;
    parcel.vz *= parcel.chute ? Math.max(0, 1 - dt * 1.6) : 1;
    parcel.y += parcel.vy * dt;
    const ground = terrainHeight(parcel.x, parcel.z) + 2;
    if (parcel.y <= ground) {
      parcel.y = ground; parcel.settled = true;
      events.push(scoreParcel(state, parcel));
    }
  }

  if (state._finishAfter && !state.done) finish(state, plane, events, state._finishAfter);
  if (plane.crashed) { state.failed = true; events.push('failed'); }
  if (plane.fuel <= 0 && plane.landed && !onStrip(plane)) { /* stranded: banner only */ }
  return events;
}

const onStrip = (p) => Math.abs(p.x - CONFIG.runway.x) <= CONFIG.runway.halfWidth;

export function dropParcel(state, plane) {
  if (state.parcelsLeft <= 0 || plane.landed) return null;
  state.parcelsLeft--;
  const parcel = {
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed, vz: Math.cos(plane.heading) * plane.speed,
    vy: plane.vy, chute: false, settled: false,
  };
  state.parcels.push(parcel);
  return parcel;
}

function scoreParcel(state, parcel) {
  let best = -1, bestD = Infinity;
  PADS.forEach((pad, i) => {
    const d = Math.hypot(parcel.x - pad.x, parcel.z - pad.z);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (bestD <= PADS[best].radius && !state.padsHit[best]) {
    state.padsHit[best] = true;
    const points = Math.round(500 - bestD * 3);
    state.score += points;
    state.message = `Delivered to ${PADS[best].name}! +${points}`;
    state.messageTime = 3;
    if (state.padsHit.every(Boolean)) { state._finishAfter = 'Every parcel delivered'; }
    return 'parcel-hit';
  }
  state.message = bestD <= PADS[best].radius ? 'That bay already has its parcel.' : `Missed by ${Math.round(bestD)} m.`;
  state.messageTime = 3;
  if (state.parcelsLeft === 0 && !state.padsHit.every(Boolean) &&
      state.parcels.every((p) => p.settled)) {
    state.failed = true;
    return 'failed';
  }
  return 'parcel-miss';
}

// Called when the plane touches down on the strip during a sortie.
export function onTouchdown(state, plane, touch) {
  const events = [];
  if (state.mission.id === 'storm' && !state.done) {
    state.grade = landingGrade(touch, plane);
    state.score += { S: 1200, A: 900, B: 600, C: 350 }[state.grade];
    finish(state, plane, events, `Home through the storm — grade ${state.grade}`);
  } else if (state._finishAfter) {
    finish(state, plane, events, state._finishAfter);
  }
  return events;
}

// S/A/B/C from sink rate, touchdown speed and centreline offset.
export function landingGrade(touch, plane) {
  const sink = Math.abs(touch.vy), speed = touch.speed, offset = touch.offset;
  if (sink < 1.4 && speed < 36 && offset < 8) return 'S';
  if (sink < 2.4 && speed < 43 && offset < 15) return 'A';
  if (sink < 3.4 && speed < 50) return 'B';
  return 'C';
}

function finish(state, plane, events, why) {
  state.done = true;
  state.score += Math.round(plane.fuel * 4 + plane.hull * 3);
  state.message = why;
  state.messageTime = 99;
  events.push('complete');
}

export const missionProgress = (state) =>
  state.mission.id === 'rings' ? `${state.ringsHit} / ${RINGS.length} rings`
  : state.mission.id === 'parcels' ? `${state.padsHit.filter(Boolean).length} / ${PADS.length} delivered · ${state.parcelsLeft} parcels aboard`
  : `fuel ${Math.round(clamp(state._fuel ?? 0, 0, 100))}% · land on the strip`;
