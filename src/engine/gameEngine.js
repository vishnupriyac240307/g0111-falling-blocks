import {
  BUFFER_ROWS,
  COLS,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
  PIECE_STYLES,
  SCORE_TABLE,
  SPECIAL_TYPES,
  TOTAL_ROWS,
  VISIBLE_ROWS,
} from './constants.js';
import { ENDLESS_CONFIG, getLevelConfig, MAX_LEVEL } from './levels.js';
import {
  getMatrixForRotation,
  getWallKicks,
  isSpecialPieceType,
  PieceGenerator,
} from './pieces.js';

export function createEmptyGrid() {
  return Array.from({ length: TOTAL_ROWS }, () => Array(COLS).fill(null));
}

export class GameEngine {
  constructor(levelNumber = 1, rng = Math.random) {
    this.rng = rng;
    this.events = [];
    this.loadLevel(levelNumber);
  }

  loadLevel(levelNumber, { endless = false } = {}) {
    this.isEndless = Boolean(endless) || levelNumber === 0;
    this.levelConfig = this.isEndless ? ENDLESS_CONFIG : getLevelConfig(levelNumber);
    this.level = this.levelConfig.id;
    this.grid = createEmptyGrid();
    this.generator = new PieceGenerator(this.levelConfig, this.rng);

    this.score = 0;
    this.rowsCleared = 0;
    this.obstaclesDestroyed = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.elapsedMs = 0;
    this.remainingMs =
      this.levelConfig.objectives.timeLimitSeconds > 0
        ? this.levelConfig.objectives.timeLimitSeconds * 1000
        : null;

    this.status = 'ready'; // 'ready' | 'playing' | 'paused' | 'level_complete' | 'victory' | 'game_over'
    this.gameOverReason = '';

    this.activePiece = null;
    this.nextQueue = [];
    this.holdType = null;
    this.canHold = true;
    this.hintsRemaining = 3;
    this.hintsUsed = 0;
    this.lastEndlessHintWave = 1;
    this.gravityAccumMs = 0;
    this.lockTimerMs = 0;
    this.lockResets = 0;
    this.softDropping = false;

    // Tutorial tracking for Level 1
    this.tutorialProgress = {
      moved: false,
      rotated: false,
      dropped: false,
      clearedRow: false,
    };

    // Dynamic hazards & speed modifiers
    this.surgeState = {
      active: false,
      timerMs: 0,
      cooldownMs: (this.levelConfig.speedSurge?.intervalSeconds ?? 999) * 1000,
      label: this.levelConfig.speedSurge?.label ?? '',
      multiplier: 1,
    };

    this.stormState = {
      phaseIndex: 0,
      phaseTimerMs: 0,
      phaseName: this.levelConfig.stormWaves?.phases[0]?.name ?? '',
      multiplier: this.levelConfig.stormWaves?.phases[0]?.multiplier ?? 1,
    };

    this.restrictedState = {
      phase: 'idle', // 'idle' | 'warning' | 'active'
      timerMs: (this.levelConfig.restrictedZones?.intervalSeconds ?? 999) * 1000,
      columns: [],
      patternIndex: 0,
    };

    // Seed initial obstacle blocks
    for (const obs of this.levelConfig.initialObstacles) {
      if (obs.row >= 0 && obs.row < TOTAL_ROWS && obs.col >= 0 && obs.col < COLS) {
        this.grid[obs.row][obs.col] = {
          type: SPECIAL_TYPES.OBSTACLE,
          color: PIECE_STYLES[SPECIAL_TYPES.OBSTACLE].color,
          special: true,
        };
      }
    }

    this.refillNextQueue();
    this.events = [];
  }

  get nextType() {
    return this.nextQueue[0] ?? null;
  }

  set nextType(val) {
    if (val === null || val === undefined) return;
    if (this.nextQueue.length === 0) {
      this.nextQueue = [val];
    } else {
      this.nextQueue[0] = val;
    }
  }

  consumeHint() {
    if (this.hintsRemaining <= 0) return false;
    this.hintsRemaining -= 1;
    this.hintsUsed += 1;
    return true;
  }

