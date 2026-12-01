// Drawing only: the world's state and the current screen in, pixels out. The
// camera follows the survivor across a world bigger than the window; a
// lighting layer darkens the night and punches holes of warm light around
// the survivor, the torch and the campfires. The HUD is drawn in the same
// art as the world: dark wood panels, cream text, gold accents.
import { CRAFT, DAY, FONT, GATHER, PALETTE, PLAYER, WOLF, WORLD } from './config.js';
import { darkness, isNight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW = { width: 1280, height: 720 };
const PANEL = { width: 640, line: 32 };
const BAR = { width: 230, height: 15 };

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const lightContext = light.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, camX: 0, camY: 0 };
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const bestLabel = cachedLabel('Best: ');
  const woodLabel = cachedLabel('');
  const stoneLabel = cachedLabel('');
  const berryLabel = cachedLabel('');
  const meatLabel = cachedLabel('');
  const torchLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    light.width = width;
    light.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function toScreen(x, y) {
    return { x: view.x + (x - view.camX) * view.scale, y: view.y + (y - view.camY) * view.scale };
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawGround(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    // Mown patches of lighter and darker grass, so the clearing reads as land, not paint.
    for (let i = 0; i < 90; i += 1) {
      const gx = (i * 397) % WORLD.width;
      const gy = (i * 613) % WORLD.height;
      context.fillStyle = i % 2 === 0 ? PALETTE.grassLight : PALETTE.grassDark;
      context.globalAlpha = 0.35;
      context.beginPath();
      context.ellipse(gx, gy, 90 + (i % 5) * 22, 46 + (i % 3) * 14, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const pebble of state.pebbles) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.ellipse(pebble.x, pebble.y, pebble.size, pebble.size * 0.6, 0, 0, Math.PI * 2);
      context.fill();
    }
    for (const flower of state.flowers) {
      context.fillStyle = flower.hue > 0.66 ? PALETTE.flower : flower.hue > 0.33 ? '#e8d44d' : '#f2f2f2';
      circle(flower.x, flower.y, 3, context.fillStyle);
    }
    // The pond, low in the south-west of the clearing.
    const pond = state.pond;
    context.fillStyle = PALETTE.waterEdge;
    context.beginPath();
    context.ellipse(pond.x, pond.y, pond.rx + 10, pond.ry + 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(pond.x - 40, pond.y - 20, pond.rx * 0.5, 8, -0.2, 0, Math.PI * 2);
    context.stroke();
  }

  function drawTree(node) {
    context.fillStyle = PALETTE.trunk;
    context.fillRect(node.x - 6, node.y - 6, 12, 22);
    if (node.variant === 0) {
      // Pine: three stacked triangles, darkest at the base.
      context.fillStyle = PALETTE.pine;
      for (let tier = 0; tier < 3; tier += 1) {
        const half = 34 - tier * 8;
        const top = node.y - 66 + tier * 20;
        context.beginPath();
        context.moveTo(node.x, top);
        context.lineTo(node.x - half, top + 34);
        context.lineTo(node.x + half, top + 34);
        context.closePath();
        context.fill();
      }
      context.fillStyle = PALETTE.pineLight;
      context.beginPath();
      context.moveTo(node.x, node.y - 66);
      context.lineTo(node.x - 12, node.y - 32);
      context.lineTo(node.x + 12, node.y - 32);
      context.closePath();
      context.fill();
    } else {
      // Oak: a round canopy of three overlapping crowns.
      context.fillStyle = PALETTE.oak;
      circle(node.x - 18, node.y - 30, 20, PALETTE.oak);
      circle(node.x + 18, node.y - 30, 20, PALETTE.oak);
      circle(node.x, node.y - 44, 24, PALETTE.oakLight);
    }
    if (node.yields === 0) {
      // A spent tree is a stump.
      context.fillStyle = PALETTE.trunk;
      context.fillRect(node.x - 12, node.y - 8, 24, 10);
      context.fillStyle = PALETTE.dirt;
      context.beginPath();
      context.ellipse(node.x, node.y - 8, 12, 5, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRock(node) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.ellipse(node.x, node.y + 4, 32, 20, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.moveTo(node.x - 26, node.y + 6);
    context.lineTo(node.x - 12, node.y - 22);
    context.lineTo(node.x + 10, node.y - 26);
    context.lineTo(node.x + 26, node.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.3)';
    context.beginPath();
    context.moveTo(node.x - 12, node.y - 22);
    context.lineTo(node.x + 10, node.y - 26);
    context.lineTo(node.x + 2, node.y - 8);
    context.closePath();
    context.fill();
    if (node.yields === 0) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.ellipse(node.x, node.y + 2, 22, 10, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBush(node) {
    context.fillStyle = PALETTE.berryBush;
    circle(node.x - 12, node.y - 6, 16, PALETTE.berryBush);
    circle(node.x + 12, node.y - 6, 16, PALETTE.berryBush);
    circle(node.x, node.y - 14, 18, PALETTE.berryBush);
    for (let i = 0; i < node.yields; i += 1) {
      circle(node.x - 14 + i * 13, node.y - 10 - (i % 2) * 8, 4, PALETTE.berry);
    }
  }

  function drawFire(fire, elapsed) {
    const flicker = Math.sin(elapsed * 9 + fire.flame) * 0.5 + Math.sin(elapsed * 23 + fire.flame * 2) * 0.5;
    // Warm glow on the ground.
    const glow = context.createRadialGradient(fire.x, fire.y, 8, fire.x, fire.y, 150);
    glow.addColorStop(0, 'rgba(255, 150, 40, 0.35)');
    glow.addColorStop(1, 'rgba(255, 150, 40, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(fire.x, fire.y, 150, 0, Math.PI * 2);
    context.fill();
    // Stone ring and crossed logs.
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      circle(fire.x + Math.cos(a) * 26, fire.y + Math.sin(a) * 26, 7, PALETTE.rock);
    }
    context.strokeStyle = PALETTE.trunk;
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(fire.x - 16, fire.y + 8);
    context.lineTo(fire.x + 16, fire.y - 8);
    context.moveTo(fire.x + 16, fire.y + 8);
    context.lineTo(fire.x - 16, fire.y - 8);
    context.stroke();
    // Three tongues of flame, flickering.
    const height = 30 + flicker * 5;
    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.moveTo(fire.x - 13, fire.y);
    context.quadraticCurveTo(fire.x - 8, fire.y - height, fire.x, fire.y - height - 8 - flicker * 3);
    context.quadraticCurveTo(fire.x + 8, fire.y - height, fire.x + 13, fire.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 8, fire.y);
    context.quadraticCurveTo(fire.x - 5, fire.y - height * 0.7, fire.x, fire.y - height * 0.8);
    context.quadraticCurveTo(fire.x + 5, fire.y - height * 0.7, fire.x + 8, fire.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    circle(fire.x, fire.y - 4, 5 + flicker, PALETTE.fireCore);
    // A thin thread of smoke.
    context.fillStyle = 'rgba(200, 200, 200, 0.35)';
    circle(fire.x + Math.sin(elapsed * 1.4 + fire.flame) * 6, fire.y - 52 - ((elapsed * 12 + fire.flame * 7) % 26), 5, 'rgba(200,200,200,0.35)');
  }

  function drawWall(wall) {
    context.fillStyle = PALETTE.wallDark;
    context.fillRect(wall.x - 34, wall.y - 18, 68, 36);
    context.fillStyle = PALETTE.wall;
    context.fillRect(wall.x - 30, wall.y - 14, 60, 28);
    context.strokeStyle = PALETTE.wallDark;
    context.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(wall.x + i * 20, wall.y - 14);
      context.lineTo(wall.x + i * 20, wall.y + 14);
      context.stroke();
    }
    if (wall.health < CRAFT.wall.health * 0.5) {
      context.strokeStyle = '#3a2a18';
      context.beginPath();
      context.moveTo(wall.x - 20, wall.y - 14);
      context.lineTo(wall.x - 6, wall.y + 2);
      context.lineTo(wall.x - 16, wall.y + 14);
      context.stroke();
    }
  }

  function drawWolf(wolf, elapsed) {
    const bob = Math.sin(elapsed * 10 + wolf.x) * 2;
    const flip = Math.cos(wolf.facing || 0) < 0 ? -1 : 1;
    context.save();
    context.translate(wolf.x, wolf.y + bob);
    context.scale(flip, 1);
    context.translate(-wolf.x, -(wolf.y + bob));
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + 16, 22, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = wolf.hurt > 0 ? '#e8e8e8' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 24, 14, 0, 0, Math.PI * 2);
    context.fill();
    // Head, ears and tail.
    circle(wolf.x + 20, wolf.y - 6 + bob, 11, wolf.hurt > 0 ? '#e8e8e8' : PALETTE.wolfDark);
    context.fillStyle = wolf.hurt > 0 ? '#e8e8e8' : PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + 14, wolf.y - 14 + bob);
    context.lineTo(wolf.x + 18, wolf.y - 24 + bob);
    context.lineTo(wolf.x + 23, wolf.y - 13 + bob);
    context.closePath();
    context.fill();
    context.strokeStyle = wolf.hurt > 0 ? '#e8e8e8' : PALETTE.wolfDark;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(wolf.x - 22, wolf.y + bob);
    context.quadraticCurveTo(wolf.x - 34, wolf.y - 8 + bob, wolf.x - 30, wolf.y - 16 + bob);
    context.stroke();
    // Eyes: red in the dark, dark by day, with a faint glow so the threat
    // reads at night even at the edge of the firelight.
    context.fillStyle = 'rgba(229, 72, 77, 0.28)';
    circle(wolf.x + 20, wolf.y - 9 + bob, 7, 'rgba(229,72,77,0.28)');
    circle(wolf.x + 23, wolf.y - 9 + bob, 2.4, PALETTE.wolfEye);
    circle(wolf.x + 17, wolf.y - 10 + bob, 2.4, PALETTE.wolfEye);
    context.restore();
  }

  function drawPlayer(player, elapsed) {
    // Blink while hurt after a bite.
    if (player.hurtTimer > 0 && Math.floor(player.hurtTimer * 10) % 2 === 0) return;
    const bob = player.moving ? Math.sin(elapsed * 12) * 2 : Math.sin(elapsed * 2.4) * 1.2;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(player.x, player.y + 18, 20, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak, hood and face, turned toward where the survivor walks.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(player.x, player.y - 22 + bob);
    context.quadraticCurveTo(player.x - 17, player.y + 4 + bob, player.x - 13, player.y + 18);
    context.lineTo(player.x + 13, player.y + 18);
    context.quadraticCurveTo(player.x + 17, player.y + 4 + bob, player.x, player.y - 22 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(player.x, player.y - 16 + bob, 12, 0, Math.PI * 2);
    context.fill();
    const fx = Math.cos(player.facing) * 5;
    const fy = Math.sin(player.facing) * 5;
    circle(player.x + fx, player.y - 16 + bob + fy, 7, '#e8c39a');
    circle(player.x + fx * 1.6 - 2, player.y - 17 + bob + fy, 1.4, '#1c1c1c');
    circle(player.x + fx * 1.6 + 2, player.y - 17 + bob + fy, 1.4, '#1c1c1c');
    // The axe in hand, and the torch's flame when it is lit.
    const ax = Math.cos(player.facing + 0.7);
    const ay = Math.sin(player.facing + 0.7);
    context.strokeStyle = '#8a6a42';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(player.x + ax * 14, player.y + ay * 14 + bob);
    context.lineTo(player.x + ax * 26, player.y + ay * 26 + bob);
    context.stroke();
    context.fillStyle = '#b9bec7';
    context.beginPath();
    context.moveTo(player.x + ax * 26, player.y + ay * 26 + bob);
    context.lineTo(player.x + ax * 30 - ay * 6, player.y + ay * 30 + ax * 6 + bob);
    context.lineTo(player.x + ax * 30 + ay * 6, player.y + ay * 30 - ax * 6 + bob);
    context.closePath();
    context.fill();
    if (player.torch) {
      const tx = player.x - ax * 16;
      const ty = player.y - ay * 16 + bob;
      circle(tx, ty, 5, PALETTE.fireMid);
      circle(tx, ty - 3, 3, PALETTE.fireCore);
    }
    // The gather ring, filling as the channel completes.
    if (player.gatherTarget !== null && player.gatherProgress > 0) {
      const target = player.gatherTarget;
      context.strokeStyle = PALETTE.fireCore;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(target.x, target.y, target.radius + 12, -Math.PI / 2, -Math.PI / 2 + (player.gatherProgress / GATHER.channel) * Math.PI * 2);
      context.stroke();
    }
  }

  function drawRain(state) {
    if (state.rainLevel <= 0.01) return;
    context.strokeStyle = PALETTE.rain;
    context.globalAlpha = state.rainLevel * 0.55;
    context.lineWidth = 1.5;
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173 + state.elapsed * 40) % VIEW.width;
      const y = (i * 271 + state.elapsed * 900) % VIEW.height;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 7, y + 20);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawLight(state) {
    const dark = darkness(state.dayTime);
    if (dark <= 0.02) return;
    const ctx = lightContext;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, light.width, light.height);
    // Dusk is amber, night is deep blue; rain deepens both.
    const nightAlpha = Math.min(0.86, dark * (state.raining ? 1.08 : 1));
    ctx.fillStyle = state.dayTime < DAY.nightStart ? `rgba(70, 38, 12, ${nightAlpha * 0.7})` : `rgba(8, 14, 38, ${nightAlpha})`;
    ctx.fillRect(0, 0, light.width, light.height);
    ctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    const player = state.player;
    const p = toScreen(player.x, player.y);
    holes.push({ x: p.x, y: p.y, r: (player.torch ? 210 : 130) * view.scale });
    for (const fire of state.campfires) {
      const f = toScreen(fire.x, fire.y);
      holes.push({ x: f.x, y: f.y, r: 320 * view.scale });
    }
    for (const hole of holes) {
      const gradient = ctx.createRadialGradient(hole.x, hole.y, 8, hole.x, hole.y, hole.r);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.55, 'rgba(0,0,0,0.85)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    context.drawImage(light, 0, 0);
  }

  function bar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.6)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = '#22262e';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    text(label, x + 6, y + height / 2 + 1, 12, '#ffffff', 'left', 'middle');
  }

  function drawHud(state, best) {
    const player = state.player;
    const inv = state.inventory;
    // Top-left: day dial, health and hunger.
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(14, 14, 268, 108, 10);
    context.fill();
    context.stroke();
    text(dayLabel(state.day), 28, 42, 22, PALETTE.text, 'left', 'middle');
    // The sun-and-moon arc: a dot travels it from dawn to dawn.
    const arcX = 210;
    const arcY = 44;
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(arcX, arcY, 24, Math.PI, 0);
    context.stroke();
    const angle = Math.PI + state.dayTime * Math.PI;
    const dotX = arcX + Math.cos(angle) * 24;
    const dotY = arcY + Math.sin(angle) * 24;
    circle(dotX, dotY, 7, isNight(state.dayTime) ? '#e8e4d0' : '#ffd23e');
    text(isNight(state.dayTime) ? 'Night' : state.dayTime < DAY.duskStart ? 'Day' : 'Dusk', 246, 42, 13, PALETTE.muted, 'left', 'middle');
    bar(28, 62, BAR.width, BAR.height, player.health / PLAYER.maxHealth, PALETTE.health, 'HP');
    bar(28, 84, BAR.width, BAR.height, player.hunger / PLAYER.maxHunger, PALETTE.hunger, 'Food');
    // Top-right: the pack, five slots with counts.
    const slots = [
      { label: 'Wood', count: inv.wood, color: '#8a6a42' },
      { label: 'Stone', count: inv.stone, color: '#9aa0a8' },
      { label: 'Berry', count: inv.berries, color: PALETTE.berry },
      { label: 'Meat', count: inv.meat, color: '#b0703a' },
      { label: 'Torch', count: player.torch ? 1 : 0, color: PALETTE.fireMid },
    ];
    const panelWidth = 46 * slots.length + 14;
    const panelX = VIEW.width - 14 - panelWidth;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(panelX, 14, panelWidth, 76, 10);
    context.fill();
    context.stroke();
    slots.forEach((slot, index) => {
      const x = panelX + 12 + index * 46;
      context.fillStyle = slot.color;
      context.beginPath();
      context.roundRect(x, 26, 34, 34, 6);
      context.fill();
      text(String(slot.count), x + 17, 78, 15, PALETTE.text, 'center', 'middle');
      text(slot.label, x + 17, 96, 10, PALETTE.muted, 'center', 'middle');
    });
    text(scoreLabel(state.score), VIEW.width - 20, 112, 15, PALETTE.muted, 'right', 'middle');
    // What each build costs, so the choice is on screen, not in a manual.
    text('1 Fire 4 wood + 2 stone · 2 Torch 2 wood · 3 Wall 3 wood', VIEW.width - 20, 132, 13, PALETTE.muted, 'right', 'middle');
    // The notice, fading where the player can read it.
    if (state.notice && state.elapsed < state.noticeUntil) {
      const alpha = clamp((state.noticeUntil - state.elapsed) / 0.8, 0, 1);
      context.globalAlpha = alpha;
      const width = context.measureText(state.notice).width + 36;
      context.fillStyle = PALETTE.panel;
      context.beginPath();
      context.roundRect((VIEW.width - width) / 2, 128, width, 34, 8);
      context.fill();
      text(state.notice, VIEW.width / 2, 151, 16, PALETTE.text, 'center', 'middle');
      context.globalAlpha = 1;
    }
    // Controls, small and out of the way.
    text('WASD move · E gather · Space swing · Q eat · 1 campfire · 2 torch · 3 wall · P pause', 20, VIEW.height - 16, 13, 'rgba(242, 234, 216, 0.55)', 'left', 'middle');
    void best;
  }

  function drawPanel(title, lines, prompt) {
    const height = 120 + lines.length * PANEL.line + 64;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 12);
    context.fill();
    context.stroke();
    text(title, VIEW.width / 2, y + 74, 46, PALETTE.text, 'center', 'middle');
    lines.forEach((line, index) => {
      text(line, VIEW.width / 2, y + 132 + index * PANEL.line, 20, PALETTE.muted, 'center', 'middle');
    });
    text(prompt, VIEW.width / 2, y + height - 36, 22, '#ffd23e', 'center', 'middle');
  }

  const TITLE_LINES = [
    'Gather wood, stone and berries before dark.',
    'Build a campfire — wolves will not cross its light.',
    'Eat when you are hungry. Survive as many days as you can.',
    '',
  ];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    const player = state.player;
    view.camX = clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    view.camY = clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - view.camX * view.scale, view.y - view.camY * view.scale);
    drawGround(state);
    // Depth order: what is lower on the screen is drawn later, in front.
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, draw: () => (node.kind === 'tree' ? drawTree(node) : node.kind === 'rock' ? drawRock(node) : drawBush(node)) });
    for (const wall of state.walls) drawables.push({ y: wall.y, draw: () => drawWall(wall) });
    for (const fire of state.campfires) drawables.push({ y: fire.y, draw: () => drawFire(fire, state.elapsed) });
    for (const pickup of state.pickups) drawables.push({ y: pickup.y, draw: () => circle(pickup.x, pickup.y + Math.sin(pickup.bob * 3) * 2, 8, '#b0703a') });
    for (const wolf of state.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, state.elapsed) });
    drawables.push({ y: player.y, draw: () => drawPlayer(player, state.elapsed) });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();
    context.setTransform(1, 0, 0, 1, 0, 0);
    drawLight(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawRain(state);
    // The HUD and panels live in the same 1280x720 view as the rain: keep the
    // view transform (scale, no camera) so they land where they are drawn.
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = best > 0 ? bestLabel(best) + (best === 1 ? ' day' : ' days') : 'No one has survived a night yet';
      drawPanel('Emberwild', TITLE_LINES, 'Press Space or click to begin');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The wolves will wait for you.'], 'Press P to carry on');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `You survived ${state.day - 1} ${state.day - 1 === 1 ? 'day' : 'days'} · ${scoreLabel(state.score)}`;
      OVER_LINES[1] = bestLabel(Math.max(best, state.day - 1)) + (Math.max(best, state.day - 1) === 1 ? ' day' : ' days');
      drawPanel('The night took you', OVER_LINES, 'Press Space or click to try again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
