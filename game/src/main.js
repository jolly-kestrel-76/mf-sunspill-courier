// Sunspill Courier — a golden-hour mail run over an alpine valley.
// Title and mission select, three sorties, pause, debrief screens, and the
// deterministic ?shot= scenes the screenshots are taken from.
import { CONFIG, clamp } from './config.js';
import { newPlane, stepPlane, serviceOnRunway } from './physics.js';
import { MISSIONS, newMissionState, stepMission, dropParcel, onTouchdown, objectivePoint } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, drawSpeedLines } from './render-world.js';
import { drawPlane } from './render-plane.js';
import { drawHud } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

let mode = 'title';            // title | flying | paused | complete | failed
let selected = 0;
let plane = newPlane({ x: 0, z: -1250, y: 300, speed: 50, throttle: 0.78, roll: -0.10 });
let state = newMissionState(MISSIONS[0]);
let clock = 0;
let servicing = false;

function startMission(index) {
  selected = index;
  const mission = MISSIONS[index];
  plane = newPlane({ ...mission.start });
  state = newMissionState(mission);
  mode = 'flying';
  audio.unlock(); audio.click();
  status.textContent = `${mission.name}. ${mission.brief}`;
}

function windNow() {
  const base = state.mission.wind;
  if (!state.mission.storm) return base;
  return {
    x: base.x + Math.sin(clock * 0.9) * 7 + Math.sin(clock * 2.7) * 4,
    z: base.z + Math.cos(clock * 1.3) * 3,
  };
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'ring') audio.ring(false);
    else if (event.type === 'ring-perfect') audio.ring(true);
    else if (event.type === 'chute') audio.chute();
    else if (event.type === 'parcel-hit') audio.delivered();
    else if (event.type === 'parcel-miss') audio.miss();
    else if (event.type === 'stall') audio.stall();
    else if (event.type === 'touchdown') {
      audio.thud(false);
      const extra = onTouchdown(state, plane, event);
      if (state.done) { mode = 'complete'; audio.complete(); }
      else {
        state.message = 'Touchdown! Roll to a stop on the strip to refuel and repair.';
        state.messageTime = 4;
      }
      handleEvents(extra.filter((e) => e.type !== 'complete'));
    } else if (event.type === 'hard-contact') {
      audio.thud(true);
      state.message = `Hard contact! Hull at ${Math.max(0, Math.round(plane.hull))}%.`;
      state.messageTime = 3;
    } else if (event.type === 'crash') {
      audio.thud(true);
      mode = 'failed';
    } else if (event.type === 'liftoff') {
      state.message = 'Airborne again.';
      state.messageTime = 2;
    } else if (event.type === 'complete') {
      mode = 'complete'; audio.complete();
    } else if (event.type === 'failed') {
      mode = 'failed';
    }
  }
}

function step(dt) {
  clock += dt;
  const pressed = input.takePressed();
  for (const code of pressed) {
    if (code === 'KeyM') { audio.unlock(); audio.toggleMute(); }
    if (mode === 'title') {
      if (code === 'Digit1') selected = 0;
      if (code === 'Digit2') selected = 1;
      if (code === 'Digit3') selected = 2;
      if (code === 'Enter' || code === 'Space') startMission(selected);
    } else if (mode === 'flying') {
      if (code === 'KeyP' || code === 'Escape') mode = 'paused';
      if (code === 'KeyR') startMission(selected);
      if (code === 'Space') {
        audio.unlock();
        if (state.mission.id === 'parcels') {
          if (dropParcel(state, plane)) {
            state.message = 'Parcel away — watch the chute!';
            state.messageTime = 2.4;
            audio.chute();
          } else {
            state.message = 'No parcels left aboard.';
            state.messageTime = 2.4;
          }
        } else {
          state.message = 'Parcels are loaded on Sortie 2.';
          state.messageTime = 2.4;
        }
      }
    } else if (mode === 'paused') {
      if (code === 'KeyP' || code === 'Escape' || code === 'Enter') mode = 'flying';
      if (code === 'KeyR') startMission(selected);
      if (code === 'KeyQ') mode = 'title';
    } else if (mode === 'complete' || mode === 'failed') {
      if (code === 'Enter') {
        if (mode === 'complete' && selected < MISSIONS.length - 1) startMission(selected + 1);
        else mode = 'title';
      }
      if (code === 'KeyR') startMission(selected);
      if (code === 'Escape' || code === 'KeyQ') mode = 'title';
    }
  }

  if (mode === 'title') {
    // A slow scenic drift behind the title panel.
    plane.heading = Math.sin(clock * 0.05) * 0.16;
    plane.roll = Math.cos(clock * 0.05) * 0.10;
    plane.z += plane.speed * dt;
    if (plane.z > 900) plane.z = -1500;
    plane.y = 300 + Math.sin(clock * 0.3) * 14;
    return;
  }
  if (mode !== 'flying') return;

  const controls = input.controls();
  handleEvents(stepPlane(plane, controls, dt, windNow()));
  handleEvents(stepMission(state, plane, dt));
  servicing = serviceOnRunway(plane, dt);
  if (servicing && plane.speed < 2) {
    state.message = `Refuelling and repairing… fuel ${Math.round(plane.fuel)}%, hull ${Math.round(plane.hull)}%`;
    state.messageTime = 0.4;
  }
  if (plane.landed && plane.speed < 0.5 && plane.fuel <= 0 && !servicing) {
    state.message = 'Stranded with an empty tank. Press R to fly the sortie again.';
    state.messageTime = 99;
  }
  audio.engine(plane.throttle, plane.speed, !plane.crashed);
}

