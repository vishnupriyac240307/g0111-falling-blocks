import { BUFFER_ROWS, SPECIAL_TYPES } from './constants.js';

/**
 * Distinct level configurations for G0111 – Falling Blocks.
 * Row coordinates for obstacles are relative to the visible 20-row board (0 = top visible, 19 = bottom)
 * and shifted by BUFFER_ROWS internally.
 */
export const LEVELS = Object.freeze([
  {
    id: 1,
    code: 'LVL 01',
    name: 'Block Basics',
    subtitle: 'Arcade Training Arena',
    difficulty: 'Easy',
    theme: 'training',
    accentColor: '#00f0ff',
    secondaryColor: '#2979ff',
    description:
      'Master horizontal positioning, clean rotations, and multi-row clears in a calm training grid.',
    features: [
      'Guided arcade tutorial tips',
      'Standard 7 neon geometric blocks',
      'Steady beginner-friendly drop speed',
      'Multi-row & combo score introductions',
    ],
    objectives: {
      rows: 6,
      score: 0,
      obstacles: 0,
      timeLimitSeconds: 0,
    },
    baseDropMs: 850,
    minDropMs: 650,
    speedStepMsPerRow: 28,
    allowComplexShapes: false,
    specialChance: 0,
    specialWarmup: 999,
    guaranteedBreakerEvery: 0,
    specialWeights: null,
    initialObstacles: [],
    speedSurge: null,
    restrictedZones: null,
    stormWaves: null,
    completionBonus: 500,
    introTip:
      'Use Left/Right to position, Up to rotate, Down to soft-drop, and Space to hard-drop into place.',
    stageClue:
      'Build a flat surface across all 10 columns without burying empty holes, and drop long Cyan Beams vertically to clear multiple rows at once.',
  },
  {
    id: 2,
    code: 'LVL 02',
    name: 'Speed Surge',
    subtitle: 'Neon Horizon Arena',
    difficulty: 'Medium',
    theme: 'neon',
    accentColor: '#b829ff',
    secondaryColor: '#00f0ff',
    description:
      'Race the clock as drop velocity ramps up. Chain consecutive clears for huge combo multipliers and wield Special Blocks!',
    features: [
      '120-second countdown challenge',
      'Progressive speed escalation',
      'Introduces Bomb, Lightning, Rainbow & Heavy blocks',
      'Up to 5x consecutive combo multiplier',
    ],
    objectives: {
      rows: 10,
      score: 2500,
      obstacles: 0,
      timeLimitSeconds: 120,
    },
    baseDropMs: 590,
    minDropMs: 280,
    speedStepMsPerRow: 28,
    allowComplexShapes: false,
    specialChance: 0.24,
    specialWarmup: 2,
    guaranteedBreakerEvery: 0,
    specialWeights: {
      [SPECIAL_TYPES.BOMB]: 30,
      [SPECIAL_TYPES.LIGHTNING]: 28,
      [SPECIAL_TYPES.RAINBOW]: 26,
      [SPECIAL_TYPES.HEAVY]: 16,
    },
    initialObstacles: [],
    speedSurge: {
      intervalSeconds: 28,
      durationSeconds: 6,
      multiplier: 1.45,
      label: 'NEON SURGE',
    },
    restrictedZones: null,
    stormWaves: null,
    completionBonus: 1200,
    introTip:
      'Special Blocks enter play! Keep your combo chain alive by clearing rows on consecutive placements.',
    stageClue:
      'Time is tight: chain consecutive row clears to climb toward a 5x Combo multiplier, and trigger Rainbow on rows with 3 or fewer gaps for instant 320+ pt clears.',
  },
  {
    id: 3,
    code: 'LVL 03',
    name: 'Chaos Grid',
    subtitle: 'High-Pressure Digital Arena',
    difficulty: 'Hard',
    theme: 'chaos',
    accentColor: '#ff2a85',
    secondaryColor: '#ff7b00',
    description:
      'Dismantle armored Obstacle Blocks blocking your grid while dodging laser Restricted Zones and temporary Speed Surges.',
    features: [
      '6 Armored Obstacle Blocks (immune to normal clears)',
      'Periodic laser Restricted Placement Zones',
      'Overdrive Speed Surges every 24s',
      'Bomb & Lightning tactical breakers',
    ],
    objectives: {
      rows: 12,
      score: 5500,
      obstacles: 6,
      timeLimitSeconds: 0,
    },
    baseDropMs: 490,
    minDropMs: 220,
    speedStepMsPerRow: 20,
    allowComplexShapes: false,
    specialChance: 0.30,
    specialWarmup: 2,
    guaranteedBreakerEvery: 5,
    specialWeights: {
      [SPECIAL_TYPES.BOMB]: 36,
      [SPECIAL_TYPES.LIGHTNING]: 34,
      [SPECIAL_TYPES.RAINBOW]: 16,
      [SPECIAL_TYPES.HEAVY]: 14,
    },
    // 6 obstacle cells distributed cleanly in lower rows
    initialObstacles: [
      { col: 1, visibleRow: 18 },
      { col: 2, visibleRow: 19 },
      { col: 4, visibleRow: 17 },
      { col: 5, visibleRow: 17 },
      { col: 7, visibleRow: 18 },
      { col: 8, visibleRow: 19 },
    ].map((o) => ({ col: o.col, row: o.visibleRow + BUFFER_ROWS })),
    speedSurge: {
      intervalSeconds: 24,
      durationSeconds: 7,
      multiplier: 1.65,
      label: 'CHAOS OVERDRIVE',
    },
    restrictedZones: {
      intervalSeconds: 22,
      warningSeconds: 2.6,
      activeSeconds: 8,
      columnPatterns: [
        [0, 1],
        [8, 9],
        [4, 5],
      ],
    },
    stormWaves: null,
    completionBonus: 2000,
    introTip:
      'Rows with Obstacle Blocks cannot clear normally. Aim Bombs nearby or fire Lightning down their column!',
    stageClue:
      'Focus Bomb and Lightning drops on Columns 2, 3, 5, 6, 8, 9 to crack the 6 armored Obstacles; keep your stack clear of laser Restricted Zones when the amber warning flashes.',
  },
  {
    id: 4,
    code: 'LVL 04',
    name: 'Final Block Storm',
    subtitle: 'Apex Plasma Arena',
    difficulty: 'Expert',
    theme: 'storm',
    accentColor: '#ffe600',
    secondaryColor: '#b829ff',
    description:
      'Survive dynamic storm speed waves, complex pentomino patterns, dual obstacle bunkers, and laser lockouts to claim victory!',
    features: [
      'Dynamic Storm Speed Waves (Storm / Hyper / Eye)',
      'Complex Storm Shapes (Cradle & Vortex Cross)',
      'Dual Obstacle Bunkers (10 armored blocks)',
      'Special Block Chain Reactions (+400 bonus)',
    ],
    objectives: {
      rows: 16,
      score: 10000,
      obstacles: 8,
      timeLimitSeconds: 0,
    },
    baseDropMs: 410,
    minDropMs: 155,
    speedStepMsPerRow: 15,
    allowComplexShapes: true,
    specialChance: 0.34,
    specialWarmup: 1,
    guaranteedBreakerEvery: 4,
    specialWeights: {
      [SPECIAL_TYPES.BOMB]: 35,
      [SPECIAL_TYPES.LIGHTNING]: 33,
      [SPECIAL_TYPES.RAINBOW]: 18,
      [SPECIAL_TYPES.HEAVY]: 14,
    },
    // Dual obstacle bunkers (10 obstacles total; target 8 to clear)
    initialObstacles: [
      // Left Bunker
      { col: 1, visibleRow: 17 },
      { col: 2, visibleRow: 17 },
      { col: 1, visibleRow: 18 },
      { col: 2, visibleRow: 19 },
      { col: 3, visibleRow: 19 },
      // Right Bunker
      { col: 6, visibleRow: 19 },
      { col: 7, visibleRow: 19 },
      { col: 8, visibleRow: 18 },
      { col: 7, visibleRow: 17 },
      { col: 8, visibleRow: 17 },
    ].map((o) => ({ col: o.col, row: o.visibleRow + BUFFER_ROWS })),
    speedSurge: null,
    restrictedZones: {
      intervalSeconds: 20,
      warningSeconds: 2.5,
      activeSeconds: 7.5,
      columnPatterns: [
        [0],
        [9],
        [0, 9],
        [4, 5],
      ],
    },
    stormWaves: {
      cycleSeconds: 18,
      phases: [
        { name: 'STORM FRONT', duration: 7, multiplier: 1.25 },
        { name: 'HYPER GALE', duration: 6, multiplier: 1.75 },
        { name: 'STORM EYE', duration: 5, multiplier: 0.88 },
      ],
    },
    completionBonus: 3500,
    introTip:
      'Use Hyper Gale gaps wisely, ride the Storm Eye calm windows, and detonate Bombs near special cells for Chain Reactions!',
    stageClue:
      'Target the Left (Cols 2–4) and Right (Cols 7–9) obstacle bunkers during calm STORM EYE waves, and pair Bombs near locked Rainbow cells for +400 Chain Reactions.',
  },
]);

export function getLevelConfig(levelNumber) {
  return LEVELS.find((lvl) => lvl.id === levelNumber) ?? LEVELS[0];
}
