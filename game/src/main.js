// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over.
//
// ?seed=N fixes the clearing. ?shot=title|play|night|over (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP } from './config.js';
import { makeRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER } from './world.js';
import {
  ACTION_ATTACK, ACTION_CONFIRM, ACTION_CRAFT_FIRE, ACTION_CRAFT_TORCH,
  ACTION_CRAFT_WALL, ACTION_EAT, ACTION_PAUSE, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(makeRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const survived = world.state.day - 1;
    if (survived > best) {
      best = survived;
      saveBest(best);
    }
    announce(`The night took you. You survived ${survived} ${survived === 1 ? 'day' : 'days'}. Best ${best}.`);
  }

  /** The pointer's position in world coordinates, for click-to-swing. */
  function pointerWorld() {
    const pointer = input.pointer();
    const ratio = window.devicePixelRatio || 1;
    const view = renderer.view;
    return {
      x: view.camX + (pointer.x * ratio - view.x) / view.scale,
      y: view.camY + (pointer.y * ratio - view.y) / view.scale,
      down: pointer.down,
    };
  }

  function buildActions() {
    const move = input.move();
    const flags = input.takeActions();
    const actions = {
      mx: move.mx, my: move.my, interact: input.interactHeld(),
      attack: Boolean(flags & ACTION_ATTACK), craft: null, eat: Boolean(flags & ACTION_EAT),
    };
    if (flags & ACTION_CRAFT_FIRE) actions.craft = 'campfire';
    else if (flags & ACTION_CRAFT_TORCH) actions.craft = 'torch';
    else if (flags & ACTION_CRAFT_WALL) actions.craft = 'wall';
    // A click on a wolf in axe range swings at it; any other held click gathers.
    const point = pointerWorld();
    if (point.down && screen === SCREEN_PLAY) {
      const wolf = world.nearestWolf(PLAYER.axeRange);
      if (wolf !== null && Math.hypot(point.x - wolf.x, point.y - wolf.y) < 70) actions.attack = true;
    }
    return { actions, flags };
  }

  function handleActions(flags) {
    if (flags & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (flags & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (flags & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, actions, true);
      return;
    }
    const events = world.step(STEP, actions, false);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(`A wolf bit you. Health ${Math.max(0, Math.round(world.state.player.health))}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const { actions, flags } = buildActions();
    handleActions(flags);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
