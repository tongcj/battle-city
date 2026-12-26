"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  GRID, LEVELS, ENEMY_TYPES, parseLevel,
  isTankSolid, isBulletBlocking, rectsOverlap,
} = require("./game.js");

test("every stage is a 13x13 map with exactly one eagle base", () => {
  for (const level of LEVELS) {
    assert.equal(level.map.length, GRID, level.name);
    for (const row of level.map) assert.equal(row.length, GRID, `${level.name}: ${row}`);
    const parsed = parseLevel(level);
    assert.ok(parsed.base, level.name);
    assert.equal(parsed.base.y, GRID - 1, "base sits on the bottom row");
  }
});

test("the base is ringed by brick and the player spawn is clear", () => {
  for (const level of LEVELS) {
    const { grid, base, playerSpawn } = parseLevel(level);
    assert.equal(grid[base.y - 1][base.x], "B");
    assert.equal(grid[base.y][base.x - 1], "B");
    assert.equal(grid[base.y][base.x + 1], "B");
    const spawnTile = grid[Math.floor(playerSpawn.y / 32)][Math.floor(playerSpawn.x / 32)];
    assert.equal(spawnTile, ".");
  }
});

test("enemy spawn tiles are clear in every stage", () => {
  for (const level of LEVELS) {
    const { grid, enemySpawns } = parseLevel(level);
    for (const spot of enemySpawns) {
      assert.equal(grid[Math.floor(spot.y / 32)][Math.floor(spot.x / 32)], ".");
    }
  }
});

test("terrain rules match the classic game", () => {
  // Tanks are blocked by brick, steel, water, and the base.
  for (const tile of ["B", "S", "W", "E"]) assert.equal(isTankSolid(tile), true, tile);
  for (const tile of [".", "F"]) assert.equal(isTankSolid(tile), false, tile);
  // Bullets pass over water and through forest.
  for (const tile of ["B", "S", "E"]) assert.equal(isBulletBlocking(tile), true, tile);
  for (const tile of [".", "F", "W"]) assert.equal(isBulletBlocking(tile), false, tile);
});

test("every queued enemy type exists and stages get harder", () => {
  const totals = LEVELS.map((level) => {
    for (const type of level.enemies) assert.ok(ENEMY_TYPES[type], type);
    return level.enemies.length;
  });
  assert.deepEqual(totals, [10, 12, 14]);
});

test("rectangle overlap respects shrink", () => {
  const a = { x: 0, y: 0, w: 28, h: 28 };
  const touching = { x: 27, y: 0, w: 28, h: 28 };
  assert.equal(rectsOverlap(a, touching), true);
  assert.equal(rectsOverlap(a, touching, 1), false);
});
