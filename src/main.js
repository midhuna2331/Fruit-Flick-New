import { GameEngine } from './game/engine.js';
import { LEVELS, getNextLevel } from './game/levels.js';
import { GameState } from './game/state.js';

const appEl = document.getElementById('app');
const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const scorePillEl = scoreEl.closest('.hud-pill');
const comboPillEl = document.getElementById('combo-pill');
const comboMultEl = document.getElementById('combo-mult');
let lastScoreEventId = 0;
const matchesEl = document.getElementById('matches');
const shotsEl = document.getElementById('shots');
const shotTrackerEl = document.getElementById('shot-tracker');
const timerEl = document.getElementById('timer');
const timerPillEl = document.getElementById('timer-pill');
const bestScoreEl = document.getElementById('best-score');
const speedBtn = document.getElementById('speed-btn');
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
const totalStarsPillEl = document.getElementById('total-stars-pill');
const menuObjectivesEl = document.getElementById('menu-objectives');
const levelChipEls = Array.from(document.querySelectorAll('.level-chip'));
const diffChipEls = Array.from(document.querySelectorAll('.diff-chip'));

const resultCardEl = document.getElementById('result-card');
const resultTagEl = document.getElementById('result-tag');
const resultTitleEl = document.getElementById('result-title');
const resultStarsEl = document.getElementById('result-stars');
const unlockBannerEl = document.getElementById('unlock-banner');
const resultSubtitleEl = document.getElementById('result-subtitle');
const objectivesListEl = document.getElementById('objectives-list');
const finalScoreEl = document.getElementById('final-score');
const finalMatchesEl = document.getElementById('final-matches');
const finalAccuracyEl = document.getElementById('final-accuracy');
const finalBestEl = document.getElementById('final-best');
const bonusNoteEl = document.getElementById('bonus-note');
const allLevelsSummaryEl = document.getElementById('all-levels-summary');
const summaryTotalScoreEl = document.getElementById('summary-total-score');
const summaryTotalStarsEl = document.getElementById('summary-total-stars');
const summaryAvgAccEl = document.getElementById('summary-avg-acc');
const summaryListEl = document.getElementById('summary-list');

