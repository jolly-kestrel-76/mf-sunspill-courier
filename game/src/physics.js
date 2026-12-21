// Flight model: throttle, pitch and bank with a real stall, fuel burn, wind and
// terrain contact. Pure functions over a plain state object, so tests can fly it headless.
import { CONFIG, clamp, wrapAngle } from './config.js';
import { terrainHeight, onRunway } from './world.js';

export function newPlane(over = {}) {
  return {
    x: 0, z: -1500, y: 260, heading: 0, pitch: 0, roll: 0,
    speed: 46, throttle: 0.72, vy: 0, fuel: 100, hull: 100,
    landed: false, crashed: false, stalling: false, buffet: 0, ...over,
  };
}

// controls: { pitch: -1..1 (1 = nose up), roll: -1..1 (1 = bank right), throttleDelta }
// wind: { x, z } m/s. Returns events that happened this step (touchdown, crash, stall...).
export function stepPlane(p, controls, dt, wind = { x: 0, z: 0 }) {
  const events = [];
  if (p.crashed) return events;
  dt = Math.min(dt, 0.05);

  // Throttle lever moves, then the engine spools toward it; an empty tank means no thrust.
  p.throttle = clamp(p.throttle + (controls.throttleDelta || 0) * dt, 0, 1);
  const thrust = p.fuel > 0 ? p.throttle : 0;
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - CONFIG.fuelBurnPerSecond * (0.25 + p.throttle) * dt);

  if (p.landed) {
    // Rolling on the runway: steering with bank keys, braking with nose-down, lift off when fast.
    p.heading = wrapAngle(p.heading + (controls.roll || 0) * 0.35 * dt * clamp(p.speed / 20, 0, 1));
    const accel = thrust * 9 - 0.004 * p.speed * p.speed - (controls.pitch < 0 ? 6 : 0);
    p.speed = clamp(p.speed + accel * dt, 0, CONFIG.maxSpeed);
    p.pitch += ((controls.pitch > 0 && p.speed > 30 ? 0.16 : 0) - p.pitch) * Math.min(1, dt * 4);
    p.roll += (0 - p.roll) * Math.min(1, dt * 5);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.y = terrainHeight(p.x, p.z) + 3;
    p.vy = 0;
    if (p.pitch > 0.1 && p.speed > 32) { p.landed = false; events.push({ type: 'liftoff' }); }
    if (!onRunway(p.x, p.z) && p.speed > 14) { p.hull -= 22 * dt; events.push({ type: 'rough-ground' }); }
    return events;
  }

  // Attitude chases the commanded pitch and bank; authority fades as speed bleeds off.
  const authority = clamp(p.speed / 34, 0.35, 1);
  const wantPitch = (controls.pitch || 0) * CONFIG.maxPitch;
  const wantRoll = (controls.roll || 0) * CONFIG.maxRoll;
  p.pitch += clamp(wantPitch - p.pitch, -CONFIG.pitchRate * authority * dt, CONFIG.pitchRate * authority * dt);
  p.roll += clamp(wantRoll - p.roll, -CONFIG.rollRate * authority * dt, CONFIG.rollRate * authority * dt);

  // Coordinated turn from bank; a stalled wing drops and stops answering.
  p.stalling = p.speed < CONFIG.stallSpeed;
  const turn = CONFIG.gravity * Math.tan(clamp(p.roll, -1.2, 1.2)) / Math.max(p.speed, 12);
  p.heading = wrapAngle(p.heading + turn * (p.stalling ? 0.45 : 1) * dt);
  if (p.stalling) {
    p.pitch += clamp(-0.34 - p.pitch, -0.7 * dt, 0.7 * dt);   // nose drops on its own
    p.buffet = Math.min(1, p.buffet + dt * 3);
    if (!p._stallWarned) { events.push({ type: 'stall' }); p._stallWarned = true; }
  } else { p.buffet = Math.max(0, p.buffet - dt * 2); p._stallWarned = false; }

  // Energy: thrust fights drag and gravity along the flight path; diving buys speed back.
  const drag = 0.0021 * p.speed * p.speed + 0.9 * Math.abs(Math.sin(p.roll)) ** 2;
  const accel = thrust * 6.2 - drag - CONFIG.gravity * Math.sin(p.pitch);
  p.speed = clamp(p.speed + accel * dt, 6, CONFIG.maxSpeed);

  const liftSink = p.stalling ? (CONFIG.stallSpeed - p.speed) * 0.55 : 0;
  p.vy = p.speed * Math.sin(p.pitch) - liftSink - 1.1;
  const groundSpeed = p.speed * Math.cos(p.pitch);
  p.x += (Math.sin(p.heading) * groundSpeed + wind.x) * dt;
  p.z += (Math.cos(p.heading) * groundSpeed + wind.z) * dt;
  p.y += p.vy * dt;

  // Terrain contact: a gentle, aligned arrival on the strip is a landing; anything
  // else bends the airframe in proportion to how hard and how crooked it was.
  const ground = terrainHeight(p.x, p.z) + 3;
  if (p.y <= ground) {
    p.y = ground;
    const align = Math.abs(wrapAngle(p.heading - CONFIG.runway.heading));
    const alignBack = Math.abs(wrapAngle(p.heading - CONFIG.runway.heading - Math.PI));
    const aligned = Math.min(align, alignBack) < 0.35;
    const gentle = p.vy > -4.2 && Math.abs(p.roll) < 0.3;
    if (onRunway(p.x, p.z) && aligned && gentle && p.speed < 58) {
      p.landed = true; p.pitch = 0; p.roll = 0;
      events.push({ type: 'touchdown', vy: p.vy, speed: p.speed, offset: Math.abs(p.x - CONFIG.runway.x) });
    } else {
      const severity = clamp((-p.vy - 2) * 9 + Math.max(0, p.speed - 34) * 1.6 + Math.abs(p.roll) * 26, 4, 100);
      p.hull -= severity;
      events.push({ type: p.hull <= 0 ? 'crash' : 'hard-contact', severity, vy: p.vy, speed: p.speed });
      if (p.hull <= 0) { p.crashed = true; p.speed = 0; }
      else { p.y = ground + 6; p.pitch = Math.max(p.pitch, 0.12); p.speed = Math.max(p.speed, 30); }
    }
  }
  return events;
}

// Refuel and repair while parked on the strip; returns true when service happened.
export function serviceOnRunway(p, dt) {
  if (!p.landed || p.speed > 2 || !onRunway(p.x, p.z)) return false;
  p.fuel = Math.min(100, p.fuel + 14 * dt);
  p.hull = Math.min(100, p.hull + 9 * dt);
  return true;
}
