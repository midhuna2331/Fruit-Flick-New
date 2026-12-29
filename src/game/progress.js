import { LEVELS } from './levels.js';

export const STORAGE_KEY_PROGRESS = 'fruit-flick:progress:v1';

function createDefaultData() {
  const unlocked = LEVELS.filter((lvl) => !lvl.lockedByDefault).map((lvl) => lvl.id);
  return {
    unlockedLevels: unlocked,
    levels: {}, // { [levelId]: { completed, bestScore, bestStars, bestAccuracy, plays } }
  };
}

/**
 * Persists per-level stars, best scores, best accuracy, completion status,
 * and automatic level unlocks in localStorage (with safe fallback in Node/restricted envs).
 */
export class ProgressManager {
  constructor(storageKey = STORAGE_KEY_PROGRESS) {
    this.storageKey = storageKey;
    this.data = this.load();
  }

  load() {
    const fallback = createDefaultData();
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return fallback;

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;

      const unlockedSet = new Set(fallback.unlockedLevels);
      if (Array.isArray(parsed.unlockedLevels)) {
        for (const id of parsed.unlockedLevels) {
          if (typeof id === 'string') unlockedSet.add(id);
        }
      }

      return {
        unlockedLevels: Array.from(unlockedSet),
        levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      };
    } catch {
      return fallback;
    }
  }

  save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch {
      // Ignore storage access errors
    }
  }

  isUnlocked(levelId) {
    return this.data.unlockedLevels.includes(levelId);
  }

  unlock(levelId) {
    if (!levelId || this.isUnlocked(levelId)) return false;
    this.data.unlockedLevels.push(levelId);
    this.save();
    return true;
  }

  getLevelProgress(levelId) {
    const entry = this.data.levels[levelId];
    return {
      completed: Boolean(entry?.completed),
      bestScore: Number(entry?.bestScore) || 0,
      bestStars: Number(entry?.bestStars) || 0,
      bestAccuracy: Number(entry?.bestAccuracy) || 0,
      plays: Number(entry?.plays) || 0,
    };
  }

  getTotalStars() {
    return Object.values(this.data.levels).reduce(
      (sum, entry) => sum + (Number(entry?.bestStars) || 0),
      0
    );
  }

  getTotalScore() {
    return Object.values(this.data.levels).reduce(
      (sum, entry) => sum + (Number(entry?.bestScore) || 0),
      0
    );
  }

  getOverallAccuracy() {
    const entries = Object.values(this.data.levels).filter(
      (e) => Number(e?.plays) > 0 && Number(e?.bestAccuracy) > 0
    );
    if (entries.length === 0) return 0;
    const sum = entries.reduce((acc, e) => acc + (Number(e.bestAccuracy) || 0), 0);
    return Math.round(sum / entries.length);
  }

  /**
   * Records a completed run and automatically unlocks any dependent next level on win.
   * Returns `{ newlyUnlockedLevel, levelProgress }`.
   */
  recordResult(level, result) {
    const { outcome, score = 0, stars = 0, accuracyPct = 0 } = result;
    const prev = this.getLevelProgress(level.id);

    const updated = {
      completed: prev.completed || outcome === 'win',
      bestScore: Math.max(prev.bestScore, Math.floor(score)),
      bestStars: Math.max(prev.bestStars, Math.min(3, Math.max(0, Math.floor(stars)))),
      bestAccuracy: Math.max(prev.bestAccuracy, Math.min(100, Math.max(0, Math.round(accuracyPct)))),
      plays: prev.plays + 1,
    };

    this.data.levels[level.id] = updated;

    let newlyUnlockedLevel = null;
    if (outcome === 'win') {
      const dependents = LEVELS.filter((lvl) => lvl.unlockAfter === level.id);
      for (const dep of dependents) {
        if (this.unlock(dep.id)) {
          newlyUnlockedLevel = dep;
        }
      }
    }

    this.save();
    return {
      newlyUnlockedLevel,
      levelProgress: updated,
    };
  }

  getSnapshot() {
    return {
      unlockedLevels: [...this.data.unlockedLevels],
      levels: { ...this.data.levels },
      totalStars: this.getTotalStars(),
      totalScore: this.getTotalScore(),
      overallAccuracy: this.getOverallAccuracy(),
    };
  }

  reset() {
    this.data = createDefaultData();
    this.save();
  }
}