const startBtn = document.getElementById('start-btn');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');
const menuBtn = document.getElementById('menu-btn');
const nextLevelBtn = document.getElementById('next-level-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const gameOverMenuBtn = document.getElementById('gameover-menu-btn');

let latestProgress = null;

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function renderStarsText(stars) {
  const n = Math.max(0, Math.min(3, Math.floor(stars || 0)));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function syncShotTracker(history) {
  if (!Array.isArray(history)) return;

  if (shotTrackerEl.children.length !== history.length) {
    shotTrackerEl.innerHTML = '';
    for (let i = 0; i < history.length; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'shot-dot';
      dot.title = `Shot ${i + 1}`;
      shotTrackerEl.appendChild(dot);
    }
  }

  for (let i = 0; i < history.length; i += 1) {
    const dot = shotTrackerEl.children[i];
    dot.className = `shot-dot ${history[i]}`;
  }
}

function syncProgressUi(snapshot) {
  if (!snapshot) return;
  latestProgress = snapshot;

  const maxStars = LEVELS.length * 3;
  totalStarsPillEl.textContent = `★ ${snapshot.totalStars}/${maxStars}`;

  for (const chip of levelChipEls) {
    const id = chip.dataset.levelId;
    const unlocked = snapshot.unlockedLevels.includes(id);
    chip.classList.toggle('locked', !unlocked);
    chip.setAttribute('aria-disabled', String(!unlocked));

    const starsEl = chip.querySelector(`[data-stars-for="${id}"]`);
    if (!starsEl) continue;

    if (!unlocked) {
      starsEl.textContent = 'LOCKED';
      chip.title = 'Complete the previous level to unlock';
    } else {
      const entry = snapshot.levels[id];
      starsEl.textContent = renderStarsText(entry?.bestStars || 0);
      chip.title = entry?.completed
        ? `Best: ${entry.bestScore} pts · ${entry.bestAccuracy}%`
        : 'Ready to play';
    }
  }
}

function syncDifficultyUi(difficultyId, label) {
  if (label) {
    speedBtn.textContent = label;
  }
  for (const chip of diffChipEls) {
    chip.classList.toggle('active', chip.dataset.difficultyId === difficultyId);
  }
}

function syncLevelUi(level, progressSnapshot) {
  appEl.dataset.theme = level.theme || 'orchard';
  menuLevelTagEl.textContent = level.name;
  menuLevelDescEl.textContent = level.description;
  resultTagEl.textContent = level.name;

  // Compact objectives preview on the Menu card
  menuObjectivesEl.innerHTML = '';
  const items = [
    `★ Match ${level.targetMatches}`,
    `★★ Score ${level.targetScore}+`,
    `★★★ Accuracy ${level.targetAccuracy}%+`,
  ];
  for (const label of items) {
    const pill = document.createElement('span');
    pill.className = 'menu-obj-pill';
    pill.textContent = label;
    menuObjectivesEl.appendChild(pill);
  }

  for (const chip of levelChipEls) {
    chip.classList.toggle('active', chip.dataset.levelId === level.id);
  }

  if (progressSnapshot) {
    syncProgressUi(progressSnapshot);
  }
}

function syncHud(data) {
  scoreEl.textContent = String(data.score);
  bestScoreEl.textContent = String(data.bestScore);
  matchesEl.textContent = `${data.matches}/${data.targetMatches}`;
  shotsEl.textContent = String(data.shotsLeft);
  timerEl.textContent = formatClock(data.timeLeft);
  syncShotTracker(data.shotHistory);
  syncDifficultyUi(data.difficultyId, data.difficultyLabel);

  const isUrgent = data.status === GameState.PLAYING && data.timeLeft <= 10;
  timerPillEl.classList.toggle('urgent', isUrgent);

  if (comboPillEl && comboMultEl) {
    const hot = data.status === GameState.PLAYING && (data.streak || 0) >= 2;
    comboPillEl.classList.toggle('hidden', !hot);
    if (hot) {
      comboMultEl.textContent = `${data.comboMultiplier}×`;
    }
  }

  if (scorePillEl && data.lastScoreEventId > lastScoreEventId) {
    lastScoreEventId = data.lastScoreEventId;
    scorePillEl.classList.remove('score-gain', 'score-loss');
    // Force reflow so rapid consecutive deliveries re-trigger the animation cleanly
    void scorePillEl.offsetWidth;
    if (data.lastScoreDelta > 0) {
      scorePillEl.classList.add('score-gain');
    } else if (data.lastScoreDelta < 0) {
      scorePillEl.classList.add('score-loss');
    }
  } else if (data.lastScoreEventId === 0) {
    lastScoreEventId = 0;
  }
}

function syncResultOverlay(data) {
  const isWin = data.outcome === 'win';
  const nextLevel = isWin ? getNextLevel(data.levelId) : null;
  const nextUnlocked =
    nextLevel && latestProgress?.unlockedLevels?.includes(nextLevel.id);

  resultCardEl.classList.toggle('win', isWin);
  resultCardEl.classList.toggle('lose', !isWin);

  // Star rewards row
  const starSlots = resultStarsEl.querySelectorAll('.star-slot');
  starSlots.forEach((slot, idx) => {
    slot.classList.toggle('earned', isWin && idx < (data.starsEarned || 0));
  });

  // Unlock celebration banner when Level 3 unlocks automatically
  if (data.newlyUnlockedLevel) {
    unlockBannerEl.textContent = `Unlocked ${data.newlyUnlockedLevel.shortName}: ${data.newlyUnlockedLevel.name}!`;
    unlockBannerEl.classList.remove('hidden');
  } else {
    unlockBannerEl.classList.add('hidden');
  }

  // Objectives checklist
  objectivesListEl.innerHTML = '';
  if (Array.isArray(data.objectives)) {
    for (const obj of data.objectives) {
      const li = document.createElement('li');
      li.className = `objective-row${obj.met ? ' met' : ''}`;
      li.innerHTML = `<span>${obj.met ? '✓' : '○'} ${obj.label}</span><strong>${obj.current}</strong>`;
      objectivesListEl.appendChild(li);
    }
  }

  if (isWin) {
    const isFinalLevel = !nextLevel;
    resultTitleEl.textContent =
      isFinalLevel
        ? data.starsEarned === 3
          ? 'Champion!'
          : 'All Clear!'
        : data.starsEarned === 3
          ? 'Perfect!'
          : 'Level Clear!';
    resultSubtitleEl.textContent =
      `Matched ${data.matches} fruits · Max combo ${data.maxComboMultiplier || 1}× · ${formatClock(data.timeLeft)} left!`;
    const parts = [];
    if (data.comboBonusTotal > 0) parts.push(`+${data.comboBonusTotal} combo`);
    if (data.remainingShotBonus > 0) parts.push(`+${data.remainingShotBonus} shots left`);
    if (data.remainingTimeBonus > 0) parts.push(`+${data.remainingTimeBonus} time left`);
    if (parts.length > 0) {
      bonusNoteEl.textContent = `Includes ${parts.join(' · ')}!`;
      bonusNoteEl.classList.remove('hidden');
    } else {
      bonusNoteEl.classList.add('hidden');
    }
  } else {
    resultTitleEl.textContent = data.endReason === 'time' ? "Time's Up!" : 'Out of Shots!';
    resultSubtitleEl.textContent =
      `You matched ${data.matches}/${data.targetMatches} fruits. Replay to earn stars!`;
    bonusNoteEl.classList.add('hidden');
  }

  if (nextLevel && nextUnlocked) {
    nextLevelBtn.textContent = `Play ${nextLevel.shortName} →`;
    nextLevelBtn.dataset.levelId = nextLevel.id;
    nextLevelBtn.classList.remove('hidden');
    playAgainBtn.textContent = 'Replay';
    playAgainBtn.classList.remove('btn-primary');
    playAgainBtn.classList.add('btn-secondary');
  } else {
    nextLevelBtn.classList.add('hidden');
    playAgainBtn.textContent = isWin ? 'Replay' : 'Try Again';
    playAgainBtn.classList.remove('btn-secondary');
    playAgainBtn.classList.add('btn-primary');
  }

  finalScoreEl.textContent = String(data.score);
  finalMatchesEl.textContent = `${data.matches}/${data.targetMatches}`;
  finalAccuracyEl.textContent = `${data.accuracyPct ?? 0}%`;
  finalBestEl.textContent = String(data.bestScore);

  // Render all-level campaign statistics & star collection summary
  if (allLevelsSummaryEl && latestProgress) {
    const showSummary = !nextLevel || isWin;
    allLevelsSummaryEl.classList.toggle('hidden', !showSummary);
    if (showSummary) {
      summaryTotalScoreEl.textContent = `Total: ${latestProgress.totalScore ?? 0}`;
      summaryTotalStarsEl.textContent = `★ ${latestProgress.totalStars ?? 0}/${LEVELS.length * 3}`;
      summaryAvgAccEl.textContent = `Avg: ${latestProgress.overallAccuracy ?? 0}%`;

      summaryListEl.innerHTML = '';
      for (const lvl of LEVELS) {
        const entry = latestProgress.levels?.[lvl.id];
        const unlocked = latestProgress.unlockedLevels?.includes(lvl.id);
        const li = document.createElement('li');
        li.className = `summary-row${entry?.completed ? ' done' : ''}`;
        const statusText = unlocked
          ? `${entry?.bestScore ?? 0} pts · ${entry?.bestAccuracy ?? 0}%`
          : 'LOCKED';
        li.innerHTML = `<span>${lvl.order}. ${lvl.shortName}</span><span class="summary-row-stars">${unlocked ? renderStarsText(entry?.bestStars || 0) : '🔒'}</span><span>${statusText}</span>`;
        summaryListEl.appendChild(li);
      }
    }
  }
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
  onLevelChange(level, progressSnapshot) {
    syncLevelUi(level, progressSnapshot);
  },
  onProgressChange(progressSnapshot) {
    syncProgressUi(progressSnapshot);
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
    const selected = engine.selectLevel(chip.dataset.levelId, false);
    if (selected) {
      engine.audio.play('button');
    }
  });
}

for (const chip of diffChipEls) {
  chip.addEventListener('click', () => {
    engine.audio.play('button');
    engine.setDifficulty(chip.dataset.difficultyId);
  });
}

speedBtn.addEventListener('click', () => {
  engine.audio.play('button');
  engine.cycleDifficulty();
});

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
