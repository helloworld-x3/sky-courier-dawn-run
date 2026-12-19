// main.js — Sky Courier: Dawn Run. Game states, scoring and the main loop.
// A dawn mail run over an island chain: thread the courier rings, mind the
// fuel gauge, and land back on the home strip.

import { SORTIES } from './world.js';
import { newFlight, stepFlight, throughRing } from './flight.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { drawTitle, drawPause, drawDebrief } from './screens.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const frozen = params.has('freeze');

const game = {
  state: 'title',           // title | flying | paused | debrief
  sortieIndex: 0,
  flight: null,
  rings: [],
  activeIndex: 0,
  score: 0,
  ringPoints: 0,
  camera: 'chase',
  message: '',
  messageUntil: 0,
  endTimer: 0,
  result: null,
  titleRows: [],
  stallBeepAt: 0,
};

function say(text, seconds = 3.2) {
  game.message = text;
  game.messageUntil = performance.now() / 1000 + seconds;
}

function startSortie(index) {
  const sortie = SORTIES[index];
  game.sortieIndex = index;
  game.flight = newFlight(sortie);
  game.rings = sortie.rings();
  game.activeIndex = 0;
  game.score = 0;
  game.ringPoints = 0;
  game.result = null;
  game.endTimer = 0;
  game.state = 'flying';
  input.throttleIn = 0;
  say(`${sortie.name} — throttle up with W, pull back at 60 kt`, 4.5);
}

// Behind the title the courier flies a lazy circuit over the home island.
function titleFlight() {
  const sortie = SORTIES[0];
  const f = newFlight(sortie);
  f.x = -900;
  f.y = 300;
  f.z = 500;
  f.heading = 0.7;
  f.speed = 56;
  f.throttle = 0.72;
  f.airborne = true;
  f.fuel = 88;
  return f;
}
game.flight = titleFlight();
game.rings = SORTIES[0].rings();

function finishSortie(outcome, line) {
  const f = game.flight;
  const ringsDone = game.rings.filter((r) => r.done).length;
  const allRings = ringsDone === game.rings.length;
  const landingBonus = outcome === 'delivered' ? 600 : outcome === 'landed' ? 300 : 0;
  const fuelBonus = outcome === 'delivered' || outcome === 'landed' ? Math.round(f.fuel * 4) : 0;
  const hullBonus = outcome === 'delivered' || outcome === 'landed' ? Math.round(f.hull * 3) : 0;
  const mins = Math.floor(f.time / 60);
  const secs = Math.floor(f.time % 60);
  game.result = {
    outcome: allRings && outcome === 'landed' ? 'delivered' : outcome,
    line,
    ringsDone,
    ringsTotal: game.rings.length,
    ringPoints: game.ringPoints,
    landingBonus,
    fuelBonus,
    hullBonus,
    score: game.ringPoints + landingBonus + fuelBonus + hullBonus,
    timeText: `${mins}:${String(secs).padStart(2, '0')}`,
  };
  game.score = game.result.score;
  game.state = 'debrief';
  if (game.result.outcome === 'delivered') audio.fanfare();
}

function handleEvents(events) {
  const f = game.flight;
  for (const event of events) {
    if (event === 'liftoff') say('Airborne — follow the amber ring');
    if (event === 'touchdown') { audio.touchdown(); say('Touchdown. Roll out and stop on the strip'); }
    if (event === 'hard-landing') { audio.touchdown(); say(`Hard landing — hull ${Math.round(f.hull)}%`); }
    if (event === 'fuel-empty') say('Tanks dry — glide her home', 5);
    if (event === 'crashed') { audio.crash(); game.endTimer = 1.6; game.pendingOutcome = ['crashed', 'The mail is scattered, but the pilot walks away.']; }
    if (event === 'ditched') { audio.crash(); game.endTimer = 1.6; game.pendingOutcome = ['ditched', 'A wet end to the run. The lighthouse keeper rows out.']; }
  }
}

function updateFlying(dt) {
  const f = game.flight;
  const prev = { x: f.x, y: f.y, z: f.z };
  const events = [];
  input.update(dt);
  stepFlight(f, input, dt, events);
  handleEvents(events);

  // Ring threading: only the active gate counts, in order.
  const ring = game.rings[game.activeIndex];
  if (ring && f.airborne && throughRing(f, prev, ring)) {
    ring.done = true;
    game.activeIndex++;
    const points = 250;
    game.ringPoints += points;
    game.score = game.ringPoints;
    audio.ring();
    if (game.activeIndex >= game.rings.length) {
      say('All rings clear — bring her home to the strip', 5);
    } else {
      say(`Ring ${game.activeIndex} of ${game.rings.length} · +${points}`, 2.4);
    }
  }

  if (f.stallWarn && f.airborne && f.time > game.stallBeepAt) {
    audio.warn();
    game.stallBeepAt = f.time + 0.9;
  }

  // Sortie endings.
  if (game.endTimer > 0) {
    game.endTimer -= dt;
    if (game.endTimer <= 0 && game.pendingOutcome) {
      finishSortie(game.pendingOutcome[0], game.pendingOutcome[1]);
      game.pendingOutcome = null;
    }
  } else if (!f.airborne && f.landed && f.speed < 3 && f.time > 25) {
    const all = game.activeIndex >= game.rings.length;
    finishSortie('landed', all
      ? 'Every ring threaded and the mail is home before breakfast.'
      : 'Back on the strip with mail still aboard. The rings will wait.');
  } else if (!f.airborne && f.fuel <= 0 && f.speed < 3 && f.time > 25 && !f.landed) {
    finishSortie('fuel-empty', 'Down in a field with dry tanks. A farmer offers tea.');
  }
}

