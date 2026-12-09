import { MAX_LEVEL } from './levels.js';

const STORAGE_KEY = 'g0111_falling_blocks_save_v1';

const defaultLevelScores = Object.fromEntries(
  Array.from({ length: MAX_LEVEL }, (_, i) => [i + 1, 0]),
);

const defaultLevelStars = Object.fromEntries(
  Array.from({ length: MAX_LEVEL }, (_, i) => [i + 1, 0]),
);

export const DEFAULT_KEY_BINDINGS = Object.freeze({
  left: 'arrowleft',
  right: 'arrowright',
  down: 'arrowdown',
  rotate: 'arrowup',
  rotateCCW: 'z',
  rotate180: 'x',
  hardDrop: ' ',
  hold: 'c',
  hint: 'h',
});

const DEFAULT_SAVE = {
  bestScore: 0,
  endlessBestScore: 0,
  endlessBestRows: 0,
  levelBestScores: defaultLevelScores,
  levelStars: defaultLevelStars,
  completedLevels: [],
  unlockedAchievements: [],
  totalRowsCleared: 0,
  stats: {
    gamesPlayed: 0,
    bombsDetonated: 0,
    lightningFired: 0,
    rainbowSurges: 0,
    highestCombo: 0,
    obstaclesSmashed: 0,
  },
  settings: {
    sfxVolume: 0.75,
    musicVolume: 0.45,
    muted: false,
    showGhost: true,
    reducedMotion: false,
    strictProgression: false,
    crtEffect: false,
    autoCoach: true,
    theme: 'neon-void',
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  },
};

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSaveData() {
  const storage = getSafeStorage();
  if (!storage) return structuredClone(DEFAULT_SAVE);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    return {
      bestScore: Number(parsed.bestScore) || 0,
      endlessBestScore: Number(parsed.endlessBestScore) || 0,
      endlessBestRows: Number(parsed.endlessBestRows) || 0,
      levelBestScores: {
        ...DEFAULT_SAVE.levelBestScores,
        ...(parsed.levelBestScores ?? {}),
      },
      levelStars: {
        ...DEFAULT_SAVE.levelStars,
        ...(parsed.levelStars ?? {}),
      },
      completedLevels: Array.isArray(parsed.completedLevels)
        ? parsed.completedLevels.filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_LEVEL)
        : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements.filter((id) => typeof id === 'string')
        : [],
      totalRowsCleared: Number(parsed.totalRowsCleared) || 0,
      stats: {
        ...DEFAULT_SAVE.stats,
        ...(parsed.stats ?? {}),
      },
      settings: {
        ...DEFAULT_SAVE.settings,
        ...(parsed.settings ?? {}),
        keyBindings: {
          ...DEFAULT_KEY_BINDINGS,
          ...(parsed.settings?.keyBindings ?? {}),
        },
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSaveData(data) {
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function recordLevelResult({ levelId, score, rowsCleared, completed, endless = false, stars = 0 }) {
  const save = loadSaveData();
  if (score > save.bestScore) {
    save.bestScore = score;
  }
  save.totalRowsCleared += rowsCleared;
  if (endless || levelId === 0) {
    if (score > save.endlessBestScore) save.endlessBestScore = score;
    if (rowsCleared > save.endlessBestRows) save.endlessBestRows = rowsCleared;
  } else {
    if (score > (save.levelBestScores[levelId] ?? 0)) {
      save.levelBestScores[levelId] = score;
    }
    if (completed && stars > (save.levelStars[levelId] ?? 0)) {
      save.levelStars[levelId] = Math.min(3, stars);
    }
    if (completed && !save.completedLevels.includes(levelId)) {
      save.completedLevels.push(levelId);
      save.completedLevels.sort((a, b) => a - b);
    }
  }
  writeSaveData(save);
  return save;
}

export function recordCareerStats(delta = {}) {
  const save = loadSaveData();
  const s = save.stats;
  s.gamesPlayed += delta.gamesPlayed ?? 0;
  s.bombsDetonated += delta.bombsDetonated ?? 0;
  s.lightningFired += delta.lightningFired ?? 0;
  s.rainbowSurges += delta.rainbowSurges ?? 0;
  s.obstaclesSmashed += delta.obstaclesSmashed ?? 0;
  if ((delta.maxCombo ?? 0) > s.highestCombo) {
    s.highestCombo = delta.maxCombo;
  }
  writeSaveData(save);
  return save;
}

export function saveUnlockedAchievements(ids) {
  const save = loadSaveData();
  save.unlockedAchievements = [...new Set(ids)];
  writeSaveData(save);
  return save;
}

export function updateSettings(partialSettings) {
  const save = loadSaveData();
  save.settings = { ...save.settings, ...partialSettings };
  writeSaveData(save);
  return save;
}

export function getHighestUnlockedLevel(saveData) {
  if (!saveData?.settings?.strictProgression) return MAX_LEVEL;
  const maxCompleted = saveData.completedLevels.length
    ? Math.max(...saveData.completedLevels)
    : 0;
  return Math.min(MAX_LEVEL, maxCompleted + 1);
}

export function getNextResumeLevel(saveData) {
  const maxCompleted = saveData?.completedLevels?.length
    ? Math.max(...saveData.completedLevels)
    : 0;
  return Math.min(MAX_LEVEL, maxCompleted + 1);
}

export function getTotalStars(saveData) {
  const starsObj = saveData?.levelStars ?? {};
  return Object.values(starsObj).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

export function resetAllProgress() {
  const current = loadSaveData();
  const fresh = structuredClone(DEFAULT_SAVE);
  fresh.settings = current.settings;
  writeSaveData(fresh);
  return fresh;
}
