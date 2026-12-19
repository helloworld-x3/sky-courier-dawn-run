// render.js — software 3D renderer on a 2D canvas.
// Painter's algorithm: sky, sea and terrain grid, runway, props, rings,
// clouds, then the aircraft (chase view) or the cockpit frame.

import { terrainHeight, groundColour, RUNWAY, CLOUDS, PROPS } from './world.js';

const SUN_AZIMUTH = 1.15;   // radians clockwise from north: dawn in the east
const SUN_ELEVATION = 0.34;
const HORIZON = [250, 205, 160];
const SEA = [38, 96, 128];

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
const css = (c, alpha = 1) => `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;

// Camera basis from heading, pitch and roll.
function makeCamera(f, mode) {
  const chase = mode === 'chase';
  const pitch = chase ? f.pitch * 0.55 + 0.05 : f.pitch;
  const roll = chase ? f.roll * 0.45 : f.roll;
  const fx = Math.sin(f.heading) * Math.cos(pitch);
  const fy = Math.sin(pitch);
  const fz = Math.cos(f.heading) * Math.cos(pitch);
  // Right and up before roll, then rotate both around the forward axis.
  let rx = Math.cos(f.heading);
  let ry = 0;
  let rz = -Math.sin(f.heading);
  let ux = -Math.sin(f.heading) * Math.sin(pitch);
  let uy = Math.cos(pitch);
  let uz = -Math.cos(f.heading) * Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right = [rx * cr + ux * sr, ry * cr + uy * sr, rz * cr + uz * sr];
  const up = [ux * cr - rx * sr, uy * cr - ry * sr, uz * cr - rz * sr];
  const back = chase ? 30 : -1.5;
  const lift = chase ? 9.5 : 1.6;
  return {
    x: f.x - fx * back,
    y: f.y - fy * back + lift,
    z: f.z - fz * back,
    forward: [fx, fy, fz],
    right,
    up,
    chase,
  };
}

class Projector {
  constructor(cam, width, height) {
    this.cam = cam;
    this.cx = width / 2;
    this.cy = height / 2;
    this.focal = height * 1.12;
  }
  // World point -> camera space [right, up, depth].
  toCam(x, y, z) {
    const dx = x - this.cam.x;
    const dy = y - this.cam.y;
    const dz = z - this.cam.z;
    const c = this.cam;
    return [
      dx * c.right[0] + dy * c.right[1] + dz * c.right[2],
      dx * c.up[0] + dy * c.up[1] + dz * c.up[2],
      dx * c.forward[0] + dy * c.forward[1] + dz * c.forward[2],
    ];
  }
  toScreen(p) {
    return [
      this.cx + (p[0] / p[2]) * this.focal,
      this.cy - (p[1] / p[2]) * this.focal,
    ];
  }
  point(x, y, z) {
    const p = this.toCam(x, y, z);
    if (p[2] < 1.5) return null;
    const [sx, sy] = this.toScreen(p);
    return { x: sx, y: sy, depth: p[2], scale: this.focal / p[2] };
  }
  // Clip a camera-space polygon against the near plane, then fill it.
  fillPoly(ctx, camPts, style) {
    const clipped = [];
    for (let i = 0; i < camPts.length; i++) {
      const a = camPts[i];
      const b = camPts[(i + 1) % camPts.length];
      if (a[2] >= 1.6) clipped.push(a);
      if ((a[2] - 1.6) * (b[2] - 1.6) < 0) {
        const t = (1.6 - a[2]) / (b[2] - a[2]);
        clipped.push([
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          1.6,
        ]);
      }
    }
    if (clipped.length < 3) return false;
    ctx.beginPath();
    clipped.forEach((p, i) => {
      const [sx, sy] = this.toScreen(p);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
    return true;
  }
}

function drawSky(ctx, proj, width, height) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#2c5d8f');
  grad.addColorStop(0.42, '#7fb0d4');
  grad.addColorStop(0.62, '#f2c98d');
  grad.addColorStop(0.72, '#f7d9a8');
  grad.addColorStop(1, '#31556e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // The rising sun, projected from its fixed direction.
  const sunDir = [
    Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
    Math.sin(SUN_ELEVATION),
    Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  ];
  const c = proj.cam;
  const sx = sunDir[0] * c.right[0] + sunDir[1] * c.right[1] + sunDir[2] * c.right[2];
  const sy = sunDir[0] * c.up[0] + sunDir[1] * c.up[1] + sunDir[2] * c.up[2];
  const sz = sunDir[0] * c.forward[0] + sunDir[1] * c.forward[1] + sunDir[2] * c.forward[2];
  if (sz > 0.05) {
    const px = proj.cx + (sx / sz) * proj.focal;
    const py = proj.cy - (sy / sz) * proj.focal;
    const glow = ctx.createRadialGradient(px, py, 8, px, py, 340);
    glow.addColorStop(0, 'rgba(255,244,205,0.95)');
    glow.addColorStop(0.12, 'rgba(255,214,140,0.55)');
    glow.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 340, py - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();
  }
}

// Terrain: a heightfield grid centred on the plane, far quads first.
function drawTerrain(ctx, proj, f) {
  const step = 150;
  const half = 27; // 55 x 55 vertices, about 8 km across
  const originX = Math.round(f.x / step) * step;
  const originZ = Math.round(f.z / step) * step;
  const heights = [];
  for (let j = 0; j <= half * 2; j++) {
    heights.push([]);
    for (let i = 0; i <= half * 2; i++) {
      heights[j].push(terrainHeight(originX + (i - half) * step, originZ + (j - half) * step));
    }
  }
  const quads = [];
  for (let j = 0; j < half * 2; j++) {
    for (let i = 0; i < half * 2; i++) {
      const x0 = originX + (i - half) * step;
      const z0 = originZ + (j - half) * step;
      const h00 = heights[j][i];
      const h10 = heights[j][i + 1];
      const h01 = heights[j + 1][i];
      const h11 = heights[j + 1][i + 1];
      const hAvg = (h00 + h10 + h01 + h11) / 4;
      const cx = x0 + step / 2;
      const cz = z0 + step / 2;
      const centre = proj.toCam(cx, Math.max(hAvg, 0), cz);
      if (centre[2] < -step) continue;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      // Gentle sun shading from the east-facing slope.
      const shade = Math.max(0.82, Math.min(1.1, 1 + ((h00 - h10) / step) * 0.3));
      let colour;
      if (hAvg < 0.6) {
        const swell = 0.99 + 0.02 * Math.sin(cx * 0.004 + cz * 0.006);
        colour = SEA.map((v) => Math.min(255, v * swell));
      } else {
        colour = groundColour(hAvg, slope).map((v) => Math.min(255, v * shade));
      }
      const fog = Math.min(0.85, Math.max(0, (centre[2] - 1100) / 4600));
      colour = mix(colour, HORIZON, fog);
      quads.push({
        depth: centre[2],
        colour: css(colour),
        pts: [
          proj.toCam(x0, Math.max(h00, 0), z0),
          proj.toCam(x0 + step, Math.max(h10, 0), z0),
          proj.toCam(x0 + step, Math.max(h11, 0), z0 + step),
          proj.toCam(x0, Math.max(h01, 0), z0 + step),
        ],
      });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) proj.fillPoly(ctx, q.pts, q.colour);
}

function drawRunway(ctx, proj) {
  const hw = RUNWAY.width / 2;
  const hl = RUNWAY.length / 2;
  const y = RUNWAY.elevation + 0.35;
  const corners = [
    proj.toCam(RUNWAY.x - hw, y, RUNWAY.z - hl),
    proj.toCam(RUNWAY.x + hw, y, RUNWAY.z - hl),
    proj.toCam(RUNWAY.x + hw, y, RUNWAY.z + hl),
    proj.toCam(RUNWAY.x - hw, y, RUNWAY.z + hl),
  ];
  proj.fillPoly(ctx, corners, '#3c4147');

  const line = (x0, z0, x1, z1, widthM, style) => {
    const a = proj.point(x0, y + 0.1, z0);
    const b = proj.point(x1, y + 0.1, z1);
    if (!a || !b) return;
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, widthM * ((a.scale + b.scale) / 2));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  // Edge lines, centreline dashes and threshold piano keys.
  line(-hw + 1.6, -hl, -hw + 1.6, hl, 0.7, 'rgba(240,244,246,0.9)');
  line(hw - 1.6, -hl, hw - 1.6, hl, 0.7, 'rgba(240,244,246,0.9)');
  for (let z = -hl + 40; z < hl - 30; z += 58) {
    line(0, z, 0, z + 30, 1.1, 'rgba(248,250,252,0.95)');
  }
  for (const end of [-hl + 16, hl - 16]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      line(i * 5.4, end - 13, i * 5.4, end + 13, 2.4, 'rgba(248,250,252,0.95)');
    }
  }
  // Edge lights glow amber in the dawn.
  for (let z = -hl; z <= hl; z += 60) {
    for (const side of [-hw - 2.5, hw + 2.5]) {
      const p = proj.point(side, y + 0.8, z);
      if (!p || p.depth > 2600) continue;
      const r = Math.max(1.4, 0.55 * p.scale);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,196,92,0.95)';
      ctx.fill();
    }
  }
}

// Simple solid props: hangars with pitched roofs, tower, striped lighthouses.
function drawProps(ctx, proj) {
  const sorted = [...PROPS].sort((a, b) => {
    const da = (a.x - proj.cam.x) ** 2 + (a.z - proj.cam.z) ** 2;
    const db = (b.x - proj.cam.x) ** 2 + (b.z - proj.cam.z) ** 2;
    return db - da;
  });
  for (const prop of sorted) {
    const base = Math.max(terrainHeight(prop.x, prop.z), 0);
    const hw = prop.w / 2;
    const hd = prop.d / 2;
    const top = base + prop.h;
    const face = (pts, style) =>
      proj.fillPoly(ctx, pts.map(([x, y, z]) => proj.toCam(x, y, z)), style);
    const walls = prop.kind === 'lighthouse' ? '#e8e2d4' : '#8a7a63';
    const shade = prop.kind === 'lighthouse' ? '#c9c0aa' : '#6e6049';
    // South and east faces read best in dawn light; draw both plus the roof.
    face([[prop.x - hw, base, prop.z - hd], [prop.x + hw, base, prop.z - hd],
          [prop.x + hw, top, prop.z - hd], [prop.x - hw, top, prop.z - hd]], walls);
    face([[prop.x + hw, base, prop.z - hd], [prop.x + hw, base, prop.z + hd],
          [prop.x + hw, top, prop.z + hd], [prop.x + hw, top, prop.z - hd]], shade);
    if (prop.kind === 'hangar') {
      const ridgeY = top + 6;
      face([[prop.x - hw, top, prop.z - hd], [prop.x, ridgeY, prop.z - hd],
            [prop.x, ridgeY, prop.z + hd], [prop.x - hw, top, prop.z + hd]], '#5d6b74');
      face([[prop.x, ridgeY, prop.z - hd], [prop.x + hw, top, prop.z - hd],
            [prop.x + hw, top, prop.z + hd], [prop.x, ridgeY, prop.z + hd]], '#48555e');
    } else {
      face([[prop.x - hw, top, prop.z - hd], [prop.x + hw, top, prop.z - hd],
            [prop.x + hw, top, prop.z + hd], [prop.x - hw, top, prop.z + hd]],
           prop.kind === 'tower' ? '#33424e' : '#a33b32');
    }
    if (prop.kind === 'lighthouse') {
      for (let i = 1; i <= 2; i++) {
        const y0 = base + (prop.h * i) / 3;
        face([[prop.x - hw, y0, prop.z - hd], [prop.x + hw, y0, prop.z - hd],
              [prop.x + hw, y0 + 7, prop.z - hd], [prop.x - hw, y0 + 7, prop.z - hd]], '#b8453a');
      }
      const lamp = proj.point(prop.x, top + 4, prop.z);
      if (lamp && lamp.depth < 4200) {
        const r = Math.max(2, 1.6 * lamp.scale);
        const glow = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, r * 7);
        glow.addColorStop(0, 'rgba(255,236,170,0.9)');
        glow.addColorStop(1, 'rgba(255,236,170,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(lamp.x - r * 7, lamp.y - r * 7, r * 14, r * 14);
      }
    }
    if (prop.kind === 'tower') {
      face([[prop.x - hw - 2, top - 9, prop.z - hd - 2], [prop.x + hw + 2, top - 9, prop.z - hd - 2],
            [prop.x + hw + 2, top, prop.z - hd - 2], [prop.x - hw - 2, top, prop.z - hd - 2]], '#bfe0ea');
    }
  }
}

// Courier rings: amber for the active gate, cyan ahead, green once threaded.
function drawRings(ctx, proj, rings, activeIndex, time) {
  const order = rings
    .map((ring, i) => ({ ring, i, d: (ring.x - proj.cam.x) ** 2 + (ring.z - proj.cam.z) ** 2 }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of order) {
    const active = i === activeIndex;
    const colour = ring.done ? '92,220,150' : active ? '255,176,64' : '110,210,235';
    // Light pillar over the active ring so it can be found across the map.
    if (active) {
      const pillar = [
        proj.toCam(ring.x - 3, ring.y, ring.z),
        proj.toCam(ring.x + 3, ring.y, ring.z),
        proj.toCam(ring.x + 3, ring.y + 420, ring.z),
        proj.toCam(ring.x - 3, ring.y + 420, ring.z),
      ];
      proj.fillPoly(ctx, pillar, 'rgba(255,176,64,0.13)');
    }
    const rightX = Math.cos(ring.heading);
    const rightZ = -Math.sin(ring.heading);
    const pts = [];
    const segments = 42;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const px = ring.x + rightX * Math.cos(a) * ring.radius;
      const py = ring.y + Math.sin(a) * ring.radius;
      const pz = ring.z + rightZ * Math.cos(a) * ring.radius;
      const p = proj.point(px, py, pz);
      if (p) pts.push(p);
    }
    if (pts.length < 8) continue;
    const centre = proj.point(ring.x, ring.y, ring.z);
    const tube = centre ? Math.max(2, 1.5 * centre.scale) : 3;
    if (active && centre) {
      ctx.beginPath();
      pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = `rgba(${colour},${0.10 + 0.05 * Math.sin(time * 4)})`;
      ctx.fill();
    }
    for (const [widthMul, alpha] of [[3.4, 0.20], [1.7, 0.55], [1, 0.98]]) {
      ctx.beginPath();
      pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = `rgba(${colour},${ring.done ? alpha * 0.45 : alpha})`;
      ctx.lineWidth = tube * widthMul * (active ? 1 + 0.12 * Math.sin(time * 4) : 1);
      ctx.stroke();
    }
    // Four chevrons point the way through the active ring.
    if (active && centre && centre.depth < 2400) {
      ctx.fillStyle = `rgba(${colour},0.95)`;
      const r = ring.radius * centre.scale;
      for (const a of [Math.PI / 2, Math.PI, Math.PI * 1.5, 0]) {
        const cxp = centre.x + Math.cos(a) * r * 0.78;
        const cyp = centre.y - Math.sin(a) * r * 0.78;
        const s = Math.max(5, r * 0.13);
        ctx.beginPath();
        ctx.moveTo(cxp, cyp);
        ctx.lineTo(cxp + Math.cos(a + 2.5) * s, cyp - Math.sin(a + 2.5) * s);
        ctx.lineTo(cxp + Math.cos(a - 2.5) * s, cyp - Math.sin(a - 2.5) * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawClouds(ctx, proj) {
  const sorted = [...CLOUDS].sort((a, b) => {
    const da = (a.x - proj.cam.x) ** 2 + (a.z - proj.cam.z) ** 2;
    const db = (b.x - proj.cam.x) ** 2 + (b.z - proj.cam.z) ** 2;
    return db - da;
  });
  for (const cloud of sorted) {
    const p = proj.point(cloud.x, cloud.y, cloud.z);
    if (!p || p.depth > 9000) continue;
    const r = cloud.r * p.scale;
    if (r < 6) continue;
    const fog = Math.min(0.75, p.depth / 9000);
    ctx.fillStyle = `rgba(255,250,240,${0.78 - fog * 0.45})`;
    for (const [ox, oy, s] of [[-0.5, 0.1, 0.55], [-0.12, -0.14, 0.72], [0.34, -0.05, 0.62], [0.62, 0.12, 0.45]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * r, p.y + oy * r * cloud.puff, r * s, r * s * 0.6 * cloud.puff, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(214,196,186,${0.3 - fog * 0.18})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.26 * cloud.puff, r * 0.85, r * 0.22 * cloud.puff, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Pine trees scattered by a deterministic hash on green ground near the plane.
function drawTrees(ctx, proj, f) {
  const cell = 90;
  const span = 11;
  const baseI = Math.round(f.x / cell);
  const baseJ = Math.round(f.z / cell);
  let drawn = 0;
  for (let j = -span; j <= span && drawn < 420; j++) {
    for (let i = -span; i <= span && drawn < 420; i++) {
      const gi = baseI + i;
      const gj = baseJ + j;
      const hash = Math.abs(Math.sin(gi * 127.1 + gj * 311.7) * 43758.5453) % 1;
      if (hash < 0.52) continue;
      const x = gi * cell + (hash - 0.5) * 60;
      const z = gj * cell + ((hash * 7) % 1 - 0.5) * 60;
      const h = terrainHeight(x, z);
      if (h < 12 || h > 165) continue;
      const p = proj.point(x, h, z);
      if (!p || p.depth > 1500 || p.depth < 24) continue;
      const treeH = (11 + hash * 9) * p.scale;
      const treeW = treeH * 0.34;
      ctx.fillStyle = 'rgba(38,84,48,0.92)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - treeH);
      ctx.lineTo(p.x - treeW, p.y);
      ctx.lineTo(p.x + treeW, p.y);
      ctx.closePath();
      ctx.fill();
      drawn++;
    }
  }
}

// The courier biplane from behind and above: wings, struts, tail, prop disc.
function drawPlane(ctx, f, width, height) {
  const cx = width / 2;
  const cy = height * 0.60 - f.pitch * 130;
  const s = (height / 800) * 0.84;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(f.roll * 0.82);
  ctx.scale(s, s);

  // Soft shadow blob is skipped; the terrain shading carries the height cue.
  const wing = (y, span, chord, colour) => {
    ctx.beginPath();
    ctx.moveTo(-span, y + chord * 0.32);
    ctx.quadraticCurveTo(-span * 0.55, y - chord * 0.55, 0, y - chord * 0.5);
    ctx.quadraticCurveTo(span * 0.55, y - chord * 0.55, span, y + chord * 0.32);
    ctx.quadraticCurveTo(span * 0.5, y + chord * 0.62, 0, y + chord * 0.55);
    ctx.quadraticCurveTo(-span * 0.5, y + chord * 0.62, -span, y + chord * 0.32);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,20,0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  // Lower wing, then fuselage, then the upper wing on its cabane struts.
  wing(26, 152, 38, '#b8492f');
  ctx.strokeStyle = 'rgba(52,40,30,0.8)';
  ctx.lineWidth = 3;
  for (const sx of [-118, -58, 58, 118]) {
    ctx.beginPath();
    ctx.moveTo(sx, 22);
    ctx.lineTo(sx * 0.94, -26);
    ctx.stroke();
  }
  // Fuselage tapering to the tail.
  const body = ctx.createLinearGradient(0, -58, 0, 96);
  body.addColorStop(0, '#e8e0cc');
  body.addColorStop(0.55, '#d8c9a6');
  body.addColorStop(1, '#b39b72');
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.quadraticCurveTo(27, -44, 24, 6);
  ctx.quadraticCurveTo(20, 58, 7, 92);
  ctx.lineTo(-7, 92);
  ctx.quadraticCurveTo(-20, 58, -24, 6);
  ctx.quadraticCurveTo(-27, -44, 0, -62);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,54,34,0.5)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Courier stripe and mail satchel.
  ctx.fillStyle = '#b8492f';
  ctx.fillRect(-23, 30, 46, 13);
  ctx.fillStyle = '#7a4a28';
  ctx.fillRect(-15, 52, 30, 22);
  ctx.strokeStyle = 'rgba(50,32,18,0.7)';
  ctx.strokeRect(-15, 52, 30, 22);
  // Open cockpit with the pilot's helmet and scarf.
  ctx.beginPath();
  ctx.ellipse(0, -16, 15, 21, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2c2620';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -20, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a34';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -23, 9.5, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#5d3d22';
  ctx.fill();
  ctx.strokeStyle = '#e8e0cc';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(6, -12);
  ctx.quadraticCurveTo(26 + Math.sin(f.time * 9) * 5, -2, 34, 12 + Math.cos(f.time * 7) * 5);
  ctx.stroke();

  wing(-34, 178, 44, '#c9532f');
  // Roundels on the upper wing.
  for (const sx of [-128, 128]) {
    ctx.beginPath();
    ctx.arc(sx, -32, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#f0e6ce';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, -32, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = '#31556e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, -32, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = '#c9532f';
    ctx.fill();
  }
  // Tailplane and rudder with the courier flash.
  wing(88, 74, 30, '#b8492f');
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.quadraticCurveTo(5, 88, 4, 108);
  ctx.lineTo(-4, 108);
  ctx.quadraticCurveTo(-5, 88, 0, 62);
  ctx.closePath();
  ctx.fillStyle = '#31556e';
  ctx.fill();
  // Propeller disc ahead of the nose.
  ctx.save();
  ctx.translate(0, -66);
  ctx.beginPath();
  ctx.ellipse(0, 0, 58, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,240,235,0.16)';
  ctx.fill();
  ctx.rotate(Math.sin(f.propAngle) * 0.06);
  ctx.fillStyle = 'rgba(60,44,30,0.75)';
  ctx.fillRect(-56, -2.4, 112, 4.8);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, -64, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#8a2f1e';
  ctx.fill();
  ctx.restore();
}

// Cockpit frame: glareshield, nose, pillars and the prop arc. Gauges live
// in hud.js; this is only the airframe around them.
function drawCockpitFrame(ctx, f, width, height) {
  const s = height / 800;
  // Nose and cowling.
  ctx.beginPath();
  ctx.moveTo(width * 0.415, height);
  ctx.quadraticCurveTo(width * 0.46, height * 0.70, width * 0.5, height * 0.685);
  ctx.quadraticCurveTo(width * 0.54, height * 0.70, width * 0.585, height);
  ctx.closePath();
  const cowl = ctx.createLinearGradient(0, height * 0.68, 0, height);
  cowl.addColorStop(0, '#a03d26');
  cowl.addColorStop(1, '#6e2817');
  ctx.fillStyle = cowl;
  ctx.fill();
  // Prop blur.
  ctx.save();
  ctx.translate(width / 2, height * 0.665);
  ctx.beginPath();
  ctx.ellipse(0, 0, 190 * s, 30 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245,245,240,0.13)';
  ctx.fill();
  ctx.rotate(Math.sin(f.propAngle) * 0.05);
  ctx.fillStyle = 'rgba(50,38,28,0.55)';
  ctx.fillRect(-186 * s, -3.4 * s, 372 * s, 6.8 * s);
  ctx.restore();
  // Windscreen pillars and top frame.
  ctx.strokeStyle = 'rgba(38,32,26,0.92)';
  ctx.lineWidth = 17 * s;
  ctx.beginPath();
  ctx.moveTo(width * 0.06, height);
  ctx.lineTo(width * 0.235, height * 0.16);
  ctx.lineTo(width * 0.765, height * 0.16);
  ctx.lineTo(width * 0.94, height);
  ctx.stroke();
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.moveTo(width / 2, height * 0.16);
  ctx.lineTo(width / 2, height * 0.30);
  ctx.stroke();
  // Glareshield shelf the instrument panel hangs from.
  ctx.beginPath();
  ctx.moveTo(width * 0.10, height);
  ctx.lineTo(width * 0.185, height * 0.815);
  ctx.quadraticCurveTo(width / 2, height * 0.775, width * 0.815, height * 0.815);
  ctx.lineTo(width * 0.90, height);
  ctx.closePath();
  ctx.fillStyle = '#241d18';
  ctx.fill();
}

export function drawScene(ctx, view) {
  const { flight: f, rings, activeIndex, camera, time } = view;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const cam = makeCamera(f, camera);
  const proj = new Projector(cam, width, height);
  drawSky(ctx, proj, width, height);
  drawTerrain(ctx, proj, f);
  drawRunway(ctx, proj);
  drawProps(ctx, proj);
  drawTrees(ctx, proj, f);
  drawRings(ctx, proj, rings, activeIndex, time);
  drawClouds(ctx, proj);
  if (camera === 'chase') drawPlane(ctx, f, width, height);
  else drawCockpitFrame(ctx, f, width, height);
  return proj;
}