function updateTitle(dt) {
  const f = game.flight;
  f.time += dt;
  f.propAngle += dt * 34;
  f.heading += dt * 0.105;
  f.roll = 0.34;
  f.pitch = 0.02;
  f.x += Math.sin(f.heading) * f.speed * dt;
  f.z += Math.cos(f.heading) * f.speed * dt;
  f.y = 300 + Math.sin(f.time * 0.24) * 26;
}

function handleKeys(pressed) {
  if (pressed.size) audio.unlock();
  if (game.state === 'title') {
    for (const key of ['1', '2', '3']) {
      if (pressed.has(key)) game.sortieIndex = Number(key) - 1;
    }
    if (pressed.has('click')) {
      const row = game.titleRows.find((r) =>
        input.clickX >= r.x && input.clickX <= r.x + r.w &&
        input.clickY >= r.y && input.clickY <= r.y + r.h);
      if (row) {
        if (row.index === game.sortieIndex) startSortie(row.index);
        else game.sortieIndex = row.index;
      }
    }
    if (pressed.has('enter')) startSortie(game.sortieIndex);
  } else if (game.state === 'flying') {
    if (pressed.has('c')) game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
    if (pressed.has('p') || pressed.has('escape')) game.state = 'paused';
    if (pressed.has('r')) startSortie(game.sortieIndex);
    if (pressed.has('m')) say(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.6);
  } else if (game.state === 'paused') {
    if (pressed.has('p') || pressed.has('enter')) game.state = 'flying';
    if (pressed.has('r')) startSortie(game.sortieIndex);
    if (pressed.has('escape')) {
      game.state = 'title';
      game.flight = titleFlight();
      game.rings = SORTIES[0].rings();
      game.activeIndex = 0;
    }
  } else if (game.state === 'debrief') {
    if (pressed.has('enter')) startSortie(game.sortieIndex);
    if (pressed.has('escape')) {
      game.state = 'title';
      game.flight = titleFlight();
      game.rings = SORTIES[0].rings();
      game.activeIndex = 0;
    }
  }
}

// Deterministic scenes for screenshots: ?shot=1..4&freeze=1
function setupShot(n) {
  const scenes = {
    1: { sortie: 0, x: -34, y: 176, z: 655, heading: 0.08, pitch: 0.03, roll: -0.26,
         speed: 57, throttle: 0.74, fuel: 82, hull: 100, done: 0, camera: 'chase', score: 0 },
    2: { sortie: 0, x: 1750, y: 390, z: 2650, heading: 1.92, pitch: -0.02, roll: 0.18,
         speed: 63, throttle: 0.8, fuel: 64, hull: 96, done: 2, camera: 'cockpit', score: 500 },
    3: { sortie: 1, x: 2240, y: 232, z: 1560, heading: 1.32, pitch: 0.04, roll: 0.46,
         speed: 66, throttle: 0.86, fuel: 47, hull: 88, done: 2, camera: 'chase', score: 500 },
    4: { sortie: 0, x: 28, y: 102, z: -795, heading: -0.03, pitch: -0.05, roll: 0.04,
         speed: 41, throttle: 0.34, fuel: 38, hull: 92, done: 8, camera: 'chase', score: 2000 },
  };
  const s = scenes[n];
  if (!s) return;
  startSortie(s.sortie);
  const f = game.flight;
  Object.assign(f, {
    x: s.x, y: s.y, z: s.z, heading: s.heading, pitch: s.pitch, roll: s.roll,
    speed: s.speed, throttle: s.throttle, fuel: s.fuel, hull: s.hull,
    airborne: true, time: 96 + n * 37,
  });
  input.throttleIn = s.throttle;
  for (let i = 0; i < s.done && i < game.rings.length; i++) game.rings[i].done = true;
  game.activeIndex = Math.min(s.done, game.rings.length);
  game.ringPoints = s.score;
  game.score = s.score;
  game.camera = s.camera;
  game.message = '';
  game.messageUntil = 0;
}
if (params.has('shot')) setupShot(Number(params.get('shot')));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys(input.takePressed());
  if (!frozen) {
    if (game.state === 'flying') updateFlying(dt);
    else if (game.state === 'title') updateTitle(dt);
  }
  const view = {
    flight: game.flight,
    rings: game.rings,
    activeIndex: game.activeIndex,
    camera: game.camera,
    score: game.score,
    time: now / 1000,
    message: now / 1000 < game.messageUntil ? game.message : '',
  };
  drawScene(ctx, view);
  if (game.state !== 'title') drawHud(ctx, view);
  if (game.state === 'title') game.titleRows = drawTitle(ctx, game.sortieIndex);
  if (game.state === 'paused') drawPause(ctx);
  if (game.state === 'debrief' && game.result) drawDebrief(ctx, game.result);
  audio.update(game.flight, game.state === 'flying');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated playtests and screenshot scripts.
window.__skyCourier = game;
