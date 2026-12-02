// Duskline GP — every tuning number and colour in one place.
// The world is a fixed 2600x1800 coastal island; the renderer shows a 1280x720 window of it
// through a camera that follows the player, so no rule below depends on the screen size.

export const WORLD = { width: 2600, height: 1800 };
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LAPS = 3;

/** The coastal circuit: a closed loop of control points, smoothed into a spline by track.js. */
export const TRACK_POINTS = [
  [1300, 1505], [1600, 1480], [2050, 1360], [2290, 1060], [2230, 680],
  [1860, 420], [1260, 380], [700, 450], [430, 720], [380, 1100], [420, 1500], [1000, 1520],
];
export const TRACK_HALF_WIDTH = 55;
export const TRACK_SAMPLES = 720;

export const CAR = {
  length: 36,
  width: 20,
  /** Top speed, px/s (about 187 km/h on the readout). */
  maxSpeed: 520,
  /** Acceleration, px/s^2. */
  accel: 430,
  /** Braking, px/s^2. */
  brake: 760,
  /** Reverse top speed, px/s. */
  reverseMax: 170,
  /** How fast the car can turn, rad/s at full lock and full speed. */
  maxYaw: 2.7,
  /** Grip: how fast lateral slip decays (per second). */
  grip: 6.0,
  offTrackGrip: 3.0,
  /** Off-track top speed, px/s. */
  offTrackMax: 210,
};

export const AI = {
  /** Lookahead along the racing line, px, plus a speed term. */
  lookaheadBase: 95,
  lookaheadSpeed: 0.42,
  /** How much rubber-banding the AI gets (fraction of top speed). */
  rubberBand: 0.10,
  /** Lateral offsets so the three AI cars spread across the road. */
  offsets: [-22, 4, 26],
};

/** Seconds of countdown lights before GO. */
export const COUNTDOWN = 3;

export const PALETTE = {
  backdrop: '#1a1030',
  sea: '#155e6b',
  seaDeep: '#0f4552',
  seaSpark: '#7fd4c8',
  sand: '#d9a86c',
  sandDark: '#c08d54',
  grass: '#3f7a3a',
  grassDark: '#356b31',
  cliff: '#5c4a3a',
  cliffTop: '#7a5f47',
  palm: '#2c6b2f',
  palmTrunk: '#8a6b48',
  asphalt: '#3a3f4b',
  asphaltEdge: '#2c303a',
  line: '#e8e6df',
  curbRed: '#d8402f',
  curbWhite: '#f2efe6',
  player: '#ff7a1a',
  playerDark: '#c85a08',
  ai: ['#19b5a6', '#8b5cf6', '#f2c94c'],
  aiDark: ['#0e8a7e', '#6a3fd4', '#c9a227'],
  tyre: 'rgba(20, 18, 24, 0.55)',
  smoke: 'rgba(220, 220, 225, 0.35)',
  dust: 'rgba(217, 168, 108, 0.5)',
  spark: '#ffd23e',
  panel: 'rgba(16, 14, 34, 0.88)',
  panelEdge: '#ff7a1a',
  text: '#f5f1e8',
  muted: '#b9b2a4',
  gold: '#f2c94c',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time (ms) is kept between visits (this browser only). */
export const BEST_KEY = 'duskline-gp.best-ms';

export const DRIVERS = [
  { name: 'YOU', color: PALETTE.player },
  { name: 'MARINA', color: PALETTE.ai[0] },
  { name: 'KAI', color: PALETTE.ai[1] },
  { name: 'SOL', color: PALETTE.ai[2] },
];
