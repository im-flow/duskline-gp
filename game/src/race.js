// The race itself: the countdown, the laps, the clock, the positions and the finish. A lap
// only counts when the car has been through every sector of the circuit in order — the sector
// mask is what stops a shortcut across the infield from ever counting as a lap.

import { COUNTDOWN, DRIVERS, LAPS, STEP } from './config.js';
import { TRACK } from './track.js';
import { createCar, separateCars, updateCar } from './car.js';
import { aiInput, carAhead, driveLine, lateralOffset } from './opponents.js';
import { gridSlot } from './track.js';

export const RACE_TITLE = 'title';
export const RACE_COUNTDOWN = 'countdown';
export const RACE_RUNNING = 'running';
export const RACE_FINISHED = 'finished';

const SECTORS = 8;
const ALL_SECTORS = (1 << SECTORS) - 1;

/** A fresh race: four cars on the grid, the clock stopped, nothing timed yet. */
export function createRace(random) {
  const cars = [];
  const grid = [gridSlot(0, 0), gridSlot(0, 1), gridSlot(1, 0), gridSlot(1, 1)];
  // Player starts at the back of the grid (4th) so there is always someone to chase.
  const order = [3, 1, 2, 0];
  for (let i = 0; i < 4; i += 1) {
    const car = createCar(grid[order[i]]);
    car.driver = i;
    car.name = DRIVERS[i].name;
    car.color = DRIVERS[i].color;
    car.sectorMask = 0;
    car.nextLapLine = TRACK.length;
    car.lap = 0;
    car.lapStart = 0;
    car.lapTimes = [];
    car.bestLap = null;
    car.finishTime = null;
    car.wrongWay = false;
    cars.push(car);
  }
  return {
    cars,
    player: cars[0],
    state: RACE_TITLE,
    countdown: COUNTDOWN,
    clock: 0,
    /** Per-car pace for the AI (0..1); the player's is set by the shot autopilot. */
    aiPace: [0, 0.92, 0.9, 0.88],
    marks: [],
    particles: [],
    message: '',
    messageUntil: 0,
    best: 0,
    random,
  };
}

/** Put every car back on the grid and stop the clock. */
export function resetRace(race) {
  const fresh = createRace(race.random);
  fresh.best = race.best;
  Object.assign(race, fresh);
}

function sectorOf(car) {
  return Math.floor(car.s / TRACK.length * SECTORS) % SECTORS;
}

/** Record a lap for a car when it crosses the line with every sector visited. */
function checkLap(race, car) {
  const sector = sectorOf(car);
  car.sectorMask |= 1 << sector;
  if (car.totalProgress < car.nextLapLine) return;
  const full = car.sectorMask === ALL_SECTORS;
  car.nextLapLine += TRACK.length;
  car.sectorMask = 1 << sector;
  if (!full) return;
  const lapTime = race.clock - car.lapStart;
  car.lapTimes.push(lapTime);
  if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lap += 1;
  car.lapStart = race.clock;
  if (car.lap >= LAPS && car.finishTime === null) {
    car.finishTime = race.clock;
    if (car === race.player) {
      race.state = RACE_FINISHED;
      if (race.best === 0 || race.clock < race.best) race.best = race.clock;
    }
  }
}

/** Rank the cars: most laps, then furthest along the road. */
export function positions(race) {
  return [...race.cars].sort((a, b) => {
    if (b.lap !== a.lap) return b.lap - a.lap;
    return b.totalProgress - a.totalProgress;
  });
}

/** The player's position, 1..4. */
export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

/** A gap in seconds from the leader, from a progress gap at racing speed. */
export function gapSeconds(race, car) {
  const leader = positions(race)[0];
  return Math.max(0, (leader.totalProgress - car.totalProgress) / 430);
}