// ---- Screens drawn over the living valley ----
function panel(x, y, w, h, r = 16) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(14,22,38,0.78)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,77,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
const cardRects = [];

function drawTitle() {
  const pw = Math.min(900, W * 0.92), px = (W - pw) / 2, py = H * 0.055;
  panel(px, py, pw, Math.min(H * 0.92, 612));
  ctx.textAlign = 'center';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillStyle = '#ffb020';
  ctx.strokeStyle = 'rgba(90,40,0,0.8)'; ctx.lineWidth = 3;
  ctx.strokeText('SUNSPILL COURIER', W / 2, py + 86);
  ctx.fillText('SUNSPILL COURIER', W / 2, py + 86);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#f4f8ff';
  ctx.fillText('The evening mail run over a golden alpine valley.', W / 2, py + 126);

  cardRects.length = 0;
  const cardW = (pw - 64) / 3, cardY = py + 158, cardH = 196;
  MISSIONS.forEach((mission, i) => {
    const x = px + 24 + i * (cardW + 8);
    cardRects.push({ x, y: cardY, w: cardW, h: cardH, i });
    ctx.beginPath(); ctx.roundRect(x, cardY, cardW, cardH, 14);
    ctx.fillStyle = i === selected ? 'rgba(255,176,32,0.20)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = i === selected ? '#ffb020' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = i === selected ? 3.4 : 1.6;
    ctx.stroke();
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillStyle = '#ffb020';
    ctx.fillText(String(i + 1), x + cardW / 2, cardY + 52);
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillStyle = '#f4f8ff';
    ctx.fillText(mission.short, x + cardW / 2, cardY + 92);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244,248,255,0.88)';
    wrapText(mission.brief, x + cardW / 2, cardY + 124, cardW - 30, 24);
  });

  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#f4f8ff';
  const lines = [
    '↑ ↓  pitch      ← →  bank      SHIFT / CTRL  throttle      SPACE  drop parcel',
    'WASD also flies · drag the mouse to steer · P pause · R restart · M mute',
    'Watch the stall: slow and nose-high drops the wing. Land gently on the strip to refuel.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, cardY + cardH + 52 + i * 34));
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffb020';
  ctx.fillText(`Press 1–3 to choose · ENTER to fly ${MISSIONS[selected].short}`, W / 2, cardY + cardH + 196);
}

function wrapText(text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); yy += lineHeight; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, cx, yy);
}

function drawOverlay(title, lines, accent) {
  const pw = Math.min(640, W * 0.9), px = (W - pw) / 2, py = H * 0.24;
  panel(px, py, pw, 92 + lines.length * 40 + 66);
  ctx.textAlign = 'center';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(title, W / 2, py + 68);
  ctx.font = '600 23px system-ui, sans-serif';
  ctx.fillStyle = '#f4f8ff';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, py + 122 + i * 40));
}

