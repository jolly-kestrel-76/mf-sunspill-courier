// Headless logic tests: flight model, stall, missions, parcels, landing grades, score.
// Run with: node test.mjs
import assert from 'node:assert/strict';
import { newPlane, stepPlane, serviceOnRunway } from './game/src/physics.js';
import { MISSIONS, RINGS, PADS, newMissionState, stepMission, dropParcel, onTouchdown, landingGrade, objectivePoint } from './game/src/missions.js';
import { terrainHeight, isWater, onRunway, HOUSES } from './game/src/world.js';
import { CONFIG } from './game/src/config.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`); };
const fly = (p, controls, seconds, wind) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 60) events.push(...stepPlane(p, controls, 1 / 60, wind));
  return events;
};

check('world is deterministic and shaped like a valley', () => {
  assert.equal(terrainHeight(0, 0), terrainHeight(0, 0));
  assert.ok(terrainHeight(2400, 0) > 300, 'east wall rises');
  assert.ok(terrainHeight(0, 0) < 40, 'valley floor is low');
  assert.ok(isWater(CONFIG.lake.x, CONFIG.lake.z));
  assert.ok(onRunway(0, 0) && !onRunway(200, 0));
  assert.ok(HOUSES.length >= 30);
});

check('full throttle accelerates, closed throttle slows', () => {
  const fast = newPlane({ y: 600, speed: 40, throttle: 1 });
  fly(fast, { pitch: 0, roll: 0 }, 6);
  assert.ok(fast.speed > 49, `speed ${fast.speed}`);
  const slow = newPlane({ y: 600, speed: 50, throttle: 0 });
  fly(slow, { pitch: 0, roll: 0 }, 6);
  assert.ok(slow.speed < 42, `speed ${slow.speed}`);
});

check('banking turns the plane and burns fuel', () => {
  const p = newPlane({ y: 600, heading: 0, fuel: 100 });
  fly(p, { pitch: 0, roll: 1 }, 4);
  assert.ok(p.heading > 0.5, `heading ${p.heading}`);
  assert.ok(p.fuel < 99);
  const q = newPlane({ y: 600, heading: 0 });
  fly(q, { pitch: 0, roll: -1 }, 4);
  assert.ok(q.heading < -0.5);
});

check('stall: slow flight buffets, drops the nose, and diving recovers speed', () => {
  const p = newPlane({ y: 700, speed: 17, throttle: 0.1, pitch: 0.3 });
  const events = fly(p, { pitch: 1, roll: 0 }, 2);
  assert.ok(events.some((e) => e.type === 'stall'));
  assert.ok(p.buffet > 0.3);
  assert.ok(p.vy < -3, `sink ${p.vy}`);
  const before = p.speed;
  fly(p, { pitch: -1, roll: 0, throttleDelta: 2 }, 4);
  assert.ok(p.speed > before + 8, `recovered to ${p.speed}`);
});

check('gentle aligned arrival on the strip is a landing, then refuel works', () => {
  const p = newPlane({ x: 2, z: -300, y: 15, heading: 0, speed: 33, pitch: -0.06, fuel: 30, hull: 70 });
  const events = fly(p, { pitch: -0.15, roll: 0, throttleDelta: -2 }, 8);
  assert.ok(events.some((e) => e.type === 'touchdown'), JSON.stringify(events));
  assert.ok(p.landed);
  p.speed = 0;
  assert.ok(serviceOnRunway(p, 2));
  assert.ok(p.fuel > 50 && p.hull > 80);
});

check('hard terrain contact damages the hull; a violent one crashes', () => {
  const p = newPlane({ x: 600, z: -300, y: terrainHeight(600, -300) + 26, speed: 55, pitch: -0.4, throttle: 0.5 });
  const events = fly(p, { pitch: -0.6, roll: 0.4 }, 3);
  assert.ok(events.some((e) => e.type === 'hard-contact' || e.type === 'crash'));
  assert.ok(p.hull < 100);
  const q = newPlane({ x: 0, z: 0, y: 40, speed: 74, pitch: -0.5, hull: 30 });
  fly(q, { pitch: -1, roll: 1 }, 3);
  assert.ok(q.crashed || q.hull < 30);
});

