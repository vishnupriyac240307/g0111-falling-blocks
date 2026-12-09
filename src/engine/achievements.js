/**
 * Arcade achievement definitions and evaluator for G0111 – Falling Blocks.
 */

export const ACHIEVEMENTS = Object.freeze([
  {
    id: 'first-clear',
    title: 'First Arena Cleared',
    desc: 'Complete any stage in G0111.',
    icon: '🏅',
    check: (save) => (save.completedLevels?.length ?? 0) >= 1,
  },
  {
    id: 'combo-3x',
    title: 'Combo Striker',
    desc: 'Reach a 3x or higher consecutive clear combo.',
    icon: '🔥',
    check: (save) => (save.stats?.highestCombo ?? 0) >= 3,
  },
  {
    id: 'demolition',
    title: 'Armor Breaker',
    desc: 'Smash 10+ Obstacle Blocks with Bombs or Lightning.',
    icon: '💥',
    check: (save) => (save.stats?.obstaclesSmashed ?? 0) >= 10,
  },
  {
    id: 'prism-master',
    title: 'Prism Architect',
    desc: 'Trigger 3 Rainbow Prism Clears.',
    icon: '🌈',
    check: (save) => (save.stats?.rainbowSurges ?? 0) >= 3,
  },
  {
    id: 'no-hint-pro',
    title: 'Pure Instinct',
    desc: 'Earn a No-Hint Mastery bonus on stage clear.',
    icon: '🧠',
    check: (save, ctx) => Boolean(ctx?.noHintClear),
  },
  {
    id: 'endless-wave-5',
    title: 'Endless Survivor',
    desc: 'Reach 32+ rows in Endless Survival mode.',
    icon: '♾️',
    check: (save) => (save.endlessBestRows ?? 0) >= 32,
  },
  {
    id: 'star-collector',
    title: 'Star Tactician',
    desc: 'Collect 15+ Campaign Stars across arenas.',
    icon: '⭐',
    check: (save) =>
      Object.values(save.levelStars ?? {}).reduce((a, b) => a + (Number(b) || 0), 0) >= 15,
  },
  {
    id: 'campaign-champ',
    title: 'Storm Conqueror',
    desc: 'Clear all 10 campaign arenas.',
    icon: '👑',
    check: (save) => (save.completedLevels?.length ?? 0) >= 10,
  },
]);

export function evaluateNewAchievements(saveData, context = {}) {
  const unlockedSet = new Set(saveData.unlockedAchievements ?? []);
  const newlyUnlocked = [];
  for (const medal of ACHIEVEMENTS) {
    if (!unlockedSet.has(medal.id) && medal.check(saveData, context)) {
      newlyUnlocked.push(medal);
      unlockedSet.add(medal.id);
    }
  }
  return {
    unlockedIds: [...unlockedSet],
    newlyUnlocked,
  };
}
