/**
 * Core constants for G0111 – Falling Blocks.
 * Grid uses 10 columns x 20 visible rows with 2 hidden spawn buffer rows at top.
 */

export const COLS = 10;
export const VISIBLE_ROWS = 20;
export const BUFFER_ROWS = 2;
export const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;

export const CELL_EMPTY = 0;

export const SPECIAL_TYPES = Object.freeze({
  BOMB: 'bomb',
  LIGHTNING: 'lightning',
  RAINBOW: 'rainbow',
  HEAVY: 'heavy',
  OBSTACLE: 'obstacle',
});

export const PIECE_STYLES = Object.freeze({
  I: {
    id: 'I',
    name: 'Cyan Beam',
    color: '#00f0ff',
    glow: 'rgba(0, 240, 255, 0.72)',
    dark: '#00687a',
    light: '#b8fcff',
    pattern: 'prism',
  },
  O: {
    id: 'O',
    name: 'Solar Cube',
    color: '#ffe600',
    glow: 'rgba(255, 230, 0, 0.7)',
    dark: '#7f6d00',
    light: '#fff8ad',
    pattern: 'diamond',
  },
  T: {
    id: 'T',
    name: 'Pulse Crest',
    color: '#b829ff',
    glow: 'rgba(184, 41, 255, 0.75)',
    dark: '#4d0a7a',
    light: '#ecc4ff',
    pattern: 'trinode',
  },
  S: {
    id: 'S',
    name: 'Mint Wave',
    color: '#00ffaa',
    glow: 'rgba(0, 255, 170, 0.7)',
    dark: '#006e49',
    light: '#b8ffe7',
    pattern: 'wave',
  },
  Z: {
    id: 'Z',
    name: 'Magenta Bolt',
    color: '#ff2a85',
    glow: 'rgba(255, 42, 133, 0.75)',
    dark: '#78093b',
    light: '#ffc2dc',
    pattern: 'bolt',
  },
  J: {
    id: 'J',
    name: 'Electric Bracket',
    color: '#2979ff',
    glow: 'rgba(41, 121, 255, 0.75)',
    dark: '#0c3178',
    light: '#bed6ff',
    pattern: 'bracket',
  },
  L: {
    id: 'L',
    name: 'Solar Chevron',
    color: '#ff7b00',
    glow: 'rgba(255, 123, 0, 0.75)',
    dark: '#7a3500',
    light: '#ffd0a6',
    pattern: 'chevron',
  },
  // Level 4 Complex Shapes
  U: {
    id: 'U',
    name: 'Storm Cradle',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.75)',
    dark: '#0c4a6e',
    light: '#bae6fd',
    pattern: 'cradle',
  },
  PLUS: {
    id: 'PLUS',
    name: 'Vortex Cross',
    color: '#e879f9',
    glow: 'rgba(232, 121, 249, 0.78)',
    dark: '#701a75',
    light: '#fae8ff',
    pattern: 'cross',
  },
  // Special Falling Pieces
  [SPECIAL_TYPES.BOMB]: {
    id: SPECIAL_TYPES.BOMB,
    name: 'Bomb Block',
    color: '#ff4d2e',
    glow: 'rgba(255, 77, 46, 0.85)',
    dark: '#751505',
    light: '#ffd2bd',
    pattern: 'bomb',
  },
  [SPECIAL_TYPES.LIGHTNING]: {
    id: SPECIAL_TYPES.LIGHTNING,
    name: 'Lightning Block',
    color: '#00f5ff',
    glow: 'rgba(0, 245, 255, 0.9)',
    dark: '#054468',
    light: '#e0ffff',
    pattern: 'lightning',
  },
  [SPECIAL_TYPES.RAINBOW]: {
    id: SPECIAL_TYPES.RAINBOW,
    name: 'Rainbow Block',
    color: '#ff4ecd',
    glow: 'rgba(255, 210, 80, 0.85)',
    dark: '#3b1c6e',
    light: '#ffffff',
    pattern: 'rainbow',
  },
  [SPECIAL_TYPES.HEAVY]: {
    id: SPECIAL_TYPES.HEAVY,
    name: 'Heavy Block',
    color: '#ff9500',
    glow: 'rgba(255, 149, 0, 0.75)',
    dark: '#4a2500',
    light: '#ffe1b3',
    pattern: 'heavy',
  },
  [SPECIAL_TYPES.OBSTACLE]: {
    id: SPECIAL_TYPES.OBSTACLE,
    name: 'Obstacle Block',
    color: '#64748b',
    glow: 'rgba(255, 42, 133, 0.45)',
    dark: '#1e293b',
    light: '#cbd5e1',
    pattern: 'obstacle',
  },
});

export const SCORE_TABLE = Object.freeze({
  SOFT_DROP_CELL: 1,
  HARD_DROP_CELL: 2,
  ROW_CLEAR: [0, 120, 300, 550, 900],
  BOMB_DETONATION: 160,
  BOMB_CELL: 60,
  LIGHTNING_STRIKE: 200,
  LIGHTNING_CELL: 55,
  RAINBOW_SURGE: 320,
  RAINBOW_LOCK: 120,
  HEAVY_LAND: 90,
  OBSTACLE_DESTROYED: 250,
  CHAIN_REACTION: 400,
});

export const SPECIAL_DESCRIPTIONS = Object.freeze({
  [SPECIAL_TYPES.BOMB]: {
    title: 'Bomb Block',
    short: 'Detonates a 13-cell plasma blast on impact — destroys Obstacle Blocks!',
    badge: 'BLAST',
  },
  [SPECIAL_TYPES.LIGHTNING]: {
    title: 'Lightning Block',
    short: 'Fires a vertical bolt clearing its entire column, including Obstacles!',
    badge: 'COLUMN ZAP',
  },
  [SPECIAL_TYPES.RAINBOW]: {
    title: 'Rainbow Block',
    short: 'Wildcard catalyst: bridges up to 3 gaps in its landing row to force a clear!',
    badge: 'PRISM FILL',
  },
  [SPECIAL_TYPES.HEAVY]: {
    title: 'Heavy Block',
    short: 'Dense 3-cell alloy falling 2.2x faster. Position quickly for +90 bonus!',
    badge: '2.2x DROP',
  },
  [SPECIAL_TYPES.OBSTACLE]: {
    title: 'Obstacle Block',
    short: 'Armored block immune to normal row clears. Smash with Bomb or Lightning!',
    badge: 'ARMORED',
  },
});

export const LOCK_DELAY_MS = 460;
export const MAX_LOCK_RESETS = 12;
