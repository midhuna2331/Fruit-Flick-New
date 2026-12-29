import { InputManager } from './input.js';
import { Renderer } from './renderer.js';
import { GameState, StateManager } from './state.js';
import { DEFAULT_VIRTUAL_HEIGHT, DEFAULT_VIRTUAL_WIDTH, Viewport } from './viewport.js';
import { clamp, distance } from '../utils/math.js';

const FIXED_STEP = 1 / 60; // 60 Hz deterministic simulation step
const MAX_DELTA_TIME = 0.05; // 50 ms clamp to guard against tab switches / stalls
const MAX_SUB_STEPS = 5; // Prevent spiral of death on slow frames

/**
 * Core Fruit Flick engine: coordinates responsive viewport scaling,
 * Canvas 2D renderer, unified input, state machine, and a stable
 * fixed-timestep requestAnimationFrame loop.
 */
export class GameEngine {
  constructor({
    canvas,
    virtualWidth = DEFAULT_VIRTUAL_WIDTH,
    virtualHeight = DEFAULT_VIRTUAL_HEIGHT,
    onScoreChange,
    onStateChange,
    onDebugChange,
    onFixedUpdate,
    onRender,
  }) {
    this.canvas = canvas;
    this.callbacks = {
      onScoreChange,
      onStateChange,
      onDebugChange,
      onFixedUpdate,
      onRender,
    };

    this.stateManager = new StateManager();
    this.viewport = new Viewport(canvas, {
      virtualWidth,
      virtualHeight,
      onResize: () => this.renderFrame(),
    });
    this.renderer = new Renderer(this.viewport);
    this.input = new InputManager(canvas, this.viewport, {
      onKeyDown: (code) => this.handleKeyDown(code),
      onFlick: (flick) => this.handleFlick(flick),
    });

    // Loop timing diagnostics
    this.rafId = null;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.debug = {
      enabled: false,
      fps: 60,
      rawDt: FIXED_STEP,
      dt: FIXED_STEP,
      lastSubSteps: 0,
      alpha: 0,
    };

    // Lightweight placeholder entity demonstrating fixed-step physics + interpolation
    this.demo = {
      x: virtualWidth * 0.5,
      y: virtualHeight * 0.5,
      prevX: virtualWidth * 0.5,
      prevY: virtualHeight * 0.5,
      vx: 210,
      vy: 140,
      radius: 36,
      hitCooldown: 0,
    };

    this.loop = this.loop.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.initialized = false;
  }

  get state() {
    return this.stateManager.data;
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.stateManager.onChange((nextState, prevState, data) => {
      this.callbacks.onStateChange?.(nextState, prevState, data);
      this.renderFrame();
    });

    this.viewport.attach();
    this.input.attach();
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.notifyScore();
    this.callbacks.onStateChange?.(this.state.status, null, this.state);
    this.callbacks.onDebugChange?.(this.debug.enabled);
    this.startLoop();
  }

  destroy() {
    this.stopLoop();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.input.detach();
    this.viewport.detach();
    this.initialized = false;
  }

  startLoop() {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.loop);
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetDemoEntity() {
    const cx = this.viewport.virtualWidth * 0.5;
    const cy = this.viewport.virtualHeight * 0.5;
    this.demo.x = cx;
    this.demo.y = cy;
    this.demo.prevX = cx;
    this.demo.prevY = cy;
    this.demo.vx = 210;
    this.demo.vy = 140;
    this.demo.hitCooldown = 0;
  }

  start() {
    this.stateManager.resetRun();
    this.resetDemoEntity();
    this.input.reset();
    this.accumulator = 0;
    this.lastTimestamp = performance.now();

    if (this.stateManager.is(GameState.PLAYING)) {
      this.notifyScore();
      this.callbacks.onStateChange?.(GameState.PLAYING, GameState.PLAYING, this.state);
    } else {
      this.stateManager.transition(GameState.PLAYING);
      this.notifyScore();
    }
  }

  restart() {
    this.start();
  }

  pause() {
    if (this.stateManager.transition(GameState.PAUSED)) {
      this.accumulator = 0;
    }
  }

  resume() {
    if (this.stateManager.transition(GameState.PLAYING)) {
      this.accumulator = 0;
      this.lastTimestamp = performance.now();
    }
  }

  togglePause() {
    if (this.stateManager.is(GameState.PLAYING)) {
      this.pause();
    } else if (this.stateManager.is(GameState.PAUSED)) {
      this.resume();
    }
  }

  gameOver() {
    this.stateManager.transition(GameState.GAME_OVER);
  }

