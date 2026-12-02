// The three AI drivers: each follows the racing line (the centreline, with its own lateral
// offset so the field spreads out), lifts for corners it can see coming, and rubber-bands
// gently to the player so the race stays close without feeling rigged. The same line-follower
// also drives the player car in the screenshot scenes.

import { AI, CAR } from './config.js';
import { TRACK, angleAt, curvatureAhead, pointAt } from './track.js';

/** Steer toward a point ahead of the car: -1..1, from the angle between heading and target. */
function steerToward(car, tx, ty) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  let d = want - car.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.max(-1, Math.min(1, d * 2.4));
}

/**
 * Drive the racing line from a car's track position: look ahead, aim for the line, and pick a
 * target speed from the corner coming up. `pace` is 0..1 (1 = flat out). Returns
 * { throttle, brake, steer }.
 */
export function driveLine(car, pace, lateral) {
  const lookahead = AI.lookaheadBase + Math.abs(car.speed) * AI.lookaheadSpeed;
  const target = pointAt(car.s + lookahead);
  const tx = target.x + target.nx * lateral;
  const ty = target.y + target.ny * lateral;
  const steer = steerToward(car, tx, ty);
  // Slow for the corner ahead: from the bend's radius, the speed the grip allows. A bend is
  // an arc, so radius = lookahead / angle change, and v = sqrt(lateral grip * radius).
  const curve = Math.abs(curvatureAhead(car.s, 240));
  const radius = curve < 0.05 ? Infinity : 240 / curve;
  const cornerSpeed = Math.min(CAR.maxSpeed, Math.sqrt(1500 * radius));
  const targetSpeed = cornerSpeed * (0.86 + 0.14 * pace);
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 40 ? 1 : 0;
  return { throttle, brake, steer };
}

/** Signed lateral distance of a car from the centreline (positive = left of the road). */
export function lateralOffset(car) {
  const p = TRACK.pts[car.hint ?? 0];
  if (!p) return 0;
  return (car.x - p.x) * p.nx + (car.y - p.y) * p.ny;
}

/**
 * One AI driver's input for this step. `player` is the player's car (for rubber-banding),
 * `ahead` is the car directly in front of this AI (for lifting off), `pace` 0..1.
 */
export function aiInput(car, index, player, ahead, pace) {
  let lateral = AI.offsets[index % AI.offsets.length];
  // Overtake: when the car ahead is close and slower, go around on its open side.
  if (ahead) {
    const dx = ahead.x - car.x;
    const dy = ahead.y - car.y;
    const d = Math.hypot(dx, dy);
    const closing = dx * Math.cos(car.angle) + dy * Math.sin(car.angle) > 0;
    if (closing && d < 170 && car.speed > ahead.speed + 10) {
      lateral = lateralOffset(ahead) >= 0 ? -38 : 38;
    }
  }
  let input = driveLine(car, pace, lateral);
  // Rubber-band: an AI far behind the player runs a touch quicker, one far ahead lifts.
  const gap = (player.totalProgress - car.totalProgress) / TRACK.length;
  const band = Math.max(-AI.rubberBand, Math.min(AI.rubberBand, gap * 0.6));
  if (band > 0 && input.throttle > 0) {
    // Behind: keep the throttle pinned through corners it would otherwise lift for.
    if (car.speed < CAR.maxSpeed * (0.86 + band)) input = { ...input, brake: 0 };
  } else if (band < 0 && input.throttle > 0) {
    // Ahead: ease off a little so the player can catch up.
    if (car.speed > CAR.maxSpeed * (0.86 + band)) input = { ...input, throttle: 0.55 };
  }
  // Lift off when right behind another car, instead of ramming it.
  if (ahead) {
    const dx = ahead.x - car.x;
    const dy = ahead.y - car.y;
    const d = Math.hypot(dx, dy);
    const closing = dx * Math.cos(car.angle) + dy * Math.sin(car.angle) > 0;
    if (closing && d < 62 && car.speed > ahead.speed) input = { ...input, throttle: 0.45, brake: 0 };
  }
  return input;
}

/** The car directly ahead of `car` in the running order (same lap, just in front), or null. */
export function carAhead(car, cars) {
  let best = null;
  let bestGap = Infinity;
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < bestGap) {
      bestGap = gap;
      best = other;
    }
  }
  return bestGap < 400 ? best : null;
}
