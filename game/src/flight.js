// Flight model: throttle discipline, banked turns, a real stall, wind drift and
// gusts, fuel burn, hull damage, and landings graded by sink, speed and alignment.
// Arcade-honest: every number the HUD shows is a number this file actually flies by.

import { clamp, wrapAngle } from './config.js';
import { terrainHeight, distanceToStrip } from './world.js';

export function newFlight(plane, sky, fromStrip) {
  return {
    plane, sky,
    x: fromStrip.x - Math.sin(fromStrip.hdg) * (fromStrip.len / 2 - 60),
    z: fromStrip.z - Math.cos(fromStrip.hdg) * (fromStrip.len / 2 - 60),
    alt: fromStrip.alt + 1.2,
    hdg: fromStrip.hdg, pitch: 0, bank: 0,
    speed: 0, vspeed: 0, throttle: 0,
    fuel: plane.tank, hull: plane.hull,
    gear: true, flaps: false, brakes: false,
    airborne: false, stalled: false, onGround: true,
    windX: 0, windZ: 0, gustPhase: Math.random() * 10,
    propAngle: 0, shake: 0, time: 0,
    landed: false, crashed: false, landingGrade: 'none', touchdownSink: 0,
    message: '', messageTime: 0,
  };
}

// Place the plane already flying — used by the screenshot scenes and free flight.
export function placeAirborne(f, x, z, alt, hdg, speed, throttle) {
  f.x = x; f.z = z; f.alt = alt; f.hdg = hdg; f.speed = speed;
  f.throttle = throttle; f.airborne = true; f.onGround = false; f.gear = false;
  return f;
}

export function stepFlight(f, input, dt) {
  const p = f.plane;
  f.time += dt;
  f.messageTime = Math.max(0, f.messageTime - dt);

  // Wind: steady trade wind plus a breathing gust the pilot feels in the stick.
  const from = f.sky.windFrom * Math.PI / 180;
  const gust = 1 + Math.sin(f.time * 0.9 + f.gustPhase) * f.sky.gust * 0.16
             + Math.sin(f.time * 2.7 + f.gustPhase * 2) * f.sky.gust * 0.07;
  f.windX = -Math.sin(from) * f.sky.wind * gust;
  f.windZ = -Math.cos(from) * f.sky.wind * gust;

  // Throttle and pitch answer the pilot; the airframe answers back.
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);
  if (input.throttleSet !== null && input.throttleSet !== undefined) f.throttle = clamp(input.throttleSet, 0, 1);
  const pitchRate = f.onGround ? 0.5 : 0.85;
  f.pitch = clamp(f.pitch + input.pitch * pitchRate * dt, -0.55, 0.5);
  if (!input.pitch && !f.onGround) f.pitch += (0.02 - f.pitch) * dt * 0.55; // gentle trim to cruise
  const bankTarget = input.roll * 0.95;
  f.bank += (bankTarget - f.bank) * Math.min(1, dt * 3.2);

  // Fuel: full chat is thirsty, idle sips. Empty tank = a glider with opinions.
  const burn = (0.10 + f.throttle * f.throttle * 0.85) * (p.topSpeed / 60);
  f.fuel = Math.max(0, f.fuel - burn * dt);
  const power = f.fuel > 0 ? f.throttle : 0;

  // Speed: thrust against drag, gravity along the flight path, flap/gear drag.
  const dragK = 1 + (f.flaps ? 0.35 : 0) + (f.gear && !f.onGround ? 0.18 : 0) + (input.brake && !f.onGround ? 0.8 : 0);
  const thrust = power * p.topSpeed * 0.16;
  const drag = f.speed * f.speed * 0.16 / (p.topSpeed * dragK) * dragK;
  let accel = thrust - drag - Math.sin(f.pitch) * 9.8 * 0.82;
  if (f.onGround) accel -= (input.brake ? 7 : 0.6) + f.speed * 0.012;
  f.speed = clamp(f.speed + accel * dt, 0, p.topSpeed * 1.25);
  f.propAngle += dt * (4 + power * 55);

  const stallSpeed = p.stall * (f.flaps ? 0.78 : 1) * (1 + Math.abs(f.bank) * 0.35);
  f.stalled = !f.onGround && f.speed < stallSpeed;
  if (f.stalled) {
    f.pitch = clamp(f.pitch - dt * 0.9, -0.55, 0.5); // nose drops whether you like it or not
    f.shake = Math.min(1, f.shake + dt * 3);
  } else {
    f.shake = Math.max(0, f.shake - dt * 2.2);
  }

  // Banked turn: rate grows with bank, shrinks with speed — discipline, not arcade yaw.
  if (!f.onGround) {
    const turnRate = Math.sin(f.bank) * 9.8 / Math.max(18, f.speed) * p.turn * 1.55;
    f.hdg = wrapAngle(f.hdg + turnRate * dt);
  } else if (f.speed > 4) {
    f.hdg = wrapAngle(f.hdg + input.roll * dt * 0.35 * Math.min(1, f.speed / 18)); // ground steering
  }

  // Vertical: climb from pitch and excess speed, capped by the plane's climb stat.
  const climbCap = p.climb * (0.35 + power * 0.9) * clamp(f.speed / p.cruise, 0.3, 1.15);
  let vs = Math.sin(f.pitch) * f.speed;
  vs = clamp(vs, -26, climbCap);
  if (f.stalled) vs -= (stallSpeed - f.speed) * 0.55;
  if (power === 0 && !f.onGround) vs -= 1.6; // glide sink
  f.vspeed += (vs - f.vspeed) * Math.min(1, dt * 2.4);

  // Integrate over the ground: heading vector plus wind drift.
  const vx = Math.sin(f.hdg) * f.speed + (f.onGround ? 0 : f.windX);
  const vz = Math.cos(f.hdg) * f.speed + (f.onGround ? 0 : f.windZ);
  f.x += vx * dt;
  f.z += vz * dt;
  if (!f.onGround) f.alt += f.vspeed * dt;

  const ground = terrainHeight(f.x, f.z);
  const agl = f.alt - ground;

  // Liftoff: enough speed and a gentle rotation leaves the coral.
  if (f.onGround && f.speed > stallSpeed * 1.12 && f.pitch > 0.06) {
    f.onGround = false; f.airborne = true;
    f.message = 'Airborne — gear up with G, climb to the first ring';
    f.messageTime = 4;
  }
  if (f.onGround) {
    f.alt = ground + 1.2;
    f.vspeed = 0;
    if (f.speed > 26 && ground < 3) { // ran off the island into the sea
      return splashdown(f);
    }
  }

  // Touchdown / terrain strike.
  if (!f.onGround && agl <= 1.2) {
    return touchdown(f, ground);
  }
  if (!f.onGround && agl < 26 && f.vspeed < -14) {
    f.message = 'PULL UP';
    f.messageTime = 0.4;
  }
  return null;
}

