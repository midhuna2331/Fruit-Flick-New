import { TUTORIAL_LEVEL, getDifficultyPreset } from './levels.js';

export const STORAGE_KEY_BEST_SCORE = 'fruit-flick:best-score';

export const GameState = Object.freeze({
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'gameover',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [GameState.MENU]: [GameState.PLAYING],
  [GameState.PLAYING]: [GameState.PAUSED, GameState.GAME_OVER, GameState.MENU],
  [GameState.PAUSED]: [GameState.PLAYING, GameState.MENU, GameState.GAME_OVER],
  [GameState.GAME_OVER]: [GameState.PLAYING, GameState.MENU],
});

export function loadBestScore() {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY_BEST_SCORE));
    return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(bestScore) {
  try {
    localStorage.setItem(STORAGE_KEY_BEST_SCORE, String(Math.floor(bestScore)));
  } catch {
    // Ignore storage access errors (e.g., restricted environments)
  }
}

function createEmptyShotHistory(count) {
  return Array.from({ length: count }, () => 'pending');
}

export function createInitialState(level = TUTORIAL_LEVEL, difficultyId = 'normal') {
  const preset = getDifficultyPreset(difficultyId);
  return {
    status: GameState.MENU,
    levelId: level.id,
    levelName: level.name,
    difficultyId: preset.id,
    difficultyLabel: preset.label,
    score: 0,
    bonusScore: 0,
    bestScore: loadBestScore(),
    matches: 0,
    misses: 0,
    hazardHits: 0,
    streak: 0,
    bestStreak: 0,
    accuracyPct: 0,
    targetMatches: level.targetMatches,
    shotsUsed: 0,
    maxShots: level.maxShots,
    shotsLeft: level.maxShots,
    shotHistory: createEmptyShotHistory(level.maxShots),
    timeLimit: level.timeLimit,
    timeLeft: level.timeLimit,
    outcome: null, // 'win' | 'lose' | null
    endReason: null, // 'target' | 'shots' | 'time' | null
    starsEarned: 0,
    objectives: [],
    newlyUnlockedLevel: null,
    elapsed: 0,
    frameCount: 0,
    lastTransitionAt: performance.now(),
  };
}

/**
 * Manages valid game state transitions, per-shot tracking, streaks,
 * difficulty presets, and persistent best score.
 */
export class StateManager {
  constructor(initialState = createInitialState()) {
    this.data = initialState;
    this.listeners = new Set();
  }

  get current() {
    return this.data.status;
  }

  is(state) {
    return this.data.status === state;
  }

  canTransition(nextState) {
    if (this.data.status === nextState) return false;
    const allowed = ALLOWED_TRANSITIONS[this.data.status];
    return Array.isArray(allowed) && allowed.includes(nextState);
  }

  transition(nextState) {
    if (!this.canTransition(nextState)) {
      return false;
    }

    const previousState = this.data.status;
    this.data.status = nextState;
    this.data.lastTransitionAt = performance.now();

    for (const listener of this.listeners) {
      listener(nextState, previousState, this.data);
    }

    return true;
  }

  setDifficulty(difficultyId) {
    const preset = getDifficultyPreset(difficultyId);
    this.data.difficultyId = preset.id;
    this.data.difficultyLabel = preset.label;
    return preset;
  }

  resetRun(level = TUTORIAL_LEVEL) {
    this.data.levelId = level.id;
    this.data.levelName = level.name;
    this.data.score = 0;
    this.data.bonusScore = 0;
    this.data.matches = 0;
    this.data.misses = 0;
    this.data.hazardHits = 0;
    this.data.streak = 0;
    this.data.bestStreak = 0;
    this.data.accuracyPct = 0;
    this.data.targetMatches = level.targetMatches;
    this.data.shotsUsed = 0;
    this.data.maxShots = level.maxShots;
    this.data.shotsLeft = level.maxShots;
    this.data.shotHistory = createEmptyShotHistory(level.maxShots);
    this.data.timeLimit = level.timeLimit;
    this.data.timeLeft = level.timeLimit;
    this.data.outcome = null;
    this.data.endReason = null;
    this.data.starsEarned = 0;
    this.data.objectives = [];
    this.data.newlyUnlockedLevel = null;
    this.data.elapsed = 0;
    this.data.frameCount = 0;
  }

  consumeShot() {
    if (this.data.shotsLeft <= 0) return false;
    const shotIdx = this.data.shotsUsed;
    this.data.shotsUsed += 1;
    this.data.shotsLeft = Math.max(0, this.data.maxShots - this.data.shotsUsed);
    if (shotIdx < this.data.shotHistory.length) {
      this.data.shotHistory[shotIdx] = 'flying';
    }
    this.recomputeAccuracy();
    return true;
  }

  recordShotResult(shotIndex, result) {
    if (shotIndex < 0 || shotIndex >= this.data.shotHistory.length) return;
    if (this.data.shotHistory[shotIndex] === 'match') return;

    this.data.shotHistory[shotIndex] = result;
    if (result === 'miss') {
      this.data.misses += 1;
      this.data.streak = 0;
    } else if (result === 'hazard') {
      this.data.hazardHits += 1;
      this.data.streak = 0;
    }
    this.recomputeAccuracy();
  }

  addScore(points) {
    const next = Math.max(0, Math.floor(this.data.score + points));
    this.data.score = next;

    if (next > this.data.bestScore) {
      this.data.bestScore = next;
      saveBestScore(next);
    }
  }

  recordMatch(shotIndex, points) {
    this.data.matches += 1;
    this.data.streak += 1;
    if (this.data.streak > this.data.bestStreak) {
      this.data.bestStreak = this.data.streak;
    }
    if (shotIndex >= 0 && shotIndex < this.data.shotHistory.length) {
      this.data.shotHistory[shotIndex] = 'match';
    }
    this.addScore(points);
    this.recomputeAccuracy();
  }

  recomputeAccuracy() {
    const resolved = this.data.matches + this.data.misses + this.data.hazardHits;
    this.data.accuracyPct = resolved > 0 ? Math.round((this.data.matches / resolved) * 100) : 0;
  }

  setOutcome(outcome, endReason) {
    this.data.outcome = outcome;
    this.data.endReason = endReason;
    this.recomputeAccuracy();
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
