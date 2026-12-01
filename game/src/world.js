// The game's rules and state, with no drawing and no browser in it: the
// survivor, the gatherable clearing, the wolves, the things you build, the
// day-night clock and the weather. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld
// returns, except the small notice strings.

import {
  CRAFT, DAY, FOOD, GATHER, NODES, PLAYER, SCORE, STEP, WEATHER, WOLF, WORLD,
} from './config.js';
import { pickRange } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_KILL = 8;
export const EVENT_CRAFT = 16;
export const EVENT_EAT = 32;
export const EVENT_DAY = 64;

const POND = { x: 560, y: 1180, rx: 280, ry: 160 };
const SPAWN = { x: WORLD.width / 2, y: WORLD.height / 2 };

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** True while the clock is in the dark part of the day. */
export function isNight(dayTime) {
  return dayTime >= DAY.nightStart && dayTime < DAY.nightEnd;
}

/** 0 at noon, 1 at the middle of the night, for light and tint. The night
 *  never goes fully black: the moon leaves the world readable, and the
 *  campfire is what truly lights it. */
export function darkness(dayTime) {
  if (dayTime < DAY.duskStart) return 0;
  if (dayTime < DAY.nightStart) return (dayTime - DAY.duskStart) / (DAY.nightStart - DAY.duskStart) * 0.4;
  if (dayTime < DAY.nightEnd) return 0.4 + 0.22 * Math.sin(Math.PI * (dayTime - DAY.nightStart) / (DAY.nightEnd - DAY.nightStart));
  return Math.max(0, 0.4 * (1 - (dayTime - DAY.nightEnd) / (1 - DAY.nightEnd)));
}

