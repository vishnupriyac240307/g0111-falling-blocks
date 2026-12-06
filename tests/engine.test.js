import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BUFFER_ROWS,
  COLS,
  SCORE_TABLE,
  SPECIAL_TYPES,
  TOTAL_ROWS,
} from '../src/engine/constants.js';
import { GameEngine } from '../src/engine/gameEngine.js';
import { computeStageHint } from '../src/engine/hintAdvisor.js';
import { getMatrixForRotation } from '../src/engine/pieces.js';

function fillCell(engine, row, col, type = 'I', extra = {}) {
  engine.grid[row][col] = {
    type,
    color: '#00f0ff',
    special: type === SPECIAL_TYPES.OBSTACLE || type === SPECIAL_TYPES.RAINBOW,
    ...extra,
  };
}

function makeTestPiece(type, x = 3, y = BUFFER_ROWS + 2) {
  return {
    type,
    rotation: 0,
    matrix: getMatrixForRotation(type, 0),
    x,
    y,
    special: Object.values(SPECIAL_TYPES).includes(type),
  };
}

test('Movement respects grid boundaries and occupied cells', () => {
  const engine = new GameEngine(1);
  engine.start();
  engine.activePiece = makeTestPiece('O', 0, BUFFER_ROWS + 4);

  assert.equal(engine.moveLeft(), false, 'Cannot move past left wall');
  assert.equal(engine.activePiece.x, 0);

  engine.activePiece.x = COLS - 2;
  assert.equal(engine.moveRight(), false, 'Cannot move past right wall');
  assert.equal(engine.activePiece.x, COLS - 2);

  // Place obstacle beside piece
  fillCell(engine, BUFFER_ROWS + 4, COLS - 3, 'J');
  assert.equal(engine.moveLeft(), false, 'Cannot overlap occupied cell');
});

test('Rotation uses SRS wall kicks and prevents invalid overlaps', () => {
  const engine = new GameEngine(1);
  engine.start();
  engine.activePiece = makeTestPiece('T', 0, BUFFER_ROWS + 5);

  const rotated = engine.rotateCW();
  assert.equal(rotated, true);
  assert.equal(engine.activePiece.rotation, 1);

  // Place T in rotation 3 (cols 0 & 1 occupied) flush against right wall (x = COLS - 2)
  // and rotate 3->0 to verify SRS left wall-kick [-1, 0]
  engine.activePiece.rotation = 3;
  engine.activePiece.matrix = getMatrixForRotation('T', 3);
  engine.activePiece.x = COLS - 2;
  assert.equal(engine.rotateCW(), true);
  assert.ok(engine.activePiece.x <= COLS - 3, 'Wall kick shifts piece inside bounds');
});

test('Single and multi-row clearing awards accurate points and combos', () => {
  const engine = new GameEngine(1);
  engine.start();

  // Fill bottom two rows except columns 0..3 so an I-piece completes both? No, 1x4 I-piece clears 1 row;
  // Let's fill bottom 2 rows except col 4 & 5, then drop O-piece into col 4..5 for a Double!
  const r1 = TOTAL_ROWS - 1;
  const r2 = TOTAL_ROWS - 2;
  for (let c = 0; c < COLS; c += 1) {
    if (c === 4 || c === 5) continue;
    fillCell(engine, r1, c, 'J');
    fillCell(engine, r2, c, 'L');
  }

  engine.activePiece = makeTestPiece('O', 4, BUFFER_ROWS + 1);
  engine.hardDrop();

  assert.equal(engine.rowsCleared, 2);
  assert.equal(engine.combo, 1);
  assert.ok(engine.score >= SCORE_TABLE.ROW_CLEAR[2]);

  // Verify grid rows above shifted down cleanly (bottom two rows now empty)
  for (let c = 0; c < COLS; c += 1) {
    assert.equal(engine.grid[r1][c], null);
    assert.equal(engine.grid[r2][c], null);
  }
});

test('Obstacle blocks prevent normal row clearing until destroyed by Bomb or Lightning', () => {
  const engine = new GameEngine(3);
  engine.start();

  // Clear initial grid and set up a row with 9 normal cells + 1 obstacle
  engine.grid = engine.grid.map((row) => row.map(() => null));
  const targetRow = TOTAL_ROWS - 1;
  for (let c = 0; c < COLS - 1; c += 1) {
    fillCell(engine, targetRow, c, 'I');
  }
  fillCell(engine, targetRow, COLS - 1, SPECIAL_TYPES.OBSTACLE);

  const clearedBefore = engine.clearFullRows();
  assert.equal(clearedBefore, 0, 'Row with Obstacle must not clear normally');
  assert.notEqual(engine.grid[targetRow][COLS - 1], null);

  // Drop a Lightning block directly down column COLS - 1
  engine.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, COLS - 1, BUFFER_ROWS);
  engine.hardDrop();

  assert.equal(engine.obstaclesDestroyed, 1);
  assert.equal(engine.grid[targetRow][COLS - 1], null, 'Lightning destroys Obstacle');
});

