// One racing car: arcade top-down physics (acceleration, braking, speed-sensitive steering,
// drift with lateral slip, off-track drag) and its position on the circuit. The car's progress
// along the road is a driving distance: it only grows by actually driving, and a jump in the
// nearest road point (cutting across the infield) is ignored, so cutting gains nothing.

import { CAR, STEP, WORLD } from './config.js';
import { TRACK, nearest } from './track.js';

/** A fresh car on the grid slot: { x, y, angle } from track.gridSlot. */
export function createCar(slot) {
  return {
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    speed: 0,
    /** Lateral slide, px/s: what makes a drift feel like a drift. */
    slip: 0,
    /** Nearest centreline sample index (a hint that keeps the lookup local). */
    hint: null,
    /** Arc length of the nearest centreline sample, 0..length. */
    s: 0,
    /** Distance from the centreline, px. */
    dist: 0,
    /** Driving distance along the road since the grid (only grows by driving). */
    totalProgress: 0,
    prevS: 0,
    offTrack: false,
    /** True while the car is sliding hard enough to leave marks. */
    drifting: false,
  };
}

/**
 * Advance one car a fixed step. `input` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * `marks` is the shared tyre-mark list the car appends to while drifting (may be null).
 */
export function updateCar(car, input, dt, marks) {
  const maxSpeed = car.offTrack ? CAR.offTrackMax : CAR.maxSpeed;
  // --- longitudinal: throttle, brake/reverse, drag ---
  if (input.throttle > 0) {
    const falloff = 1 - 0.5 * Math.max(0, car.speed) / CAR.maxSpeed;
    car.speed += CAR.accel * falloff * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (car.speed > 5) car.speed -= CAR.brake * input.brake * dt;
    else car.speed -= CAR.accel * 0.55 * input.brake * dt;
  }
  // Rolling + aero drag, and engine braking when coasting.
  car.speed -= car.speed * 0.32 * dt;
  if (input.throttle === 0 && car.speed > 0) car.speed -= 60 * dt;
  if (car.offTrack && car.speed > CAR.offTrackMax) car.speed -= (car.speed - CAR.offTrackMax) * 2.2 * dt;
  if (car.speed > maxSpeed) car.speed = maxSpeed;
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
  if (Math.abs(car.speed) < 2 && input.throttle === 0 && input.brake === 0) car.speed = 0;

  // --- steering: yaw grows with speed, so the car cannot turn on the spot ---
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  car.angle += input.steer * CAR.maxYaw * speedFactor * (car.speed >= 0 ? 1 : -1) * dt;

  // --- drift: hard steering at speed builds lateral slip, which then decays with grip ---
  const drifting = Math.abs(input.steer) > 0.6 && Math.abs(car.speed) > 280;
  if (drifting) car.slip += input.steer * 950 * dt * (Math.abs(car.speed) / CAR.maxSpeed);
  const grip = car.offTrack ? CAR.offTrackGrip : CAR.grip;
  car.slip *= Math.exp(-grip * dt);
  if (Math.abs(car.slip) > 80) car.speed *= 1 - 0.35 * dt;
  car.drifting = drifting && Math.abs(car.slip) > 70;

  // --- integrate: forward speed plus the lateral slide ---
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const vx = fx * car.speed - fy * car.slip;
  const vy = fy * car.speed + fx * car.slip;
  car.x += vx * dt;
  car.y += vy * dt;

  // --- stay inside the island: the edge bounces the car back in, it never traps it ---
  if (car.x < 30) { car.x = 30; car.angle = Math.PI - car.angle; car.speed *= 0.6; }
  if (car.x > WORLD.width - 30) { car.x = WORLD.width - 30; car.angle = Math.PI - car.angle; car.speed *= 0.6; }
  if (car.y < 30) { car.y = 30; car.angle = -car.angle; car.speed *= 0.6; }
  if (car.y > WORLD.height - 30) { car.y = WORLD.height - 30; car.angle = -car.angle; car.speed *= 0.6; }

  // --- where the car is on the road ---
  const near = nearest(car.x, car.y, car.hint);
  car.hint = near.index;
  car.dist = near.dist;
  car.offTrack = near.dist > TRACK.halfWidth;
  let ds = near.s - car.prevS;
  if (ds > TRACK.length / 2) ds -= TRACK.length;
  if (ds < -TRACK.length / 2) ds += TRACK.length;
  if (Math.abs(ds) > 45) {
    // A jump in the nearest point means the car cut across the infield: re-sync the tracker
    // but count no progress for the jump.
    car.prevS = near.s;
    ds = 0;
  } else {
    car.prevS = near.s;
  }
  car.totalProgress += ds;
  car.s = near.s;

  // --- tyre marks while drifting ---
  if (marks && car.drifting && Math.abs(car.speed) > 240) {
    const rx = car.x - fx * 14;
    const ry = car.y - fy * 14;
    const last = marks[marks.length - 1];
    if (!last || (rx - last.x) * (rx - last.x) + (ry - last.y) * (ry - last.y) > 36) {
      marks.push({ x: rx, y: ry, angle: car.angle, life: 1 });
      if (marks.length > 500) marks.splice(0, marks.length - 500);
    }
  }
  return car;
}

/** Push two overlapping cars apart and bleed a little speed off both. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  a.speed *= 0.96;
  b.speed *= 0.96;
}

export { STEP };
