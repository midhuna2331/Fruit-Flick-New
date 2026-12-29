import { AssetManager, FRUIT_DEFS, FRUIT_KEYS } from './assets.js';
import { AudioManager } from './audio.js';
import { InputManager } from './input.js';
import { Renderer } from './renderer.js';
import { GameState, StateManager } from './state.js';
import { DEFAULT_VIRTUAL_HEIGHT, DEFAULT_VIRTUAL_WIDTH, Viewport } from './viewport.js';
import { clamp, distance, randomRange } from '../utils/math.js';

const FIXED_STEP = 1 / 60; // 60 Hz deterministic simulation step
const MAX_DELTA_TIME = 0.05; // 50 ms clamp to guard against tab switches / stalls
const MAX_SUB_STEPS = 5; // Prevent spiral of death on slow frames

/**
 * Core Fruit Flick engine: coordinates responsive viewport scaling,
 * sprite & audio managers, Canvas 2D cartoon renderer, unified input,
 * state machine, and a stable fixed-timestep requestAnimationFrame loop.
 */
export class GameEngine {
  constructor({
    canvas,
    virtualWidth = DEFAULT_VIRTUAL_WIDTH,
    virtualHeight = DEFAULT_VIRTUAL_HEIGHT,
    onScoreChange,
    onStateChange,
    onDebugChange,
    onMuteChange,
    onAssetsProgress,
    onFixedUpdate,
    onRender,
  }) {
    this.canvas = canvas;
    this.callbacks = {
      onScoreChange,
      onStateChange,
      onDebugChange,
      onMuteChange,
      onAssetsProgress,
      onFixedUpdate,
      onRender,
    };

    this.stateManager = new StateManager();
    this.assets = new AssetManager();
    this.audio = new AudioManager();
    this.viewport = new Viewport(canvas, {
      virtualWidth,
      virtualHeight,
      onResize: () => this.renderFrame(),
    });
    this.renderer = new Renderer(this.viewport, this.assets);
    this.input = new InputManager(canvas, this.viewport, {
      onPointerDown: () => this.audio.unlock(),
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

    // Interactive fruit sprite showcasing rotation, squash/stretch & flick hits
    this.fruitIndex = 0;
    this.demo = {
      fruitKey: FRUIT_KEYS[0],
      x: virtualWidth * 0.5,
      y: virtualHeight * 0.42,
      prevX: virtualWidth * 0.5,
      prevY: virtualHeight * 0.42,
      vx: 220,
      vy: 155,
      rotation: 0,
      prevRotation: 0,
      angularVel: 1.2,
      scaleX: 1,
      scaleY: 1,
      radius: FRUIT_DEFS[FRUIT_KEYS[0]].radius,
      hitCooldown: 0,
    };

    // Reusable layered basket near the bottom meadow
    this.basket = {
      x: virtualWidth * 0.5,
      y: virtualHeight - 102,
      prevX: virtualWidth * 0.5,
      prevY: virtualHeight - 102,
      width: 220,
      height: 128,
      scaleX: 1,
      scaleY: 1,
    };

    this.particles = [];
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
    this.callbacks.onMuteChange?.(this.audio.muted);

    // Preload cartoon sprites asynchronously while rendering immediately
    this.assets.preload((progress, loaded, total) => {
      this.callbacks.onAssetsProgress?.(progress, loaded, total);
      this.renderFrame();
    });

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

  setFruit(index) {
    this.fruitIndex = index % FRUIT_KEYS.length;
    const key = FRUIT_KEYS[this.fruitIndex];
    this.demo.fruitKey = key;
    this.demo.radius = FRUIT_DEFS[key].radius;
  }

  resetDemoEntities() {
    const cx = this.viewport.virtualWidth * 0.5;
    const cy = this.viewport.virtualHeight * 0.38;
    this.setFruit(0);
    this.demo.x = cx;
    this.demo.y = cy;
    this.demo.prevX = cx;
    this.demo.prevY = cy;
    this.demo.vx = 220;
    this.demo.vy = 155;
    this.demo.rotation = 0;
    this.demo.prevRotation = 0;
    this.demo.angularVel = 1.2;
    this.demo.scaleX = 1;
    this.demo.scaleY = 1;
    this.demo.hitCooldown = 0;

    this.basket.x = cx;
    this.basket.prevX = cx;
    this.basket.y = this.viewport.virtualHeight - 102;
    this.basket.prevY = this.basket.y;
    this.basket.scaleX = 1;
    this.basket.scaleY = 1;

    this.particles.length = 0;
  }

  spawnJuiceBurst(x, y, fruitKey, count = 12) {
    const def = FRUIT_DEFS[fruitKey] ?? FRUIT_DEFS.orange;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + randomRange(-0.25, 0.25);
      const speed = randomRange(110, 340);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randomRange(40, 110),
        radius: randomRange(6, 12),
        color: i % 2 === 0 ? def.juiceColor : def.sparkleColor,
        age: 0,
        life: randomRange(0.32, 0.58),
      });
    }
  }