function spawnParticles(race, car, dt) {
  if (car.offTrack && Math.abs(car.speed) > 120) {
    race.particles.push({
      x: car.x, y: car.y, vx: (race.random() - 0.5) * 60, vy: (race.random() - 0.5) * 60,
      life: 0.7, max: 0.7, size: 7 + race.random() * 8, kind: 'dust',
    });
  }
  if (car.drifting) {
    race.particles.push({
      x: car.x - Math.cos(car.angle) * 14, y: car.y - Math.sin(car.angle) * 14,
      vx: (race.random() - 0.5) * 40, vy: (race.random() - 0.5) * 40,
      life: 0.9, max: 0.9, size: 6 + race.random() * 7, kind: 'smoke',
    });
  }
  for (let i = race.particles.length - 1; i >= 0; i -= 1) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) race.particles.splice(i, 1);
  }
  for (let i = race.marks.length - 1; i >= 0; i -= 1) {
    race.marks[i].life -= dt * 0.008;
    if (race.marks[i].life <= 0) race.marks.splice(i, 1);
  }
}

function announce(race, message, seconds) {
  race.message = message;
  race.messageUntil = race.clock + seconds;
}

/**
 * Advance the race one fixed step. `playerInput` is the player's { throttle, brake, steer };
 * during the countdown it is ignored. `autoPace` drives the player car (screenshot scenes).
 * Returns event flags for the caller (finish).
 */
export function stepRace(race, playerInput, autoPace) {
  if (race.state === RACE_COUNTDOWN) {
    race.countdown -= STEP;
    if (race.countdown <= 0) {
      race.state = RACE_RUNNING;
      race.clock = 0;
      for (const car of race.cars) {
        car.lapStart = 0;
        car.nextLapLine = TRACK.length;
        car.sectorMask = 1 << sectorOf(car);
      }
    }
    return 0;
  }
  if (race.state !== RACE_RUNNING) return 0;
  race.clock += STEP;

  // The player: autopilot in the screenshot scenes, the human's input in play. The autopilot
  // overtakes the same way the AI does: around the open side of the car ahead.
  const player = race.player;
  let input;
  if (autoPace !== null && autoPace !== undefined) {
    let lateral = 0;
    const ahead = carAhead(player, race.cars);
    if (ahead) {
      const dx = ahead.x - player.x;
      const dy = ahead.y - player.y;
      const d = Math.hypot(dx, dy);
      const closing = dx * Math.cos(player.angle) + dy * Math.sin(player.angle) > 0;
      if (closing && d < 170 && player.speed > ahead.speed + 10) {
        lateral = lateralOffset(ahead) >= 0 ? -38 : 38;
      }
    }
    input = driveLine(player, autoPace, lateral);
  } else {
    input = playerInput;
  }
  updateCar(player, input, STEP, race.marks);
  for (let i = 1; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    const ahead = carAhead(car, race.cars);
    updateCar(car, aiInput(car, i - 1, player, ahead, race.aiPace[i]), STEP, race.marks);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) separateCars(race.cars[i], race.cars[j]);
  }
  for (const car of race.cars) {
    checkLap(race, car);
    spawnParticles(race, car, STEP);
  }

  // Messages: final lap, off-track, wrong way (progress going backwards).
  if (player.lap === LAPS - 1 && race.message !== 'FINAL LAP') announce(race, 'FINAL LAP', 2.5);
  if (player.offTrack && race.clock > race.messageUntil) announce(race, 'OFF TRACK', 1.2);
  if (player.totalProgress < player.bestProgress - 120) {
    player.wrongWay = true;
    if (race.clock > race.messageUntil) announce(race, 'WRONG WAY — TURN AROUND', 1.5);
  } else {
    player.wrongWay = false;
  }
  player.bestProgress = Math.max(player.bestProgress || 0, player.totalProgress);
  return race.state === RACE_FINISHED ? 1 : 0;
}

/** Start the countdown from the title screen. */
export function startRace(race) {
  resetRace(race);
  race.state = RACE_COUNTDOWN;
  race.countdown = COUNTDOWN;
}