function touchdown(f, ground) {
  const sink = -f.vspeed;
  f.touchdownSink = sink;
  const overWater = ground < 2;
  if (overWater) return splashdown(f);
  if (!f.gear) {
    f.hull -= 46;
    f.landingGrade = f.hull > 0 ? 'rough' : 'crash';
    f.message = 'Belly landing! The mail sacks cushion the worst of it';
  } else if (sink > 7.5 || f.speed > f.plane.stall * 2.6 || Math.abs(f.bank) > 0.65) {
    f.hull -= 70;
    f.landingGrade = 'crash';
    f.message = 'That was a crash, not a landing';
  } else if (sink < 1.6 && f.speed < f.plane.stall * 1.55) {
    f.landingGrade = 'greaser';
    f.message = 'Greaser! The postmaster applauds from the strip';
  } else if (sink < 3.4) {
    f.landingGrade = 'firm';
    f.hull -= 4;
    f.message = 'Firm arrival — she will fly again';
  } else {
    f.landingGrade = 'rough';
    f.hull -= 16;
    f.message = 'Rough bounce. The coral wins that round';
  }
  f.onGround = true;
  f.airborne = false;
  f.alt = ground + 1.2;
  f.vspeed = 0;
  f.pitch = 0;
  f.bank *= 0.3;
  f.shake = 1;
  if (f.hull <= 0 || f.landingGrade === 'crash') {
    f.crashed = true;
    f.speed = 0;
    return 'crashed';
  }
  f.landed = true;
  return 'landed';
}

function splashdown(f) {
  f.crashed = true;
  f.landingGrade = 'crash';
  f.message = 'Ditched in the salt. The mail floats; the plane does not';
  f.alt = 1;
  f.speed = 0;
  f.onGround = true;
  return 'crashed';
}

// Is this touchdown on the destination strip, aligned and inside the markers?
export function judgeStripArrival(f, strip) {
  const d = distanceToStrip(f.x, f.z, strip);
  const align = Math.abs(wrapAngle(f.hdg - strip.hdg));
  const alignBack = Math.abs(wrapAngle(f.hdg - strip.hdg - Math.PI));
  const onStrip = Math.abs(d.along) < strip.len / 2 && Math.abs(d.across) < strip.width * 1.4;
  return { onStrip, aligned: Math.min(align, alignBack) < 0.45, along: d.along, across: d.across };
}

// Ring threading: crossing the ring's plane inside its radius counts, with a
// centre bonus the score screen can brag about.
export function checkRing(f, ring, prev) {
  const nx = Math.sin(ring.hdg), nz = Math.cos(ring.hdg);
  const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const after = (f.x - ring.x) * nx + (f.z - ring.z) * nz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return null;
  const t = Math.abs(before) / (Math.abs(before) + Math.abs(after));
  const cx = prev.x + (f.x - prev.x) * t;
  const cz = prev.z + (f.z - prev.z) * t;
  const ca = prev.alt + (f.alt - prev.alt) * t;
  const off = Math.hypot(cx - ring.x, cz - ring.z, ca - ring.alt);
  if (off > ring.r) return null;
  return { centred: off < ring.r * 0.38, offset: off };
}
