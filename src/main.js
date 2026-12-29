import { GameEngine } from './game/engine.js';
import { GameState } from './game/state.js';

const appEl = document.getElementById('app');
const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const bestScoreEl = document.getElementById('best-score');
const stateBadgeEl = document.getElementById('state-badge');
const pauseBtn = document.getElementById('pause-btn');
const debugBtn = document.getElementById('debug-btn');
const muteBtn = document.getElementById('mute-btn');

const overlays = {
  [GameState.MENU]: document.getElementById('overlay-menu'),
  [GameState.PAUSED]: document.getElementById('overlay-paused'),
  [GameState.GAME_OVER]: document.getElementById('overlay-gameover'),
};

const finalScoreEl = document.getElementById('final-score');
const finalBestEl = document.getElementById('final-best');

const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');
const menuBtn = document.getElementById('menu-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const gameOverMenuBtn = document.getElementById('gameover-menu-btn');

function syncOverlays(status, data) {
  appEl.dataset.state = status;
  stateBadgeEl.textContent = status.toUpperCase();

  for (const [key, element] of Object.entries(overlays)) {
    if (!element) continue;
    element.classList.toggle('hidden', key !== status);
  }

  const canPause = status === GameState.PLAYING || status === GameState.PAUSED;
  pauseBtn.disabled = !canPause;
  pauseBtn.textContent = status === GameState.PAUSED ? 'Resume' : 'Pause';

  if (status === GameState.GAME_OVER) {
    finalScoreEl.textContent = String(data.score);
    finalBestEl.textContent = String(data.bestScore);
  }
}

const engine = new GameEngine({
  canvas,
  onScoreChange(score, bestScore) {
    scoreEl.textContent = String(score);
    bestScoreEl.textContent = String(bestScore);
  },
  onStateChange(nextState, _prevState, data) {
    syncOverlays(nextState, data);
  },
  onDebugChange(enabled) {
    debugBtn.setAttribute('aria-pressed', String(enabled));
  },
  onMuteChange(muted) {
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.textContent = muted ? 'Muted' : 'SFX';
  },
});

startBtn.addEventListener('click', () => engine.start());
resumeBtn.addEventListener('click', () => engine.resume());
restartBtn.addEventListener('click', () => engine.restart());
menuBtn.addEventListener('click', () => engine.returnToMenu());
playAgainBtn.addEventListener('click', () => engine.restart());
gameOverMenuBtn.addEventListener('click', () => engine.returnToMenu());
pauseBtn.addEventListener('click', () => engine.togglePause());
debugBtn.addEventListener('click', () => engine.toggleDebug());
muteBtn.addEventListener('click', () => engine.toggleMute());

engine.init();

window.addEventListener('beforeunload', () => engine.destroy(), { once: true });
