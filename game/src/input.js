// Keyboard and pointer input. Held keys give a steering vector and the
// interact hold; one-shot presses (swing, eat, craft, start, pause) are
// queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ATTACK = 4;
export const ACTION_EAT = 8;
export const ACTION_CRAFT_FIRE = 16;
export const ACTION_CRAFT_TORCH = 32;
export const ACTION_CRAFT_WALL = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const INTERACT = new Set(['KeyE']);
const ATTACK = new Set(['Space']);
const EAT = new Set(['KeyQ']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CRAFT = { Digit1: ACTION_CRAFT_FIRE, Digit2: ACTION_CRAFT_TORCH, Digit3: ACTION_CRAFT_WALL };

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, interact: false };
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0;
  let pointerY = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (INTERACT.has(event.code)) held.interact = true;
    else if (ATTACK.has(event.code)) { if (!event.repeat) actions |= ACTION_ATTACK; }
    else if (EAT.has(event.code)) { if (!event.repeat) actions |= ACTION_EAT; }
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (CRAFT[event.code] !== undefined) { if (!event.repeat) actions |= CRAFT[event.code]; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (INTERACT.has(event.code)) held.interact = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    held.interact = false;
    pointerDown = false;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    /** The movement vector, each component -1, 0 or 1. */
    move() {
      return { mx: (held.right ? 1 : 0) - (held.left ? 1 : 0), my: (held.down ? 1 : 0) - (held.up ? 1 : 0) };
    },
    /** True while E is held or the pointer is held down on the canvas. */
    interactHeld() {
      return held.interact || pointerDown;
    },
    /** The pointer's last position in client pixels. */
    pointer() {
      return { x: pointerX, y: pointerY, down: pointerDown };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
