// Sunspill Courier — shared tuning constants for the flight model, world and HUD.
export const CONFIG = {
  worldSeed: 20261221,
  gravity: 9.81,
  stallSpeed: 21,          // m/s, below this the wing buffets and sinks
  cruiseSpeed: 52,         // m/s at full throttle in level flight
  maxSpeed: 78,
  maxPitch: 0.52,          // radians
  maxRoll: 1.05,
  pitchRate: 0.85,         // rad/s toward the commanded pitch
  rollRate: 2.4,
  fuelBurnPerSecond: 0.55, // percent at full throttle
  ringRadius: 46,          // metres
  parcelCount: 6,
  runway: { x: 0, zMin: -520, zMax: 520, halfWidth: 26, heading: 0 },
  lake: { x: -760, z: 1050, rx: 520, rz: 760 },
  village: { x: 430, z: -140, radius: 330 },
};
export const KT = 1.94384;   // m/s -> knots
export const FT = 3.28084;   // metres -> feet
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDeg = (rad) => ((rad * 180 / Math.PI) % 360 + 360) % 360;
