export const STORAGE_KEY_BEST_SCORE = 'fruit-flick:best-score';

export function createInitialState() {
  let bestScore = 0;
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY_BEST_SCORE));
    if (Number.isFinite(saved) && saved > 0) {
      bestScore = saved;
    }
  } catch {
    // Ignore storage access errors (e.g., restricted environments)
  }

  return {
    status: 'idle', // 'idle' | 'playing' | 'paused' | 'gameover'
    score: 0,
    bestScore,
    elapsed: 0,
  };
}

export function saveBestScore(bestScore) {
  try {
    localStorage.setItem(STORAGE_KEY_BEST_SCORE, String(bestScore));
  } catch {
    // Ignore storage access errors
  }
}
