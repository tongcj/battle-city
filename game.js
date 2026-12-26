"use strict";

/* Battle City — a browser tribute to the classic tank-defense game.
   Plain HTML/CSS/JavaScript, no dependencies, no copied assets:
   every tank, tile, and sound is drawn or synthesized in code. */

const TILE = 32;
const GRID = 13;
const WORLD = TILE * GRID; // 416
const TANK_SIZE = 28;

const DIRS = {
  up: { x: 0, y: -1, angle: 0 },
  right: { x: 1, y: 0, angle: Math.PI / 2 },
  down: { x: 0, y: 1, angle: Math.PI },
  left: { x: -1, y: 0, angle: -Math.PI / 2 },
};
const DIR_NAMES = Object.keys(DIRS);

/* Tile legend:
   . empty   B brick (destructible)   S steel (indestructible)
   W water (blocks tanks, not bullets)
   F forest (hides tanks)             E eagle base (defend it!) */
const LEVELS = [
  {
    name: "First Blood",
    enemies: ["basic", "basic", "fast", "basic", "basic", "power", "basic", "fast", "basic", "basic"],
    map: [
      ".............",
      ".BB.BB.BB.BB.",
      ".BB.BB.BB.BB.",
      ".BB.BB.BB.BB.",
      ".BB.BB.BB.BB.",
      "....BBBBB....",
      "SS.BB.B.BB.SS",
      "....BBBBB....",
      ".BB.BB.BB.BB.",
      ".BB.BB.BB.BB.",
      ".BB.......BB.",
      ".BB..BBB..BB.",
      ".....BEB.....",
    ],
  },
  {
    name: "River Crossing",
    enemies: ["basic", "fast", "basic", "power", "basic", "armor", "fast", "basic", "power", "fast", "armor", "basic"],
    map: [
      ".............",
      ".B..FF...B...",
      ".B..FF.B.BB..",
      ".BBB...B..B..",
      "....SS....B..",
      ".BB....WW....",
      ".BB.BB.WW.BB.",
      "....BB....BB.",
      ".FF.BB.SS....",
      ".FF....SS.BB.",
      ".BB.BBBBB.BB.",
      ".....BBB.....",
      ".....BEB.....",
    ],
  },
  {
    name: "Steel Fortress",
    enemies: ["fast", "basic", "power", "armor", "fast", "power", "basic", "armor", "fast", "basic", "power", "armor", "fast", "power"],
    map: [
      ".............",
      "..BB.S.S.BB..",
      "..BB...S..BB.",
      ".BBBB.B.BBBB.",
      "....B...B....",
      ".SS.B.WWW.B..",
      "....B.WWW.B..",
      ".FF...B...FF.",
      ".FF.BBBBB.FF.",
      "....B...B....",
      ".BB.B.S.B.BB.",
      ".BB..BBB..BB.",
      ".....BEB.....",
    ],
  },
];

const ENEMY_TYPES = {
  basic: { hp: 1, speed: 57, score: 100, color: "#9aa3ad", dark: "#5d6670", fireEvery: [1.9, 3.6] },
  fast: { hp: 1, speed: 90, score: 200, color: "#57b8a6", dark: "#2f7a6c", fireEvery: [1.6, 3.0] },
  power: { hp: 1, speed: 70, score: 300, color: "#e08a3c", dark: "#9c5a1e", fireEvery: [0.9, 1.9] },
  armor: { hp: 3, speed: 52, score: 400, color: "#c2504e", dark: "#7e2f2d", fireEvery: [1.5, 2.8] },
};

function parseLevel(level) {
  const grid = level.map.map((row) => row.split(""));
  let base = null;
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (grid[y][x] === "E") base = { x, y };
    }
  }
  return {
    grid,
    base,
    playerSpawn: { x: 4 * TILE + 2, y: 12 * TILE + 2 },
    enemySpawns: [
      { x: 0 * TILE + 2, y: 2 },
      { x: 6 * TILE + 2, y: 2 },
      { x: 12 * TILE + 2, y: 2 },
    ],
  };
}

function isTankSolid(tile) {
  return tile === "B" || tile === "S" || tile === "W" || tile === "E";
}

function isBulletBlocking(tile) {
  return tile === "B" || tile === "S" || tile === "E";
}

function rectsOverlap(a, b, shrink = 0) {
  return (
    a.x + shrink < b.x + b.w - shrink &&
    a.x + a.w - shrink > b.x + shrink &&
    a.y + shrink < b.y + b.h - shrink &&
    a.y + a.h - shrink > b.y + shrink
  );
}

/* ------------------------------------------------------------------ */
/* Browser game                                                        */
/* ------------------------------------------------------------------ */