test('Bomb block blasts 13-cell radius, destroys obstacles, and triggers Chain Reaction with Rainbow', () => {
  const engine = new GameEngine(4);
  engine.start();
  engine.grid = engine.grid.map((row) => row.map(() => null));

  const r = TOTAL_ROWS - 1;
  fillCell(engine, r, 4, SPECIAL_TYPES.OBSTACLE);
  fillCell(engine, r, 6, SPECIAL_TYPES.RAINBOW, { rainbowLocked: true });
  fillCell(engine, r - 1, 4, 'T');

  // Bomb drops in col 5 and lands at bottom row r, directly adjacent to obstacle (r,4) and rainbow (r,6)
  engine.activePiece = makeTestPiece(SPECIAL_TYPES.BOMB, 5, BUFFER_ROWS);
  engine.hardDrop();

  assert.equal(engine.grid[r][4], null, 'Bomb destroyed adjacent obstacle');
  assert.equal(engine.grid[r][6], null, 'Bomb triggered adjacent rainbow cell');
  assert.equal(engine.obstaclesDestroyed, 1);
  assert.ok(engine.score >= SCORE_TABLE.CHAIN_REACTION);
});

test('Rainbow block bridges up to 3 gaps in landing row without obstacles', () => {
  const engine = new GameEngine(2);
  engine.start();

  const r = TOTAL_ROWS - 1;
  // Fill 7 cells (leaving 3 empty: cols 4, 5, 6; Rainbow lands on 4 leaving 2 gaps)
  for (let c = 0; c < COLS; c += 1) {
    if (c === 4 || c === 5 || c === 6) continue;
    fillCell(engine, r, c, 'S');
  }

  engine.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, 4, BUFFER_ROWS);
  engine.hardDrop();

  assert.equal(engine.rowsCleared, 1, 'Rainbow bridged remaining gaps and cleared the row');
  assert.ok(engine.score >= SCORE_TABLE.RAINBOW_SURGE);
});

test('Heavy block falls 2.2x faster than standard block', () => {
  const engine = new GameEngine(2);
  engine.start();

  engine.activePiece = makeTestPiece('T', 4, BUFFER_ROWS);
  const stdInterval = engine.getCurrentDropIntervalMs();

  engine.activePiece = makeTestPiece(SPECIAL_TYPES.HEAVY, 4, BUFFER_ROWS);
  const heavyInterval = engine.getCurrentDropIntervalMs();

  assert.ok(heavyInterval < stdInterval * 0.55, 'Heavy piece drops significantly faster');
});

test('Restricted placement zones block horizontal entry when active in Level 3', () => {
  const engine = new GameEngine(3);
  engine.start();

  engine.restrictedState = {
    phase: 'active',
    timerMs: 5000,
    columns: [0, 1],
    patternIndex: 1,
  };

  engine.activePiece = makeTestPiece('O', 2, BUFFER_ROWS + 3);
  assert.equal(engine.moveLeft(), false, 'Cannot enter active restricted column');
  assert.equal(engine.activePiece.x, 2);
});

test('Overflow detection triggers gameOver when stack reaches top boundary', () => {
  const engine = new GameEngine(1);
  engine.start();

  // Fill center spawn zone at BUFFER_ROWS
  for (let r = BUFFER_ROWS - 1; r < TOTAL_ROWS; r += 1) {
    fillCell(engine, r, 4, 'Z');
    fillCell(engine, r, 5, 'Z');
  }

  const spawned = engine.spawnNextPiece();
  assert.equal(spawned, false);
  assert.equal(engine.status, 'game_over');
});

test('Level 2 timer expiration triggers gameOver', () => {
  const engine = new GameEngine(2);
  engine.start();
  for (let i = 0; i < 1210; i += 1) {
    engine.update(100);
    if (engine.status === 'game_over') break;
  }
  assert.equal(engine.status, 'game_over');
});

