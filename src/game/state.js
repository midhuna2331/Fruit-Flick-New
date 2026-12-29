import { TUTORIAL_LEVEL } from './levels.js';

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

export function createInitialState(level = TUTORIAL_LEVEL) {
  return {
    status: GameState.MENU,
    levelId: level.id,
    levelName: level.name,
    score: 0,
    bonusScore: 0,
    bestScore: loadBestScore(),
    matches: 0,
    targetMatches: level.targetMatches,
    shotsUsed: 0,
    maxShots: level.maxShots,
    shotsLeft: level.maxShots,
    timeLimit: level.timeLimit,
    timeLeft: level.timeLimit,
    outcome: null, // 'win' | 'lose' | null
    endReason: null, // 'target' | 'shots' | 'time' | null
    elapsed: 0,
    frameCount: 0,
    lastTransitionAt: performance.now(),
  };
}

/**
 * Manages valid game state transitions, round metrics, and persistent best score.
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

  resetRun(level = TUTORIAL_LEVEL) {
    this.data.levelId = level.id;
    this.data.levelName = level.name;
    this.data.score = 0;
    this.data.bonusScore = 0;
    this.data.matches = 0;
    this.data.targetMatches = level.targetMatches;
    this.data.shotsUsed = 0;
    this.data.maxShots = level.maxShots;
    this.data.shotsLeft = level.maxShots;
    this.data.timeLimit = level.timeLimit;
    this.data.timeLeft = level.timeLimit;
    this.data.outcome = null;
    this.data.endReason = null;
    this.data.elapsed = 0;
    this.data.frameCount = 0;
  }

  consumeShot() {
    if (this.data.shotsLeft <= 0) return false;
    this.data.shotsUsed += 1;
    this.data.shotsLeft = Math.max(0, this.data.maxShots - this.data.shotsUsed);
    return true;
  }

  addScore(points) {
    const next = Math.max(0, Math.floor(this.data.score + points));
    this.data.score = next;

    if (next > this.data.bestScore) {
      this.data.bestScore = next;
      saveBestScore(next);
    }
  }

  recordMatch(points) {
    this.data.matches += 1;
    this.addScore(points);
  }

  setOutcome(outcome, endReason) {
    this.data.outcome = outcome;
    this.data.endReason = endReason;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
