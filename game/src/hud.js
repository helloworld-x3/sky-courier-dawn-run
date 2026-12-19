// hud.js — lit instruments over the scene: compass tape, speed and altitude
// tapes, artificial horizon, engine bars, minimap, warnings and screens.

import { toKnots, toFeet, headingDeg } from './flight.js';
import { RUNWAY } from './world.js';

const INK = '#eaf6ff';
const DIM = 'rgba(190,220,240,0.75)';
const AMBER = '#ffb040';
const CYAN = '#6ed2eb';
const PANEL = 'rgba(10,22,34,0.62)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,235,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, colour = DIM, align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

const pad3 = (n) => String(Math.round(n)).padStart(3, '0');

// Compass tape across the top with the current heading boxed in the middle.
function drawCompass(ctx, f, width) {
  const w = 460;
  const x = width / 2 - w / 2;
  const y = 16;
  panel(ctx, x, y, w, 46);
  const hdg = headingDeg(f);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, 38, 8);
  ctx.clip();
  const pxPerDeg = 4.6;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = width / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 8);
    ctx.lineTo(tx, y + (major ? 20 : 15));
    ctx.stroke();
    if (major) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10);
      label(ctx, name, tx, y + 32, 14, deg % 90 === 0 ? AMBER : INK);
    }
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 7, y + 2);
  ctx.lineTo(width / 2 + 7, y + 2);
  ctx.lineTo(width / 2, y + 13);
  ctx.closePath();
  ctx.fill();
  panel(ctx, width / 2 - 38, y + 48, 76, 30, 7);
  label(ctx, `${pad3(hdg)}°`, width / 2, y + 64, 19, INK, 'center', 700);
  label(ctx, 'HDG', width / 2, y + 88, 10, DIM);
}

// Vertical tape: speed on the left in knots, altitude on the right in feet.
function drawTape(ctx, x, y, h, value, step, title, unit, warnBelow = -Infinity) {
  const w = 92;
  panel(ctx, x, y, w, h);
  const midY = y + h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8);
  ctx.clip();
  const pxPerUnit = h / (step * 7);
  const base = Math.round(value / step) * step;
  for (let d = -4; d <= 4; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    ctx.strokeStyle = v < warnBelow ? '#ff7a5c' : DIM;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w - 20, ty);
    ctx.lineTo(x + w - 7, ty);
    ctx.stroke();
    label(ctx, String(v), x + 30, ty, 14, v < warnBelow ? '#ff9a7a' : INK, 'center', 600);
  }
  ctx.restore();
  // Current value box.
  ctx.beginPath();
  ctx.roundRect(x + 6, midY - 17, w - 12, 34, 7);
  ctx.fillStyle = 'rgba(16,44,66,0.92)';
  ctx.fill();
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  label(ctx, String(Math.round(value)), x + w / 2, midY, 21, '#ffffff', 'center', 700);
  label(ctx, title, x + w / 2, y - 13, 12, DIM);
  label(ctx, unit, x + w / 2, y + h + 13, 11, DIM);
}

// Artificial horizon: sky/ground ball that rolls and pitches with the plane.
function drawHorizon(ctx, f, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-f.roll);
  const pitchPx = f.pitch * r * 1.5;
  ctx.fillStyle = '#3d7ab5';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx);
  ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  for (const deg of [-20, -10, 10, 20]) {
    const ly = pitchPx - (deg * Math.PI / 180) * r * 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, ly);
    ctx.lineTo(r * 0.34, ly);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol and bezel.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,210,240,0.8)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

function drawBar(ctx, x, y, w, frac, colour, title, text) {
  label(ctx, title, x, y - 9, 11, DIM, 'left');
  label(ctx, text, x + w, y - 9, 11, INK, 'right', 700);
  ctx.beginPath();
  ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(6, w * Math.max(0, Math.min(1, frac))), 11, 5);
  ctx.fillStyle = colour;
  ctx.fill();
}

