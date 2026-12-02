// The screenshot scenes behind ?shot=start|race|chase|finish. Each one plays the real rules
// forward from a fresh race, the player car steered by the same racing-line driver the AI
// uses, so the frame is what a real race looks like and the same seed always gives the same
// frame. The start scene is the title over the grid; race is lap 2 mid-pack; chase is lap 3
// right behind the leader; finish is the results screen.

import { RACE_COUNTDOWN, RACE_FINISHED, RACE_RUNNING, stepRace } from './race.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';
import { TRACK } from './track.js';

/** Skip the countdown lights and drop straight into a running race. */
function jumpToGreen(race) {
  race.state = RACE_COUNTDOWN;
  race.countdown = 0.001;
  stepRace(race, null, null);
  return race.state === RACE_RUNNING;
}

/** Play forward with the autopilot until `done` is true or the step cap is hit. */
function playUntil(race, pace, done, maxSeconds) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    stepRace(race, null, pace);
    if (done(race)) break;
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it and the best time to show.
 * Any other name is the start scene.
 */
export function stageShot(name, race) {
  if (name !== 'race' && name !== 'chase' && name !== 'finish') {
    return { screen: SCREEN_TITLE, best: race.best };
  }
  if (!jumpToGreen(race)) return { screen: SCREEN_TITLE, best: race.best };
  // The coastal stretch is the east side of the loop (a quarter to a half of the way round):
  // stage the mid-race scenes there, so the sea is in the frame.
  const coast = (r) => r.player.s > TRACK.length * 0.22 && r.player.s < TRACK.length * 0.48;
  if (name === 'race') {
    playUntil(race, 0.88, (r) => r.player.lap >= 1 && coast(r), 45);
    return { screen: SCREEN_PLAY, best: race.best };
  }
  if (name === 'chase') {
    playUntil(race, 0.97, (r) => r.player.lap >= 2 && coast(r), 90);
    return { screen: SCREEN_PLAY, best: race.best };
  }
  playUntil(race, 1.0, (r) => r.state === RACE_FINISHED, 150);
  return { screen: race.state === RACE_FINISHED ? SCREEN_OVER : SCREEN_PLAY, best: race.best };
}
