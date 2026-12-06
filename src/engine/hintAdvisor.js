import { BUFFER_ROWS, COLS, PIECE_STYLES, SPECIAL_TYPES, TOTAL_ROWS } from './constants.js';
import { getMatrixForRotation } from './pieces.js';

function getLandingY(engine, matrix, x, startY) {
  let y = startY;
  while (engine.isValidPosition(matrix, x, y + 1, true)) {
    y += 1;
  }
  return y;
}

function getObstacleColumns(grid) {
  const cols = new Set();
  for (let r = 0; r < TOTAL_ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (grid[r][c]?.type === SPECIAL_TYPES.OBSTACLE) {
        cols.add(c);
      }
    }
  }
  return [...cols].sort((a, b) => a - b);
}

function buildStageClue(engine) {
  const lvl = engine.level;
  const obj = engine.levelConfig.objectives;
  const rowsLeft = Math.max(0, obj.rows - engine.rowsCleared);
  const scoreLeft = Math.max(0, obj.score - engine.score);
  const obsLeft = Math.max(0, obj.obstacles - engine.obstaclesDestroyed);
  const obsCols = getObstacleColumns(engine.grid);

  if (lvl === 1) {
    if (engine.getDangerLevel() >= 1) {
      return 'Danger near top! Prioritize clearing the highest single rows instead of waiting for multi-row combos.';
    }
    return rowsLeft <= 2
      ? `Only ${rowsLeft} row(s) left! Fill the cleanest near-complete row to finish Stage 1.`
      : engine.levelConfig.stageClue;
  }

  if (lvl === 2) {
    if (engine.remainingMs !== null && engine.remainingMs < 35000 && scoreLeft > 0) {
      return `Under 35s left and ${scoreLeft.toLocaleString()} pts needed — chase back-to-back clears for Combo multipliers and Rainbow surges!`;
    }
    if (engine.combo >= 2) {
      return `Combo x${engine.getComboMultiplier().toFixed(1)} active! Keep clearing rows consecutively to hit the ${obj.score.toLocaleString()} pt target fast.`;
    }
    return engine.levelConfig.stageClue;
  }

  if (lvl === 3) {
    if (engine.restrictedState.phase !== 'idle') {
      const colsHuman = engine.restrictedState.columns.map((c) => c + 1).join(' & ');
      return `Columns ${colsHuman} are laser-restricted — route pieces cleanly into the open center/opposite lanes until the barrier drops.`;
    }
    if (obsLeft > 0 && obsCols.length > 0) {
      const colList = obsCols.map((c) => c + 1).join(', ');
      return `${obsLeft} Obstacle(s) left to break (Columns ${colList}). Aim Bombs/Lightning there — rows with Obstacles cannot clear normally!`;
    }
    return `Obstacles cleared! Focus on ${rowsLeft} more row(s) and ${scoreLeft.toLocaleString()} pts using clean multi-row clears.`;
  }

  // Level 4 – Final Block Storm
  const leftBunker = obsCols.filter((c) => c <= 4).length;
  const rightBunker = obsCols.filter((c) => c >= 5).length;
  if (engine.stormState.phaseName === 'STORM EYE' && obsLeft > 0) {
    return `STORM EYE calm window active! Take your time aligning Bomb/Lightning onto the remaining bunkers (Left cols: ${leftBunker}, Right cols: ${rightBunker}).`;
  }
  if (engine.stormState.phaseName === 'HYPER GALE') {
    return 'HYPER GALE active (1.75x speed) — use Space hard-drops on clean flat columns and avoid risky edge overhangs!';
  }
  if (obsLeft > 0 && obsCols.length > 0) {
    const colList = obsCols.map((c) => c + 1).join(', ');
    return `Storm Target: break ${obsLeft} more Obstacle(s) in Cols ${colList} (${rowsLeft} rows & ${scoreLeft.toLocaleString()} pts needed).`;
  }
  return `Obstacle quota met! Finish ${rowsLeft} row(s) and ${scoreLeft.toLocaleString()} pts — detonate Bombs near Rainbow cells for +400 Chain Reactions!`;
}

