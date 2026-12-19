// screens.js — title, briefing, pause and debrief overlays drawn over the
// live scene, so the game is already flying behind every menu.

import { SORTIES } from './world.js';

function dim(ctx, width, height, alpha = 0.34) {
  ctx.fillStyle = `rgba(6,16,28,${alpha})`;
  ctx.fillRect(0, 0, width, height);
}

function card(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = 'rgba(10,24,40,0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,176,64,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#eaf6ff', weight = 600, align = 'center') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// Returns the clickable sortie rows so main.js can hit-test mouse clicks.
export function drawTitle(ctx, selected) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  dim(ctx, width, height, 0.26);
  text(ctx, 'SKY COURIER', width / 2, height * 0.145, 74, '#ffffff', 800);
  text(ctx, 'D A W N   R U N', width / 2, height * 0.145 + 58, 30, '#ffb040', 700);
  text(ctx, 'Fly the mail through the rings of the island chain and bring her home.',
    width / 2, height * 0.145 + 98, 18, 'rgba(220,238,250,0.9)', 500);

  const cardW = 640;
  const cardX = width / 2 - cardW / 2;
  let y = height * 0.36;
  const rows = [];
  SORTIES.forEach((sortie, i) => {
    const h = 86;
    const active = i === selected;
    ctx.beginPath();
    ctx.roundRect(cardX, y, cardW, h, 14);
    ctx.fillStyle = active ? 'rgba(255,176,64,0.20)' : 'rgba(10,24,40,0.72)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffb040' : 'rgba(140,200,235,0.35)';
    ctx.lineWidth = active ? 2.4 : 1.2;
    ctx.stroke();
    text(ctx, `${i + 1}.  ${sortie.name}`, cardX + 30, y + 28, 25,
      active ? '#ffffff' : '#cfe6f5', 700, 'left');
    text(ctx, sortie.brief, cardX + 30, y + 58, 16, 'rgba(205,228,245,0.85)', 500, 'left');
    text(ctx, `FUEL ${sortie.fuel}`, cardX + cardW - 30, y + 28, 15, '#ffb040', 700, 'right');
    rows.push({ x: cardX, y, w: cardW, h, index: i });
    y += h + 16;
  });

  text(ctx, 'Press 1–3 or click to choose · ENTER to take off',
    width / 2, y + 26, 19, '#ffffff', 700);
  text(ctx, 'W/S throttle · mouse or arrow keys fly · C cockpit/chase · B brake · M mute',
    width / 2, y + 58, 15, 'rgba(205,228,245,0.8)', 500);
  return rows;
}

export function drawPause(ctx) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  dim(ctx, width, height, 0.45);
  card(ctx, width / 2 - 260, height / 2 - 120, 520, 240);
  text(ctx, 'PAUSED', width / 2, height / 2 - 62, 42, '#ffffff', 800);
  text(ctx, 'P or ENTER — back to the sky', width / 2, height / 2 - 4, 18);
  text(ctx, 'R — restart the sortie', width / 2, height / 2 + 32, 18);
  text(ctx, 'ESC — back to the hangar', width / 2, height / 2 + 68, 18);
}

export function drawDebrief(ctx, result) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  dim(ctx, width, height, 0.42);
  const w = 620;
  const h = 400;
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;
  card(ctx, x, y, w, h);
  const headline = {
    delivered: 'MAIL DELIVERED ✉',
    landed: 'HOME SAFE',
    crashed: 'SHE\'S DOWN',
    ditched: 'DITCHED AT SEA',
    'fuel-empty': 'OUT OF FUEL',
  }[result.outcome] || 'SORTIE OVER';
  text(ctx, headline, width / 2, y + 58, 44,
    result.outcome === 'delivered' || result.outcome === 'landed' ? '#5cdc96' : '#ff9a7a', 800);
  text(ctx, result.line, width / 2, y + 104, 17, 'rgba(220,238,250,0.92)', 500);

  const rows = [
    ['Rings threaded', `${result.ringsDone} / ${result.ringsTotal}`],
    ['Ring points', String(result.ringPoints)],
    ['Landing bonus', String(result.landingBonus)],
    ['Fuel bonus', String(result.fuelBonus)],
    ['Hull bonus', String(result.hullBonus)],
    ['Time', result.timeText],
  ];
  let ry = y + 148;
  for (const [k, v] of rows) {
    text(ctx, k, x + 70, ry, 17, 'rgba(205,228,245,0.85)', 500, 'left');
    text(ctx, v, x + w - 70, ry, 17, '#ffffff', 700, 'right');
    ry += 30;
  }
  ctx.strokeStyle = 'rgba(255,176,64,0.5)';
  ctx.beginPath();
  ctx.moveTo(x + 70, ry - 8);
  ctx.lineTo(x + w - 70, ry - 8);
  ctx.stroke();
  text(ctx, 'TOTAL', x + 70, ry + 18, 20, '#ffb040', 800, 'left');
  text(ctx, String(result.score), x + w - 70, ry + 18, 26, '#ffb040', 800, 'right');
  text(ctx, 'ENTER — fly again · ESC — hangar', width / 2, y + h - 30, 16,
    'rgba(220,238,250,0.85)', 600);
}