  returnToMenu() {
    this.stateManager.resetRun();
    this.resetDemoEntity();
    this.input.reset();
    this.stateManager.transition(GameState.MENU);
    this.notifyScore();
  }

  toggleDebug() {
    this.debug.enabled = !this.debug.enabled;
    this.callbacks.onDebugChange?.(this.debug.enabled);
    this.renderFrame();
  }

  addScore(points) {
    this.stateManager.addScore(points);
    this.notifyScore();
  }

  notifyScore() {
    this.callbacks.onScoreChange?.(this.state.score, this.state.bestScore);
  }

  handleVisibilityChange() {
    if (document.hidden) {
      if (this.stateManager.is(GameState.PLAYING)) {
        this.pause();
      }
      this.accumulator = 0;
    } else {
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
    }
  }

  handleKeyDown(code) {
    if (code === 'KeyD') {
      this.toggleDebug();
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      this.togglePause();
      return;
    }

    if (code === 'KeyR' && (this.stateManager.is(GameState.PLAYING) || this.stateManager.is(GameState.PAUSED) || this.stateManager.is(GameState.GAME_OVER))) {
      this.restart();
      return;
    }

    if (code === 'Space' || code === 'Enter') {
      if (this.stateManager.is(GameState.MENU) || this.stateManager.is(GameState.GAME_OVER)) {
        this.start();
      } else if (this.stateManager.is(GameState.PAUSED)) {
        this.resume();
      }
    }
  }

  handleFlick(flick) {
    if (!this.stateManager.is(GameState.PLAYING)) return;

    const hitDist = distance(flick.x, flick.y, this.demo.x, this.demo.y);
    if (hitDist <= this.demo.radius * 1.45 && this.demo.hitCooldown <= 0) {
      this.demo.hitCooldown = 0.25;
      this.demo.vx = clamp(flick.vx * 0.45, -520, 520);
      this.demo.vy = clamp(flick.vy * 0.45, -520, 520);
      this.addScore(1);
    }
  }

  loop(timestamp) {
    const rawDt = Math.max(0, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;

    const dt = Math.min(rawDt, MAX_DELTA_TIME);
    this.debug.rawDt = rawDt;
    this.debug.dt = dt;

    if (rawDt > 0) {
      const instantFps = 1 / rawDt;
      this.debug.fps = this.debug.fps * 0.9 + Math.min(instantFps, 240) * 0.1;
    }

    // Input trail decay runs smoothly outside pause
    if (!this.stateManager.is(GameState.PAUSED)) {
      this.input.update(dt);
    }

    let subSteps = 0;
    if (this.stateManager.is(GameState.PLAYING)) {
      this.accumulator += dt;

      while (this.accumulator >= FIXED_STEP && subSteps < MAX_SUB_STEPS) {
        this.fixedUpdate(FIXED_STEP);
        this.accumulator -= FIXED_STEP;
        subSteps += 1;
      }

      // Drop leftover backlog if we hit the safety cap
      if (subSteps >= MAX_SUB_STEPS) {
        this.accumulator = 0;
      }

      this.debug.alpha = this.accumulator / FIXED_STEP;
    } else {
      this.debug.alpha = 1;
    }

    this.debug.lastSubSteps = subSteps;
    this.state.frameCount += 1;

    this.renderFrame();
    this.rafId = requestAnimationFrame(this.loop);
  }

  fixedUpdate(step) {
    this.state.elapsed += step;

    const d = this.demo;
    d.prevX = d.x;
    d.prevY = d.y;
    d.hitCooldown = Math.max(0, d.hitCooldown - step);

    d.x += d.vx * step;
    d.y += d.vy * step;

    const minX = d.radius + 20;
    const maxX = this.viewport.virtualWidth - d.radius - 20;
    const minY = d.radius + 20;
    const maxY = this.viewport.virtualHeight - d.radius - 20;

    if (d.x < minX) {
      d.x = minX;
      d.vx = Math.abs(d.vx);
    } else if (d.x > maxX) {
      d.x = maxX;
      d.vx = -Math.abs(d.vx);
    }

    if (d.y < minY) {
      d.y = minY;
      d.vy = Math.abs(d.vy);
    } else if (d.y > maxY) {
      d.y = maxY;
      d.vy = -Math.abs(d.vy);
    }

    this.callbacks.onFixedUpdate?.(step, this.state, this.input);
  }

  renderFrame() {
    this.renderer.render({
      state: this.state,
      input: this.input,
      demo: this.demo,
      debug: this.debug,
      alpha: this.debug.alpha,
      onCustomRender: this.callbacks.onRender,
    });
  }
}