function adviseBomb(engine, piece) {
  let best = null;

  for (let col = 0; col < COLS; col += 1) {
    if (!engine.isValidPosition(piece.matrix, col, piece.y, true)) continue;
    const landY = getLandingY(engine, piece.matrix, col, piece.y);

    let obstacles = 0;
    let rainbows = 0;
    let cells = 0;
    const blastCells = [];

    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        const inCore = Math.abs(dr) <= 1 && Math.abs(dc) <= 1;
        const inDiamond = Math.abs(dr) + Math.abs(dc) <= 2;
        if (!inCore && !inDiamond) continue;
        const r = landY + dr;
        const c = col + dc;
        if (r < BUFFER_ROWS || r >= TOTAL_ROWS || c < 0 || c >= COLS) continue;
        blastCells.push({ row: r, col: c });
        const cell = engine.grid[r][c];
        if (!cell) continue;
        cells += 1;
        if (cell.type === SPECIAL_TYPES.OBSTACLE) obstacles += 1;
        if (cell.rainbowLocked) rainbows += 1;
      }
    }

    const score = obstacles * 550 + rainbows * 240 + cells * 35 + (TOTAL_ROWS - landY) * 12;
    if (!best || score > best.score) {
      best = { col, landY, obstacles, rainbows, cells, blastCells, score };
    }
  }

  if (!best) return null;
  const colHuman = best.col + 1;
  const detail =
    best.obstacles > 0
      ? `shatters ${best.obstacles} Obstacle(s) & ${best.cells} block(s)`
      : `clears ${best.cells} stacked cell(s)`;

  return {
    headline: best.obstacles > 0 ? 'OBSTACLE BLAST TARGET' : 'BOMB CLUE',
    moveClue: `Drop Bomb in Column ${colHuman} — ${detail}${best.rainbows > 0 ? ' + Chain Reaction!' : '!'}`,
    stageClue: buildStageClue(engine),
    target: {
      kind: 'blast',
      col: best.col,
      row: best.landY,
      cells: best.blastCells,
    },
  };
}

function adviseLightning(engine, piece) {
  let best = null;

  for (let col = 0; col < COLS; col += 1) {
    if (!engine.isValidPosition(piece.matrix, col, piece.y, true)) continue;
    let obstacles = 0;
    let rainbows = 0;
    let cells = 0;
    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      const cell = engine.grid[r][col];
      if (!cell) continue;
      cells += 1;
      if (cell.type === SPECIAL_TYPES.OBSTACLE) obstacles += 1;
      if (cell.rainbowLocked) rainbows += 1;
    }
    const score = obstacles * 550 + rainbows * 220 + cells * 35;
    if (!best || score > best.score) {
      best = { col, obstacles, rainbows, cells, score };
    }
  }

  if (!best) return null;
  const colHuman = best.col + 1;
  return {
    headline: best.obstacles > 0 ? 'LIGHTNING BREAKER' : 'COLUMN ZAP CLUE',
    moveClue:
      best.obstacles > 0
        ? `Aim Lightning at Column ${colHuman} to zap ${best.obstacles} Obstacle(s) and ${best.cells} total cell(s)!`
        : `Fire Lightning down Column ${colHuman} to clear ${best.cells} stacked cell(s).`,
    stageClue: buildStageClue(engine),
    target: {
      kind: 'column',
      col: best.col,
      row: BUFFER_ROWS,
      cells: [],
    },
  };
}

function adviseRainbow(engine, piece) {
  let best = null;

  for (let col = 0; col < COLS; col += 1) {
    if (!engine.isValidPosition(piece.matrix, col, piece.y, true)) continue;
    const landY = getLandingY(engine, piece.matrix, col, piece.y);

    let emptyOther = 0;
    let hasObstacle = false;
    for (let c = 0; c < COLS; c += 1) {
      if (c === col) continue;
      const cell = engine.grid[landY][c];
      if (!cell) emptyOther += 1;
      else if (cell.type === SPECIAL_TYPES.OBSTACLE) hasObstacle = true;
    }

    const canPrismClear = !hasObstacle && emptyOther <= 3;
    const score =
      (canPrismClear ? 1000 : 0) +
      (hasObstacle ? -120 : 80) +
      (COLS - emptyOther) * 40 +
      landY * 4;

    if (!best || score > best.score) {
      best = { col, landY, emptyOther, canPrismClear, hasObstacle, score };
    }
  }

  if (!best) return null;
  const colHuman = best.col + 1;
  const visRow = best.landY - BUFFER_ROWS + 1;

  return {
    headline: best.canPrismClear ? 'PRISM CLEAR READY' : 'RAINBOW CLUE',
    moveClue: best.canPrismClear
      ? `Land Rainbow in Column ${colHuman} (Row ${visRow}) — bridges ${best.emptyOther} gap(s) for an instant row clear!`
      : `Place Rainbow in Column ${colHuman} (Row ${visRow}) to bank a +120 Prism cell (or detonate later for Chain Reaction).`,
    stageClue: buildStageClue(engine),
    target: {
      kind: 'piece',
      col: best.col,
      row: best.landY,
      cells: [{ row: best.landY, col: best.col }],
    },
  };
}