  start() {
    this.audio.play('start');
    this.stateManager.resetRun();
    this.resetDemoEntities();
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
      this.audio.play('button');
      this.accumulator = 0;
    }
  }

  resume() {
    if (this.stateManager.transition(GameState.PLAYING)) {
      this.audio.play('button');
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
    if (this.stateManager.transition(GameState.GAME_OVER)) {
      this.audio.play('gameOver');
    }
  }

  returnToMenu() {
    this.audio.play('button');
    this.stateManager.resetRun();
    this.resetDemoEntities();
    this.input.reset();
    this.stateManager.transition(GameState.MENU);
    this.notifyScore();
  }

  toggleDebug() {
    this.debug.enabled = !this.debug.enabled;
    this.audio.play('button');
    this.callbacks.onDebugChange?.(this.debug.enabled);
    this.renderFrame();
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    if (!muted) {
      this.audio.play('button');
    }
    this.callbacks.onMuteChange?.(muted);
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
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyD') {
      this.toggleDebug();
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      this.togglePause();
      return;
    }

    if (
      code === 'KeyR' &&
      (this.stateManager.is(GameState.PLAYING) ||
        this.stateManager.is(GameState.PAUSED) ||
        this.stateManager.is(GameState.GAME_OVER))
    ) {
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
    if (hitDist <= this.demo.radius * 1.55 && this.demo.hitCooldown <= 0) {
      const def = FRUIT_DEFS[this.demo.fruitKey];
      this.demo.hitCooldown = 0.22;
      this.demo.vx = clamp(flick.vx * 0.45, -520, 520);
      this.demo.vy = clamp(flick.vy * 0.45, -520, 520);
      this.demo.angularVel = clamp(flick.vx * 0.008, -7, 7);
      this.demo.scaleX = 1.28;
      this.demo.scaleY = 0.78;
      this.basket.scaleX = 1.07;
      this.basket.scaleY = 0.94;

      this.spawnJuiceBurst(this.demo.x, this.demo.y, this.demo.fruitKey, 12);
      this.audio.play('pop');
      this.addScore(def.points);
      this.setFruit(this.fruitIndex + 1);
    } else if (flick.speed > 750) {
      this.audio.play('flick');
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

      if (subSteps >= MAX_SUB_STEPS) {
        this.accumulator = 0;
      }

      this.debug.alpha = this.accumulator / FIXED_STEP;
    } else {
      // Gently animate showcase & idle basket in MENU without advancing run score
      if (this.stateManager.is(GameState.MENU)) {
        this.state.elapsed += dt;
      }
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
    d.prevRotation = d.rotation;
    d.hitCooldown = Math.max(0, d.hitCooldown - step);

    // Smoothly relax squash-and-stretch back to (1, 1)
    const relax = Math.min(1, step * 11);
    d.scaleX += (1 - d.scaleX) * relax;
    d.scaleY += (1 - d.scaleY) * relax;

    d.x += d.vx * step;
    d.y += d.vy * step;
    d.rotation += d.angularVel * step;

    const minX = d.radius + 24;
    const maxX = this.viewport.virtualWidth - d.radius - 24;
    const minY = d.radius + 64;
    const maxY = this.viewport.virtualHeight - d.radius - 150;

    let bounced = false;
    if (d.x < minX) {
      d.x = minX;
      d.vx = Math.abs(d.vx);
      d.scaleX = 0.84;
      d.scaleY = 1.18;
      bounced = true;
    } else if (d.x > maxX) {
      d.x = maxX;
      d.vx = -Math.abs(d.vx);
      d.scaleX = 0.84;
      d.scaleY = 1.18;
      bounced = true;
    }

    if (d.y < minY) {
      d.y = minY;
      d.vy = Math.abs(d.vy);
      d.scaleX = 1.18;
      d.scaleY = 0.84;
      bounced = true;
    } else if (d.y > maxY) {
      d.y = maxY;
      d.vy = -Math.abs(d.vy);
      d.scaleX = 1.18;
      d.scaleY = 0.84;
      bounced = true;
    }

    if (bounced) {
      this.audio.play('bounce');
    }

    // Basket gently sways along the meadow floor to show layered depth
    const b = this.basket;
    b.prevX = b.x;
    b.prevY = b.y;
    const center = this.viewport.virtualWidth * 0.5;
    const targetX = clamp(
      center + Math.sin(this.state.elapsed * 0.9) * 180,
      b.width * 0.5 + 32,
      this.viewport.virtualWidth - b.width * 0.5 - 32
    );
    b.x += (targetX - b.x) * Math.min(1, step * 5);
    b.y = this.viewport.virtualHeight - 102 + Math.sin(this.state.elapsed * 1.8) * 3;
    b.scaleX += (1 - b.scaleX) * relax;
    b.scaleY += (1 - b.scaleY) * relax;

    // Update juice sparkle particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += step;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += 420 * step;
    }

    this.callbacks.onFixedUpdate?.(step, this.state, this.input);
  }

  renderFrame() {
    this.renderer.render({
      state: this.state,
      input: this.input,
      demo: this.demo,
      basket: this.basket,
      particles: this.particles,
      debug: this.debug,
      alpha: this.debug.alpha,
      onCustomRender: this.callbacks.onRender,
    });
  }
}
