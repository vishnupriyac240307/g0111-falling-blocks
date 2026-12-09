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
  const cfg = engine.levelConfig;
  const obj = cfg.objectives;
  const rowsLeft = Math.max(0, obj.rows - engine.rowsCleared);
  const scoreLeft = Math.max(0, obj.score - engine.score);
  const obsLeft = Math.max(0, obj.obstacles - engine.obstaclesDestroyed);
  const obsCols = getObstacleColumns(engine.grid);

  if (engine.getDangerLevel() >= 2) {
    return 'Critical stack height! Clear the highest near-full rows or detonate a Bomb immediately.';
  }

  if (engine.restrictedState.phase !== 'idle') {
    const colsHuman = engine.restrictedState.columns.map((c) => c + 1).join(' & ');
    return `Columns ${colsHuman} are laser-restricted — route pieces into open lanes until the barrier drops.`;
  }

  if (engine.isEndless) {
    const wave = engine.getEndlessWave();
    if (engine.holdType === SPECIAL_TYPES.BOMB || engine.holdType === SPECIAL_TYPES.LIGHTNING) {
      return `Endless Wave ${wave}: You have a ${engine.holdType.toUpperCase()} banked in Hold (C) for emergencies — keep building combos!`;
    }
    if (wave >= 3) {
      return `Endless Wave ${wave}: Complex U/Cross shapes are active. Use Hold (C) and CCW/180 rotations (Z / X) to keep wells clean.`;
    }
    return cfg.stageClue;
  }

  if (cfg.stormWaves) {
    const phase = engine.stormState.phaseName;
    if ((phase === 'STORM EYE' || phase === 'CALM CORE') && obsLeft > 0) {
      const colList = obsCols.map((c) => c + 1).join(', ');
      return `${phase} calm window active! Target remaining Obstacles in Columns ${colList} (${obsLeft} left to break).`;
    }
    if (phase === 'HYPER GALE') {
      return 'HYPER GALE speed active — use Space hard-drops on clean flat columns and avoid risky overhangs!';
    }
  }

  if (obsLeft > 0 && obsCols.length > 0) {
    const colList = obsCols.map((c) => c + 1).join(', ');
    return `${obsLeft} Obstacle(s) left to break (Columns ${colList}). Aim Bombs/Lightning there — rows with Obstacles cannot clear normally!`;
  }

  if (engine.remainingMs !== null && engine.remainingMs < 35000 && scoreLeft > 0) {
    return `Under 35s left and ${scoreLeft.toLocaleString()} pts needed — chase consecutive row clears and Rainbow surges!`;
  }

  if (engine.combo >= 2 && scoreLeft > 0) {
    return `Combo x${engine.getComboMultiplier().toFixed(1)} active! Keep clearing rows back-to-back to close the remaining ${scoreLeft.toLocaleString()} pts.`;
  }

  if (rowsLeft <= 2 && scoreLeft <= 0 && obsLeft <= 0) {
    return `Almost there — only ${rowsLeft} row(s) left to clear ${cfg.code}: ${cfg.name}!`;
  }

  return cfg.stageClue || cfg.introTip;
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
      x: best.col,
      col: best.col,
      row: best.landY,
      rotDelta: 0,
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
      x: best.col,
      col: best.col,
      row: BUFFER_ROWS,
      rotDelta: 0,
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
      x: best.col,
      col: best.col,
      row: best.landY,
      rotDelta: 0,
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
      x: best.x,
      col: best.minCol,
      row: best.landY,
      rot: best.rot,
      rotDelta,
      cells: best.cells,
    },
  };
}