function evaluateGridPlacement(grid, matrix, posX, posY) {
  // Build boolean occupancy copy
  const occ = grid.map((row) => row.map((cell) => (cell ? cell.type : null)));

  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[r].length; c += 1) {
      if (!matrix[r][c]) continue;
      const gy = posY + r;
      const gx = posX + c;
      if (gy >= 0 && gy < TOTAL_ROWS && gx >= 0 && gx < COLS) {
        occ[gy][gx] = 'placed';
      }
    }
  }

  let clearedRows = 0;
  let nearFullBonus = 0;

  for (let r = BUFFER_ROWS; r < TOTAL_ROWS; r += 1) {
    let filled = 0;
    let hasObstacle = false;
    for (let c = 0; c < COLS; c += 1) {
      if (occ[r][c] !== null) {
        filled += 1;
        if (occ[r][c] === SPECIAL_TYPES.OBSTACLE) hasObstacle = true;
      }
    }
    if (filled === COLS && !hasObstacle) {
      clearedRows += 1;
    } else if (!hasObstacle && filled >= 8) {
      nearFullBonus += filled === 9 ? 26 : 10;
    }
  }

  // Compute column heights, holes, and bumpiness
  const heights = Array(COLS).fill(0);
  let holes = 0;
  for (let c = 0; c < COLS; c += 1) {
    let seenBlock = false;
    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      if (occ[r][c] !== null) {
        if (!seenBlock) {
          heights[c] = TOTAL_ROWS - r;
          seenBlock = true;
        }
      } else if (seenBlock) {
        holes += 1;
      }
    }
  }

  const aggHeight = heights.reduce((a, b) => a + b, 0);
  let bumpiness = 0;
  for (let c = 0; c < COLS - 1; c += 1) {
    bumpiness += Math.abs(heights[c] - heights[c + 1]);
  }

  const score =
    clearedRows * 260 +
    nearFullBonus -
    holes * 44 -
    bumpiness * 7 -
    aggHeight * 3.5;

  return { score, clearedRows };
}

function adviseStandardPiece(engine, piece) {
  let best = null;
  const maxRot = piece.type === 'O' || piece.type === 'PLUS' ? 1 : 4;

  for (let rot = 0; rot < maxRot; rot += 1) {
    const mat = getMatrixForRotation(piece.type, rot);
    for (let x = -2; x < COLS; x += 1) {
      // Check piece can enter from current height without colliding with restricted zones or top stack
      const testStartY = Math.min(piece.y, BUFFER_ROWS);
      if (!engine.isValidPosition(mat, x, testStartY, true)) continue;
      const landY = getLandingY(engine, mat, x, testStartY);
      const { score, clearedRows } = evaluateGridPlacement(engine.grid, mat, x, landY);

      if (!best || score > best.score) {
        const cells = [];
        let minCol = COLS;
        for (let r = 0; r < mat.length; r += 1) {
          for (let c = 0; c < mat[r].length; c += 1) {
            if (mat[r][c]) {
              cells.push({ row: landY + r, col: x + c });
              minCol = Math.min(minCol, x + c);
            }
          }
        }
        best = { rot, x, landY, minCol, cells, score, clearedRows };
      }
    }
  }

  if (!best) return null;

  const pieceName = PIECE_STYLES[piece.type]?.name ?? piece.type;
  const rotDelta = (best.rot - piece.rotation + 4) % 4;
  const rotText =
    rotDelta === 0
      ? 'keep orientation'
      : rotDelta === 1
        ? 'rotate 1×'
        : `rotate ${rotDelta}×`;
  const colHuman = best.minCol + 1;
  const outcome =
    best.clearedRows > 0
      ? `to clear ${best.clearedRows} row${best.clearedRows > 1 ? 's' : ''}!`
      : 'for the cleanest flat stack.';

  return {
    headline: best.clearedRows > 0 ? 'ROW CLEAR OPPORTUNITY' : 'TACTICAL PLACEMENT',
    moveClue: `${pieceName}: ${rotText}, align left edge at Column ${colHuman} ${outcome}`,
    stageClue: buildStageClue(engine),
    target: {
      kind: 'piece',
      col: best.minCol,
      row: best.landY,
      cells: best.cells,
    },
  };
}

/**
 * Computes a non-mutating, stage-aware tactical clue for the active game state.
 */
export function computeStageHint(engine) {
  if (!engine || !engine.activePiece) {
    return {
      headline: 'STAGE STRATEGY',
      moveClue: 'Launch the stage to receive live piece placement clues.',
      stageClue: engine ? buildStageClue(engine) : '',
      target: null,
    };
  }

  const piece = engine.activePiece;
  if (piece.type === SPECIAL_TYPES.BOMB) {
    return adviseBomb(engine, piece);
  }
  if (piece.type === SPECIAL_TYPES.LIGHTNING) {
    return adviseLightning(engine, piece);
  }
  if (piece.type === SPECIAL_TYPES.RAINBOW) {
    return adviseRainbow(engine, piece);
  }
  return adviseStandardPiece(engine, piece);
}