test('All four levels can be completed to level_complete and final victory', () => {
  // Level 1: 6 rows
  const e1 = new GameEngine(1);
  e1.start();
  for (let i = 0; i < 6; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(e1, row, c, 'I');
    e1.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    e1.hardDrop();
    if (e1.status === 'level_complete') break;
  }
  assert.equal(e1.status, 'level_complete');

  // Level 2: 10 rows + 2500 score within 120s
  const e2 = new GameEngine(2);
  e2.start();
  for (let i = 0; i < 10; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(e2, row, c, 'T');
    e2.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    e2.hardDrop();
    if (e2.status === 'level_complete') break;
  }
  assert.equal(e2.status, 'level_complete');
  assert.ok(e2.score >= 2500);

  // Level 3: 12 rows + 6 obstacles + 5500 score
  const e3 = new GameEngine(3);
  e3.start();
  // Zap all obstacle columns with Lightning first
  for (const col of [1, 2, 4, 5, 7, 8]) {
    e3.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, col, BUFFER_ROWS);
    e3.hardDrop();
  }
  assert.equal(e3.obstaclesDestroyed, 6);
  for (let i = 0; i < 12; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(e3, row, c, 'L');
    e3.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    e3.hardDrop();
    if (e3.status === 'level_complete') break;
  }
  assert.equal(e3.status, 'level_complete');
  assert.ok(e3.score >= 5500);

  // Level 4: 16 rows + 8 obstacles + 10000 score -> victory
  const e4 = new GameEngine(4);
  e4.start();
  for (const col of [1, 2, 3, 6, 7, 8]) {
    e4.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, col, BUFFER_ROWS);
    e4.hardDrop();
  }
  assert.ok(e4.obstaclesDestroyed >= 8);
  for (let i = 0; i < 20; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(e4, row, c, 'U');
    e4.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    e4.hardDrop();
    if (e4.status === 'victory') break;
  }
  assert.equal(e4.status, 'victory');
  assert.ok(e4.score >= 10000);
});

test('Restart resets grid, score, combo, and restores initial obstacles cleanly', () => {
  const engine = new GameEngine(3);
  engine.start();
  engine.score = 4200;
  engine.rowsCleared = 5;
  engine.combo = 3;

  engine.loadLevel(3);
  engine.start();

  assert.equal(engine.score, 0);
  assert.equal(engine.rowsCleared, 0);
  assert.equal(engine.combo, 0);
  assert.equal(engine.countActiveObstacles(), 6);
  assert.equal(engine.status, 'playing');
});

test('Hint advisor detects row clears, obstacle targets, and leaves grid unmodified', () => {
  // 1. Standard piece row-clear clue
  const e1 = new GameEngine(1);
  e1.start();
  const bottomRow = TOTAL_ROWS - 1;
  for (let c = 0; c < COLS - 2; c += 1) {
    fillCell(e1, bottomRow, c, 'I');
    fillCell(e1, bottomRow - 1, c, 'J');
  }
  e1.activePiece = makeTestPiece('O', 0, BUFFER_ROWS + 1);
  const gridBefore = JSON.stringify(e1.grid);
  const stdHint = computeStageHint(e1);
  assert.equal(stdHint.headline, 'ROW CLEAR OPPORTUNITY');
  assert.equal(stdHint.target.col, COLS - 2);
  assert.equal(JSON.stringify(e1.grid), gridBefore, 'Hint computation must not mutate grid');

  // 2. Bomb targets column with obstacles in Level 3
  const e3 = new GameEngine(3);
  e3.start();
  e3.activePiece = makeTestPiece(SPECIAL_TYPES.BOMB, 0, BUFFER_ROWS);
  const bombHint = computeStageHint(e3);
  assert.equal(bombHint.headline, 'OBSTACLE BLAST TARGET');
  assert.equal(bombHint.target.kind, 'blast');
  assert.ok(bombHint.stageClue.includes('Obstacle'), 'Level 3 clue guides toward obstacle removal');

  // 3. Lightning targets column containing an obstacle
  e3.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, 0, BUFFER_ROWS);
  const boltHint = computeStageHint(e3);
  assert.equal(boltHint.headline, 'LIGHTNING BREAKER');
  assert.equal(boltHint.target.kind, 'column');
  assert.ok([1, 2, 4, 5, 7, 8].includes(boltHint.target.col));

  // 4. Rainbow detects <= 3 gap Prism Clear opportunity
  const e2 = new GameEngine(2);
  e2.start();
  for (let c = 0; c < COLS; c += 1) {
    if (c === 3 || c === 4) continue;
    fillCell(e2, TOTAL_ROWS - 1, c, 'T');
  }
  e2.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, 0, BUFFER_ROWS);
  const rainbowHint = computeStageHint(e2);
  assert.equal(rainbowHint.headline, 'PRISM CLEAR READY');
  assert.ok([3, 4].includes(rainbowHint.target.col));

  // 5. Engine events preserve event type ('rotate', 'hardDrop', 'land')
  e1.consumeEvents();
  e1.rotateCW();
  e1.hardDrop();
  const evTypes = e1.consumeEvents().map((ev) => ev.type);
  assert.ok(evTypes.includes('rotate'));
  assert.ok(evTypes.includes('hardDrop'));
  assert.ok(evTypes.includes('land'));
});
