// The screenshot scenes behind ?shot=title|play|night|over. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by an autopilot, so the frame is what a short game really looks like and
// the same seed always gives the same frame. The skilled pilot gathers by
// day, lights a campfire before dusk and holds the fire through the night;
// the careless pilot wanders, gathers nothing and is taken by the wolves.
import { DAY, STEP } from './config.js';
import { EVENT_OVER, isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 10;
const PLAY_SECONDS = 62;
const NIGHT_SECONDS = 150;
const END_LIMIT_SECONDS = 420;

function toward(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = Math.hypot(dx, dy);
  if (length < 1) return { mx: 0, my: 0 };
  return { mx: dx / length, my: dy / length };
}

function idle() {
  return { mx: 0, my: 0, interact: false, attack: false, craft: null, eat: false };
}

function nearestOfKind(state, kind) {
  let best = null;
  let bestDistance = Infinity;
  for (const node of state.nodes) {
    if (node.kind !== kind || node.yields <= 0) continue;
    const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
    if (d < bestDistance) { bestDistance = d; best = node; }
  }
  return best;
}

/** The pilot that means to survive: gather, build before dark, eat, fight. */
function skilledPilot(world) {
  let stuckTimer = 0;
  let lastDistance = Infinity;
  let sidestep = 0;
  return function pilot() {
    const state = world.state;
    const player = state.player;
    const inv = state.inventory;

    if (player.hunger < 35 && (inv.berries > 0 || inv.meat > 0)) {
      return { ...idle(), eat: true };
    }
    // Swing only at a wolf close enough to bite: wolves circling the fire
    // are a threat on screen, not a target, and they stay alive to show it.
    const wolf = world.nearestWolf(62);
    if (wolf !== null) {
      const move = toward(player.x, player.y, wolf.x, wolf.y);
      return { ...move, interact: false, attack: true, craft: null, eat: false };
    }
    if (state.dayTime >= 0.42 && state.campfires.length === 0 && inv.wood >= 4 && inv.stone >= 2) {
      return { ...idle(), craft: 'campfire' };
    }
    if (isNight(state.dayTime) && !player.torch && inv.wood >= 2) {
      return { ...idle(), craft: 'torch' };
    }
    // From dusk on, hold by the fire: the wolves arrive at dusk, and a
    // survivor still out gathering is the one they catch. The fire's light
    // keeps them circling at a distance, on screen, instead of dead.
    if (state.dayTime >= DAY.duskStart && state.campfires.length > 0) {
      const fire = state.campfires[0];
      const d = Math.hypot(player.x - fire.x, player.y - fire.y);
      // Hold close to the fire: the wolves circle its light at 260, so the
      // survivor stays well inside the safe ring and they stay on screen.
      if (d > 120) return { ...toward(player.x, player.y, fire.x, fire.y), interact: false, attack: false, craft: null, eat: false };
      if (state.walls.length === 0 && inv.wood >= 3) return { ...idle(), craft: 'wall' };
      return idle();
    }
    const kind = inv.wood < 8 ? 'tree' : inv.stone < 4 ? 'rock' : inv.berries < 4 ? 'bush' : 'tree';
    const node = nearestOfKind(state, kind);
    if (node === null) return idle();
    const d = Math.hypot(player.x - node.x, player.y - node.y) - node.radius;
    if (d <= 70) return { ...idle(), interact: true };
    // If the gap is not closing, step sideways for a second to slip around a tree.
    if (d > lastDistance - 2) stuckTimer += STEP;
    else stuckTimer = 0;
    lastDistance = d;
    if (stuckTimer > 1.5) {
      sidestep = sidestep === 0 ? 1 : 0;
      stuckTimer = 0;
    }
    const move = toward(player.x, player.y, node.x, node.y);
    if (sidestep === 1) return { mx: -move.my, my: move.mx, interact: false, attack: false, craft: null, eat: false };
    return { ...move, interact: false, attack: false, craft: null, eat: false };
  };
}

/** The pilot that does not make it: a slow wander, never a gather or a craft. */
function carelessPilot(world) {
  return function pilot() {
    const state = world.state;
    const angle = state.elapsed * 0.45;
    return { mx: Math.cos(angle) * 0.3, my: Math.sin(angle) * 0.3, interact: false, attack: false, craft: null, eat: false };
  };
}

/**
 * Set `world` to the named scene (title, play, night or over; any other name
 * is title) and return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'over') {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) {
      world.step(STEP, idle(), true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const pilot = name === 'over' ? carelessPilot(world) : skilledPilot(world);
  const limit = name === 'over' ? END_LIMIT_SECONDS : name === 'night' ? NIGHT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, pilot(), false);
    if (events & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.max(0, world.state.day - 1) };
}
