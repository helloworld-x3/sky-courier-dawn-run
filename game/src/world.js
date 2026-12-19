// world.js — the island chain: terrain height field, runway, rings, clouds.
// Coordinates: x = east, z = north, y = up, all in metres. Sea level is y = 0.

export const RUNWAY = {
  x: 0, z: 0,            // centre of the strip
  heading: 0,            // strip runs north (heading 360)
  length: 720,
  width: 46,
  elevation: 14,
};

// Deterministic value noise from layered sines, so every sortie flies the
// same islands and the terrain never pops between frames.
function ridge(x, z) {
  return (
    Math.sin(x * 0.0011 + z * 0.0007) * 90 +
    Math.sin(x * 0.0027 - z * 0.0019 + 1.7) * 46 +
    Math.sin((x + z) * 0.0058 + 4.1) * 17 +
    Math.cos(x * 0.011 - z * 0.008) * 6
  );
}

// Island bumps: centre, radius, peak height. The home island holds the strip.
const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 120 },
  { x: 2600, z: 1900, r: 1250, h: 265 },
  { x: -2400, z: 2300, r: 1100, h: 210 },
  { x: 1500, z: 4300, r: 1400, h: 330 },
  { x: -1700, z: 4700, r: 950, h: 175 },
  { x: 3900, z: -600, r: 1050, h: 190 },
  { x: -3600, z: -900, r: 1200, h: 240 },
  { x: 600, z: -3000, r: 900, h: 150 },
  { x: -600, z: 6800, r: 1500, h: 380 },
  { x: 3400, z: 6600, r: 1000, h: 220 },
];

function islandLift(x, z) {
  let lift = -46; // open sea floor
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 2.6) {
      lift = Math.max(lift, isle.h * Math.exp(-d2 * 1.55) - 30);
    }
  }
  return lift;
}

// Flatten a pad around the runway so take-offs and landings have a fair strip.
function runwayPad(x, z, h) {
  const along = Math.abs(z - RUNWAY.z);
  const across = Math.abs(x - RUNWAY.x);
  const padAlong = RUNWAY.length / 2 + 260;
  const padAcross = RUNWAY.width / 2 + 150;
  if (along < padAlong && across < padAcross) {
    const t = Math.max(along / padAlong, across / padAcross);
    const blend = Math.min(1, Math.max(0, (t - 0.72) / 0.28));
    return RUNWAY.elevation * (1 - blend) + h * blend;
  }
  return h;
}

export function terrainHeight(x, z) {
  const base = islandLift(x, z);
  const rough = base > 2 ? ridge(x, z) * Math.min(1, base / 130) : ridge(x, z) * 0.08;
  return runwayPad(x, z, base + rough);
}

export function onRunway(x, z) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2
  );
}

// Ground colour by height and slope: sand, grass, forest, rock, snow.
export function groundColour(h, slope) {
  if (h < 1.5) return [196, 178, 128];          // wet sand at the waterline
  if (h < 9) return [214, 196, 140];            // dry beach
  if (slope > 0.85) return [122, 112, 104];     // bare rock face
  if (h > 235) return [238, 242, 246];          // snow cap
  if (h > 150) return [104, 116, 96];           // high scrub
  if (h > 70) return [62, 112, 66];             // forest
  return [86, 142, 74];                          // meadow
}

// A ring the courier must thread. heading is the direction of travel through it.
function ring(x, y, z, headingDeg, radius = 34) {
  return { x, y, z, heading: (headingDeg * Math.PI) / 180, radius, done: false };
}

export const SORTIES = [
  {
    id: 'dawn-run',
    name: 'Dawn Run',
    brief: 'Thread 8 courier rings around the islands, then bring her home.',
    fuel: 100,
    rings: () => [
      ring(0, 150, 1050, 0),
      ring(1150, 210, 1750, 55),
      ring(2550, 320, 2050, 95),
      ring(2300, 260, 3450, 350),
      ring(1450, 430, 4400, 315),
      ring(-350, 300, 4650, 265),
      ring(-2350, 290, 2450, 215),
      ring(-950, 180, 900, 140),
    ],
  },
  {
    id: 'canyon-slalom',
    name: 'Canyon Slalom',
    brief: 'Low and quick: 8 tight rings in the hills. Mind the terrain.',
    fuel: 78,
    rings: () => [
      ring(420, 95, 950, 25, 27),
      ring(1500, 150, 1500, 70, 27),
      ring(2650, 240, 1750, 105, 27),
      ring(3050, 200, 3050, 340, 27),
      ring(1750, 330, 4150, 300, 27),
      ring(250, 240, 4300, 260, 27),
      ring(-1450, 210, 3600, 225, 27),
      ring(-2050, 160, 1400, 175, 27),
    ],
  },
  {
    id: 'mail-drop',
    name: 'Mail Drop',
    brief: 'Six high rings on a short tank. Throttle discipline pays.',
    fuel: 52,
    rings: () => [
      ring(0, 260, 1400, 0, 38),
      ring(1900, 420, 2600, 60, 38),
      ring(1600, 520, 4700, 340, 38),
      ring(-900, 460, 5200, 275, 38),
      ring(-2600, 380, 3000, 220, 38),
      ring(-1200, 240, 1100, 150, 38),
    ],
  },
];

// Scattered cumulus, fixed for the whole session.
export const CLOUDS = (() => {
  const clouds = [];
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 13000,
      y: 520 + rnd() * 420,
      z: (rnd() - 0.5) * 13000 + 1800,
      r: 130 + rnd() * 260,
      puff: 0.55 + rnd() * 0.5,
    });
  }
  return clouds;
})();

// Ground props the renderer draws as simple solids: hangars, tower, lighthouse.
export const PROPS = [
  { kind: 'hangar', x: -120, z: -180, w: 54, d: 40, h: 17, rot: 0 },
  { kind: 'hangar', x: -120, z: -90, w: 54, d: 40, h: 17, rot: 0 },
  { kind: 'tower', x: 105, z: 60, w: 16, d: 16, h: 42, rot: 0 },
  { kind: 'lighthouse', x: 980, z: -760, w: 14, d: 14, h: 58, rot: 0 },
  { kind: 'lighthouse', x: -2150, z: 3050, w: 14, d: 14, h: 52, rot: 0 },
];
