import { SPECIAL_TYPES } from './constants.js';

/**
 * Piece shape definitions in local square bounding matrices.
 * Standard 7 tetrominoes + Level 4 complex storm shapes + Special tactical pieces.
 */
export const PIECE_MATRICES = Object.freeze({
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  // Level 4 Complex Shapes
  U: [
    [1, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  PLUS: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 1, 0],
  ],
  // Special Tactical Blocks
  [SPECIAL_TYPES.BOMB]: [[1]],
  [SPECIAL_TYPES.LIGHTNING]: [[1]],
  [SPECIAL_TYPES.RAINBOW]: [[1]],
  [SPECIAL_TYPES.HEAVY]: [
    [1, 1, 1],
    [0, 1, 0],
    [0, 0, 0],
  ],
});

export const STANDARD_KEYS = Object.freeze(['I', 'O', 'T', 'S', 'Z', 'J', 'L']);
export const COMPLEX_KEYS = Object.freeze(['U', 'PLUS']);

function buildKickTable(cwPairs) {
  const table = {};
  for (const [key, offsets] of Object.entries(cwPairs)) {
    table[key] = offsets;
    const [from, to] = key.split('>');
    table[`${to}>${from}`] = offsets.map(([dx, dy]) => [-dx, -dy]);
  }
  return Object.freeze(table);
}

/**
 * SRS wall-kick offset tables (dx, dy where +y is down in canvas/grid coords).
 * Includes both CW and exact inverse CCW transitions.
 */
const JLSTZ_KICKS = buildKickTable({
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
});

const I_KICKS = buildKickTable({
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
});

const ROTATE_180_KICKS = Object.freeze([
  [0, 0],
  [0, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -2],
]);

export function rotateMatrixCW(matrix) {
  const n = matrix.length;
  const result = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      result[c][n - 1 - r] = matrix[r][c];
    }
  }
  return result;
}

export function getMatrixForRotation(type, rotationIndex) {
  const base = PIECE_MATRICES[type];
  let mat = base.map((row) => [...row]);
  const steps = ((rotationIndex % 4) + 4) % 4;
  for (let i = 0; i < steps; i += 1) {
    mat = rotateMatrixCW(mat);
  }
  return mat;
}

export function getWallKicks(type, fromRot, toRot) {
  if (type === 'O' || type === SPECIAL_TYPES.BOMB || type === SPECIAL_TYPES.LIGHTNING || type === SPECIAL_TYPES.RAINBOW) {
    return [[0, 0]];
  }
  if (((toRot - fromRot + 4) % 4) === 2) {
    return ROTATE_180_KICKS;
  }
  const key = `${fromRot}>${toRot}`;
  if (type === 'I') {
    return I_KICKS[key] ?? [[0, 0]];
  }
  return JLSTZ_KICKS[key] ?? [[0, 0]];
}

export function isSpecialPieceType(type) {
  return (
    type === SPECIAL_TYPES.BOMB ||
    type === SPECIAL_TYPES.LIGHTNING ||
    type === SPECIAL_TYPES.RAINBOW ||
    type === SPECIAL_TYPES.HEAVY
  );
}

export function shuffleArray(items, rng = Math.random) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a balanced 7-bag (or extended bag in Level 4) plus level-tuned special block cadence.
 */
export class PieceGenerator {
  constructor(levelConfig, rng = Math.random) {
    this.levelConfig = levelConfig;
    this.rng = rng;
    this.bag = [];
    this.spawnCount = 0;
    this.piecesSinceBreaker = 0;
  }

  setLevelConfig(levelConfig) {
    this.levelConfig = levelConfig;
    this.bag = [];
    this.spawnCount = 0;
    this.piecesSinceBreaker = 0;
  }

  refillBag() {
    const pool = [...STANDARD_KEYS];
    if (this.levelConfig.allowComplexShapes) {
      // Add complex storm shapes periodically
      pool.push(COMPLEX_KEYS[Math.floor(this.rng() * COMPLEX_KEYS.length)]);
    }
    this.bag = shuffleArray(pool, this.rng);
  }

  next(activeObstaclesCount = 0) {
    this.spawnCount += 1;
    const cfg = this.levelConfig;

    // Guarantee anti-softlock Bomb or Lightning cadence whenever obstacles exist
    if (
      activeObstaclesCount > 0 &&
      cfg.guaranteedBreakerEvery > 0 &&
      this.piecesSinceBreaker >= cfg.guaranteedBreakerEvery
    ) {
      this.piecesSinceBreaker = 0;
      const breaker = this.rng() < 0.55 ? SPECIAL_TYPES.BOMB : SPECIAL_TYPES.LIGHTNING;
      return breaker;
    }

    // Check special block spawn chance after initial warmup pieces
    if (
      cfg.specialWeights &&
      this.spawnCount > (cfg.specialWarmup ?? 2) &&
      this.rng() < cfg.specialChance
    ) {
      const picked = this.pickWeightedSpecial(cfg.specialWeights, activeObstaclesCount);
      if (picked === SPECIAL_TYPES.BOMB || picked === SPECIAL_TYPES.LIGHTNING) {
        this.piecesSinceBreaker = 0;
      } else {
        this.piecesSinceBreaker += 1;
      }
      return picked;
    }

    this.piecesSinceBreaker += 1;
    if (this.bag.length === 0) {
      this.refillBag();
    }
    return this.bag.pop();
  }

  pickWeightedSpecial(weights, activeObstaclesCount) {
    const entries = Object.entries(weights).map(([type, weight]) => {
      // Boost bomb/lightning slightly when obstacles are still present
      const boost =
        activeObstaclesCount > 0 &&
        (type === SPECIAL_TYPES.BOMB || type === SPECIAL_TYPES.LIGHTNING)
          ? 1.5
          : 1;
      return [type, weight * boost];
    });
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = this.rng() * total;
    for (const [type, w] of entries) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return entries[0][0];
  }
}