  grantEndlessWaveHintIfNeeded() {
    if (!this.isEndless) return;
    const wave = this.getEndlessWave();
    if (wave > this.lastEndlessHintWave) {
      this.lastEndlessHintWave = wave;
      this.hintsRemaining = Math.min(5, this.hintsRemaining + 1);
    }
  }

  getEndlessWave() {
    return 1 + Math.floor(this.rowsCleared / 8);
  }

  refillNextQueue() {
    if (this.isEndless) {
      this.generator.levelConfig = {
        ...this.levelConfig,
        allowComplexShapes: this.getEndlessWave() >= 3,
      };
    }
    const obstaclesCount = this.countActiveObstacles();
    while (this.nextQueue.length < 3) {
      this.nextQueue.push(this.generator.next(obstaclesCount));
    }
  }

  consumeNextType() {
    this.refillNextQueue();
    const next = this.nextQueue.shift();
    this.refillNextQueue();
    return next;
  }

  start() {
    if (this.status === 'ready') {
      this.status = 'playing';
      this.spawnNextPiece();
      this.emit('levelStart', { level: this.level });
    }
  }

  togglePause() {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.softDropping = false;
      this.emit('pause', { paused: true });
      return true;
    }
    if (this.status === 'paused') {
      this.status = 'playing';
      this.emit('pause', { paused: false });
      return true;
    }
    return false;
  }

  emit(type, payload = {}) {
    this.events.push({ ...payload, type });
  }

  consumeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  countActiveObstacles() {
    let count = 0;
    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (this.grid[r][c]?.type === SPECIAL_TYPES.OBSTACLE) {
          count += 1;
        }
      }
    }
    return count;
  }

  getComboMultiplier() {
    if (this.combo <= 1) return 1;
    return Math.min(5, 1 + (this.combo - 1) * 0.5);
  }

  getCurrentDropIntervalMs() {
    const cfg = this.levelConfig;
    const base = Math.max(
      cfg.minDropMs,
      cfg.baseDropMs - this.rowsCleared * cfg.speedStepMsPerRow,
    );

    let speedFactor = 1;
    if (this.surgeState.active) {
      speedFactor *= this.surgeState.multiplier;
    }
    if (cfg.stormWaves) {
      speedFactor *= this.stormState.multiplier;
    }
    if (this.activePiece?.type === SPECIAL_TYPES.HEAVY) {
      speedFactor *= 2.2;
    }

    const effective = Math.max(45, base / speedFactor);
    if (this.softDropping) {
      return Math.min(effective, 45);
    }
    return effective;
  }

  getSpeedDisplayFactor() {
    const baseMs = this.levelConfig.baseDropMs;
    const currentMs = Math.max(
      this.levelConfig.minDropMs,
      baseMs - this.rowsCleared * this.levelConfig.speedStepMsPerRow,
    );
    let factor = 850 / currentMs;
    if (this.surgeState.active) factor *= this.surgeState.multiplier;
    if (this.levelConfig.stormWaves) factor *= this.stormState.multiplier;
    if (this.activePiece?.type === SPECIAL_TYPES.HEAVY) factor *= 2.2;
    return Number(factor.toFixed(1));
  }

  getDangerLevel() {
    // 0 = safe, 1 = elevated, 2 = critical (top 4 visible rows occupied)
    for (let r = 0; r < BUFFER_ROWS + 4; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (this.grid[r][c]) {
          return r < BUFFER_ROWS + 2 ? 2 : 1;
        }
      }
    }
    return 0;
  }

  spawnNextPiece() {
    const type = this.consumeNextType();
    return this.spawnPieceOfType(type);
  }

  spawnPieceOfType(type) {
    const matrix = getMatrixForRotation(type, 0);
    const spawnX = Math.floor((COLS - matrix[0].length) / 2);
    // Spawn just above or inside buffer rows so visible row 0 is clear
    const spawnY = matrix.length === 1 ? BUFFER_ROWS : BUFFER_ROWS - 1;

    const piece = {
      type,
      rotation: 0,
      matrix,
      x: spawnX,
      y: spawnY,
      special: isSpecialPieceType(type),
    };

    if (!this.isValidPosition(piece.matrix, piece.x, piece.y, false)) {
      this.activePiece = null;
      this.triggerGameOver('Stack reached the top boundary!');
      return false;
    }

    this.activePiece = piece;
    this.gravityAccumMs = 0;
    this.lockTimerMs = 0;
    this.lockResets = 0;

    if (piece.special) {
      this.emit('specialSpawned', { specialType: piece.type });
    }
    return true;
  }

  holdPiece() {
    if (this.status !== 'playing' || !this.activePiece || !this.canHold) {
      return false;
    }
    const outgoingType = this.activePiece.type;
    const incomingType = this.holdType;
    this.holdType = outgoingType;
    this.canHold = false;
    this.softDropping = false;

    if (incomingType) {
      this.spawnPieceOfType(incomingType);
    } else {
      this.spawnNextPiece();
    }

    this.emit('hold', { heldType: outgoingType, activeType: this.activePiece?.type ?? null });
    return true;
  }

  isCellRestricted(col) {
    return (
      this.restrictedState.phase === 'active' &&
      this.restrictedState.columns.includes(col)
    );
  }

  isValidPosition(matrix, posX, posY, checkRestricted = true) {
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (!matrix[r][c]) continue;
        const boardX = posX + c;
        const boardY = posY + r;

        if (boardX < 0 || boardX >= COLS || boardY >= TOTAL_ROWS) {
          return false;
        }
        if (boardY < 0) {
          return false;
        }
        if (this.grid[boardY][boardX] !== null) {
          return false;
        }
        if (checkRestricted && this.isCellRestricted(boardX)) {
          return false;
        }
      }
    }
    return true;
  }

  isGrounded() {
    if (!this.activePiece) return false;
    return !this.isValidPosition(
      this.activePiece.matrix,
      this.activePiece.x,
      this.activePiece.y + 1,
      true,
    );
  }

  getGhostY() {
    if (!this.activePiece) return 0;
    let gy = this.activePiece.y;
    while (this.isValidPosition(this.activePiece.matrix, this.activePiece.x, gy + 1, true)) {
      gy += 1;
    }
    return gy;
  }

  moveHorizontal(deltaX) {
    if (this.status !== 'playing' || !this.activePiece) return false;
    const nx = this.activePiece.x + deltaX;
    if (this.isValidPosition(this.activePiece.matrix, nx, this.activePiece.y, true)) {
      this.activePiece.x = nx;
      this.tutorialProgress.moved = true;
      this.resetLockTimerOnAction();
      this.emit('move', { deltaX });
      return true;
    }
    return false;
  }

  moveLeft() {
    return this.moveHorizontal(-1);
  }

  moveRight() {
    return this.moveHorizontal(1);
  }

  rotateBySteps(steps) {
    if (this.status !== 'playing' || !this.activePiece) return false;
    const fromRot = this.activePiece.rotation;
    const toRot = (fromRot + steps) % 4;
    const rotatedMatrix = getMatrixForRotation(this.activePiece.type, toRot);
    const kicks = getWallKicks(this.activePiece.type, fromRot, toRot);

    for (const [kx, ky] of kicks) {
      const tx = this.activePiece.x + kx;
      const ty = this.activePiece.y + ky;
      if (this.isValidPosition(rotatedMatrix, tx, ty, true)) {
        this.activePiece.matrix = rotatedMatrix;
        this.activePiece.rotation = toRot;
        this.activePiece.x = tx;
        this.activePiece.y = ty;
        this.tutorialProgress.rotated = true;
        this.resetLockTimerOnAction();
        this.emit('rotate', { pieceType: this.activePiece.type });
        return true;
      }
    }
    return false;
  }

  rotateCW() {
    return this.rotateBySteps(1);
  }

  rotateCCW() {
    return this.rotateBySteps(3);
  }

  rotate180() {
    return this.rotateBySteps(2);
  }

  alignActivePieceTo(targetX, rotDelta = 0) {
    if (this.status !== 'playing' || !this.activePiece) return false;
    if (rotDelta > 0) {
      this.rotateBySteps(rotDelta);
    }
    if (
      typeof targetX === 'number' &&
      this.isValidPosition(this.activePiece.matrix, targetX, this.activePiece.y, true)
    ) {
      this.activePiece.x = targetX;
      this.resetLockTimerOnAction();
      this.emit('move', { deltaX: 0 });
      return true;
    }
    return false;
  }

  softDropStep() {
    if (this.status !== 'playing' || !this.activePiece) return false;
    if (
      this.isValidPosition(
        this.activePiece.matrix,
        this.activePiece.x,
        this.activePiece.y + 1,
        true,
      )
    ) {
      this.activePiece.y += 1;
      this.score += SCORE_TABLE.SOFT_DROP_CELL;
      this.gravityAccumMs = 0;
      return true;
    }
    return false;
  }

  setSoftDrop(enabled) {
    if (this.status !== 'playing') {
      this.softDropping = false;
      return;
    }
    this.softDropping = Boolean(enabled);
  }

  hardDrop() {
    if (this.status !== 'playing' || !this.activePiece) return 0;
    const startY = this.activePiece.y;
    let droppedCells = 0;
    while (
      this.isValidPosition(
        this.activePiece.matrix,
        this.activePiece.x,
        this.activePiece.y + 1,
        true,
      )
    ) {
      this.activePiece.y += 1;
      droppedCells += 1;
    }
    if (droppedCells > 0) {
      this.score += droppedCells * SCORE_TABLE.HARD_DROP_CELL;
    }
    this.tutorialProgress.dropped = true;
    this.emit('hardDrop', {
      cells: droppedCells,
      startY,
      x: this.activePiece.x,
      y: this.activePiece.y,
      matrix: this.activePiece.matrix,
      pieceType: this.activePiece.type,
    });
    this.lockActivePiece();
    return droppedCells;
  }

  resetLockTimerOnAction() {
    if (this.isGrounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimerMs = 0;
      this.lockResets += 1;
    }
  }

  lockActivePiece() {
    if (!this.activePiece) return;
    const piece = this.activePiece;
    const style = PIECE_STYLES[piece.type];
    const placedCells = [];
    let anyVisible = false;

    for (let r = 0; r < piece.matrix.length; r += 1) {
      for (let c = 0; c < piece.matrix[r].length; c += 1) {
        if (!piece.matrix[r][c]) continue;
        const gx = piece.x + c;
        const gy = piece.y + r;
        if (gy >= BUFFER_ROWS) anyVisible = true;
        if (gy >= 0 && gy < TOTAL_ROWS && gx >= 0 && gx < COLS) {
          this.grid[gy][gx] = {
            type: piece.type,
            color: style.color,
            special: piece.special,
            rainbowLocked: piece.type === SPECIAL_TYPES.RAINBOW,
          };
          placedCells.push({ row: gy, col: gx });
        }
      }
    }

    this.activePiece = null;
    this.softDropping = false;
    this.canHold = true;

    // Top-out if piece settled completely in the hidden buffer zone
    if (!anyVisible) {
      this.triggerGameOver('Stack overflowed above the arena!');
      return;
    }

    this.emit('land', { pieceType: piece.type, cells: placedCells });

    // Resolve Special Piece abilities on impact
    let specialClearedRow = false;
    let specialClearedAnything = false;

    if (piece.type === SPECIAL_TYPES.BOMB && placedCells.length > 0) {
      const origin = placedCells[0];
      specialClearedAnything = this.detonateBomb(origin.row, origin.col);
    } else if (piece.type === SPECIAL_TYPES.LIGHTNING && placedCells.length > 0) {
      const origin = placedCells[0];
      specialClearedAnything = this.triggerLightning(origin.col, origin.row);
    } else if (piece.type === SPECIAL_TYPES.RAINBOW && placedCells.length > 0) {
      const origin = placedCells[0];
      specialClearedRow = this.triggerRainbow(origin.row, origin.col);
    } else if (piece.type === SPECIAL_TYPES.HEAVY) {
      this.score += SCORE_TABLE.HEAVY_LAND;
      this.emit('heavyLand', {
        cells: placedCells,
        bonus: SCORE_TABLE.HEAVY_LAND,
      });
    }

    // Standard full-row check
    const standardCleared = this.clearFullRows();

    // Update combo state
    if (standardCleared > 0 || specialClearedRow) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.tutorialProgress.clearedRow = true;
      if (this.combo >= 2) {
        this.emit('combo', {
          combo: this.combo,
          multiplier: this.getComboMultiplier(),
        });
      }
    } else if (!specialClearedAnything) {
      this.combo = 0;
    }

    // Check if level objectives are now complete
    if (this.checkLevelObjectives()) {
      return;
    }

    // Otherwise spawn next piece
    this.spawnNextPiece();
  }

  detonateBomb(centerRow, centerCol) {
    const clearedCells = [];
    let obstaclesBroken = 0;
    let chainReaction = false;

    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        // 3x3 core + orthogonal 2-step diamond (13 cells total)
        const inCore = Math.abs(dr) <= 1 && Math.abs(dc) <= 1;
        const inDiamond = Math.abs(dr) + Math.abs(dc) <= 2;
        if (!inCore && !inDiamond) continue;

        const r = centerRow + dr;
        const c = centerCol + dc;
        if (r < 0 || r >= TOTAL_ROWS || c < 0 || c >= COLS) continue;

        const cell = this.grid[r][c];
        if (!cell) continue;

        if (cell.type === SPECIAL_TYPES.OBSTACLE) {
          obstaclesBroken += 1;
        }
        if (cell.rainbowLocked) {
          chainReaction = true;
        }
        clearedCells.push({ row: r, col: c, color: cell.color, type: cell.type });
        this.grid[r][c] = null;
      }
    }

    // Ensure bomb cell itself is removed even if somehow missed
    if (this.grid[centerRow]?.[centerCol]) {
      this.grid[centerRow][centerCol] = null;
    }

    this.obstaclesDestroyed += obstaclesBroken;
    const mult = this.getComboMultiplier();
    let points =
      Math.round((SCORE_TABLE.BOMB_DETONATION + clearedCells.length * SCORE_TABLE.BOMB_CELL) * mult) +
      obstaclesBroken * SCORE_TABLE.OBSTACLE_DESTROYED;

    if (chainReaction) {
      points += SCORE_TABLE.CHAIN_REACTION;
      this.emit('chainReaction', { row: centerRow, col: centerCol, bonus: SCORE_TABLE.CHAIN_REACTION });
    }

    this.score += points;
    this.emit('bombExplode', {
      row: centerRow,
      col: centerCol,
      clearedCells,
      obstaclesBroken,
      points,
    });

    return clearedCells.length > 0;
  }

  triggerLightning(col, impactRow) {
    const clearedCells = [];
    let obstaclesBroken = 0;
    let chainReaction = false;

    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      const cell = this.grid[r][col];
      if (!cell) continue;
      if (cell.type === SPECIAL_TYPES.OBSTACLE) {
        obstaclesBroken += 1;
      }
      if (cell.rainbowLocked) {
        chainReaction = true;
      }
      clearedCells.push({ row: r, col, color: cell.color, type: cell.type });
      this.grid[r][col] = null;
    }

    this.obstaclesDestroyed += obstaclesBroken;
    const mult = this.getComboMultiplier();
    let points =
      Math.round((SCORE_TABLE.LIGHTNING_STRIKE + clearedCells.length * SCORE_TABLE.LIGHTNING_CELL) * mult) +
      obstaclesBroken * SCORE_TABLE.OBSTACLE_DESTROYED;

    if (chainReaction) {
      points += SCORE_TABLE.CHAIN_REACTION;
      this.emit('chainReaction', { row: impactRow, col, bonus: SCORE_TABLE.CHAIN_REACTION });
    }

    this.score += points;
    this.emit('lightningStrike', {
      col,
      impactRow,
      clearedCells,
      obstaclesBroken,
      points,
    });

    return clearedCells.length > 0;
  }

  triggerRainbow(row, col) {
    const emptyCols = [];
    let hasObstacle = false;
    for (let c = 0; c < COLS; c += 1) {
      const cell = this.grid[row][c];
      if (!cell) {
        emptyCols.push(c);
      } else if (cell.type === SPECIAL_TYPES.OBSTACLE) {
        hasObstacle = true;
      }
    }

    // Limited special effect: bridges up to 3 gaps in the landing row (if no Obstacle blocks it)
    if (!hasObstacle && emptyCols.length <= 3) {
      const clearedRowSnapshot = [];
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[row][c];
        clearedRowSnapshot.push({
          row,
          col: c,
          color: cell?.color ?? '#ffffff',
          bridged: !cell,
        });
      }

      // Remove that row and drop above rows down
      this.grid.splice(row, 1);
      this.grid.unshift(Array(COLS).fill(null));

      this.rowsCleared += 1;
      this.grantEndlessWaveHintIfNeeded();
      const mult = this.getComboMultiplier();
      const points = Math.round(SCORE_TABLE.RAINBOW_SURGE * mult);
      this.score += points;

      this.emit('rainbowSurge', {
        row,
        col,
        bridgedCols: emptyCols,
        clearedCells: clearedRowSnapshot,
        points,
      });
      return true;
    }

    // Otherwise remains as a Prismatic Bonus cell
    this.score += SCORE_TABLE.RAINBOW_LOCK;
    this.emit('rainbowLock', {
      row,
      col,
      gaps: emptyCols.length,
      hasObstacle,
      points: SCORE_TABLE.RAINBOW_LOCK,
    });
    return false;
  }

  clearFullRows() {
    const fullRowIndices = [];
    let blockedNearMiss = false;

    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      let emptyCount = 0;
      let hasObstacle = false;
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[r][c];
        if (!cell) {
          emptyCount += 1;
        } else if (cell.type === SPECIAL_TYPES.OBSTACLE) {
          hasObstacle = true;
        }
      }

      if (emptyCount === 0 && !hasObstacle) {
        fullRowIndices.push(r);
      } else if (emptyCount === 0 && hasObstacle) {
        blockedNearMiss = true;
      }
    }

    if (blockedNearMiss) {
      this.emit('obstacleBlocked', {});
    }

    if (fullRowIndices.length === 0) {
      return 0;
    }

    const clearedCells = [];
    let rainbowBonusCount = 0;

    for (const r of fullRowIndices) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[r][c];
        if (cell?.rainbowLocked) {
          rainbowBonusCount += 1;
        }
        clearedCells.push({
          row: r,
          col: c,
          color: cell?.color ?? '#00f0ff',
        });
      }
    }

    // Remove full rows from bottom to top or filter + prepend
    const fullSet = new Set(fullRowIndices);
    const remainingRows = this.grid.filter((_, idx) => !fullSet.has(idx));
    while (remainingRows.length < TOTAL_ROWS) {
      remainingRows.unshift(Array(COLS).fill(null));
    }
    this.grid = remainingRows;

    const count = fullRowIndices.length;
    this.rowsCleared += count;
    this.grantEndlessWaveHintIfNeeded();

    const nextMult = Math.min(5, 1 + this.combo * 0.5);
    const basePoints = SCORE_TABLE.ROW_CLEAR[Math.min(count, 4)] ?? count * 250;
    const rainbowExtra = rainbowBonusCount * 250;
    const points = Math.round((basePoints + rainbowExtra) * nextMult);
    this.score += points;

    this.emit('rowsCleared', {
      rows: fullRowIndices,
      count,
      clearedCells,
      points,
      rainbowExtra,
    });

    return count;
  }

  computeStageStars() {
    if (this.isEndless) return 0;
    const obj = this.levelConfig.objectives;
    const twoStarScore = Math.max(Math.round(obj.score * 1.3), obj.rows * 220 + obj.obstacles * 180);
    const threeStarScore = Math.max(Math.round(obj.score * 1.65), obj.rows * 320 + obj.obstacles * 280);

    let stars = 1;
    if (this.score >= twoStarScore || this.maxCombo >= 2) {
      stars = 2;
    }
    if (
      stars === 2 &&
      (this.score >= threeStarScore ||
        this.maxCombo >= 3 ||
        (this.remainingMs !== null && this.remainingMs >= 25000))
    ) {
      stars = 3;
    }
    return stars;
  }

  checkLevelObjectives() {
    if (this.isEndless) return false;
    const obj = this.levelConfig.objectives;
    const rowsOk = this.rowsCleared >= obj.rows;
    const scoreOk = this.score >= obj.score;
    const obstaclesOk = this.obstaclesDestroyed >= obj.obstacles;

    if (rowsOk && scoreOk && obstaclesOk) {
      const noHintBonus = this.hintsUsed === 0 ? 500 : 0;
      this.score += this.levelConfig.completionBonus + noHintBonus;
      const stars = this.computeStageStars();
      if (this.level === MAX_LEVEL) {
        this.status = 'victory';
        this.emit('victory', {
          level: this.level,
          score: this.score,
          bonus: this.levelConfig.completionBonus,
          noHintBonus,
          stars,
        });
      } else {
        this.status = 'level_complete';
        this.emit('levelComplete', {
          level: this.level,
          score: this.score,
          bonus: this.levelConfig.completionBonus,
          noHintBonus,
          stars,
        });
      }
      return true;
    }
    return false;
  }

  triggerGameOver(reason) {
    if (this.status === 'game_over') return;
    this.status = 'game_over';
    this.gameOverReason = reason;
    this.softDropping = false;
    this.emit('gameOver', { reason, score: this.score, level: this.level });
  }

  update(dtMs) {
    if (this.status !== 'playing') return;

    const clampedDt = Math.min(dtMs, 100);
    this.elapsedMs += clampedDt;

    // Level 2 countdown timer
    if (this.remainingMs !== null) {
      this.remainingMs = Math.max(0, this.remainingMs - clampedDt);
      if (this.remainingMs <= 0) {
        this.triggerGameOver('Time expired before targets were met!');
        return;
      }
    }

    // Update temporary Speed Surges (Level 2 & 3)
    this.updateSpeedSurge(clampedDt);

    // Update dynamic Storm Waves (Level 4)
    this.updateStormWaves(clampedDt);

    // Update Restricted Placement Zones (Level 3 & 4)
    this.updateRestrictedZones(clampedDt);

    if (!this.activePiece) return;

    // Gravity & Lock Delay
    if (this.isGrounded()) {
      this.lockTimerMs += clampedDt;
      if (this.lockTimerMs >= LOCK_DELAY_MS) {
        this.lockActivePiece();
      }
    } else {
      this.lockTimerMs = 0;
      const dropInterval = this.getCurrentDropIntervalMs();
      this.gravityAccumMs += clampedDt;
      while (this.gravityAccumMs >= dropInterval && this.activePiece && !this.isGrounded()) {
        this.gravityAccumMs -= dropInterval;
        this.activePiece.y += 1;
        if (this.softDropping) {
          this.score += SCORE_TABLE.SOFT_DROP_CELL;
        }
      }
    }
  }

  updateSpeedSurge(dtMs) {
    const cfg = this.levelConfig.speedSurge;
    if (!cfg) return;

    if (this.surgeState.active) {
      this.surgeState.timerMs -= dtMs;
      if (this.surgeState.timerMs <= 0) {
        this.surgeState.active = false;
        this.surgeState.multiplier = 1;
        this.surgeState.cooldownMs = cfg.intervalSeconds * 1000;
        this.emit('surgeEnd', {});
      }
    } else {
      this.surgeState.cooldownMs -= dtMs;
      if (this.surgeState.cooldownMs <= 0) {
        this.surgeState.active = true;
        this.surgeState.timerMs = cfg.durationSeconds * 1000;
        this.surgeState.multiplier = cfg.multiplier;
        this.emit('surgeStart', { label: cfg.label, multiplier: cfg.multiplier });
      }
    }
  }

  updateStormWaves(dtMs) {
    const waves = this.levelConfig.stormWaves;
    if (!waves) return;

    this.stormState.phaseTimerMs += dtMs;
    const currentPhase = waves.phases[this.stormState.phaseIndex];
    if (this.stormState.phaseTimerMs >= currentPhase.duration * 1000) {
      this.stormState.phaseTimerMs = 0;
      this.stormState.phaseIndex = (this.stormState.phaseIndex + 1) % waves.phases.length;
      const nextPhase = waves.phases[this.stormState.phaseIndex];
      this.stormState.phaseName = nextPhase.name;
      this.stormState.multiplier = nextPhase.multiplier;
      this.emit('stormPhaseChange', {
        name: nextPhase.name,
        multiplier: nextPhase.multiplier,
      });
    }
  }

  updateRestrictedZones(dtMs) {
    const rz = this.levelConfig.restrictedZones;
    if (!rz) return;

    this.restrictedState.timerMs -= dtMs;

    if (this.restrictedState.phase === 'idle' && this.restrictedState.timerMs <= 0) {
      const pattern = rz.columnPatterns[this.restrictedState.patternIndex % rz.columnPatterns.length];
      this.restrictedState.patternIndex += 1;
      this.restrictedState.columns = [...pattern];
      this.restrictedState.phase = 'warning';
      this.restrictedState.timerMs = rz.warningSeconds * 1000;
      this.emit('restrictedWarning', { columns: this.restrictedState.columns });
    } else if (this.restrictedState.phase === 'warning' && this.restrictedState.timerMs <= 0) {
      // Wait cleanly if active piece currently overlaps the restricted columns
      if (!this.doesActivePieceOverlapColumns(this.restrictedState.columns)) {
        this.restrictedState.phase = 'active';
        this.restrictedState.timerMs = rz.activeSeconds * 1000;
        this.emit('restrictedActive', { columns: this.restrictedState.columns });
      }
    } else if (this.restrictedState.phase === 'active' && this.restrictedState.timerMs <= 0) {
      this.restrictedState.phase = 'idle';
      this.restrictedState.columns = [];
      this.restrictedState.timerMs = rz.intervalSeconds * 1000;
      this.emit('restrictedClear', {});
    }
  }

  doesActivePieceOverlapColumns(columns) {
    if (!this.activePiece) return false;
    const colSet = new Set(columns);
    const { matrix, x } = this.activePiece;
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (matrix[r][c] && colSet.has(x + c)) {
          return true;
        }
      }
    }
    return false;
  }

  getHudSnapshot() {
    const obj = this.levelConfig.objectives;
    return {
      level: this.level,
      levelCode: this.levelConfig.code,
      levelName: this.levelConfig.name,
      difficulty: this.levelConfig.difficulty,
      status: this.status,
      score: this.score,
      rowsCleared: this.rowsCleared,
      targetRows: obj.rows,
      targetScore: obj.score,
      obstaclesDestroyed: this.obstaclesDestroyed,
      targetObstacles: obj.obstacles,
      activeObstacles: this.countActiveObstacles(),
      remainingMs: this.remainingMs,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboMultiplier: this.getComboMultiplier(),
      speedFactor: this.getSpeedDisplayFactor(),
      nextType: this.nextType,
      nextQueue: [...this.nextQueue],
      holdType: this.holdType,
      canHold: this.canHold,
      hintsRemaining: this.hintsRemaining,
      hintsUsed: this.hintsUsed,
      isEndless: this.isEndless,
      endlessWave: this.isEndless ? this.getEndlessWave() : 0,
      activeType: this.activePiece?.type ?? null,
      surgeActive: this.surgeState.active,
      surgeLabel: this.surgeState.label,
      stormPhase: this.stormState.phaseName,
      restrictedPhase: this.restrictedState.phase,
      restrictedColumns: [...this.restrictedState.columns],
      dangerLevel: this.getDangerLevel(),
      tutorialProgress: { ...this.tutorialProgress },
    };
  }
}

export { BUFFER_ROWS, COLS, TOTAL_ROWS, VISIBLE_ROWS };