function startBrowserGame() {
  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  if (typeof ctx.roundRect !== "function") {
    ctx.roundRect = function roundRect(x, y, w, h, r) {
      const rad = Math.min(r || 0, w / 2, h / 2);
      this.moveTo(x + rad, y);
      this.arcTo(x + w, y, x + w, y + h, rad);
      this.arcTo(x + w, y + h, x, y + h, rad);
      this.arcTo(x, y + h, x, y, rad);
      this.arcTo(x, y, x + w, y, rad);
      this.closePath();
      return this;
    };
  }
  const els = {
    stage: document.getElementById("stage"),
    score: document.getElementById("score"),
    best: document.getElementById("best"),
    lives: document.getElementById("lives"),
    enemies: document.getElementById("enemies"),
    overlay: document.getElementById("overlay"),
    overlayKicker: document.getElementById("overlay-kicker"),
    overlayTitle: document.getElementById("overlay-title"),
    overlayText: document.getElementById("overlay-text"),
    start: document.getElementById("start"),
    pause: document.getElementById("pause"),
    fire: document.getElementById("fire"),
    sound: document.getElementById("sound"),
  };

  const inWidget = Boolean(window.hatchWidget && window.hatchWidget.getState);
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (err) { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch (err) { /* optional */ } },
  };
  let best = 0;
  let soundOn = true;
  if (!inWidget) {
    best = Number(store.get("battle-city-best") || 0);
    soundOn = store.get("battle-city-sound") !== "off";
  } else {
    window.hatchWidget.getState({ best: 0 }).then((s) => {
      best = (s && s.best) || 0;
      updateHud();
    }).catch(() => {});
  }

  let state = null;
  let lastTime = performance.now();
  let shake = 0;
  let audioCtx = null;

  const keysHeld = []; // direction stack, last = current
  const touchHeld = [];
  let fireHeld = false;

  function saveBest() {
    if (state.score <= best) return;
    best = state.score;
    if (inWidget) {
      if (window.hatchWidget.setState) window.hatchWidget.setState({ best });
    } else {
      store.set("battle-city-best", String(best));
    }
  }

  /* ---------------- sound (synthesized, no audio files) ---------------- */
  function beep(freq, dur, type = "square", gain = 0.05, slideTo = null) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const amp = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      amp.gain.setValueAtTime(gain, t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(amp).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch (err) { /* sound is optional */ }
  }

  function noiseBurst(dur = 0.35, gain = 0.12) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t = audioCtx.currentTime;
      const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      const amp = audioCtx.createGain();
      amp.gain.value = gain;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      src.connect(filter).connect(amp).connect(audioCtx.destination);
      src.start(t);
    } catch (err) { /* sound is optional */ }
  }

  const sfx = {
    shoot: () => beep(880, 0.12, "square", 0.035, 220),
    enemyShoot: () => beep(520, 0.1, "square", 0.018, 180),
    brick: () => { noiseBurst(0.12, 0.06); beep(160, 0.08, "triangle", 0.05, 80); },
    steel: () => beep(1400, 0.07, "square", 0.03, 1100),
    explosion: () => noiseBurst(0.4, 0.14),
    bigExplosion: () => { noiseBurst(0.8, 0.18); beep(90, 0.7, "sawtooth", 0.06, 40); },
    stageClear: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.16, "square", 0.045), i * 130)),
    gameOver: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.28, "triangle", 0.06), i * 220)),
  };

  /* ---------------- game state ---------------- */
  function makeTank(x, y, dir, kind, type = null) {
    const spec = type ? ENEMY_TYPES[type] : null;
    return {
      x, y, w: TANK_SIZE, h: TANK_SIZE, dir, kind, type,
      hp: spec ? spec.hp : 1,
      speed: spec ? spec.speed : 118,
      cooldown: 0,
      thinkTimer: Math.random() * 0.6,
      fireTimer: spec ? 1 + Math.random() * 1.5 : 0,
      shield: kind === "player" ? 3 : 0,
      spawnIn: kind === "enemy" ? 0.8 : 0,
      tread: Math.random() * 8,
      moving: false,
      dead: false,
    };
  }

  function newGame() {
    state = {
      status: "ready", // ready | intro | playing | paused | stageclear | gameover | victory
      stageIndex: 0,
      score: 0,
      lives: 3,
      grid: [], base: null, baseAlive: true,
      player: null, enemies: [], bullets: [], particles: [], floaters: [],
      spawnQueue: [], spawnTimer: 0, spawnCursor: 0,
      introTimer: 0, clearTimer: 0, time: 0,
    };
    loadStage(0, false);
  }

  function loadStage(index, announce = true) {
    const level = LEVELS[index];
    const parsed = parseLevel(level);
    state.stageIndex = index;
    state.grid = parsed.grid;
    state.base = parsed.base;
    state.baseAlive = true;
    state.enemies = [];
    state.bullets = [];
    state.particles = [];
    state.floaters = [];
    state.spawnQueue = [...level.enemies];
    state.spawnTimer = 0.4;
    state.spawnCursor = Math.floor(Math.random() * 3);
    state.playerSpawn = parsed.playerSpawn;
    state.enemySpawns = parsed.enemySpawns;
    state.player = makeTank(parsed.playerSpawn.x, parsed.playerSpawn.y, "up", "player");
    if (announce) {
      state.status = "intro";
      state.introTimer = 1.7;
      showOverlay(`Stage ${index + 1}`, level.name, `${level.enemies.length} enemy tanks incoming. Protect the eagle.`, "Start stage");
    }
    updateHud();
  }

  function enemiesRemaining() {
    return state.spawnQueue.length + state.enemies.filter((e) => !e.dead).length;
  }

  function updateHud() {
    if (!state) return;
    els.stage.textContent = String(state.stageIndex + 1);
    els.score.textContent = String(state.score);
    els.best.textContent = String(Math.max(best, state.score));
    els.lives.textContent = String(Math.max(0, state.lives));
    els.enemies.textContent = String(enemiesRemaining());
    els.pause.textContent = state.status === "paused" ? "Resume" : "Pause";
  }

  function showOverlay(kicker, title, text, buttonText) {
    els.overlayKicker.textContent = kicker;
    els.overlayTitle.textContent = title;
    els.overlayText.textContent = text;
    if (buttonText) {
      els.start.textContent = buttonText;
      els.start.hidden = false;
    } else {
      els.start.hidden = true;
    }
    els.overlay.hidden = false;
  }

  function hideOverlay() { els.overlay.hidden = true; }

  /* ---------------- movement & collision ---------------- */
  function tileAtPx(px, py) {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) return "S";
    return state.grid[ty][tx];
  }

  function positionFree(tank, nx, ny) {
    if (nx < 0 || ny < 0 || nx + tank.w > WORLD || ny + tank.h > WORLD) return false;
    const x0 = Math.floor(nx / TILE);
    const x1 = Math.floor((nx + tank.w - 1) / TILE);
    const y0 = Math.floor(ny / TILE);
    const y1 = Math.floor((ny + tank.h - 1) / TILE);
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        if (isTankSolid(state.grid[ty][tx])) return false;
      }
    }
    const others = [state.player, ...state.enemies].filter((t) => t && t !== tank && !t.dead);
    const probe = { x: nx, y: ny, w: tank.w, h: tank.h };
    return !others.some((o) => rectsOverlap(probe, o, 1));
  }

  function tryMove(tank, dir, dt) {
    tank.moving = false;
    if (tank.dir !== dir) {
      // Lane assist: snap toward the nearest tile lane when turning,
      // so corners feel like the original instead of scraping walls.
      const vertical = dir === "up" || dir === "down";
      const axis = vertical ? "x" : "y";
      const snapped = Math.round((tank[axis] - 2) / TILE) * TILE + 2;
      if (Math.abs(snapped - tank[axis]) <= 13) {
        const nx = vertical ? snapped : tank.x;
        const ny = vertical ? tank.y : snapped;
        if (positionFree(tank, nx, ny)) { tank.x = nx; tank.y = ny; }
      }
      tank.dir = dir;
    }
    const d = DIRS[dir];
    let remaining = tank.speed * dt;
    while (remaining > 0) {
      const step = Math.min(2, remaining);
      const nx = tank.x + d.x * step;
      const ny = tank.y + d.y * step;
      if (!positionFree(tank, nx, ny)) return false;
      tank.x = nx;
      tank.y = ny;
      tank.moving = true;
      tank.tread += step;
      remaining -= step;
    }
    return true;
  }

  /* ---------------- combat ---------------- */
  function fire(tank) {
    if (tank.cooldown > 0 || tank.dead || tank.spawnIn > 0) return;
    const mine = state.bullets.filter((b) => b.owner === tank && !b.dead).length;
    const limit = tank.kind === "player" ? 2 : 1;
    if (mine >= limit) return;
    const d = DIRS[tank.dir];
    const cx = tank.x + tank.w / 2;
    const cy = tank.y + tank.h / 2;
    state.bullets.push({
      x: cx + d.x * (tank.w / 2) - 3,
      y: cy + d.y * (tank.h / 2) - 3,
      w: 6, h: 6,
      dir: tank.dir,
      speed: tank.kind === "player" ? 320 : 240,
      owner: tank,
      fromPlayer: tank.kind === "player",
      dead: false,
    });
    tank.cooldown = tank.kind === "player" ? 0.24 : 0.5;
    if (tank.kind === "player") sfx.shoot(); else sfx.enemyShoot();
    burst(cx + d.x * 18, cy + d.y * 18, 3, "#ffd98a", 60, 0.12);
  }

  function burst(x, y, count, color, speed = 130, life = 0.5, size = 3) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: life * (0.5 + Math.random()),
        maxLife: life,
        color: Array.isArray(color) ? color[i % color.length] : color,
        size: size * (0.6 + Math.random()),
      });
    }
  }

  function explodeTank(tank) {
    const cx = tank.x + tank.w / 2;
    const cy = tank.y + tank.h / 2;
    burst(cx, cy, 34, ["#ffb347", "#ff7847", "#ffe29a", "#8a8f98"], 170, 0.7, 4);
    shake = Math.max(shake, tank.kind === "player" ? 7 : 4);
    sfx.explosion();
  }

  function killEnemy(enemy) {
    enemy.dead = true;
    explodeTank(enemy);
    const points = ENEMY_TYPES[enemy.type].score;
    state.score += points;
    state.floaters.push({
      x: enemy.x + enemy.w / 2, y: enemy.y,
      text: String(points), life: 0.9,
    });
    saveBest();
    updateHud();
  }

  function killPlayer() {
    const player = state.player;
    explodeTank(player);
    state.lives -= 1;
    updateHud();
    if (state.lives <= 0) {
      gameOver("Your last tank is gone.");
      return;
    }
    state.player = makeTank(state.playerSpawn.x, state.playerSpawn.y, "up", "player");
    // Brief breathing room: clear enemy bullets near spawn.
    state.bullets = state.bullets.filter((b) => b.fromPlayer);
  }

  function gameOver(reason) {
    if (state.status === "gameover") return;
    state.status = "gameover";
    saveBest();
    sfx.gameOver();
    showOverlay("Game over", "The city has fallen", `${reason} Final score: ${state.score}.`, "Play again");
    updateHud();
  }

  function destroyBase() {
    if (!state.baseAlive) return;
    state.baseAlive = false;
    const bx = state.base.x * TILE + TILE / 2;
    const by = state.base.y * TILE + TILE / 2;
    burst(bx, by, 60, ["#ffb347", "#ff7847", "#ffe29a", "#c9ccd4"], 210, 1, 5);
    shake = 12;
    sfx.bigExplosion();
    setTimeout(() => gameOver("The eagle base was destroyed."), 650);
    state.status = "dying";
  }

  function bulletHitsTiles(bullet) {
    const x0 = Math.floor(bullet.x / TILE);
    const x1 = Math.floor((bullet.x + bullet.w - 1) / TILE);
    const y0 = Math.floor(bullet.y / TILE);
    const y1 = Math.floor((bullet.y + bullet.h - 1) / TILE);
    let blocked = false;
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        if (tx < 0 || ty < 0 || tx >= GRID || ty >= GRID) { blocked = true; continue; }
        const tile = state.grid[ty][tx];
        if (!isBulletBlocking(tile)) continue;
        blocked = true;
        if (tile === "B") {
          // Clear every brick tile inside a tank-width blast centred on
          // the bullet, so one shot opens a passage the tank can drive
          // through instead of leaving a half-brick lip.
          const vertical = bullet.dir === "up" || bullet.dir === "down";
          const cx = bullet.x + bullet.w / 2;
          const cy = bullet.y + bullet.h / 2;
          const blast = vertical
            ? { x: cx - 14, y: ty * TILE, w: 28, h: TILE }
            : { x: tx * TILE, y: cy - 14, w: TILE, h: 28 };
          const bx0 = Math.max(0, Math.floor(blast.x / TILE));
          const bx1 = Math.min(GRID - 1, Math.floor((blast.x + blast.w - 1) / TILE));
          const by0 = Math.max(0, Math.floor(blast.y / TILE));
          const by1 = Math.min(GRID - 1, Math.floor((blast.y + blast.h - 1) / TILE));
          for (let by = by0; by <= by1; by += 1) {
            for (let bx = bx0; bx <= bx1; bx += 1) {
              if (state.grid[by][bx] === "B") {
                state.grid[by][bx] = ".";
                burst(bx * TILE + TILE / 2, by * TILE + TILE / 2, 12, ["#c96f4a", "#a34d2c", "#e09a6b"], 120, 0.45, 3.5);
              }
            }
          }
          sfx.brick();
        } else if (tile === "S") {
          burst(bullet.x + 3, bullet.y + 3, 6, "#ffe9a8", 110, 0.25, 2);
          sfx.steel();
        } else if (tile === "E") {
          destroyBase();
        }
      }
    }
    return blocked;
  }

  function updateBullets(dt) {
    for (const bullet of state.bullets) {
      if (bullet.dead) continue;
      const d = DIRS[bullet.dir];
      let remaining = bullet.speed * dt;
      while (remaining > 0 && !bullet.dead) {
        const step = Math.min(4, remaining);
        bullet.x += d.x * step;
        bullet.y += d.y * step;
        remaining -= step;

        if (bullet.x < -6 || bullet.y < -6 || bullet.x > WORLD || bullet.y > WORLD) {
          bullet.dead = true;
          break;
        }
        if (bulletHitsTiles(bullet)) { bullet.dead = true; break; }

        // Opposing bullets cancel each other out.
        const rival = state.bullets.find((b) => b !== bullet && !b.dead && b.fromPlayer !== bullet.fromPlayer && rectsOverlap(bullet, b));
        if (rival) {
          bullet.dead = true;
          rival.dead = true;
          burst(bullet.x + 3, bullet.y + 3, 8, "#ffd98a", 100, 0.3, 2.5);
          break;
        }

        if (bullet.fromPlayer) {
          const target = state.enemies.find((e) => !e.dead && e.spawnIn <= 0 && rectsOverlap(bullet, e, 2));
          if (target) {
            bullet.dead = true;
            target.hp -= 1;
            if (target.hp <= 0) killEnemy(target);
            else {
              burst(bullet.x + 3, bullet.y + 3, 10, ["#ffb347", "#c9ccd4"], 130, 0.35, 3);
              sfx.steel();
            }
          }
        } else if (state.player && !state.player.dead && rectsOverlap(bullet, state.player, 2)) {
          bullet.dead = true;
          if (state.player.shield > 0) {
            burst(bullet.x + 3, bullet.y + 3, 8, "#9adcff", 110, 0.3, 2.5);
            sfx.steel();
          } else if (state.status === "playing") {
            killPlayer();
          }
        }
      }
    }
    state.bullets = state.bullets.filter((b) => !b.dead);
  }

  /* ---------------- enemy AI ---------------- */
  function chooseEnemyDirection(enemy) {
    const baseCx = state.base.x * TILE + TILE / 2;
    const cx = enemy.x + enemy.w / 2;
    const roll = Math.random();
    if (roll < 0.27) return "down";
    if (roll < 0.45) return cx < baseCx - 8 ? "right" : cx > baseCx + 8 ? "left" : "down";
    if (roll < 0.78 && state.player) {
      const py = state.player.y + state.player.h / 2;
      const ey = enemy.y + enemy.h / 2;
      return py > ey ? "down" : "up";
    }
    return DIR_NAMES[Math.floor(Math.random() * DIR_NAMES.length)];
  }

  function updateEnemy(enemy, dt) {
    if (enemy.spawnIn > 0) { enemy.spawnIn -= dt; return; }
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    enemy.thinkTimer -= dt;
    if (enemy.thinkTimer <= 0) {
      enemy.thinkTimer = 0.8 + Math.random() * 1.4;
      if (Math.random() < 0.4) enemy.dir = chooseEnemyDirection(enemy);
    }
    const moved = tryMove(enemy, enemy.dir, dt);
    if (!moved) {
      enemy.dir = chooseEnemyDirection(enemy);
      enemy.thinkTimer = 0.4 + Math.random() * 0.6;
    }
    enemy.fireTimer -= dt;
    if (enemy.fireTimer <= 0) {
      const spec = ENEMY_TYPES[enemy.type];
      enemy.fireTimer = spec.fireEvery[0] + Math.random() * (spec.fireEvery[1] - spec.fireEvery[0]);
      // Tanks that can see the player or the base shoot more eagerly.
      const alignedWithPlayer = state.player &&
        (Math.abs(enemy.x - state.player.x) < TILE || Math.abs(enemy.y - state.player.y) < TILE);
      if (alignedWithPlayer || Math.random() < 0.6) fire(enemy);
    }
  }

  function updateSpawning(dt) {
    const maxConcurrent = [3, 4, 5][state.stageIndex] || 4;
    const alive = state.enemies.filter((e) => !e.dead).length;
    state.spawnTimer -= dt;
    if (!state.spawnQueue.length || alive >= maxConcurrent || state.spawnTimer > 0) return;
    // Find a spawn point that isn't occupied.
    for (let i = 0; i < 3; i += 1) {
      const spot = state.enemySpawns[(state.spawnCursor + i) % 3];
      const probe = { x: spot.x, y: spot.y, w: TANK_SIZE, h: TANK_SIZE };
      const occupied = [state.player, ...state.enemies]
        .filter((t) => t && !t.dead)
        .some((t) => rectsOverlap(probe, t, 0));
      if (!occupied) {
        const type = state.spawnQueue.shift();
        state.enemies.push(makeTank(spot.x, spot.y, "down", "enemy", type));
        state.spawnCursor = (state.spawnCursor + i + 1) % 3;
        state.spawnTimer = 2.2;
        updateHud();
        return;
      }
    }
    state.spawnTimer = 0.5;
  }

  /* ---------------- main update ---------------- */
  function update(dt) {
    state.time += dt;
    shake = Math.max(0, shake - dt * 26);

    for (const p of state.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.floaters) { f.life -= dt; f.y -= 26 * dt; }
    state.floaters = state.floaters.filter((f) => f.life > 0);

    if (state.status === "intro") {
      state.introTimer -= dt;
      if (state.introTimer <= 0) {
        state.status = "playing";
        hideOverlay();
      }
      return;
    }
    if (state.status === "stageclear") {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) {
        if (state.stageIndex + 1 < LEVELS.length) loadStage(state.stageIndex + 1);
        else {
          state.status = "victory";
          saveBest();
          showOverlay("Victory", "The city stands!", `All three stages cleared. Final score: ${state.score}.`, "Play again");
        }
      }
      return;
    }
    if (state.status !== "playing" && state.status !== "dying") return;

    const player = state.player;
    if (player && state.status === "playing") {
      player.cooldown = Math.max(0, player.cooldown - dt);
      player.shield = Math.max(0, player.shield - dt);
      const dir = touchHeld[touchHeld.length - 1] || keysHeld[keysHeld.length - 1];
      if (dir) tryMove(player, dir, dt);
      else player.moving = false;
      if (fireHeld) fire(player);
    }

    updateSpawning(dt);
    for (const enemy of state.enemies) if (!enemy.dead) updateEnemy(enemy, dt);
    state.enemies = state.enemies.filter((e) => !e.dead);
    updateBullets(dt);

    if (state.status === "playing" && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      state.status = "stageclear";
      state.clearTimer = 2.2;
      const bonus = 500 * (state.stageIndex + 1);
      state.score += bonus;
      saveBest();
      sfx.stageClear();
      showOverlay(
        `Stage ${state.stageIndex + 1} clear`,
        state.stageIndex + 1 < LEVELS.length ? "Well defended" : "Final stage clear",
        `Stage bonus +${bonus}. Score: ${state.score}.`,
        "Continue",
      );
      updateHud();
    }
  }

  /* ---------------- drawing ---------------- */
  function drawTile(tile, tx, ty) {
    const x = tx * TILE;
    const y = ty * TILE;
    if (tile === "B") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, TILE, TILE);
      ctx.clip();
      ctx.fillStyle = "#8f4526";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#c96f4a";
      const bh = TILE / 4;
      for (let row = 0; row < 4; row += 1) {
        const offset = row % 2 ? TILE / 4 : 0;
        for (let col = -1; col < 3; col += 1) {
          ctx.fillRect(x + col * (TILE / 2) + offset + 1, y + row * bh + 1, TILE / 2 - 2, bh - 2);
        }
      }
      ctx.fillStyle = "rgba(255,220,190,0.16)";
      ctx.fillRect(x, y, TILE, 3);
      ctx.restore();
    } else if (tile === "S") {
      const grad = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
      grad.addColorStop(0, "#e8edf4");
      grad.addColorStop(0.5, "#aeb8c6");
      grad.addColorStop(1, "#7d8898");
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = "rgba(40,50,66,0.55)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 4.5, y + 4.5, TILE - 9, TILE - 9);
      ctx.fillStyle = "#5d6878";
      for (const [rx, ry] of [[7, 7], [TILE - 7, 7], [7, TILE - 7], [TILE - 7, TILE - 7]]) {
        ctx.beginPath();
        ctx.arc(x + rx, y + ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tile === "W") {
      ctx.fillStyle = "#14507e";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = "rgba(140,210,255,0.75)";
      ctx.lineWidth = 2;
      const wave = Math.sin(state.time * 2.4 + tx * 1.3 + ty) * 2;
      for (let row = 0; row < 3; row += 1) {
        const wy = y + 7 + row * 10;
        ctx.beginPath();
        ctx.moveTo(x + 3, wy + wave);
        ctx.quadraticCurveTo(x + 10, wy - 3 + wave, x + 16, wy + wave);
        ctx.quadraticCurveTo(x + 22, wy + 3 + wave, x + 29, wy + wave);
        ctx.stroke();
      }
    } else if (tile === "E") {
      drawBase(x, y);
    }
  }

  function drawBase(x, y) {
    ctx.save();
    ctx.translate(x + TILE / 2, y + TILE / 2);
    if (!state.baseAlive) {
      ctx.fillStyle = "#3a3f47";
      ctx.beginPath();
      ctx.moveTo(-12, 12); ctx.lineTo(-6, -2); ctx.lineTo(0, 6); ctx.lineTo(6, -6); ctx.lineTo(12, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    // Golden eagle emblem: wings, body, head, star.
    ctx.fillStyle = "#f2b33d";
    ctx.strokeStyle = "#8a5a10";
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 3, -2);
      ctx.quadraticCurveTo(side * 15, -11, side * 14, 1);
      ctx.quadraticCurveTo(side * 9, 0, side * 10, 6);
      ctx.quadraticCurveTo(side * 5, 4, side * 3, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, 3, 5.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -8, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.moveTo(0, -13.5);
    ctx.lineTo(1.6, -10.6);
    ctx.lineTo(4.8, -10.4);
    ctx.lineTo(2.4, -8.4);
    ctx.lineTo(3.1, -5.4);
    ctx.lineTo(0, -7.1);
    ctx.lineTo(-3.1, -5.4);
    ctx.lineTo(-2.4, -8.4);
    ctx.lineTo(-4.8, -10.4);
    ctx.lineTo(-1.6, -10.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawForest(tx, ty) {
    const x = tx * TILE;
    const y = ty * TILE;
    ctx.fillStyle = "rgba(18,64,32,0.92)";
    ctx.fillRect(x, y, TILE, TILE);
    const greens = ["#2e7d46", "#3f9e57", "#256b3a", "#57b06a"];
    let seed = tx * 31 + ty * 57;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.arc(x + 5 + rand() * (TILE - 10), y + 5 + rand() * (TILE - 10), 5 + rand() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTank(tank) {
    const cx = tank.x + tank.w / 2;
    const cy = tank.y + tank.h / 2;

    if (tank.spawnIn > 0) {
      // Classic spawn star.
      const r = 12 + Math.sin(state.time * 18) * 3;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.time * 4);
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const rad = i % 2 ? r * 0.45 : r;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    let body = "#e8c33c";
    let dark = "#9a7a14";
    if (tank.kind === "enemy") {
      const spec = ENEMY_TYPES[tank.type];
      body = spec.color;
      dark = spec.dark;
      if (tank.type === "armor") {
        body = ["#c2504e", "#d97b4a", "#e8c33c"][Math.max(0, tank.hp - 1)] || spec.color;
      }
    }

    ctx.save();
    ctx.translate(cx, cy);
    // Soft shadow.
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(1.5, 3, 15, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(DIRS[tank.dir].angle);

    // Treads.
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#22262e";
      ctx.beginPath();
      ctx.roundRect(side * 13 - 4.5, -14, 9, 28, 4);
      ctx.fill();
      ctx.fillStyle = "#4a5160";
      const offset = Math.floor(tank.tread / 4) % 2;
      for (let i = 0; i < 6; i += 1) {
        if ((i + offset) % 2 === 0) ctx.fillRect(side * 13 - 3.5, -12 + i * 4.4, 7, 2.2);
      }
    }
    // Hull.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-10, -12, 20, 25, 4);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-10, 7, 20, 6);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(-10, -12, 20, 4);
    // Barrel.
    ctx.fillStyle = dark;
    ctx.fillRect(-2.2, -19, 4.4, 13);
    ctx.fillStyle = body;
    ctx.fillRect(-3.2, -20, 6.4, 3.5);
    // Turret.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, -1, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, -1, 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (tank.kind === "player") {
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath();
      ctx.arc(0, -1, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (tank.shield > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(120,205,255,${0.55 + Math.sin(state.time * 10) * 0.3})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function draw() {
    const scale = canvas.width / WORLD;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    // Ground.
    ctx.fillStyle = "#11141d";
    ctx.fillRect(-16, -16, WORLD + 32, WORLD + 32);
    ctx.fillStyle = "rgba(255,255,255,0.025)";
    for (let ty = 0; ty < GRID; ty += 1) {
      for (let tx = 0; tx < GRID; tx += 1) {
        if ((tx + ty) % 2 === 0) ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }

    for (let ty = 0; ty < GRID; ty += 1) {
      for (let tx = 0; tx < GRID; tx += 1) {
        const tile = state.grid[ty][tx];
        if (tile !== "." && tile !== "F") drawTile(tile, tx, ty);
      }
    }

    for (const enemy of state.enemies) if (!enemy.dead) drawTank(enemy);
    if (state.player && state.status !== "gameover") drawTank(state.player);

    for (const bullet of state.bullets) {
      ctx.fillStyle = "#fff6da";
      ctx.beginPath();
      ctx.arc(bullet.x + 3, bullet.y + 3, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,190,80,0.55)";
      ctx.beginPath();
      ctx.arc(bullet.x + 3, bullet.y + 3, 5.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Forest sits above tanks, hiding whoever is inside.
    for (let ty = 0; ty < GRID; ty += 1) {
      for (let tx = 0; tx < GRID; tx += 1) {
        if (state.grid[ty][tx] === "F") drawForest(tx, ty);
      }
    }

    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const f of state.floaters) {
      ctx.globalAlpha = Math.min(1, f.life * 1.6);
      ctx.fillStyle = "#ffd98a";
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  let errorShown = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.033, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    try {
      if (state.status !== "paused") update(dt);
      draw();
    } catch (err) {
      if (!errorShown) {
        errorShown = true;
        showOverlay("Something broke", "The game hit an error", String(err && err.message || err), "Try again");
        state.status = "ready";
      }
    }
  }

  /* ---------------- controls ---------------- */
  function begin() {
    if (state.status === "ready") {
      loadStage(0, false);
      state.status = "playing";
      hideOverlay();
      updateHud();
    } else if (state.status === "gameover" || state.status === "victory") {
      newGame();
      loadStage(0, false);
      state.status = "playing";
      hideOverlay();
      updateHud();
    } else if (state.status === "intro" || state.status === "paused") {
      state.status = "playing";
      hideOverlay();
      updateHud();
    } else if (state.status === "stageclear") {
      state.clearTimer = 0;
      hideOverlay();
    }
  }

  function togglePause() {
    if (state.status === "playing") {
      state.status = "paused";
      showOverlay("Paused", "Holding position", "The enemy waits. Probably.", "Resume");
    } else if (state.status === "paused") {
      begin();
    }
    updateHud();
  }

  els.start.addEventListener("click", begin);
  els.start.addEventListener("pointerdown", (event) => { event.preventDefault(); begin(); });
  els.pause.addEventListener("click", togglePause);

  function syncSoundButton() {
    els.sound.textContent = soundOn ? "Sound on" : "Sound off";
    els.sound.setAttribute("aria-pressed", String(soundOn));
  }
  els.sound.addEventListener("click", () => {
    soundOn = !soundOn;
    if (!inWidget) store.set("battle-city-sound", soundOn ? "on" : "off");
    syncSoundButton();
    if (soundOn) beep(660, 0.1, "square", 0.04);
  });
  syncSoundButton();

  const KEY_DIRS = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    w: "up", s: "down", a: "left", d: "right",
    W: "up", S: "down", A: "left", D: "right",
  };

  document.addEventListener("keydown", (event) => {
    const dir = KEY_DIRS[event.key];
    if (dir) {
      event.preventDefault();
      if (!keysHeld.includes(dir)) keysHeld.push(dir);
    } else if (event.key === " " || event.key === "j" || event.key === "J") {
      event.preventDefault();
      fireHeld = true;
      if (state.status === "ready" || state.status === "gameover" || state.status === "victory") begin();
    } else if (event.key === "Enter") {
      if (state.status !== "playing") begin();
    } else if (event.key === "p" || event.key === "P" || event.key === "Escape") {
      togglePause();
    }
  });

  document.addEventListener("keyup", (event) => {
    const dir = KEY_DIRS[event.key];
    if (dir) {
      const i = keysHeld.indexOf(dir);
      if (i >= 0) keysHeld.splice(i, 1);
    } else if (event.key === " " || event.key === "j" || event.key === "J") {
      fireHeld = false;
    }
  });

  document.querySelectorAll("[data-dir]").forEach((button) => {
    const dir = button.dataset.dir;
    const press = (event) => {
      event.preventDefault();
      button.classList.add("active");
      if (!touchHeld.includes(dir)) touchHeld.push(dir);
      if (state.status === "ready") begin();
    };
    const release = (event) => {
      event.preventDefault();
      button.classList.remove("active");
      const i = touchHeld.indexOf(dir);
      if (i >= 0) touchHeld.splice(i, 1);
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerleave", release);
    button.addEventListener("contextmenu", (e) => e.preventDefault());
  });

  const firePress = (event) => {
    event.preventDefault();
    els.fire.classList.add("active");
    fireHeld = true;
    if (state.status === "ready") begin();
  };
  const fireRelease = (event) => {
    event.preventDefault();
    els.fire.classList.remove("active");
    fireHeld = false;
  };
  els.fire.addEventListener("pointerdown", firePress);
  els.fire.addEventListener("pointerup", fireRelease);
  els.fire.addEventListener("pointercancel", fireRelease);
  els.fire.addEventListener("pointerleave", fireRelease);
  els.fire.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.status === "playing") togglePause();
  });

  if (!inWidget && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }

  newGame();
  showOverlay("Stage 1", "Defend the eagle", "Blast enemy tanks before they reach your base. Brick can be destroyed; steel cannot.", "Start battle");
  updateHud();
  requestAnimationFrame(frame);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startBrowserGame);
  } else {
    startBrowserGame();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    TILE, GRID, WORLD, LEVELS, ENEMY_TYPES,
    parseLevel, isTankSolid, isBulletBlocking, rectsOverlap,
  };
}
