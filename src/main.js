import { GameEngine } from './game/engine.js';

const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const bestScoreEl = document.getElementById('best-score');
const overlayEl = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');

const engine = new GameEngine({
  canvas,
  onScoreChange(score, bestScore) {
    scoreEl.textContent = String(score);
    bestScoreEl.textContent = String(bestScore);
  },
});

startBtn.addEventListener('click', () => {
  overlayEl.classList.add('hidden');
  engine.start();
});

engine.init();
