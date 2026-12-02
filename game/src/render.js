// Drawing only: the race in, pixels out. The whole island (sea, beach, grass, cliffs, palms,
// the circuit with its curbs and start line) is painted once to an offscreen canvas; each frame
// draws the camera's window of it, then the tyre marks, particles, cars and the HUD. The
// 1280x720 playfield is scaled to fit the window, so no rule below depends on the screen size.

import { COUNTDOWN, FIELD, FONT, LAPS, PALETTE, WORLD } from './config.js';
import { TRACK } from './track.js';
import { gapSeconds, playerPosition, positions } from './race.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const DECOR_SEED = 1337;

/** Format seconds as M:SS.cc (1:23.45). */
export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

/** The wavy coastline: the sea starts east of this x for a given y. */
function coastX(y) {
  return 2330 + 120 * Math.sin(y / 260) + 40 * Math.sin(y / 97);
}

function buildWorld() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const c = canvas.getContext('2d');
  const random = createRandom(DECOR_SEED);

  // --- ground: grass everywhere, then the sea and the beach on the east ---
  c.fillStyle = PALETTE.grass;
  c.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let i = 0; i < 150; i += 1) {
    c.fillStyle = PALETTE.grassDark;
    c.globalAlpha = 0.22;
    c.beginPath();
    c.arc(random() * WORLD.width, random() * WORLD.height, 12 + random() * 26, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // A lake in the infield.
  c.fillStyle = PALETTE.seaDeep;
  c.beginPath();
  c.ellipse(1300, 920, 210, 130, 0.3, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = PALETTE.sea;
  c.beginPath();
  c.ellipse(1300, 920, 185, 112, 0.3, 0, Math.PI * 2);
  c.fill();
  // The sea (east) and the sand strip beside it.
  c.fillStyle = PALETTE.sand;
  c.beginPath();
  c.moveTo(WORLD.width, 0);
  for (let y = 0; y <= WORLD.height; y += 40) c.lineTo(coastX(y) - 95, y);
  c.lineTo(WORLD.width, WORLD.height);
  c.closePath();
  c.fill();
  c.fillStyle = PALETTE.sea;
  c.beginPath();
  c.moveTo(WORLD.width, 0);
  for (let y = 0; y <= WORLD.height; y += 40) c.lineTo(coastX(y), y);
  c.lineTo(WORLD.width, WORLD.height);
  c.closePath();
  c.fill();
  c.fillStyle = PALETTE.seaDeep;
  c.beginPath();
  c.moveTo(WORLD.width, 0);
  for (let y = 0; y <= WORLD.height; y += 40) c.lineTo(coastX(y) + 130, y);
  c.lineTo(WORLD.width, WORLD.height);
  c.closePath();
  c.fill();
  // Wave lines and sparkles on the water.
  c.strokeStyle = PALETTE.seaSpark;
  c.lineWidth = 3;
  for (let k = 0; k < 9; k += 1) {
    c.globalAlpha = 0.25 + random() * 0.3;
    c.beginPath();
    for (let y = 60; y < WORLD.height; y += 40) {
      const x = coastX(y) + 30 + k * 55 + 26 * Math.sin(y / 130 + k);
      if (y === 60) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 130; i += 1) {
    c.fillStyle = PALETTE.seaSpark;
    c.globalAlpha = 0.2 + random() * 0.5;
    c.fillRect(coastX(random() * WORLD.height) + random() * 220, random() * WORLD.height, 3, 2);
  }
  c.globalAlpha = 1;

  // --- cliffs in the north-west ---
  c.fillStyle = PALETTE.cliff;
  c.beginPath();
  c.ellipse(480, 260, 190, 110, -0.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = PALETTE.cliffTop;
  c.beginPath();
  c.ellipse(480, 250, 160, 88, -0.2, 0, Math.PI * 2);
  c.fill();

  // --- the circuit: asphalt, edge lines, corner curbs, start line ---
  const pts = TRACK.pts;
  const path = () => {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.lineCap = 'round';
  path();
  c.strokeStyle = PALETTE.asphaltEdge;
  c.lineWidth = 116;
  c.stroke();
  path();
  c.strokeStyle = PALETTE.asphalt;
  c.lineWidth = 108;
  c.stroke();
  // Centre dashes.
  c.setLineDash([26, 34]);
  path();
  c.strokeStyle = 'rgba(232, 230, 223, 0.5)';
  c.lineWidth = 3;
  c.stroke();
  c.setLineDash([]);
  // Edge lines, with red/white curbs where the road turns hard.
  const edge = (side) => {
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const turn = Math.abs(((pts[(i + 5) % pts.length].angle - pts[(i - 5 + pts.length) % pts.length].angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const curb = turn > 0.55;
      const x1 = p.x + p.nx * 50 * side;
      const y1 = p.y + p.ny * 50 * side;
      const x2 = q.x + q.nx * 50 * side;
      const y2 = q.y + q.ny * 50 * side;
      c.strokeStyle = curb ? (Math.floor(i / 4) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite) : PALETTE.line;
      c.lineWidth = curb ? 7 : 3;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
  };
  edge(1);
  edge(-1);
  // Start/finish: a checkered band across the road at s = 0.
  const start = pts[0];
  for (let row = -2; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const along = row * 7;
      const across = -52 + col * 13;
      const x = start.x + Math.cos(start.angle) * along - Math.sin(start.angle) * across;
      const y = start.y + Math.sin(start.angle) * along + Math.cos(start.angle) * across;
      c.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f2f2f2';
      c.save();
      c.translate(x, y);
      c.rotate(start.angle);
      c.fillRect(-3.5, -6.5, 7, 13);
      c.restore();
    }
  }

  // --- palms (kept off the road) and a few houses by the start ---
  const nearRoad = (x, y, margin) => {
    for (let i = 0; i < pts.length; i += 24) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      if (dx * dx + dy * dy < margin * margin) return true;
    }
    return false;
  };
  const palm = (x, y, s) => {
    c.strokeStyle = PALETTE.palmTrunk;
    c.lineWidth = 4 * s;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 5 * s, y - 16 * s);
    c.stroke();
    c.fillStyle = PALETTE.palm;
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      c.beginPath();
      c.ellipse(x + 5 * s + Math.cos(a) * 13 * s, y - 16 * s + Math.sin(a) * 8 * s, 15 * s, 5 * s, a, 0, Math.PI * 2);
      c.fill();
    }
  };
  let placed = 0;
  let guard = 0;
  while (placed < 46 && guard < 600) {
    guard += 1;
    const x = 120 + random() * (WORLD.width - 240);
    const y = 120 + random() * (WORLD.height - 240);
    if (nearRoad(x, y, 105)) continue;
    if (x > coastX(y) - 130) continue;
    palm(x, y, 0.8 + random() * 0.5);
    placed += 1;
  }
  for (let i = 0; i < 6; i += 1) {
    const x = 260 + i * 90;
    const y = 1640 + (i % 2) * 60;
    if (nearRoad(x, y, 110)) continue;
    c.fillStyle = '#e8dcc8';
    c.fillRect(x, y, 44, 34);
    c.fillStyle = '#b0492f';
    c.beginPath();
    c.moveTo(x - 4, y);
    c.lineTo(x + 22, y - 18);
    c.lineTo(x + 48, y);
    c.closePath();
    c.fill();
  }
  return canvas;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const world = buildWorld();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawCar(car, isPlayer) {
    const c = context;
    c.save();
    c.translate(car.x, car.y);
    c.rotate(car.angle);
    // Headlight cone (dusk).
    const glow = c.createRadialGradient(18, 0, 4, 60, 0, 90);
    glow.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
    glow.addColorStop(1, 'rgba(255, 240, 180, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.moveTo(16, -8);
    c.lineTo(95, -30);
    c.lineTo(95, 30);
    c.lineTo(16, 8);
    c.closePath();
    c.fill();
    // Body.
    c.fillStyle = isPlayer ? car.color : car.color;
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(-18, -10, 36, 20, 7);
    c.fill();
    c.stroke();
    // Nose stripe + roof + windshield.
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(8, -2, 8, 4);
    c.fillStyle = 'rgba(20, 24, 38, 0.9)';
    c.beginPath();
    c.roundRect(-4, -8, 12, 16, 3);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.fillRect(14, -8, 3, 4);
    c.fillRect(14, 4, 3, 4);
    // Wheels.
    c.fillStyle = '#14141a';
    c.fillRect(-13, -12, 9, 4);
    c.fillRect(-13, 8, 9, 4);
    c.fillRect(6, -12, 9, 4);
    c.fillRect(6, 8, 9, 4);
    c.restore();
    if (isPlayer) {
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(car.x, car.y, 26, 0, Math.PI * 2);
      c.stroke();
    }
  }

  function drawMinimap(race) {
    const w = 216;
    const h = 148;
    const x0 = FIELD.width - w - 20;
    const y0 = FIELD.height - h - 20;
    context.fillStyle = 'rgba(16, 14, 34, 0.72)';
    context.beginPath();
    context.roundRect(x0, y0, w, h, 10);
    context.fill();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i < TRACK.pts.length; i += 1) {
      const px = x0 + TRACK.pts[i].x * sx;
      const py = y0 + TRACK.pts[i].y * sy;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.stroke();
    for (const car of race.cars) {
      context.fillStyle = car === race.player ? '#ffffff' : car.color;
      context.beginPath();
      context.arc(x0 + car.x * sx, y0 + car.y * sy, car === race.player ? 5 : 4, 0, Math.PI * 2);
      context.fill();
    }
    text('DUSKLINE COAST', x0 + 10, y0 + 16, 13, PALETTE.muted, 'left', 'top');
  }

  function drawHud(race, screen) {
    const player = race.player;
    const pos = playerPosition(race);
    const kmh = Math.round(Math.abs(player.speed) * 0.36);
    context.textBaseline = 'top';
    // Lap.
    text(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 24, 16, 40, PALETTE.text, 'left', 'top');
    text(`LAST ${formatTime(player.lapTimes[player.lapTimes.length - 1])}   BEST ${formatTime(player.bestLap)}`, 24, 62, 20, PALETTE.muted, 'left', 'top');
    // Position + race time, centred. On the title screen the race has not started, so the
    // grid slot (4th) is what shows.
    const posLabel = screen === SCREEN_TITLE ? 'P4' : `P${pos}`;
    text(posLabel, FIELD.width / 2 - 90, 12, 44, pos === 1 && screen !== SCREEN_TITLE ? PALETTE.gold : PALETTE.text, 'center', 'top');
    text(formatTime(race.clock), FIELD.width / 2 + 40, 24, 24, PALETTE.muted, 'center', 'top');
    // Speed, top right.
    text(String(kmh), FIELD.width - 24, 8, 56, PALETTE.text, 'right', 'top');
    text('km/h', FIELD.width - 24, 66, 20, PALETTE.muted, 'right', 'top');
    const frac = Math.min(1, Math.abs(player.speed) / 520);
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(FIELD.width - 224, 92, 200, 8);
    context.fillStyle = frac > 0.85 ? PALETTE.gold : PALETTE.player;
    context.fillRect(FIELD.width - 224, 92, 200 * frac, 8);
    // Message (final lap / off track / wrong way).
    if (race.message && race.clock < race.messageUntil) {
      text(race.message, FIELD.width / 2, 120, 30, race.message.startsWith('WRONG') ? PALETTE.danger : PALETTE.gold, 'center', 'top');
    }
    drawMinimap(race);
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const lineH = 32;
    const height = 150 + lines.length * lineH + 74;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 52, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 132 + i * lineH, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 24, PALETTE.gold, 'center');
  }

  function drawCountdown(race) {
    const n = Math.ceil(race.countdown);
    const label = n > 0 ? String(n) : 'GO!';
    text(label, FIELD.width / 2, FIELD.height / 2 - 40, 120, n > 0 ? PALETTE.danger : PALETTE.gold, 'center', 'middle');
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = i < COUNTDOWN - race.countdown + 1 && race.countdown <= COUNTDOWN - i ? PALETTE.danger : 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.arc(FIELD.width / 2 - 70 + i * 70, FIELD.height / 2 + 70, 22, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawResults(race) {
    const rows = positions(race);
    const lines = rows.map((car) => {
      const rank = rows.indexOf(car) + 1;
      const time = car.finishTime !== null ? formatTime(car.finishTime) : `+${gapSeconds(race, car).toFixed(1)}s`;
      return `${rank}.  ${car.name}    ${time}${car === race.player ? '   ← YOU' : ''}`;
    });
    lines.push('');
    lines.push(`TOTAL ${formatTime(race.player.finishTime)}    BEST LAP ${formatTime(race.player.bestLap)}`);
    drawPanel(
      race.player.finishTime !== null && playerPosition(race) === 1 ? 'YOU WIN!' : `FINISH — P${playerPosition(race)}`,
      lines,
      'Press Space or click to race again',
    );
  }

  /** Paint one frame: the island through the camera, then marks, particles, cars, HUD/panel. */
  function draw(race, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Camera: follow the player with a lookahead in its direction of travel.
    const player = race.player;
    const look = 0.38;
    const cx = player.x + Math.cos(player.angle) * player.speed * look;
    const cy = player.y + Math.sin(player.angle) * player.speed * look;
    let camX = Math.max(0, Math.min(WORLD.width - FIELD.width, cx - FIELD.width / 2));
    let camY = Math.max(0, Math.min(WORLD.height - FIELD.height, cy - FIELD.height / 2));
    // On the title screen, lift the camera so the grid sits below the panel, in view.
    if (screen === SCREEN_TITLE) camY = Math.max(0, camY - 190);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camX * view.scale, view.y - camY * view.scale);
    context.drawImage(world, 0, 0);
    // Tyre marks.
    for (const mark of race.marks) {
      context.save();
      context.translate(mark.x, mark.y);
      context.rotate(mark.angle);
      context.globalAlpha = 0.55 * mark.life;
      context.fillStyle = PALETTE.tyre;
      context.fillRect(-9, -3, 18, 6);
      context.restore();
    }
    context.globalAlpha = 1;
    // Particles.
    for (const p of race.particles) {
      context.globalAlpha = (p.life / p.max) * 0.5;
      context.fillStyle = p.kind === 'dust' ? PALETTE.dust : PALETTE.smoke;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (1.6 - p.life / p.max * 0.6), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Cars, backmarkers first so the leader paints on top.
    const order = [...race.cars].sort((a, b) => a.totalProgress - b.totalProgress);
    for (const car of order) drawCar(car, car === player);
    // HUD and panels live in screen space.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(race, screen);
      drawPanel('DUSKLINE GP', [
        'Sunset Coastal Circuit  ·  3 laps  ·  4 drivers',
        'Steer ← → or A D  ·  throttle W / ↑  ·  brake S / ↓',
        'Pause P  ·  mute M',
        `Best total: ${race.best > 0 ? formatTime(race.best) : '—'}`,
      ], 'Press Space or click to start');
    } else if (screen === SCREEN_COUNTDOWN) {
      drawHud(race, screen);
      drawCountdown(race);
    } else if (screen === SCREEN_PLAY) {
      drawHud(race, screen);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(race, screen);
      drawPanel('Paused', ['The sunset will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawHud(race, screen);
      drawResults(race);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
