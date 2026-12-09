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
import { analyzeGameOverDebrief, computeStageHint } from '../src/engine/hintAdvisor.js';
import { LEVELS, MAX_LEVEL } from '../src/engine/levels.js';
import { DEFAULT_KEY_BINDINGS, getHighestUnlockedLevel } from '../src/engine/storage.js';
import { getMatrixForRotation } from '../src/engine/pieces.js';
import { THEMES, getThemeConfig } from '../src/engine/themes.js';
import { ACHIEVEMENTS, evaluateNewAchievements } from '../src/engine/achievements.js';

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
  const engine = new GameEngine(5);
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
  const engine = new GameEngine(10);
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

test('Restricted placement zones block horizontal entry when active in Level 5', () => {
  const engine = new GameEngine(5);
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

test('Timed level expiration triggers gameOver on Level 3', () => {
  const engine = new GameEngine(3);
  engine.start();
  for (let i = 0; i < 1210; i += 1) {
    engine.update(100);
    if (engine.status === 'game_over') break;
  }
  assert.equal(engine.status, 'game_over');
});

test('All ten levels can be completed to level_complete (1-9) and final victory (10)', () => {
  assert.equal(LEVELS.length, 10);
  assert.equal(MAX_LEVEL, 10);

  for (const cfg of LEVELS) {
    const engine = new GameEngine(cfg.id);
    engine.start();

    // Clear all initial obstacles if the level has them
    if (cfg.initialObstacles.length > 0) {
      const uniqueCols = [...new Set(cfg.initialObstacles.map((o) => o.col))];
      for (const col of uniqueCols) {
        engine.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, col, BUFFER_ROWS);
        engine.hardDrop();
      }
      assert.ok(
        engine.obstaclesDestroyed >= cfg.objectives.obstacles,
        `Level ${cfg.id} obstacle target met`,
      );
    }

    // Complete rows + score objectives cleanly
    const maxLoops = cfg.objectives.rows + 25;
    for (let i = 0; i < maxLoops; i += 1) {
      if (engine.status === 'level_complete' || engine.status === 'victory') break;
      const row = TOTAL_ROWS - 1;
      for (let c = 0; c < COLS - 1; c += 1) {
        fillCell(engine, row, c, 'I');
      }
      engine.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
      engine.hardDrop();
    }

    const expectedStatus = cfg.id === MAX_LEVEL ? 'victory' : 'level_complete';
    assert.equal(engine.status, expectedStatus, `Level ${cfg.id} reaches ${expectedStatus}`);
    assert.ok(engine.rowsCleared >= cfg.objectives.rows, `Level ${cfg.id} rows met`);
    assert.ok(engine.score >= cfg.objectives.score, `Level ${cfg.id} score met`);
  }
});

test('Restart resets grid, score, combo, and restores initial obstacles cleanly', () => {
  const engine = new GameEngine(5);
  engine.start();
  engine.score = 4200;
  engine.rowsCleared = 5;
  engine.combo = 3;

  engine.loadLevel(5);
  engine.start();

  assert.equal(engine.score, 0);
  assert.equal(engine.rowsCleared, 0);
  assert.equal(engine.combo, 0);
  assert.equal(engine.countActiveObstacles(), 6);
  assert.equal(engine.status, 'playing');
});

test('Hint advisor detects row clears, obstacle targets, and leaves grid unmodified across levels', () => {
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

  // 2. Bomb targets column with obstacles in Level 5 (Chaos Grid)
  const e5 = new GameEngine(5);
  e5.start();
  e5.activePiece = makeTestPiece(SPECIAL_TYPES.BOMB, 0, BUFFER_ROWS);
  const bombHint = computeStageHint(e5);
  assert.equal(bombHint.headline, 'OBSTACLE BLAST TARGET');
  assert.equal(bombHint.target.kind, 'blast');
  assert.ok(bombHint.stageClue.includes('Obstacle'), 'Level 5 clue guides toward obstacle removal');

  // 3. Lightning targets column containing an obstacle
  e5.activePiece = makeTestPiece(SPECIAL_TYPES.LIGHTNING, 0, BUFFER_ROWS);
  const boltHint = computeStageHint(e5);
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

  // 5. All 10 levels return valid hints without errors
  for (const cfg of LEVELS) {
    const eng = new GameEngine(cfg.id);
    eng.start();
    const h = computeStageHint(eng);
    assert.ok(h && h.moveClue && h.stageClue, `Level ${cfg.id} produces valid hint`);
  }

  // 6. Engine events preserve event type ('rotate', 'hardDrop', 'land')
  e1.consumeEvents();
  e1.rotateCW();
  e1.hardDrop();
  const evTypes = e1.consumeEvents().map((ev) => ev.type);
  assert.ok(evTypes.includes('rotate'));
  assert.ok(evTypes.includes('hardDrop'));
  assert.ok(evTypes.includes('land'));
});

test('Hold pocket swaps cleanly once per turn and 3-piece queue stays populated', () => {
  const engine = new GameEngine(1);
  engine.start();
  assert.equal(engine.nextQueue.length, 3);
  const firstActive = engine.activePiece.type;
  const queuedFirst = engine.nextQueue[0];

  assert.equal(engine.holdPiece(), true);
  assert.equal(engine.holdType, firstActive);
  assert.equal(engine.activePiece.type, queuedFirst);
  assert.equal(engine.nextQueue.length, 3);
  assert.equal(engine.canHold, false);

  // Second hold before landing must be blocked
  assert.equal(engine.holdPiece(), false);

  // Landing unlocks hold again and swaps back
  engine.hardDrop();
  assert.equal(engine.canHold, true);
  const nextActive = engine.activePiece.type;
  assert.equal(engine.holdPiece(), true);
  assert.equal(engine.activePiece.type, firstActive);
  assert.equal(engine.holdType, nextActive);
});

test('Counter-clockwise and 180-degree rotations work with SRS kicks', () => {
  const engine = new GameEngine(1);
  engine.start();
  engine.activePiece = makeTestPiece('T', 0, BUFFER_ROWS + 4);

  assert.equal(engine.rotateCCW(), true);
  assert.equal(engine.activePiece.rotation, 3);

  assert.equal(engine.rotate180(), true);
  assert.equal(engine.activePiece.rotation, 1);

  // Wall kick test for CCW against right wall (rotation 3 -> 2 at x = COLS - 2)
  engine.activePiece.rotation = 3;
  engine.activePiece.matrix = getMatrixForRotation('T', 3);
  engine.activePiece.x = COLS - 2;
  assert.equal(engine.rotateCCW(), true);
  assert.equal(engine.activePiece.rotation, 2);
  assert.ok(engine.activePiece.x <= COLS - 3);
});

test('Endless survival mode scales waves without stopping at level_complete or victory', () => {
  const engine = new GameEngine(0);
  engine.start();
  assert.equal(engine.isEndless, true);
  assert.equal(engine.getEndlessWave(), 1);

  for (let i = 0; i < 16; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(engine, row, c, 'I');
    engine.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    engine.hardDrop();
  }

  assert.equal(engine.status, 'playing');
  assert.equal(engine.rowsCleared, 16);
  assert.equal(engine.getEndlessWave(), 3);
  const hint = computeStageHint(engine);
  assert.ok(hint.stageClue.includes('Wave 3'));
});

test('Stage star rating grades 1 to 3 stars based on score and combo', () => {
  const e1 = new GameEngine(1);
  e1.start();
  e1.rowsCleared = 6;
  e1.score = 600;
  e1.maxCombo = 1;
  assert.equal(e1.computeStageStars(), 1);

  e1.maxCombo = 2;
  e1.score = 1500;
  assert.equal(e1.computeStageStars(), 2);

  e1.maxCombo = 3;
  e1.score = 2600;
  assert.equal(e1.computeStageStars(), 3);
});

test('Strict progression helper unlocks stages sequentially based on completed levels', () => {
  assert.equal(getHighestUnlockedLevel({ completedLevels: [], settings: { strictProgression: false } }), MAX_LEVEL);
  assert.equal(getHighestUnlockedLevel({ completedLevels: [], settings: { strictProgression: true } }), 1);
  assert.equal(getHighestUnlockedLevel({ completedLevels: [1, 2, 3], settings: { strictProgression: true } }), 4);
  assert.equal(getHighestUnlockedLevel({ completedLevels: [10], settings: { strictProgression: true } }), MAX_LEVEL);
});

test('Hint budget limits hints to 3 per stage and awards +500 No-Hint Mastery bonus', () => {
  const eClean = new GameEngine(1);
  eClean.start();
  let masteryBonus = 0;
  for (let i = 0; i < 6; i += 1) {
    const row = TOTAL_ROWS - 1;
    for (let c = 0; c < COLS - 1; c += 1) fillCell(eClean, row, c, 'I');
    eClean.activePiece = makeTestPiece(SPECIAL_TYPES.RAINBOW, COLS - 1, BUFFER_ROWS);
    eClean.hardDrop();
  }
  const completeEv = eClean.consumeEvents().find((ev) => ev.type === 'levelComplete');
  masteryBonus = completeEv?.noHintBonus ?? 0;
  assert.equal(masteryBonus, 500);

  const eHinted = new GameEngine(1);
  eHinted.start();
  assert.equal(eHinted.consumeHint(), true);
  assert.equal(eHinted.consumeHint(), true);
  assert.equal(eHinted.consumeHint(), true);
  assert.equal(eHinted.consumeHint(), false);
  assert.equal(eHinted.hintsRemaining, 0);
});

test('Score summary formatting produces clean shareable text for stage and endless runs', () => {
  const snap = new GameEngine(2).getHudSnapshot();
  const stageLine = snap.isEndless
    ? `Endless Survival (Wave ${snap.endlessWave})`
    : `${snap.levelCode} – ${snap.levelName}`;
  assert.equal(stageLine, 'LVL 02 – Combo Ignition');
});

test('Default key bindings cover all 9 customizable gameplay actions', () => {
  const expected = ['left', 'right', 'down', 'rotate', 'rotateCCW', 'rotate180', 'hardDrop', 'hold', 'hint'];
  for (const action of expected) {
    assert.ok(typeof DEFAULT_KEY_BINDINGS[action] === 'string' && DEFAULT_KEY_BINDINGS[action].length > 0);
  }
});

test('Theme registry provides 5 visual themes with fallback to Neon Void', () => {
  assert.equal(THEMES.length, 5);
  const cyber = getThemeConfig('cyber-synth');
  assert.equal(cyber.id, 'cyber-synth');
  assert.ok(cyber.cssVars['--neon-cyan'] && cyber.canvas.boardBg);
  const fallback = getThemeConfig('unknown-theme');
  assert.equal(fallback.id, 'neon-void');
});

test('Hint advisor returns 2-step followUpClue and rotDelta for upcoming queue piece', () => {
  const engine = new GameEngine(1);
  engine.start();
  engine.activePiece = makeTestPiece('T', 3, BUFFER_ROWS + 1);
  engine.nextQueue = ['I', 'O', 'L'];
  const hint = computeStageHint(engine);
  assert.ok(hint?.target);
  assert.equal(typeof hint.target.rotDelta, 'number');
  assert.ok(hint.followUpClue.includes('Lookahead:'));
});

test('Snap assist alignActivePieceTo rotates and shifts active piece to recommended target', () => {
  const engine = new GameEngine(1);
  engine.start();
  engine.activePiece = makeTestPiece('T', 3, BUFFER_ROWS + 2);
  const moved = engine.alignActivePieceTo(1, 1);
  assert.equal(moved, true);
  assert.equal(engine.activePiece.x, 1);
  assert.equal(engine.activePiece.rotation, 1);
});

test('Game Over tactical debrief diagnoses empty hold pocket, buried gaps, and remaining obstacles', () => {
  const obsEngine = new GameEngine(4);
  obsEngine.start();
  const obsTip = analyzeGameOverDebrief(obsEngine);
  assert.ok(obsTip.includes('Obstacle Block(s)'));

  const holdEngine = new GameEngine(1);
  holdEngine.start();
  holdEngine.holdType = null;
  const holdTip = analyzeGameOverDebrief(holdEngine);
  assert.ok(holdTip.includes('Hold pocket'));
});

test('Achievement evaluator unlocks medals incrementally without duplicates', () => {
  assert.equal(ACHIEVEMENTS.length, 8);
  const save = {
    unlockedAchievements: [],
    completedLevels: [1],
    levelStars: { 1: 3 },
    endlessBestRows: 0,
    stats: { highestCombo: 3, obstaclesSmashed: 10, rainbowSurges: 0 },
  };
  const firstRun = evaluateNewAchievements(save, { noHintClear: true });
  const ids = firstRun.newlyUnlocked.map((m) => m.id);
  assert.ok(ids.includes('first-clear'));
  assert.ok(ids.includes('combo-3x'));
  assert.ok(ids.includes('demolition'));
  assert.ok(ids.includes('no-hint-pro'));

  save.unlockedAchievements = firstRun.unlockedIds;
  const secondRun = evaluateNewAchievements(save, { noHintClear: true });
  assert.equal(secondRun.newlyUnlocked.length, 0);
});
