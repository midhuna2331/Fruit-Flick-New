import { GameEngine } from './game/engine.js';
import { getNextLevel } from './game/levels.js';
import { GameState } from './game/state.js';

const appEl = document.getElementById('app');
const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const matchesEl = document.getElementById('matches');
const shotsEl = document.getElementById('shots');
const timerEl = document.getElementById('timer');
const timerPillEl = document.getElementById('timer-pill');
const bestScoreEl = document.getElementById('best-score');
const pauseBtn = document.getElementById('pause-btn');
const debugBtn = document.getElementById('debug-btn');
const muteBtn = document.getElementById('mute-btn');

const overlays = {
  [GameState.MENU]: document.getElementById('overlay-menu'),
  [GameState.PAUSED]: document.getElementById('overlay-paused'),
  [GameState.GAME_OVER]: document.getElementById('overlay-gameover'),
};

const menuLevelTagEl = document.getElementById('menu-level-tag');
const menuLevelDescEl = document.getElementById('menu-level-desc');
const levelChipEls = Array.from(document.querySelectorAll('.level-chip'));

const resultCardEl = document.getElementById('result-card');
const resultTagEl = document.getElementById('result-tag');
const resultTitleEl = document.getElementById('result-title');
const resultSubtitleEl = document.getElementById('result-subtitle');
const finalScoreEl = document.getElementById('final-score');
const finalMatchesEl = document.getElementById('final-matches');
const finalBestEl = document.getElementById('final-best');
const bonusNoteEl = document.getElementById('bonus-note');

const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');
const menuBtn = document.getElementById('menu-btn');
const nextLevelBtn = document.getElementById('next-level-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const gameOverMenuBtn = document.getElementById('gameover-menu-btn');

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function syncLevelUi(level) {
  appEl.dataset.theme = level.theme || 'orchard';
  menuLevelTagEl.textContent = level.name;
  menuLevelDescEl.textContent = level.description;
  resultTagEl.textContent = level.name;

  for (const chip of levelChipEls) {
    chip.classList.toggle('active', chip.dataset.levelId === level.id);
  }
}

function syncHud(data) {
  scoreEl.textContent = String(data.score);
  bestScoreEl.textContent = String(data.bestScore);
  matchesEl.textContent = `${data.matches}/${data.targetMatches}`;
  shotsEl.textContent = String(data.shotsLeft);
  timerEl.textContent = formatClock(data.timeLeft);

  const isUrgent = data.status === GameState.PLAYING && data.timeLeft <= 10;
  timerPillEl.classList.toggle('urgent', isUrgent);
}

function syncResultOverlay(data) {
  const isWin = data.outcome === 'win';
  const nextLevel = isWin ? getNextLevel(data.levelId) : null;

  resultCardEl.classList.toggle('win', isWin);
  resultCardEl.classList.toggle('lose', !isWin);

  if (isWin) {
    resultTitleEl.textContent = 'You Win!';
    resultSubtitleEl.textContent =
      `Matched ${data.matches} fruits with ${data.shotsLeft} shots & ${formatClock(data.timeLeft)} left!`;
    if (data.bonusScore > 0) {
      bonusNoteEl.textContent = `Includes +${data.bonusScore} time & shots bonus!`;
      bonusNoteEl.classList.remove('hidden');
    } else {
      bonusNoteEl.classList.add('hidden');
    }
  } else {
    resultTitleEl.textContent = data.endReason === 'time' ? "Time's Up!" : 'Out of Shots!';
    resultSubtitleEl.textContent =
      `You matched ${data.matches}/${data.targetMatches} fruits. Give it another try!`;
    bonusNoteEl.classList.add('hidden');
  }

  if (nextLevel) {
    nextLevelBtn.textContent = `Play ${nextLevel.shortName} →`;
    nextLevelBtn.dataset.levelId = nextLevel.id;
    nextLevelBtn.classList.remove('hidden');
    playAgainBtn.classList.remove('btn-primary');
    playAgainBtn.classList.add('btn-secondary');
  } else {
    nextLevelBtn.classList.add('hidden');
    playAgainBtn.classList.remove('btn-secondary');
    playAgainBtn.classList.add('btn-primary');
  }

  finalScoreEl.textContent = String(data.score);
  finalMatchesEl.textContent = `${data.matches}/${data.targetMatches}`;
  finalBestEl.textContent = String(data.bestScore);
}

function syncOverlays(status, data) {
  appEl.dataset.state = status;

  for (const [key, element] of Object.entries(overlays)) {
    if (!element) continue;
    element.classList.toggle('hidden', key !== status);
  }

  const canPause = status === GameState.PLAYING || status === GameState.PAUSED;
  pauseBtn.disabled = !canPause;
  pauseBtn.textContent = status === GameState.PAUSED ? 'Resume' : 'Pause';

  syncHud(data);

  if (status === GameState.GAME_OVER) {
    syncResultOverlay(data);
  }
}

const engine = new GameEngine({
  canvas,
  onHudChange(data) {
    syncHud(data);
  },
  onLevelChange(level) {
    syncLevelUi(level);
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

for (const chip of levelChipEls) {
  chip.addEventListener('click', () => {
    engine.audio.play('button');
    engine.selectLevel(chip.dataset.levelId, false);
  });
}

startBtn.addEventListener('click', () => engine.start());
resumeBtn.addEventListener('click', () => engine.resume());
restartBtn.addEventListener('click', () => engine.restart());
menuBtn.addEventListener('click', () => engine.returnToMenu());
nextLevelBtn.addEventListener('click', () => {
  const nextId = nextLevelBtn.dataset.levelId;
  if (nextId) engine.selectLevel(nextId, true);
});
playAgainBtn.addEventListener('click', () => engine.restart());
gameOverMenuBtn.addEventListener('click', () => engine.returnToMenu());
pauseBtn.addEventListener('click', () => engine.togglePause());
debugBtn.addEventListener('click', () => engine.toggleDebug());
muteBtn.addEventListener('click', () => engine.toggleMute());

engine.init();

window.addEventListener('beforeunload', () => engine.destroy(), { once: true });
