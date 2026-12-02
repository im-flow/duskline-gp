// The coastal circuit: a closed Catmull-Rom spline through the control points, resampled to
// evenly spaced points along the road, with a nearest-point lookup, a racing line and the
// start/finish grid. Every distance along the road is an arc length in pixels, 0..length.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** One Catmull-Rom segment point: p1 -> p2 with neighbours p0, p3. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  // Dense sample, uniform in t, then resample evenly by arc length.
  const dense = [];
  const DENSE_PER_SEGMENT = 200;
  for (let seg = 0; seg < count; seg += 1) {
    const p0 = points[(seg - 1 + count) % count];
    const p1 = points[seg];
    const p2 = points[(seg + 1) % count];
    const p3 = points[(seg + 2) % count];
    for (let k = 0; k < DENSE_PER_SEGMENT; k += 1) {
      dense.push(catmull(p0, p1, p2, p3, k / DENSE_PER_SEGMENT));
    }
  }
  const cum = [0];
  for (let i = 1; i < dense.length; i += 1) {
    cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  }
  const total = cum[cum.length - 1] + Math.hypot(dense[0][0] - dense[dense.length - 1][0], dense[0][1] - dense[dense.length - 1][1]);
  const step = total / TRACK_SAMPLES;
  const pts = [];
  let d = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * step;
    while (d < cum.length - 1 && cum[d + 1] < target) d += 1;
    const a = dense[d];
    const b = dense[(d + 1) % dense.length];
    const segLen = cum[(d + 1) % dense.length] - cum[d] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[d]) / segLen));
    pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: target, angle: 0, nx: 0, ny: 0 });
  }
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const prev = pts[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = pts[(i + 1) % TRACK_SAMPLES];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    pts[i].angle = angle;
    pts[i].nx = -Math.sin(angle);
    pts[i].ny = Math.cos(angle);
  }
  return { pts, length: total, halfWidth: TRACK_HALF_WIDTH };
}

export const TRACK = buildTrack();

/** The point on the centreline at arc length s (wraps around the loop). */
export function pointAt(s) {
  const length = TRACK.length;
  const wrapped = ((s % length) + length) % length;
  const index = Math.floor(wrapped / length * TRACK_SAMPLES) % TRACK_SAMPLES;
  return TRACK.pts[index];
}

/** Tangent angle at arc length s. */
export function angleAt(s) {
  return pointAt(s).angle;
}

/**
 * The nearest centreline sample to (x, y). `hint` is the last known sample index; the search
 * stays local around it (a car moves only a few samples a step), falling back to a coarse scan
 * when there is no hint. Returns { index, dist, s }.
 */
export function nearest(x, y, hint) {
  const pts = TRACK.pts;
  const n = TRACK_SAMPLES;
  let best = -1;
  let bestDist = Infinity;
  const consider = (i) => {
    const p = pts[(i + n) % n];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = (i + n) % n;
    }
  };
  if (hint === null || hint === undefined) {
    for (let i = 0; i < n; i += 16) consider(i);
    for (let i = best - 16; i <= best + 16; i += 1) consider(i);
  } else {
    for (let i = hint - 28; i <= hint + 28; i += 1) consider(i);
  }
  return { index: best, dist: Math.sqrt(bestDist), s: pts[best].s };
}

/**
 * How sharply the road turns ahead of arc length s: the tangent angle change over the next
 * `ahead` pixels, in radians. Big values mean a tight corner is coming.
 */
export function curvatureAhead(s, ahead) {
  const a0 = angleAt(s);
  const a1 = angleAt(s + ahead);
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** A grid slot: row 0 is the front row, col 0 the left. Returns { x, y, angle }. */
export function gridSlot(row, col) {
  const s = TRACK.length - 70 - row * 58;
  const p = pointAt(s);
  const lateral = col === 0 ? -27 : 27;
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: p.angle };
}

/** The start/finish line pose: the centreline point at s = 0. */
export function startPose() {
  const p = TRACK.pts[0];
  return { x: p.x, y: p.y, angle: p.angle };
}