check('takeoff roll lifts off when fast and nose-up', () => {
  const p = newPlane({ x: 0, z: -480, y: 11, speed: 0, throttle: 0, landed: true });
  const events = fly(p, { pitch: 1, roll: 0, throttleDelta: 2 }, 14);
  assert.ok(events.some((e) => e.type === 'liftoff'), `speed ${p.speed} z ${p.z}`);
  assert.ok(!p.landed);
});

check('ring sortie: threading rings scores and completes', () => {
  const state = newMissionState(MISSIONS[0]);
  const p = newPlane({ ...MISSIONS[0].start });
  for (const ring of RINGS) {
    p.x = ring.x; p.y = ring.y; p.z = ring.z;
    stepMission(state, p, 1 / 60);
  }
  assert.equal(state.ringsHit, 6);
  assert.ok(state.done);
  assert.ok(state.score >= 6 * 200);
});

check('objective points at the next ring, then the runway', () => {
  const state = newMissionState(MISSIONS[0]);
  assert.deepEqual(objectivePoint(state, newPlane()), RINGS[0]);
  state.ringIndex = RINGS.length;
  assert.equal(objectivePoint(state, newPlane()).runway, true);
});

check('parcel falls, opens its chute, and scores in the bay', () => {
  const state = newMissionState(MISSIONS[1]);
  const pad = PADS[0];
  const p = newPlane({ x: pad.x, z: pad.z - 40, y: pad.y + 190, heading: 0, speed: 30 });
  const parcel = dropParcel(state, p);
  assert.ok(parcel);
  assert.equal(state.parcelsLeft, CONFIG.parcelCount - 1);
  let sawChute = false;
  for (let t = 0; t < 40 && !parcel.settled; t += 1 / 30) {
    const events = stepMission(state, p, 1 / 30);
    if (events.includes('chute')) sawChute = true;
  }
  assert.ok(parcel.settled);
  assert.ok(sawChute);
  assert.ok(state.padsHit[0], `landed at ${parcel.x},${parcel.z} pad ${pad.x},${pad.z}`);
  assert.ok(state.score > 0);
});

check('running out of parcels with bays waiting fails the sortie', () => {
  const state = newMissionState(MISSIONS[1]);
  const p = newPlane({ x: 0, z: -2400, y: 500, heading: 0, speed: 45 });
  for (let i = 0; i < CONFIG.parcelCount; i++) dropParcel(state, p);
  assert.equal(dropParcel(state, p), null);
  for (let t = 0; t < 90 && !state.failed; t += 1 / 30) stepMission(state, p, 1 / 30);
  assert.ok(state.failed);
});

check('storm landing grades S/A/B/C and completes with bonus', () => {
  assert.equal(landingGrade({ vy: -0.8, speed: 31, offset: 3 }, {}), 'S');
  assert.equal(landingGrade({ vy: -2.0, speed: 40, offset: 12 }, {}), 'A');
  assert.equal(landingGrade({ vy: -3.0, speed: 47, offset: 20 }, {}), 'B');
  assert.equal(landingGrade({ vy: -4.0, speed: 55, offset: 24 }, {}), 'C');
  const state = newMissionState(MISSIONS[2]);
  const p = newPlane({ fuel: 12, hull: 90 });
  const events = onTouchdown(state, p, { vy: -0.9, speed: 32, offset: 4 });
  assert.equal(state.grade, 'S');
  assert.ok(state.done && events.includes('complete'));
  assert.ok(state.score > 1200);
});

check('crosswind pushes the plane sideways', () => {
  const calm = newPlane({ y: 600, x: 0, z: 0, heading: 0 });
  const blown = newPlane({ y: 600, x: 0, z: 0, heading: 0 });
  fly(calm, { pitch: 0, roll: 0 }, 5, { x: 0, z: 0 });
  fly(blown, { pitch: 0, roll: 0 }, 5, { x: -13, z: 3 });
  assert.ok(blown.x < calm.x - 50, `${blown.x} vs ${calm.x}`);
});

console.log(`\n${passed} tests passed`);
