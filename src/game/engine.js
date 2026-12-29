import { createInitialState, saveBestScore } from './state.js';

export class GameEngine {
  constructor({ canvas, onScoreChange }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onScoreChange = onScoreChange;

    this.state = createInitialState();
    this.width = 0;
    this.height = 0;
    this.rafId = null;
    this.lastTimestamp = 0;

    this.handleResize = this.handleResize.bind(this);
    this.loop = this.loop.bind(this);
  }

  init() {
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.notifyScore();
    this.render();
  }

  destroy() {
    window.removeEventListener('resize', this.handleResize);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  start() {
    this.state.status = 'playing';
    this.state.score = 0;
    this.state.elapsed = 0;
    this.notifyScore();

    if (this.rafId === null) {
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  addScore(points) {
    this.state.score += points;
    if (this.state.score > this.state.bestScore) {
      this.state.bestScore = this.state.score;
      saveBestScore(this.state.bestScore);
    }
    this.notifyScore();
  }

  notifyScore() {
    if (typeof this.onScoreChange === 'function') {
      this.onScoreChange(this.state.score, this.state.bestScore);
    }
  }

  handleResize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));

    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.state.status !== 'playing') {
      this.render();
    }
  }

  loop(timestamp) {
    const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;

    this.update(dt);
    this.render();

    if (this.state.status === 'playing') {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = null;
    }
  }

  update(dt) {
    this.state.elapsed += dt;
  }

  render() {
    const { ctx, width, height } = this;
    ctx.clearRect(0, 0, width, height);

    // Subtle background grid placeholder
    const gridSize = 48;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = gridSize; x < width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = gridSize; y < height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    if (this.state.status === 'playing') {
      const pulse = Math.sin(this.state.elapsed * 3) * 6;
      const cx = width / 2;
      const cy = height / 2;

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(cx, cy, 26 + pulse * 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(cx + 8, cy - 28, 10, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