// Minimap: islands as soft blobs, runway, rings and the plane's heading wedge.
function drawMinimap(ctx, view, x, y, size) {
  const { flight: f, rings, activeIndex } = view;
  panel(ctx, x, y, size, size, 12);
  const range = 5600;
  const toMap = (wx, wz) => [
    x + size / 2 + ((wx - f.x) / range) * size,
    y + size / 2 - ((wz - f.z) / range) * size,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(30,80,110,0.55)';
  ctx.fillRect(x, y, size, size);
  // Island blobs at their known centres.
  for (const [ix, iz, ir] of [[0, 0, 1500], [2600, 1900, 1250], [-2400, 2300, 1100],
      [1500, 4300, 1400], [-1700, 4700, 950], [3900, -600, 1050], [-3600, -900, 1200],
      [600, -3000, 900], [-600, 6800, 1500], [3400, 6600, 1000]]) {
    const [mx, my] = toMap(ix, iz);
    ctx.beginPath();
    ctx.arc(mx, my, (ir / range) * size * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(96,150,92,0.75)';
    ctx.fill();
  }
  const [rx, ry] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#e8eef2';
  ctx.fillRect(rx - 2, ry - 9, 4, 18);
  rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(mx, my, i === activeIndex ? 6 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = ring.done ? '#5cdc96' : i === activeIndex ? AMBER : CYAN;
    ctx.lineWidth = i === activeIndex ? 2.6 : 1.6;
    ctx.stroke();
  });
  // Plane wedge.
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.restore();
  label(ctx, 'N', x + size / 2, y + 13, 12, AMBER, 'center', 700);
}

export function drawHud(ctx, view) {
  const { flight: f, score, rings, activeIndex, message, time } = view;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;

  drawCompass(ctx, f, width);
  drawTape(ctx, 26, height * 0.30, height * 0.40, toKnots(f.speed), 10, 'AIRSPEED', 'knots', 55);
  drawTape(ctx, width - 118, height * 0.30, height * 0.40, toFeet(Math.max(0, f.y)), 200, 'ALTITUDE', 'feet');
  drawHorizon(ctx, f, width / 2, height - 108, 62);

  // Engine and airframe bars, bottom left.
  const bx = 26;
  const bw = 196;
  panel(ctx, bx - 10, height - 176, bw + 20, 158, 12);
  drawBar(ctx, bx, height - 138, bw, f.throttle, AMBER, 'THROTTLE', `${Math.round(f.throttle * 100)}%`);
  drawBar(ctx, bx, height - 100, bw, f.fuel / 100, f.fuel < 18 ? '#ff7a5c' : '#7ad88f',
    'FUEL', `${Math.round(f.fuel)}`);
  drawBar(ctx, bx, height - 62, bw, f.hull / 100, f.hull < 40 ? '#ff7a5c' : CYAN,
    'HULL', `${Math.round(f.hull)}%`);
  const vs = Math.round(toFeet(f.vspeed) * 60 / 50) * 50;
  label(ctx, `V/S ${vs >= 0 ? '+' : ''}${vs} fpm   G ${f.gforce.toFixed(1)}`,
    bx + bw / 2, height - 32, 13, INK);

  drawMinimap(ctx, view, width - 196, height - 196, 170);

  // Score and ring progress, top left.
  panel(ctx, 26, 16, 218, 86, 12);
  label(ctx, 'SCORE', 44, 38, 11, DIM, 'left');
  label(ctx, String(score), 44, 66, 30, '#ffffff', 'left', 700);
  const done = rings.filter((r) => r.done).length;
  label(ctx, `RINGS ${done}/${rings.length}`, 44, 90, 13, AMBER, 'left', 700);
  const mins = Math.floor(f.time / 60);
  const secs = Math.floor(f.time % 60);
  label(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 228, 66, 16, INK, 'right', 600);

  // Guidance to the active ring, top right.
  const ring = rings[activeIndex];
  panel(ctx, width - 244, 16, 218, 86, 12);
  if (ring) {
    const dx = ring.x - f.x;
    const dz = ring.z - f.z;
    const dist = Math.hypot(dx, dz, ring.y - f.y);
    const bearing = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
    label(ctx, 'NEXT RING', width - 226, 38, 11, DIM, 'left');
    label(ctx, `${(dist / 1000).toFixed(1)} km`, width - 226, 66, 26, '#ffffff', 'left', 700);
    label(ctx, `BRG ${pad3(bearing)}°`, width - 226, 90, 13, AMBER, 'left', 700);
    // Relative bearing arrow.
    const rel = ((bearing - headingDeg(f) + 540) % 360) - 180;
    ctx.save();
    ctx.translate(width - 66, 58);
    ctx.rotate((rel * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(11, 12);
    ctx.lineTo(0, 5);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fillStyle = AMBER;
    ctx.fill();
    ctx.restore();
  } else {
    label(ctx, 'ALL RINGS CLEAR', width - 226, 46, 15, '#5cdc96', 'left', 700);
    label(ctx, 'Land on the home strip', width - 226, 74, 13, INK, 'left');
  }

  // Warnings and transient messages.
  if (f.stallWarn && f.airborne && Math.floor(time * 3) % 2 === 0) {
    label(ctx, '⚠ STALL', width / 2, height * 0.30, 30, '#ff7a5c', 'center', 800);
  }
  if (f.fuel < 18 && f.fuel > 0) {
    label(ctx, 'LOW FUEL', width / 2, height * 0.30 + 38, 19, AMBER, 'center', 700);
  }
  if (message) {
    panel(ctx, width / 2 - 250, height * 0.165, 500, 44, 12);
    label(ctx, message, width / 2, height * 0.165 + 23, 19, '#ffffff', 'center', 600);
  }
  label(ctx, 'W/S throttle · mouse or ←→↑↓ stick · C camera · B brake · P pause',
    width / 2, height - 14, 12, 'rgba(220,238,250,0.55)');
}