function buildFollowUpClue(engine, primaryHint) {
  const nextType = engine.nextQueue?.[0] ?? engine.nextType;
  if (!nextType || !primaryHint?.target) return '';

  const nextName = PIECE_STYLES[nextType]?.name ?? nextType;
  if (nextType === SPECIAL_TYPES.BOMB || nextType === SPECIAL_TYPES.LIGHTNING) {
    return `Lookahead: ${nextName} is next — line up its blast/zap or Hold (C) to save it.`;
  }
  if (nextType === SPECIAL_TYPES.RAINBOW) {
    return 'Lookahead: Rainbow Block is next — leave a row with ≤3 gaps for an instant Prism Clear!';
  }

  // Clone grid and apply primary cells for 2-step lookahead
  const simGrid = engine.grid.map((r) => r.map((c) => (c ? { ...c } : null)));
  if (primaryHint.target.kind === 'piece' && primaryHint.target.cells) {
    for (const cell of primaryHint.target.cells) {
      if (cell.row >= 0 && cell.row < TOTAL_ROWS && cell.col >= 0 && cell.col < COLS) {
        simGrid[cell.row][cell.col] = { type: 'sim', color: '#fff', special: false };
      }
    }
  }

  // Check if nextType can clear a row on simGrid
  const maxRot = nextType === 'O' || nextType === 'PLUS' ? 1 : 4;
  let bestFollow = null;
  for (let rot = 0; rot < maxRot; rot += 1) {
    const mat = getMatrixForRotation(nextType, rot);
    for (let x = -2; x < COLS; x += 1) {
      let fits = true;
      let y = BUFFER_ROWS;
      const validAt = (ty) => {
        for (let r = 0; r < mat.length; r += 1) {
          for (let c = 0; c < mat[r].length; c += 1) {
            if (!mat[r][c]) continue;
            const bx = x + c;
            const by = ty + r;
            if (bx < 0 || bx >= COLS || by < 0 || by >= TOTAL_ROWS || simGrid[by][bx] !== null) {
              return false;
            }
          }
        }
        return true;
      };
      if (!validAt(y)) {
        fits = false;
      } else {
        while (validAt(y + 1)) y += 1;
      }
      if (!fits) continue;
      const { score, clearedRows } = evaluateGridPlacement(simGrid, mat, x, y);
      if (clearedRows > 0 && (!bestFollow || score > bestFollow.score)) {
        let minCol = COLS;
        for (let r = 0; r < mat.length; r += 1) {
          for (let c = 0; c < mat[r].length; c += 1) {
            if (mat[r][c]) minCol = Math.min(minCol, x + c);
          }
        }
        bestFollow = { minCol, clearedRows, score };
      }
    }
  }

  if (bestFollow) {
    return `Lookahead: Follow with ${nextName} in Col ${bestFollow.minCol + 1} for ${bestFollow.clearedRows} more row(s)!`;
  }
  return `Lookahead: ${nextName} is queued next — keep the surface level after this drop.`;
}

export function getLiveStageClue(engine) {
  if (!engine) return '';
  return buildStageClue(engine);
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
  let result = null;
  if (piece.type === SPECIAL_TYPES.BOMB) {
    result = adviseBomb(engine, piece);
  } else if (piece.type === SPECIAL_TYPES.LIGHTNING) {
    result = adviseLightning(engine, piece);
  } else if (piece.type === SPECIAL_TYPES.RAINBOW) {
    result = adviseRainbow(engine, piece);
  } else {
    result = adviseStandardPiece(engine, piece);
  }

  if (result) {
    result.followUpClue = buildFollowUpClue(engine, result);
  }
  return result;
}

/**
 * Analyzes the final board & stats to provide an actionable tip for the player's next attempt.
 */
export function analyzeGameOverDebrief(engine) {
  if (!engine) return '';
  let holes = 0;
  for (let c = 0; c < COLS; c += 1) {
    let seen = false;
    for (let r = 0; r < TOTAL_ROWS; r += 1) {
      if (engine.grid[r][c] !== null) seen = true;
      else if (seen) holes += 1;
    }
  }

  const obsLeft = engine.countActiveObstacles();
  if (engine.remainingMs !== null && engine.remainingMs <= 0) {
    return 'Coach Debrief: Time expired — use Space hard-drops and aim Rainbow Blocks at ≤3-gap rows to clear faster.';
  }
  if (obsLeft > 0) {
    return `Coach Debrief: ${obsLeft} Obstacle Block(s) blocked lower rows — save Bombs or Lightning in Hold (C) to dismantle them early.`;
  }
  if (!engine.holdType) {
    return 'Coach Debrief: Your Hold pocket (C) stayed empty — bank awkward pieces or Bombs whenever your stack rises.';
  }
  if (holes >= 6) {
    return `Coach Debrief: ${holes} buried gap(s) pushed your stack up — press H for Hint alignment or rotate CCW (Z) to keep layers flat.`;
  }
  if (engine.hintsUsed === 0 && engine.hintsRemaining > 0) {
    return 'Coach Debrief: You still had 3 Hints (H) available — trigger a Hint whenever the top rows get tight!';
  }
  return 'Coach Debrief: Keep the center 4 columns slightly lower than the outer lanes so pieces always have room to spawn.';
}
