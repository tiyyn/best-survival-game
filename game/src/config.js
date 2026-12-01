// Every tuning number and colour for Emberwild, in one place. The world is a
// fixed 2560x1600 clearing; the camera follows the survivor and the renderer
// scales the 1280x720 view to the window, so no rule here depends on the
// screen size.

export const WORLD = { width: 2560, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk and night as fractions of the cycle. */
export const DAY = {
  seconds: 90,
  dawnEnd: 0.08,
  duskStart: 0.45,
  nightStart: 0.55,
  nightEnd: 0.95,
};

export const PLAYER = {
  radius: 20,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second while awake. */
  hungerDrain: 0.65,
  /** Health lost per second while starving. */
  starveDamage: 2,
  /** Health regained per second while standing in campfire light. */
  firesideHeal: 1.2,
  gatherRange: 100,
  axeRange: 84,
  axeDamage: 1,
  axeCooldown: 0.45,
};

export const GATHER = {
  /** Seconds of holding the interact key to finish one gather. */
  channel: 0.7,
  woodPerTree: 3,
  stonePerRock: 3,
  berriesPerBush: 2,
};

export const CRAFT = {
  campfire: { wood: 4, stone: 2, light: 300, safe: 250 },
  torch: { wood: 2, light: 190 },
  wall: { wood: 3, health: 40 },
};

export const WOLF = {
  radius: 22,
  speed: 132,
  speedPerDay: 8,
  maxSpeed: 175,
  bite: 12,
  biteCooldown: 1.0,
  health: 2,
  /** How close a wolf gets to a lit campfire before it stops and circles. */
  fireKeepAway: 260,
  /** Wolves stop spawning this far into the night; they leave at dawn. */
  spawnAtDusk: 2,
  spawnPerDay: 1,
};

export const FOOD = { berryHunger: 16, meatHunger: 32 };

export const SCORE = { perDay: 100, perKill: 15, perGather: 2 };

export const WEATHER = {
  /** Seconds between rain checks once the last rain ends. */
  checkEvery: 26,
  rainChance: 0.35,
  rainSeconds: 14,
};

export const NODES = { trees: 46, rocks: 22, bushes: 18, flowers: 90, pebbles: 70 };

export const PALETTE = {
  backdrop: '#0d0f14',
  grass: '#3f6b34',
  grassLight: '#4a7a3c',
  grassDark: '#355c2c',
  dirt: '#6b5233',
  water: '#2f6f8f',
  waterEdge: '#4a90b0',
  pine: '#1e4d2a',
  pineLight: '#2a6136',
  oak: '#4d7a2e',
  oakLight: '#6a9a3e',
  trunk: '#5d4126',
  rock: '#8a8d94',
  rockDark: '#6e7178',
  berryBush: '#2f5c28',
  berry: '#d84a5a',
  flower: '#e8b4c8',
  player: '#c98f3d',
  playerHood: '#7a5a2e',
  wolf: '#9399a5',
  wolfDark: '#6e747f',
  wolfEye: '#e5484d',
  fireCore: '#ffd23e',
  fireMid: '#ff8a2a',
  fireEdge: '#e5484d',
  wall: '#8a6a42',
  wallDark: '#6e5232',
  panel: 'rgba(16, 20, 26, 0.78)',
  panelEdge: '#3a4356',
  text: '#f2ead8',
  muted: '#b9b09a',
  health: '#d84a4a',
  hunger: '#e8a13c',
  stamina: '#7fb069',
  night: '#0a1226',
  dusk: '#b4622d',
  dawn: '#e8a868',
  rain: 'rgba(174, 194, 224, 0.5)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best.days';