function drawPaused() {
  drawOverlay('PAUSED', [
    'P or ENTER — back to the mail run',
    'R — restart the sortie · Q — title screen',
    '↑↓ pitch · ←→ bank · SHIFT/CTRL throttle · SPACE parcel',
  ], '#9fd0ff');
}
function drawComplete() {
  const lines = [
    state.message,
    `Score ${state.score} · time ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}` +
      (state.grade ? ` · landing grade ${state.grade}` : ''),
    `Fuel ${Math.round(plane.fuel)}% · hull ${Math.round(plane.hull)}%`,
    selected < MISSIONS.length - 1 ? 'ENTER — next sortie · R — fly it again · Q — title'
      : 'ENTER — title screen · R — fly it again',
  ];
  drawOverlay('SORTIE COMPLETE', lines, '#5adc8c');
}
function drawFailed() {
  drawOverlay('SORTIE LOST', [
    plane.crashed ? 'The little courier came down hard in the valley.' : 'Out of parcels with bays still waiting.',
    `Score ${state.score} · ${state.mission.name}`,
    'R — fly the sortie again · Q — title screen',
  ], '#ff6a55');
}

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (mode !== 'title') return;
  const hit = cardRects.find((r) => e.clientX >= r.x && e.clientX <= r.x + r.w &&
    e.clientY >= r.y && e.clientY <= r.y + r.h);
  if (hit) {
    if (selected === hit.i) startMission(hit.i);
    else { selected = hit.i; audio.click(); }
  }
});

function render() {
  const env = { storm: state.mission.storm, time: clock };
  const cam = drawWorld(ctx, W, H, plane, state, env);
  drawPlane(ctx, W, H, plane, cam, clock);
  drawSpeedLines(ctx, W, H, plane, clock);
  // Warm evening grade and a soft vignette.
  const vig = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.5, Math.max(W, H) * 0.78);
  vig.addColorStop(0, 'rgba(255,180,90,0)');
  vig.addColorStop(1, 'rgba(40,24,60,0.30)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  if (mode === 'title') drawTitle();
  else {
    drawHud(ctx, W, H, plane, state, cam, objectivePoint(state, plane), clock);
    if (mode === 'paused') drawPaused();
    if (mode === 'complete') drawComplete();
    if (mode === 'failed') drawFailed();
  }
}

// Deterministic scenes for screenshots: ?shot=cover|title|drop|landing
function setupShot(name) {
  clock = 37.0;
  if (name === 'title') {
    mode = 'title'; selected = 0;
    plane = newPlane({ x: 0, z: -1250, y: 300, speed: 50, throttle: 0.78, roll: -0.10 });
    state = newMissionState(MISSIONS[0]);
  } else if (name === 'drop') {
    mode = 'flying'; selected = 1;
    plane = newPlane({ x: -60, z: -720, y: 360, heading: 0.55, speed: 47, throttle: 0.72, roll: 0.22, pitch: 0.02, fuel: 88, hull: 100 });
    state = newMissionState(MISSIONS[1]);
    state.time = 74; state.score = 0; state.parcelsLeft = 5; plane.vy = -0.8;
    state.parcels.push({ x: 30, y: 252, z: -470, vx: 4, vz: 7, vy: -6.5, chute: true, settled: false });
    state.message = 'Parcel away — watch the chute!';
    state.messageTime = 99;
  } else if (name === 'landing') {
    mode = 'flying'; selected = 2;
    plane = newPlane({ x: -130, z: -920, y: 150, heading: 0.10, speed: 35, throttle: 0.30, roll: 0.20, pitch: -0.05, fuel: 17, hull: 84 });
    plane.vy = -3.1;
    state = newMissionState(MISSIONS[2]);
    state.time = 163; state.score = 0;
    state.message = 'Final approach — crosswind from the west, fuel nearly gone.';
    state.messageTime = 99;
  } else { // cover
    mode = 'flying'; selected = 0;
    plane = newPlane({ x: -195, z: -1180, y: 288, heading: 0.07, speed: 52, throttle: 0.80, roll: -0.16, pitch: 0.03, fuel: 92, hull: 100 });
    state = newMissionState(MISSIONS[0]);
    state.time = 42; state.score = 0; plane.vy = 1.2;
    state.message = 'Thread the glowing ring ahead — then follow the gold arrow.';
    state.messageTime = 99;
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  setupShot(shot);
  render();
  document.title = 'Sunspill Courier';
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    step(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
void CONFIG;
