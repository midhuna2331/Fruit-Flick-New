import { AssetManager, FRUIT_DEFS, FRUIT_KEYS } from './assets.js';
import { AudioManager } from './audio.js';
import { InputManager } from './input.js';
import {
  DEFAULT_BOUNDS,
  PHYSICS,
  computeLaunchVector,
  predictTrajectory,
  stepFruitPhysics,
} from './physics.js';
import { Renderer } from './renderer.js';
import { GameState, StateManager } from './state.js';
import { DEFAULT_VIRTUAL_HEIGHT, DEFAULT_VIRTUAL_WIDTH, Viewport } from './viewport.js';
import { clamp, randomRange } from '../utils/math.js';

const MAX_DELTA_TIME = 0.05; // 50 ms clamp to guard against tab switches / stalls
const MAX_SUB_STEPS = 5; // Prevent spiral of death on slow frames
const FRUIT_MOTION_TRAIL_MAX = 18;
const RESPAWN_AFTER_SETTLE = 0.95; // seconds before next fruit pops in
const RESPAWN_AFTER_CAUGHT = 0.72;

/**
 * Core Fruit Flick engine: coordinates responsive viewport scaling,
 * sprite & audio managers, drag-to-aim slingshot physics, parabolic
 * trajectory prediction, layered rendering, and a fixed-timestep loop.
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

    this.bounds = {
      left: DEFAULT_BOUNDS.left,
      right: virtualWidth - 24,
      top: DEFAULT_BOUNDS.top,
      ground: virtualHeight - 84,
    };

    this.launchAnchor = {
      x: 240,
      y: this.bounds.ground - 134,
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
      onDragStart: (pointer) => this.handleDragStart(pointer),
      onDragMove: (pointer) => this.handleDragMove(pointer),
      onDragEnd: (pointer) => this.handleDragEnd(pointer),
      onDragCancel: () => this.handleDragCancel(),
      onKeyDown: (code) => this.handleKeyDown(code),
    });

    // Loop timing diagnostics
    this.rafId = null;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.debug = {
      enabled: false,
      fps: 60,
      rawDt: PHYSICS.FIXED_STEP,
      dt: PHYSICS.FIXED_STEP,
      lastSubSteps: 0,
      alpha: 0,
    };

    // Active draggable & launchable fruit body
    this.fruitIndex = 0;
    this.fruit = this.createFruitBody(FRUIT_KEYS[0]);
    this.fruitMotionTrail = [];

    // Drag / aiming state
    this.aim = {
      active: false,
      dragAnchorX: this.launchAnchor.x,
      dragAnchorY: this.launchAnchor.y,
      pullX: 0,
      pullY: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      power: 0,
      angle: 0,
      angleDeg: 0,
      valid: false,
      dots: [],
    };

    // Layered woven basket target positioned on the right meadow
    this.basket = {
      x: virtualWidth - 260,
      y: this.bounds.ground - 52,
      prevX: virtualWidth - 260,
      prevY: this.bounds.ground - 52,
      width: 224,
      height: 130,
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

  createFruitBody(fruitKey) {
    const def = FRUIT_DEFS[fruitKey] ?? FRUIT_DEFS.orange;
    return {
      fruitKey: def.key,
      radius: def.radius,
      phase: 'ready', // 'ready' | 'aiming' | 'flying' | 'settled' | 'caught'
      x: this.launchAnchor.x,
      y: this.launchAnchor.y,
      prevX: this.launchAnchor.x,
      prevY: this.launchAnchor.y,
      vx: 0,
      vy: 0,
      rotation: 0,
      prevRotation: 0,
      angularVel: 0,
      scaleX: 0.25, // cute pop-in spawn scale
      scaleY: 0.25,
      alpha: 1,
      bounces: 0,
      flightTime: 0,
      respawnTimer: 0,
      caughtDepth: false,
    };
  }

  spawnNextFruit(index = this.fruitIndex + 1) {
    this.fruitIndex = index % FRUIT_KEYS.length;
    this.fruit = this.createFruitBody(FRUIT_KEYS[this.fruitIndex]);
    this.fruitMotionTrail.length = 0;
    this.clearAim();
  }

  clearAim() {
    this.aim.active = false;
    this.aim.pullX = 0;
    this.aim.pullY = 0;
    this.aim.vx = 0;
    this.aim.vy = 0;
    this.aim.speed = 0;
    this.aim.power = 0;
    this.aim.angle = 0;
    this.aim.angleDeg = 0;
    this.aim.valid = false;
    this.aim.dots.length = 0;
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

  resetRunEntities() {
    this.fruitIndex = 0;
    this.fruit = this.createFruitBody(FRUIT_KEYS[0]);
    this.fruitMotionTrail.length = 0;
    this.clearAim();

    this.basket.x = this.viewport.virtualWidth - 260;
    this.basket.prevX = this.basket.x;
    this.basket.y = this.bounds.ground - 52;
    this.basket.prevY = this.basket.y;
    this.basket.scaleX = 1;
    this.basket.scaleY = 1;

    this.particles.length = 0;
  }

  spawnParticles(x, y, color, secondaryColor, count = 10, speedMax = 300) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + randomRange(-0.28, 0.28);
      const speed = randomRange(speedMax * 0.3, speedMax);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randomRange(30, 110),
        radius: randomRange(5, 11),
        color: i % 2 === 0 ? color : secondaryColor,
        age: 0,
        life: randomRange(0.28, 0.56),
      });
    }
  }

  start() {
    this.audio.play('start');
    this.stateManager.resetRun();
    this.resetRunEntities();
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
    this.resetRunEntities();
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

    // Escape cancels an active drag first before pausing
    if (code === 'Escape' && this.aim.active) {
      this.input.cancelActiveDrag();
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
      } else if (
        this.stateManager.is(GameState.PLAYING) &&
        (this.fruit.phase === 'flying' || this.fruit.phase === 'settled' || this.fruit.phase === 'caught')
      ) {
        this.spawnNextFruit();
      }
    }
  }

  handleDragStart(pointer) {
    if (!this.stateManager.is(GameState.PLAYING)) return false;

    // Allow players to quickly reload by dragging again after a fruit has settled
    if (this.fruit.phase === 'settled' || this.fruit.phase === 'caught') {
      this.spawnNextFruit();
    }

    if (this.fruit.phase !== 'ready') return false;

    const nearFruit =
      Math.hypot(pointer.x - this.fruit.x, pointer.y - this.fruit.y) <= this.fruit.radius * 2.4;

    this.aim.active = true;
    this.aim.dragAnchorX = nearFruit ? this.launchAnchor.x : pointer.x;
    this.aim.dragAnchorY = nearFruit ? this.launchAnchor.y : pointer.y;

    this.fruit.phase = 'aiming';
    this.fruit.vx = 0;
    this.fruit.vy = 0;
    this.fruit.angularVel = 0;
    this.fruit.scaleX = 1.08;
    this.fruit.scaleY = 0.94;

    this.updateAimFromPointer(pointer);
    return true;
  }

  handleDragMove(pointer) {
    if (!this.aim.active || this.fruit.phase !== 'aiming') return;
    this.updateAimFromPointer(pointer);
  }

  updateAimFromPointer(pointer) {
    const launch = computeLaunchVector(
      this.aim.dragAnchorX,
      this.aim.dragAnchorY,
      pointer.x,
      pointer.y,
      PHYSICS
    );

    this.aim.pullX = launch.pullX;
    this.aim.pullY = launch.pullY;
    this.aim.vx = launch.vx;
    this.aim.vy = launch.vy;
    this.aim.speed = launch.speed;
    this.aim.power = launch.power;
    this.aim.angle = launch.angle;
    this.aim.angleDeg = launch.angleDeg;
    this.aim.valid = launch.valid;

    // Keep fruit physically pulled back from the wooden launch pedestal
    const visualPull = 0.58;
    this.fruit.prevX = this.fruit.x;
    this.fruit.prevY = this.fruit.y;
    this.fruit.x = clamp(
      this.launchAnchor.x + launch.dx * visualPull,
      this.bounds.left + this.fruit.radius,
      this.bounds.right - this.fruit.radius
    );
    this.fruit.y = clamp(
      this.launchAnchor.y + launch.dy * visualPull,
      this.bounds.top + this.fruit.radius,
      this.bounds.ground - this.fruit.radius
    );

    // Subtle rotation follows pullback angle
    this.fruit.prevRotation = this.fruit.rotation;
    this.fruit.rotation = launch.valid ? launch.angle * 0.25 : 0;

    // Recompute dotted parabolic trajectory from exact launch release point
    if (launch.valid) {
      this.aim.dots = predictTrajectory(
        this.fruit.x,
        this.fruit.y,
        launch.vx,
        launch.vy,
        this.fruit.radius,
        {
          bounds: this.bounds,
          config: PHYSICS,
          dotInterval: 0.055,
          maxDots: 24,
          maxBounces: 1,
          maxTime: 1.85,
        }
      );
    } else {
      this.aim.dots = [];
    }
  }

  handleDragEnd(pointer) {
    if (!this.aim.active || this.fruit.phase !== 'aiming') return;
    this.updateAimFromPointer(pointer);

    if (!this.aim.valid) {
      this.handleDragCancel();
      return;
    }

    const vx = this.aim.vx;
    const vy = this.aim.vy;
    const power = this.aim.power;
    const f = this.fruit;

    f.phase = 'flying';
    f.vx = vx;
    f.vy = vy;
    f.prevX = f.x;
    f.prevY = f.y;
    f.angularVel = clamp(vx * PHYSICS.LAUNCH_SPIN_FACTOR, -8.5, 8.5);
    f.bounces = 0;
    f.flightTime = 0;
    f.caughtDepth = false;

    // Launch stretch impulse along flight feel
    f.scaleX = 1 + power * 0.28;
    f.scaleY = 1 - power * 0.2;

    this.fruitMotionTrail.length = 0;
    this.spawnParticles(f.x, f.y, '#fef3c7', '#fff9eb', 7, 170);
    this.audio.play('flick');
    this.clearAim();
  }

  handleDragCancel() {
    if (this.fruit.phase === 'aiming') {
      this.fruit.phase = 'ready';
      this.fruit.x = this.launchAnchor.x;
      this.fruit.y = this.launchAnchor.y;
      this.fruit.prevX = this.launchAnchor.x;
      this.fruit.prevY = this.launchAnchor.y;
      this.fruit.vx = 0;
      this.fruit.vy = 0;
      this.fruit.rotation = 0;
      this.fruit.prevRotation = 0;
      this.fruit.scaleX = 1.1;
      this.fruit.scaleY = 0.92;
    }
    this.clearAim();
  }

  checkBasketCatch(f) {
    if (f.phase !== 'flying' || f.vy <= 0) return false;

    const b = this.basket;
    const mouthY = b.y - b.height * 0.12;
    const halfMouthW = b.width * 0.34;
    const enteredHorizontally = Math.abs(f.x - b.x) <= halfMouthW;
    const crossedMouth = f.prevY <= mouthY + 12 && f.y >= mouthY - 8;

    if (enteredHorizontally && crossedMouth) {
      const def = FRUIT_DEFS[f.fruitKey];
      f.phase = 'caught';
      f.caughtDepth = true;
      f.vx *= 0.2;
      f.vy = Math.min(f.vy * 0.25, 120);
      f.angularVel *= 0.3;
      f.respawnTimer = RESPAWN_AFTER_CAUGHT;

      b.scaleX = 1.14;
      b.scaleY = 0.88;
      this.spawnParticles(f.x, mouthY, def.juiceColor, def.sparkleColor, 14, 320);
      this.audio.play('catch');
      this.addScore(def.points);
      return true;
    }

    return false;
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

      while (this.accumulator >= PHYSICS.FIXED_STEP && subSteps < MAX_SUB_STEPS) {
        this.fixedUpdate(PHYSICS.FIXED_STEP);
        this.accumulator -= PHYSICS.FIXED_STEP;
        subSteps += 1;
      }

      if (subSteps >= MAX_SUB_STEPS) {
        this.accumulator = 0;
      }

      this.debug.alpha = this.accumulator / PHYSICS.FIXED_STEP;
    } else {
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

    const f = this.fruit;
    const b = this.basket;
    const relax = Math.min(1, step * 11);

    // Basket spring recovery
    b.prevX = b.x;
    b.prevY = b.y;
    b.scaleX += (1 - b.scaleX) * relax;
    b.scaleY += (1 - b.scaleY) * relax;

    // Smooth squash/stretch relaxation back toward (1, 1)
    f.scaleX += (1 - f.scaleX) * relax;
    f.scaleY += (1 - f.scaleY) * relax;

    if (f.phase === 'ready') {
      f.prevX = f.x;
      f.prevY = f.y;
      f.prevRotation = f.rotation;
      f.x = this.launchAnchor.x;
      f.y = this.launchAnchor.y + Math.sin(this.state.elapsed * 3.2) * 4;
      f.rotation = Math.sin(this.state.elapsed * 2.1) * 0.06;
    } else if (f.phase === 'aiming') {
      f.prevX = f.x;
      f.prevY = f.y;
      f.prevRotation = f.rotation;
    } else if (f.phase === 'flying') {
      f.flightTime += step;
      const result = stepFruitPhysics(f, step, this.bounds, PHYSICS);

      // Record light motion trail during flight
      this.fruitMotionTrail.push({ x: f.x, y: f.y, age: 0, life: 0.28 });
      if (this.fruitMotionTrail.length > FRUIT_MOTION_TRAIL_MAX) {
        this.fruitMotionTrail.shift();
      }

      if (result.bounced) {
        f.bounces += 1;
        const squash = clamp(result.impactSpeed / 900, 0.08, 0.3);
        if (result.surface === 'left' || result.surface === 'right') {
          f.scaleX = 1 - squash;
          f.scaleY = 1 + squash;
        } else {
          f.scaleX = 1 + squash;
          f.scaleY = 1 - squash;
        }
        this.audio.play('bounce');
        if (result.surface === 'ground' && result.impactSpeed > 180) {
          this.spawnParticles(f.x, this.bounds.ground - 4, '#4ade80', '#86efac', 6, 150);
        }
      }

      const caught = this.checkBasketCatch(f);

      if (!caught && (result.settled || f.flightTime > 5.5)) {
        f.phase = 'settled';
        f.respawnTimer = RESPAWN_AFTER_SETTLE;
      }
    } else if (f.phase === 'caught') {
      // Drop snugly inside the woven basket cavity behind the front rim
      f.prevX = f.x;
      f.prevY = f.y;
      f.prevRotation = f.rotation;
      f.x += f.vx * step;
      f.y = Math.min(b.y + 8, f.y + f.vy * step);
      f.vy = Math.min(f.vy + PHYSICS.GRAVITY * 0.45 * step, 140);
      f.rotation += f.angularVel * step;
      f.respawnTimer -= step;
      if (f.respawnTimer <= 0) {
        this.spawnNextFruit();
      }
    } else if (f.phase === 'settled') {
      stepFruitPhysics(f, step, this.bounds, PHYSICS);
      f.respawnTimer -= step;
      if (f.respawnTimer <= 0.28) {
        f.alpha = clamp(f.respawnTimer / 0.28, 0, 1);
      }
      if (f.respawnTimer <= 0) {
        this.spawnNextFruit();
      }
    }

    // Age flight motion trail
    for (let i = this.fruitMotionTrail.length - 1; i >= 0; i -= 1) {
      this.fruitMotionTrail[i].age += step;
      if (this.fruitMotionTrail[i].age >= this.fruitMotionTrail[i].life) {
        this.fruitMotionTrail.splice(i, 1);
      }
    }

    // Update juice/dust particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += step;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += 460 * step;
    }

    this.callbacks.onFixedUpdate?.(step, this.state, this.input);
  }

  renderFrame() {
    this.renderer.render({
      state: this.state,
      input: this.input,
      fruit: this.fruit,
      fruitMotionTrail: this.fruitMotionTrail,
      launchAnchor: this.launchAnchor,
      aim: this.aim,
      bounds: this.bounds,
      basket: this.basket,
      particles: this.particles,
      debug: this.debug,
      alpha: this.debug.alpha,
      onCustomRender: this.callbacks.onRender,
    });
  }
}
