import { TUTORIAL_LEVEL, getComboMultiplier, getDifficultyPreset } from './levels.js';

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
    remainingShotBonus: 0,
    remainingTimeBonus: 0,
    bestScore: loadBestScore(),
    matches: 0,
    misses: 0,
    wrongDeliveries: 0,
    hazardHits: 0,
    streak: 0,
    bestStreak: 0,
    comboMultiplier: 1,
    maxComboMultiplier: 1,
    comboBonusTotal: 0,
    accuracyPct: 0,
    lastScoreDelta: 0,
    lastScoreEventId: 0,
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
    this.data.remainingShotBonus = 0;
    this.data.remainingTimeBonus = 0;
    this.data.matches = 0;
    this.data.misses = 0;
    this.data.wrongDeliveries = 0;
    this.data.hazardHits = 0;
    this.data.streak = 0;
    this.data.bestStreak = 0;
    this.data.comboMultiplier = 1;
    this.data.maxComboMultiplier = 1;
    this.data.comboBonusTotal = 0;
    this.data.accuracyPct = 0;
    this.data.lastScoreDelta = 0;
    this.data.lastScoreEventId = 0;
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
    if (shotIndex < 0 || shotIndex >= this.data.shotHistory.length) return false;
    const prev = this.data.shotHistory[shotIndex];
    // Never overwrite a completed match or duplicate an identical outcome
    if (prev === 'match' || prev === result) return false;

    this.data.shotHistory[shotIndex] = result;
    if (result === 'miss') {
      if (prev === 'wrong') return false;
      this.data.misses += 1;
      this.data.streak = 0;
      this.data.comboMultiplier = 1;
    } else if (result === 'wrong') {
      this.data.wrongDeliveries += 1;
      this.data.streak = 0;
      this.data.comboMultiplier = 1;
    } else if (result === 'hazard') {
      if (prev === 'wrong') {
        this.data.wrongDeliveries = Math.max(0, this.data.wrongDeliveries - 1);
      }
      this.data.hazardHits += 1;
      this.data.streak = 0;
      this.data.comboMultiplier = 1;
    }
    this.recomputeAccuracy();
    return true;
  }

  addScore(points) {
    const delta = Math.floor(points);
    const next = Math.max(0, Math.floor(this.data.score + delta));
    this.data.score = next;
    this.data.lastScoreDelta = delta;
    this.data.lastScoreEventId += 1;

    if (next > this.data.bestScore) {
      this.data.bestScore = next;
      saveBestScore(next);
    }
    return next;
  }

  recordMatch(shotIndex, points, comboBonus = 0) {
    if (shotIndex >= 0 && shotIndex < this.data.shotHistory.length) {
      const prev = this.data.shotHistory[shotIndex];
      // Prevent duplicate scoring if the same shot was already recorded as matched
      if (prev === 'match') return false;
      if (prev === 'wrong') {
        this.data.wrongDeliveries = Math.max(0, this.data.wrongDeliveries - 1);
      } else if (prev === 'miss') {
        this.data.misses = Math.max(0, this.data.misses - 1);
      }
      this.data.shotHistory[shotIndex] = 'match';
    }

    this.data.matches += 1;
    this.data.streak += 1;
    if (this.data.streak > this.data.bestStreak) {
      this.data.bestStreak = this.data.streak;
    }
    this.data.comboMultiplier = getComboMultiplier(this.data.streak);
    if (this.data.comboMultiplier > this.data.maxComboMultiplier) {
      this.data.maxComboMultiplier = this.data.comboMultiplier;
    }
    if (comboBonus > 0) {
      this.data.comboBonusTotal += Math.floor(comboBonus);
    }
    this.addScore(points);
    this.recomputeAccuracy();
    return true;
  }

  recordPenalty(shotIndex, penalty = -50) {
    const recorded = this.recordShotResult(shotIndex, 'wrong');
    if (!recorded) return false;
    this.addScore(penalty);
    return true;
  }

  recomputeAccuracy() {
    const resolved =
      this.data.matches +
      this.data.misses +
      this.data.wrongDeliveries +
      this.data.hazardHits;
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