export function createWorld(random) {
  const player = {
    x: SPAWN.x, y: SPAWN.y, facing: -Math.PI / 2, health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger, axeCooldown: 0, hurtTimer: 0, torch: false,
    gatherTarget: null, gatherProgress: 0, moving: false,
  };
  const inventory = { wood: 0, stone: 0, berries: 0, meat: 0 };
  const nodes = [];
  const flowers = [];
  const pebbles = [];
  const campfires = [];
  const walls = [];
  const wolves = [];
  const pickups = [];
  const state = {
    player, inventory, nodes, flowers, pebbles, campfires, walls, wolves, pickups,
    pond: POND, day: 1, dayTime: 0.12, elapsed: 0, score: 0, gathered: 0,
    kills: 0, over: false, raining: false, rainLevel: 0, notice: '', noticeUntil: 0,
    spawnedToday: false,
  };
  let weatherTimer = WEATHER.checkEvery;
  let rainLeft = 0;

  function clearGround(x, y, margin) {
    if (distance(x, y, SPAWN.x, SPAWN.y) < 220 + margin) return false;
    if (Math.abs(x - POND.x) / (POND.rx + margin) < 1 && Math.abs(y - POND.y) / (POND.ry + margin) < 1) return false;
    return true;
  }

  function scatter() {
    nodes.length = 0;
    flowers.length = 0;
    pebbles.length = 0;
    const kinds = [];
    for (let i = 0; i < NODES.trees; i += 1) kinds.push(KIND_TREE);
    for (let i = 0; i < NODES.rocks; i += 1) kinds.push(KIND_ROCK);
    for (let i = 0; i < NODES.bushes; i += 1) kinds.push(KIND_BUSH);
    for (const kind of kinds) {
      for (let tries = 0; tries < 24; tries += 1) {
        const x = 90 + random() * (WORLD.width - 180);
        const y = 90 + random() * (WORLD.height - 180);
        if (!clearGround(x, y, 70)) continue;
        let crowded = false;
        for (const other of nodes) {
          if (distance(x, y, other.x, other.y) < 110) { crowded = true; break; }
        }
        if (crowded) continue;
        const yields = kind === KIND_TREE ? GATHER.woodPerTree : kind === KIND_ROCK ? GATHER.stonePerRock : GATHER.berriesPerBush;
        nodes.push({
          kind, x, y, yields, maxYields: yields, radius: kind === KIND_ROCK ? 30 : 26,
          variant: Math.floor(random() * 3), sway: random() * Math.PI * 2,
        });
        break;
      }
    }
    for (let i = 0; i < NODES.flowers; i += 1) {
      flowers.push({ x: 60 + random() * (WORLD.width - 120), y: 60 + random() * (WORLD.height - 120), hue: pickRange(random, 0, 1) });
    }
    for (let i = 0; i < NODES.pebbles; i += 1) {
      pebbles.push({ x: 60 + random() * (WORLD.width - 120), y: 60 + random() * (WORLD.height - 120), size: pickRange(random, 3, 8) });
    }
  }

  function reset() {
    player.x = SPAWN.x;
    player.y = SPAWN.y;
    player.facing = -Math.PI / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.axeCooldown = 0;
    player.hurtTimer = 0;
    player.torch = false;
    player.gatherTarget = null;
    player.gatherProgress = 0;
    player.moving = false;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berries = 0;
    inventory.meat = 0;
    campfires.length = 0;
    walls.length = 0;
    wolves.length = 0;
    pickups.length = 0;
    state.day = 1;
    state.dayTime = 0.12;
    state.elapsed = 0;
    state.score = 0;
    state.gathered = 0;
    state.kills = 0;
    state.over = false;
    state.raining = false;
    state.rainLevel = 0;
    state.notice = '';
    state.noticeUntil = 0;
    state.spawnedToday = false;
    weatherTimer = WEATHER.checkEvery;
    rainLeft = 0;
    scatter();
  }

  function say(text) {
    state.notice = text;
    state.noticeUntil = state.elapsed + 3.5;
  }

  function nearestNode(maxRange) {
    let best = null;
    let bestDistance = maxRange;
    for (const node of nodes) {
      if (node.yields <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y) - node.radius;
      if (d < bestDistance) { bestDistance = d; best = node; }
    }
    return best;
  }

  function nearestWolf(maxRange) {
    let best = null;
    let bestDistance = maxRange;
    for (const wolf of wolves) {
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d < bestDistance) { bestDistance = d; best = wolf; }
    }
    return best;
  }

  function nearFire() {
    for (const fire of campfires) {
      if (distance(player.x, player.y, fire.x, fire.y) < CRAFT.campfire.safe) return true;
    }
    return false;
  }

  function pushOutOfSolids(x, y, radius) {
    let px = x;
    let py = y;
    for (const node of nodes) {
      if (node.kind === KIND_BUSH) continue;
      const d = distance(px, py, node.x, node.y);
      const min = node.radius + radius;
      if (d > 0 && d < min) {
        px = node.x + (px - node.x) / d * min;
        py = node.y + (py - node.y) / d * min;
      }
    }
    for (const wall of walls) {
      const d = distance(px, py, wall.x, wall.y);
      const min = 30 + radius;
      if (d > 0 && d < min) {
        px = wall.x + (px - wall.x) / d * min;
        py = wall.y + (py - wall.y) / d * min;
      }
    }
    return { x: Math.min(WORLD.width - radius, Math.max(radius, px)), y: Math.min(WORLD.height - radius, Math.max(radius, py)) };
  }

  function gather(dt, interact) {
    const target = interact ? nearestNode(PLAYER.gatherRange) : null;
    if (target === null) {
      player.gatherTarget = null;
      player.gatherProgress = Math.max(0, player.gatherProgress - dt * 2);
      return 0;
    }
    if (player.gatherTarget !== target) {
      player.gatherTarget = target;
      player.gatherProgress = 0;
    }
    player.gatherProgress += dt;
    if (player.gatherProgress < GATHER.channel) return 0;
    player.gatherProgress = 0;
    target.yields -= 1;
    state.gathered += 1;
    let text = '';
    if (target.kind === KIND_TREE) { inventory.wood += 1; text = 'Chopped 1 wood'; }
    else if (target.kind === KIND_ROCK) { inventory.stone += 1; text = 'Mined 1 stone'; }
    else { inventory.berries += 1; text = 'Picked 1 berry'; }
    if (target.yields === 0) text += target.kind === KIND_TREE ? ' — the tree is spent' : target.kind === KIND_ROCK ? ' — the rock is spent' : ' — the bush is picked clean';
    say(text);
    state.score += SCORE.perGather;
    return EVENT_GATHER;
  }

  function swing() {
    if (player.axeCooldown > 0) return 0;
    const wolf = nearestWolf(PLAYER.axeRange);
    if (wolf === null) {
      player.axeCooldown = PLAYER.axeCooldown;
      return 0;
    }
    player.axeCooldown = PLAYER.axeCooldown;
    wolf.health -= PLAYER.axeDamage;
    wolf.hurt = 0.25;
    if (wolf.health > 0) return 0;
    wolf.dead = true;
    pickups.push({ kind: 'meat', x: wolf.x, y: wolf.y, bob: 0 });
    state.kills += 1;
    state.score += SCORE.perKill;
    say('Wolf down — it dropped meat');
    return EVENT_KILL;
  }

  function craft(kind) {
    if (kind === 'campfire') {
      if (inventory.wood < CRAFT.campfire.wood || inventory.stone < CRAFT.campfire.stone) {
        say(`Campfire needs ${CRAFT.campfire.wood} wood and ${CRAFT.campfire.stone} stone`);
        return 0;
      }
      inventory.wood -= CRAFT.campfire.wood;
      inventory.stone -= CRAFT.campfire.stone;
      campfires.push({ x: player.x + Math.cos(player.facing) * 46, y: player.y + Math.sin(player.facing) * 46, flame: random() * 10 });
      say('Campfire lit — the dark keeps its distance');
      return EVENT_CRAFT;
    }
    if (kind === 'torch') {
      if (player.torch) { say('Your torch is already lit'); return 0; }
      if (inventory.wood < CRAFT.torch.wood) { say(`A torch needs ${CRAFT.torch.wood} wood`); return 0; }
      inventory.wood -= CRAFT.torch.wood;
      player.torch = true;
      say('Torch lit — your own small sun');
      return EVENT_CRAFT;
    }
    if (kind === 'wall') {
      if (inventory.wood < CRAFT.wall.wood) { say(`A wall needs ${CRAFT.wall.wood} wood`); return 0; }
      inventory.wood -= CRAFT.wall.wood;
      walls.push({ x: player.x + Math.cos(player.facing) * 56, y: player.y + Math.sin(player.facing) * 56, health: CRAFT.wall.health });
      say('Wall raised — wolves will have to chew through it');
      return EVENT_CRAFT;
    }
    return 0;
  }

  function eat() {
    if (inventory.berries > 0) {
      inventory.berries -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
      say('Ate a berry');
      return EVENT_EAT;
    }
    if (inventory.meat > 0) {
      inventory.meat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.meatHunger);
      say('Ate cooked meat');
      return EVENT_EAT;
    }
    say('Nothing to eat — gather berries or hunt');
    return 0;
  }

  function spawnWolves() {
    const count = WOLF.spawnAtDusk + WOLF.spawnPerDay * (state.day - 1);
    for (let i = 0; i < count; i += 1) {
      for (let tries = 0; tries < 12; tries += 1) {
        const side = Math.floor(random() * 4);
        const x = side === 0 ? 60 : side === 1 ? WORLD.width - 60 : 60 + random() * (WORLD.width - 120);
        const y = side === 2 ? 60 : side === 3 ? WORLD.height - 60 : 60 + random() * (WORLD.height - 120);
        if (distance(x, y, player.x, player.y) < 700) continue;
        wolves.push({ x, y, health: WOLF.health, biteTimer: 0, hurt: 0, dead: false, fleeing: false, wander: random() * Math.PI * 2 });
        break;
      }
    }
  }

  function stepWolves(dt) {
    // Wolves hunt from dusk until dawn; by daylight they run for the trees.
    const hunting = state.dayTime >= DAY.duskStart && state.dayTime < DAY.nightEnd;
    const speed = Math.min(WOLF.maxSpeed, WOLF.speed + WOLF.speedPerDay * (state.day - 1));
    let events = 0;
    for (const wolf of wolves) {
      if (wolf.dead) continue;
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      if (wolf.hurt > 0) wolf.hurt -= dt;
      const dPlayer = distance(wolf.x, wolf.y, player.x, player.y);
      let targetX = player.x;
      let targetY = player.y;
      let moving = speed;
      if (!hunting) {
        // Dawn: run for the tree line and leave.
        wolf.fleeing = true;
        const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        targetX = wolf.x + Math.cos(away) * 100;
        targetY = wolf.y + Math.sin(away) * 100;
      } else if (nearFireOf(wolf)) {
        // Circle the firelight instead of walking into it.
        const fire = nearestFire(wolf);
        const angle = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.5;
        targetX = fire.x + Math.cos(angle) * WOLF.fireKeepAway;
        targetY = fire.y + Math.sin(angle) * WOLF.fireKeepAway;
      } else {
        // Chew a wall that stands between wolf and survivor.
        const wall = nearestWall(wolf, 70);
        if (wall !== null) {
          wall.health -= dt * 14;
          if (wall.health <= 0) {
            walls.splice(walls.indexOf(wall), 1);
            say('A wolf tore your wall down');
          }
          continue;
        }
      }
      const angle = Math.atan2(targetY - wolf.y, targetX - wolf.x);
      wolf.facing = angle;
      wolf.x += Math.cos(angle) * moving * dt;
      wolf.y += Math.sin(angle) * moving * dt;
      wolf.x = Math.min(WORLD.width - 30, Math.max(30, wolf.x));
      wolf.y = Math.min(WORLD.height - 30, Math.max(30, wolf.y));
      if (wolf.fleeing && dPlayer > 950) wolf.dead = true;
      if (!wolf.fleeing && dPlayer < PLAYER.radius + WOLF.radius + 4 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        player.health -= WOLF.bite;
        player.hurtTimer = 0.6;
        events |= EVENT_HIT;
      }
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      if (wolves[i].dead) wolves.splice(i, 1);
    }
    return events;
  }

  function nearFireOf(wolf) {
    for (const fire of campfires) {
      if (distance(wolf.x, wolf.y, fire.x, fire.y) < WOLF.fireKeepAway) return true;
    }
    return false;
  }

  function nearestFire(wolf) {
    let best = campfires[0];
    let bestDistance = Infinity;
    for (const fire of campfires) {
      const d = distance(wolf.x, wolf.y, fire.x, fire.y);
      if (d < bestDistance) { bestDistance = d; best = fire; }
    }
    return best;
  }

  function nearestWall(wolf, maxRange) {
    let best = null;
    let bestDistance = maxRange;
    for (const wall of walls) {
      const d = distance(wolf.x, wolf.y, wall.x, wall.y);
      if (d < bestDistance) { bestDistance = d; best = wall; }
    }
    return best;
  }

  function stepWeather(dt) {
    if (state.raining) {
      rainLeft -= dt;
      state.rainLevel = Math.min(1, state.rainLevel + dt * 2);
      if (rainLeft <= 0) {
        state.raining = false;
        weatherTimer = WEATHER.checkEvery;
      }
    } else {
      state.rainLevel = Math.max(0, state.rainLevel - dt);
      weatherTimer -= dt;
      if (weatherTimer <= 0) {
        if (random() < WEATHER.rainChance) {
          state.raining = true;
          rainLeft = WEATHER.rainSeconds;
        }
        weatherTimer = WEATHER.checkEvery;
      }
    }
  }

  /**
   * One fixed step. `actions` carries the frame's input: mx/my the movement
   * vector, interact held, and one-shot attack, craft ('campfire' | 'torch' |
   * 'wall' | null) and eat flags, which this step consumes. With `ambient`
   * set (the title screen's backdrop) the clock and weather move but nothing
   * hungers, hunts or dies.
   */
  function step(dt, actions, ambient) {
    let events = 0;
    const attack = actions.attack;
    const craftKind = actions.craft;
    const eatNow = actions.eat;
    actions.attack = false;
    actions.craft = null;
    actions.eat = false;
    state.elapsed += dt;
    if (player.hurtTimer > 0) player.hurtTimer -= dt;
    if (player.axeCooldown > 0) player.axeCooldown -= dt;
    stepWeather(dt);

    const before = state.dayTime;
    state.dayTime += dt / DAY.seconds;
    if (state.dayTime >= 1) {
      state.dayTime -= 1;
      state.day += 1;
      state.spawnedToday = false;
      for (const node of nodes) {
        if (node.kind === KIND_BUSH) node.yields = node.maxYields;
      }
      state.score += SCORE.perDay;
      say(`Day ${state.day} — the berries grew back`);
      events |= EVENT_DAY;
    }
    if (!state.spawnedToday && before < DAY.duskStart && state.dayTime >= DAY.duskStart && !ambient) {
      state.spawnedToday = true;
      spawnWolves();
      say('Dusk — something is moving in the trees');
    }
    if (ambient) return events;

    // Movement, with solid trees, rocks and walls pushed out of the way.
    const length = Math.hypot(actions.mx, actions.my);
    player.moving = length > 0.1;
    if (player.moving) {
      const nx = player.x + (actions.mx / length) * PLAYER.speed * dt;
      const ny = player.y + (actions.my / length) * PLAYER.speed * dt;
      player.facing = Math.atan2(actions.my, actions.mx);
      const placed = pushOutOfSolids(nx, ny, PLAYER.radius);
      player.x = placed.x;
      player.y = placed.y;
    }

    if (attack) events |= swing();
    if (craftKind) events |= craft(craftKind);
    if (eatNow) events |= eat();
    events |= gather(dt, actions.interact);

    // Hunger, starving, and the fireside's slow mend.
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger === 0) player.health -= PLAYER.starveDamage * dt;
    else if (nearFire()) player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.firesideHeal * dt);

    // Meat on the ground is picked up by walking over it.
    for (let i = pickups.length - 1; i >= 0; i -= 1) {
      pickups[i].bob += dt;
      if (distance(player.x, player.y, pickups[i].x, pickups[i].y) < 52) {
        inventory.meat += 1;
        say('Picked up meat');
        pickups.splice(i, 1);
      }
    }

    events |= stepWolves(dt);
    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    state.score = (state.day - 1) * SCORE.perDay + state.kills * SCORE.perKill + state.gathered * SCORE.perGather;
    return events;
  }

  reset();
  return { state, reset, step, nearestNode, nearestWolf, isNight, darkness };
}
