// flight.js — arcade-but-honest flight model for the courier biplane.
// Speeds in m/s internally; the HUD converts to knots and feet.

import { terrainHeight, onRunway, RUNWAY } from './world.js';

export const PLANE = {
  stallSpeed: 24,      // m/s, about 47 kt
  rotateSpeed: 31,
  maxSpeed: 96,
  cruiseSpeed: 58,
};

export function newFlight(sortie) {
  return {
    // Start on the strip, lined up north, engine idling.
    x: RUNWAY.x,
    y: RUNWAY.elevation + 2.2,
    z: RUNWAY.z - RUNWAY.length / 2 + 70,
    heading: 0,          // radians, 0 = north, clockwise
    pitch: 0,            // radians, positive = nose up
    roll: 0,             // radians, positive = right wing down
    speed: 0,
    throttle: 0,
    fuel: sortie.fuel,
    hull: 100,
    airborne: false,
    crashed: false,
    landed: false,
    vspeed: 0,
    gforce: 1,
    stallWarn: false,
    propAngle: 0,
    time: 0,
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// controls: { pitchIn, rollIn, throttleIn, brake } each roughly -1..1
// events: array the caller drains for sounds and messages.
export function stepFlight(f, controls, dt, events) {
  if (f.crashed) return;
  f.time += dt;
  f.propAngle += dt * (4 + f.throttle * 46);

  // Throttle spools toward the lever; an empty tank means a dead engine.
  const lever = f.fuel > 0 ? clamp(controls.throttleIn, 0, 1) : 0;
  f.throttle += clamp(lever - f.throttle, -dt * 1.6, dt * 0.9);
  if (f.fuel > 0) {
    f.fuel = Math.max(0, f.fuel - dt * (0.16 + f.throttle * f.throttle * 0.85));
    if (f.fuel === 0) events.push('fuel-empty');
  }

  const authority = clamp(f.speed / 42, 0.12, 1); // controls bite with airflow
  const wasAirborne = f.airborne;

  if (f.airborne) {
    // Stick: pitch and roll rates, with gentle self-levelling.
    f.pitch = clamp(f.pitch + controls.pitchIn * dt * 0.62 * authority, -0.8, 0.68);
    f.roll = clamp(f.roll + controls.rollIn * dt * 2.1 * authority, -1.25, 1.25);
    if (Math.abs(controls.rollIn) < 0.05) f.roll -= f.roll * dt * 0.55;
    if (Math.abs(controls.pitchIn) < 0.05) f.pitch -= f.pitch * dt * 0.35;

    // Banked lift turns the nose; the tighter the bank, the faster the turn.
    const turnRate = (Math.tan(clamp(f.roll, -1.1, 1.1)) * 9.81) / Math.max(28, f.speed);
    f.heading += turnRate * dt;

    // Energy: thrust fights drag, gravity trades speed for height.
    const thrust = f.throttle * 13.5;
    const drag = 0.0016 * f.speed * f.speed + Math.abs(f.roll) * 1.1;
    const gravityAlongPath = Math.sin(f.pitch) * 9.81;
    f.speed = clamp(f.speed + (thrust - drag - gravityAlongPath) * dt, 8, PLANE.maxSpeed);

    f.stallWarn = f.speed < PLANE.stallSpeed + 4;
    if (f.speed < PLANE.stallSpeed) {
      // Wing drops, nose falls: the classic stall break.
      f.pitch = clamp(f.pitch - dt * 0.9, -0.85, 0.75);
      f.roll = clamp(f.roll + dt * 0.7 * Math.sign(f.roll || 1), -1.25, 1.25);
    }
    f.gforce = 1 / Math.max(0.35, Math.cos(f.roll)) + controls.pitchIn * authority * 0.8;
  } else {
    // On the ground: steer with rudder, accelerate, rotate at speed.
    f.roll -= f.roll * dt * 6;
    f.heading += controls.rollIn * dt * clamp(f.speed / 30, 0, 0.5);
    const thrust = f.throttle * 11;
    const drag = 0.0016 * f.speed * f.speed + (controls.brake ? 7 : 0.7);
    f.speed = clamp(f.speed + (thrust - drag) * dt, 0, PLANE.maxSpeed);
    if (f.speed >= PLANE.rotateSpeed && controls.pitchIn > 0.25) {
      f.pitch = clamp(f.pitch + dt * 0.5, 0, 0.32);
    } else {
      f.pitch -= f.pitch * dt * 4;
    }
    f.gforce = 1;
    f.stallWarn = false;
  }

  // Integrate position along the flight path.
  const cosP = Math.cos(f.pitch);
  const vx = Math.sin(f.heading) * cosP * f.speed;
  const vz = Math.cos(f.heading) * cosP * f.speed;
  const vy = Math.sin(f.pitch) * f.speed;
  f.x += vx * dt;
  f.z += vz * dt;
  f.y += vy * dt;
  f.vspeed = vy;

  // Ground contact: runway, meadow and sea each answer differently.
  const ground = Math.max(terrainHeight(f.x, f.z), 0);
  const gearHeight = 2.2;
  // Rolling over a bump at taxi speed is not flight: stay glued to the
  // ground until rotation speed, whatever the terrain does underneath.
  if (!wasAirborne && f.speed < PLANE.rotateSpeed && f.y < ground + gearHeight + 7) {
    f.y = ground + gearHeight;
    f.airborne = false;
    return;
  }
  if (f.y <= ground + gearHeight) {
    const sink = -vy;
    const overStrip = onRunway(f.x, f.z);
    if (!wasAirborne) {
      f.y = ground + gearHeight;
      f.pitch = Math.min(f.pitch, 0.05);
      if (f.speed >= PLANE.rotateSpeed && f.pitch > 0.06) {
        f.airborne = true;
        events.push('liftoff');
      }
    } else if (sink > 7.5 || Math.abs(f.roll) > 0.55 || ground <= 0.5) {
      f.crashed = true;
      f.y = ground + 1.2;
      events.push(ground <= 0.5 ? 'ditched' : 'crashed');
    } else {
      // A landing. Firm arrivals bend the airframe; the strip is kindest.
      f.airborne = false;
      f.y = ground + gearHeight;
      f.pitch = 0;
      f.roll = 0;
      const damage = Math.max(0, (sink - 2.6) * 9) + (overStrip ? 0 : 14);
      if (damage > 1) {
        f.hull = Math.max(0, f.hull - damage);
        events.push('hard-landing');
      } else {
        events.push('touchdown');
      }
      if (f.hull <= 0) {
        f.crashed = true;
        events.push('crashed');
      }
      if (overStrip && f.speed < 16) f.landed = true;
    }
  } else if (f.y > ground + gearHeight + 1.5) {
    f.airborne = true;
    f.landed = false;
  }

  // Soft ceiling so nobody climbs out of the world.
  if (f.y > 1500) {
    f.y = 1500;
    f.pitch = Math.min(f.pitch, 0);
  }
}

// Did the plane just pass through this ring's disc?
export function throughRing(f, prev, ring) {
  const nx = Math.sin(ring.heading);
  const nz = Math.cos(ring.heading);
  const side = (p) => (p.x - ring.x) * nx + (p.z - ring.z) * nz;
  const a = side(prev);
  const b = side(f);
  if (a === 0 || Math.sign(a) === Math.sign(b)) return false;
  const t = a / (a - b);
  const cx = prev.x + (f.x - prev.x) * t;
  const cy = prev.y + (f.y - prev.y) * t;
  const cz = prev.z + (f.z - prev.z) * t;
  const dx = cx - ring.x;
  const dy = cy - ring.y;
  const dz = cz - ring.z;
  return dx * dx + dy * dy + dz * dz <= ring.radius * ring.radius;
}

export const toKnots = (ms) => ms * 1.94384;
export const toFeet = (m) => m * 3.28084;
export function headingDeg(f) {
  const deg = (f.heading * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
