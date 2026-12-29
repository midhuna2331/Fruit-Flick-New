import {
  AssetManager,
  FRUIT_DEFS,
  getFruitDef,
  validateBasketDelivery,
} from './assets.js';
import { AudioManager } from './audio.js';
import { InputManager } from './input.js';
import {
  DIFFICULTY_ORDER,
  SCORING,
  TUTORIAL_LEVEL,
  buildShotQueue,
  evaluateLevelObjectives,
  getComboBonus,
  getComboMultiplier,
  getDifficultyPreset,
  getLevelById,
  getShotFruit,
} from './levels.js';
import { ProgressManager } from './progress.js';
import {
  DEFAULT_BOUNDS,
  PHYSICS,
  computeLaunchVector,
  predictTrajectory,
  resolveBasketCollision,
  resolveObstacleCollision,
  sanitizeFruitState,
  stepBasketMotion,
  stepFruitPhysics,
  stepObstacleMotion,
} from './physics.js';
import { Renderer } from './renderer.js';
import { GameState, StateManager } from './state.js';
import { DEFAULT_VIRTUAL_HEIGHT, DEFAULT_VIRTUAL_WIDTH, Viewport } from './viewport.js';
import { clamp, randomRange } from '../utils/math.js';

const MAX_DELTA_TIME = 0.05; // 50 ms clamp to guard against tab switches / stalls
const MAX_SUB_STEPS = 5; // Prevent spiral of death on slow frames
const FRUIT_MOTION_TRAIL_MAX = 18;
const RESPAWN_AFTER_SETTLE = 0.85;
const RESPAWN_AFTER_CAUGHT = 0.72;
const END_DELAY_AFTER_WIN = 0.72;
const END_DELAY_AFTER_MISS = 0.55;

/**
 * Core Fruit Flick engine supporting multiple distinct arenas:
 * - Level 1: Fruit Garden Tutorial (orchard, stationary baskets)
 * - Level 2: Moving Fruit Factory (industrial bg, moving conveyor/lift baskets, dual launch decks)
 */
export class GameEngine {
  constructor({
    canvas,
    level = TUTORIAL_LEVEL,
    virtualWidth = DEFAULT_VIRTUAL_WIDTH,
    virtualHeight = DEFAULT_VIRTUAL_HEIGHT,
    onScoreChange,
    onHudChange,
    onStateChange,
    onLevelChange,
    onProgressChange,
    onDebugChange,
    onMuteChange,
    onAssetsProgress,
    onFixedUpdate,
    onRender,
  }) {
    this.canvas = canvas;
    this.level = level;
    this.callbacks = {
      onScoreChange,
      onHudChange,
      onStateChange,
      onLevelChange,
      onProgressChange,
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

    this.stateManager = new StateManager();
    this.progress = new ProgressManager();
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

    // Active arena state
    this.shotIndex = 0;
    this.shotQueue = buildShotQueue(this.level);
    this.activePadIndex = 0;
    this.launchAnchor = this.getLaunchPoint(0);
    this.baskets = this.createBaskets();
    this.obstacles = this.createObstacles();
    this.fruit = this.createFruitBody(getShotFruit(this.level, 0, this.shotQueue));
    this.fruitMotionTrail = [];
    this.particles = [];
    this.popups = [];
    this.impacts = [];
    this.comboBanner = null;
    this.scoredShotIds = new Set();
    this.penalizedShotIds = new Set();
    this.screenShake = 0;
    this.hitstopTimer = 0;
    this.pendingEnd = null;
    this.lastReportedSecond = level.timeLimit;
    this.worldTime = 0;
    this.difficulty = getDifficultyPreset('normal');
    this.basketSpeedMultiplier = this.difficulty.speedMultiplier;
    this.obstaclePattern = this.difficulty.obstaclePattern;

    // Aiming state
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

    this.loop = this.loop.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.initialized = false;
  }

  get state() {
    return this.stateManager.data;
  }

  get launchPoints() {
    if (Array.isArray(this.level.launchPoints) && this.level.launchPoints.length > 0) {
      return this.level.launchPoints;
    }
    return [{ id: 'pad-default', label: 'LAUNCH', ...this.level.launchAnchor, style: 'slingshot' }];
  }

  getLaunchPoint(shotIndex) {
    const pts = this.launchPoints;
    const pt = pts[shotIndex % pts.length];
    return { x: pt.x, y: pt.y, id: pt.id, label: pt.label, style: pt.style };
  }

  get nextFruitKey() {
    if (this.state.shotsLeft <= 1 && this.fruit.phase !== 'ready' && this.fruit.phase !== 'aiming') {
      return null;
    }
    const nextIdx = this.shotIndex + 1;
    if (nextIdx >= this.level.maxShots) return null;
    return getShotFruit(this.level, nextIdx, this.shotQueue);
  }

  get nextPadIndex() {
    if (this.launchPoints.length <= 1) return -1;
    return (this.shotIndex + 1) % this.launchPoints.length;
  }

  selectLevel(levelOrId, autoStart = false) {
    const nextLevel = typeof levelOrId === 'string' ? getLevelById(levelOrId) : levelOrId;
    if (!this.progress.isUnlocked(nextLevel.id)) {
      this.audio.play('miss');
      return false;
    }

    this.level = nextLevel;
    this.stateManager.resetRun(this.level);
    this.resetRunEntities();
    this.input.reset();
    this.callbacks.onLevelChange?.(this.level, this.progress.getSnapshot());
    this.notifyHud();

    if (autoStart) {
      this.start();
    } else if (!this.stateManager.is(GameState.MENU)) {
      this.stateManager.transition(GameState.MENU);
    } else {
      this.renderFrame();
    }
    return true;
  }

  createBaskets() {
    return this.level.baskets.map((def) => ({
      ...def,
      motion: def.motion ? { ...def.motion } : null,
      motionDir: def.motion?.direction >= 0 ? 1 : -1,
      motionPhase: def.motion?.phase ?? 0,
      baseX: def.x,
      baseY: def.y,
      prevX: def.x,
      prevY: def.y,
      vx: 0,
      vy: 0,
      scaleX: 1,
      scaleY: 1,
      shakeTimer: 0,
      shakeDir: 1,
      celebrateTimer: 0,
      rejectTimer: 0,
      highlight: 0,
    }));
  }

  /**
   * Configure an individual moving basket's speed (px/s for linear mode, rad/s for sine)
   * or pass a multiplier to `setBasketSpeedMultiplier()` to scale all moving baskets.
   */
  setBasketSpeed(basketId, speedPx) {
    const basket = this.baskets.find((b) => b.id === basketId);
    if (!basket?.motion) return false;
    const clamped = Math.max(0, Number(speedPx) || 0);
    if (basket.motion.mode === 'linear') {
      basket.motion.speedPx = clamped;
    } else {
      basket.motion.speed = clamped;
    }
    return true;
  }

  setBasketBounds(basketId, min, max) {
    const basket = this.baskets.find((b) => b.id === basketId);
    if (!basket?.motion) return false;
    basket.motion.min = Math.min(min, max);
    basket.motion.max = Math.max(min, max);
    return true;
  }

  setBasketSpeedMultiplier(multiplier) {
    this.basketSpeedMultiplier = clamp(Number(multiplier) || 1, 0, 3);
    this.notifyHud();
  }

  setDifficulty(difficultyId) {
    const preset = this.stateManager.setDifficulty(difficultyId);
    this.difficulty = preset;
    this.basketSpeedMultiplier = preset.speedMultiplier;
    this.setObstaclePattern(preset.obstaclePattern);
    this.notifyHud();
    return preset;
  }

  cycleDifficulty() {
    const idx = DIFFICULTY_ORDER.indexOf(this.difficulty.id);
    const nextId = DIFFICULTY_ORDER[(idx + 1) % DIFFICULTY_ORDER.length];
    return this.setDifficulty(nextId);
  }

  setObstaclePattern(pattern) {
    this.obstaclePattern = pattern;
    for (const obs of this.obstacles) {
      obs.pattern = pattern;
      obs.holdTimer = 0;
      obs.patternHold = false;
    }
    this.renderFrame();
  }

  setObstacleAngularSpeed(obstacleId, radPerSec) {
    const obs = this.obstacles.find((o) => o.id === obstacleId && o.type === 'rotator');
    if (!obs) return false;
    obs.angularSpeed = Math.max(0, Number(radPerSec) || 0);
    return true;
  }

  setObstacleDirection(obstacleId, direction) {
    const obs = this.obstacles.find((o) => o.id === obstacleId && o.type === 'rotator');
    if (!obs) return false;
    obs.rotationDir = direction >= 0 ? 1 : -1;
    return true;
  }

  setObstacleAngleBounds(obstacleId, minAngle, maxAngle) {
    const obs = this.obstacles.find((o) => o.id === obstacleId && o.type === 'rotator');
    if (!obs) return false;
    obs.rotationMode = 'swing';
    obs.minAngle = Math.min(minAngle, maxAngle);
    obs.maxAngle = Math.max(minAngle, maxAngle);
    return true;
  }

  updateBasketMotion(step, time) {
    for (const b of this.baskets) {
      stepBasketMotion(b, step, time, this.basketSpeedMultiplier);
    }
  }

  createObstacles() {
    if (!Array.isArray(this.level.obstacles)) return [];
    const activePattern = this.obstaclePattern ?? 'patrol';
    return this.level.obstacles.map((def) => ({
      ...def,
      motion: def.motion ? { ...def.motion } : null,
      pattern: activePattern,
      motionDir: def.motion?.direction >= 0 ? 1 : -1,
      motionPhase: def.motion?.phase ?? 0,
      rotationDir: def.direction >= 0 ? 1 : -1,
      angularVel: 0,
      holdTimer: 0,
      soundCooldown: 0,
      warningLevel: 0,
      patternHold: false,
      zigDirX: def.motion?.dirX >= 0 ? 1 : -1,
      zigDirY: def.motion?.dirY >= 0 ? 1 : -1,
      prevX: def.x,
      prevY: def.y,
      vx: 0,
      vy: 0,
      rotation: def.initialAngle ?? 0,
      prevRotation: def.initialAngle ?? 0,
      hitTimer: 0,
      scaleX: 1,
      scaleY: 1,
    }));
  }

  updateObstacleMotion(step, time) {
    const relax = Math.min(1, step * 12);
    for (const obs of this.obstacles) {
      stepObstacleMotion(obs, step, time, this.basketSpeedMultiplier);
      obs.scaleX += (1 - obs.scaleX) * relax;
      obs.scaleY += (1 - obs.scaleY) * relax;
    }
  }

  spawnImpact(x, y, color = '#fff9eb', maxRadius = 64, life = 0.28, starburst = false) {
    this.impacts.push({
      x,
      y,
      color,
      radius: 10,
      maxRadius,
      age: 0,
      life,
      starburst,
    });
  }

  triggerScreenShake(intensity) {
    this.screenShake = Math.min(18, Math.max(this.screenShake, intensity));
  }

  triggerComboBanner(streak, multiplier, bonusPts) {
    const label =
      streak >= 5
        ? `FEVER ${multiplier}×!`
        : streak >= 3
          ? `SUPER ${multiplier}×!`
          : `COMBO ${multiplier}×!`;
    this.comboBanner = {
      label,
      sub: bonusPts > 0 ? `+${bonusPts} BONUS` : '',
      streak,
      color: streak >= 4 ? '#f472b6' : streak >= 3 ? '#fb923c' : '#facc15',
      age: 0,
      life: 1.05,
    };
  }

  createFruitBody(fruitKey) {
    const def = getFruitDef(fruitKey);
    const isSpecial =
      Array.isArray(this.level.specialShotIndices) &&
      this.level.specialShotIndices.includes(this.shotIndex);
    return {
      shotId: `${this.shotIndex}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
      scored: false,
      penaltyApplied: false,
      isSpecial,
      hitBonusIds: new Set(),
      fruitKey: def.key,
      label: def.label,
      trait: def.trait,
      accentColor: def.accentColor,
      basePoints: def.points,
      radius: def.radius,
      weight: def.weight,
      gravityScale: def.gravityScale,
      airDrag: def.airDrag,
      restitution: def.restitution,
      spinFactor: def.spinFactor,
      phase: 'ready', // 'ready' | 'aiming' | 'flying' | 'settled' | 'caught' | 'destroyed'
      x: this.launchAnchor.x,
      y: this.launchAnchor.y,
      prevX: this.launchAnchor.x,
      prevY: this.launchAnchor.y,
      vx: 0,
      vy: 0,
      rotation: 0,
      prevRotation: 0,
      angularVel: 0,
      scaleX: 0.25,
      scaleY: 0.25,
      alpha: 1,
      bounces: 0,
      wallBounces: 0,
      flightTime: 0,
      respawnTimer: 0,
      caughtBasketId: null,
      caughtOffsetX: 0,
      caughtOffsetY: 0,
      wrongBasketCooldown: 0,
    };
  }

  spawnPopup(text, x, y, color = '#fff9eb', scale = 1) {
    this.popups.push({
      text,
      x,
      y,
      vy: -68,
      color,
      scale,
      age: 0,
      life: 1.08,
    });
  }

  spawnParticles(x, y, color, secondaryColor, count = 12, speedMax = 300) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + randomRange(-0.28, 0.28);
      const speed = randomRange(speedMax * 0.3, speedMax);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randomRange(30, 120),
        radius: randomRange(5, 11),
        color: i % 2 === 0 ? color : secondaryColor,
        age: 0,
        life: randomRange(0.28, 0.58),
      });
    }
  }

  spawnNextFruitOrFinish() {
    if (this.pendingEnd) return;

    if (this.state.matches >= this.state.targetMatches) {
      this.scheduleFinish('win', 'target', 0.12);
      return;
    }

    if (this.state.shotsLeft <= 0) {
      this.scheduleFinish('lose', 'shots', 0.05);
      return;
    }

    this.shotIndex += 1;
    this.activePadIndex = this.shotIndex % this.launchPoints.length;
    this.launchAnchor = this.getLaunchPoint(this.shotIndex);

    const nextKey = getShotFruit(this.level, this.shotIndex, this.shotQueue);
    this.fruit = this.createFruitBody(nextKey);
    this.fruitMotionTrail.length = 0;
    this.clearAim();
    this.notifyHud();
  }

  scheduleFinish(outcome, reason, delay = END_DELAY_AFTER_WIN) {
    if (this.pendingEnd) return;
    this.clearAim();
    this.pendingEnd = { outcome, reason, timer: delay };
  }

  finalizeRound(outcome, reason) {
    this.pendingEnd = null;
    this.clearAim();

    if (outcome === 'win') {
      const scoreMult = this.difficulty?.scoreMultiplier ?? 1;
      const timeBonus = Math.round(
        Math.max(0, Math.ceil(this.state.timeLeft)) * this.level.timeBonusPerSecond * scoreMult
      );
      const shotBonus = Math.round(
        this.state.shotsLeft * this.level.shotBonusPerLeft * scoreMult
      );
      const totalBonus = timeBonus + shotBonus;
      this.state.remainingTimeBonus = timeBonus;
      this.state.remainingShotBonus = shotBonus;
      this.state.bonusScore = totalBonus;
      this.stateManager.addScore(totalBonus);
      this.stateManager.setOutcome('win', reason);
      this.audio.play('win');
      // Memorable multi-burst confetti celebration on victory (extra grand on final level!)
      const isFinal = this.level.order === 5;
      const bursts = isFinal ? 5 : 2;
      for (let b = 0; b < bursts; b += 1) {
        const bx = this.viewport.virtualWidth * ((b + 1) / (bursts + 1));
        const by = this.viewport.virtualHeight * (isFinal ? 0.34 : 0.42);
        this.spawnParticles(bx, by, '#facc15', b % 2 === 0 ? '#f472b6' : '#4ade80', isFinal ? 22 : 12, 420);
        this.spawnImpact(bx, by, '#fde047', isFinal ? 96 : 64, 0.48, true);
      }
    } else {
      this.state.remainingTimeBonus = 0;
      this.state.remainingShotBonus = 0;
      this.state.bonusScore = 0;
      this.stateManager.setOutcome('lose', reason);
      this.audio.play('gameOver');
    }

    // Evaluate objectives & 0–3 star rewards from final round metrics
    const evaluation = evaluateLevelObjectives(this.level, {
      matches: this.state.matches,
      score: this.state.score,
      accuracyPct: this.state.accuracyPct,
    });
    this.state.starsEarned = outcome === 'win' ? evaluation.stars : 0;
    this.state.objectives = evaluation.objectives;

    // Persist best progress & automatically unlock dependent level (e.g., Level 3 after Level 2!)
    const { newlyUnlockedLevel } = this.progress.recordResult(this.level, {
      outcome,
      score: this.state.score,
      stars: this.state.starsEarned,
      accuracyPct: this.state.accuracyPct,
    });
    this.state.newlyUnlockedLevel = newlyUnlockedLevel
      ? { id: newlyUnlockedLevel.id, name: newlyUnlockedLevel.name, shortName: newlyUnlockedLevel.shortName }
      : null;

    this.callbacks.onProgressChange?.(this.progress.getSnapshot());
    this.notifyHud();
    this.stateManager.transition(GameState.GAME_OVER);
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

    this.callbacks.onLevelChange?.(this.level, this.progress.getSnapshot());
    this.callbacks.onProgressChange?.(this.progress.getSnapshot());
    this.notifyHud();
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
    this.shotIndex = 0;
    this.shotQueue = buildShotQueue(this.level);
    this.activePadIndex = 0;
    this.launchAnchor = this.getLaunchPoint(0);
    this.baskets = this.createBaskets();
    this.obstacles = this.createObstacles();
    this.fruit = this.createFruitBody(getShotFruit(this.level, 0, this.shotQueue));
    this.fruitMotionTrail.length = 0;
    this.particles.length = 0;
    this.popups.length = 0;
    this.impacts.length = 0;
    this.comboBanner = null;
    this.scoredShotIds.clear();
    this.penalizedShotIds.clear();
    this.screenShake = 0;
    this.hitstopTimer = 0;
    this.pendingEnd = null;
    this.lastReportedSecond = this.level.timeLimit;
    this.worldTime = 0;
    this.clearAim();
  }

  start() {
    this.audio.play('start');
    this.stateManager.resetRun(this.level);
    this.resetRunEntities();
    this.input.reset();
    this.accumulator = 0;
    this.lastTimestamp = performance.now();

    if (this.stateManager.is(GameState.PLAYING)) {
      this.notifyHud();
      this.callbacks.onStateChange?.(GameState.PLAYING, GameState.PLAYING, this.state);
    } else {
      this.stateManager.transition(GameState.PLAYING);
      this.notifyHud();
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

  returnToMenu() {
    this.audio.play('button');
    this.stateManager.resetRun(this.level);
    this.resetRunEntities();
    this.input.reset();
    this.stateManager.transition(GameState.MENU);
    this.notifyHud();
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

  notifyHud() {
    this.callbacks.onScoreChange?.(this.state.score, this.state.bestScore);
    this.callbacks.onHudChange?.({
      ...this.state,
      shotHistory: [...this.state.shotHistory],
      speedMultiplier: this.basketSpeedMultiplier,
      obstaclePattern: this.obstaclePattern,
    });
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

    if (code === 'KeyS') {
      this.audio.play('button');
      this.cycleDifficulty();
      return;
    }

    if (code === 'KeyD') {
      this.toggleDebug();
      return;
    }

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
        !this.pendingEnd &&
        (this.fruit.phase === 'settled' || this.fruit.phase === 'caught' || this.fruit.phase === 'destroyed')
      ) {
        this.spawnNextFruitOrFinish();
      }
    }
  }

  handleDragStart(pointer) {
    if (!this.stateManager.is(GameState.PLAYING) || this.pendingEnd) return false;

    if (this.fruit.phase === 'settled' || this.fruit.phase === 'caught' || this.fruit.phase === 'destroyed') {
      this.spawnNextFruitOrFinish();
    }

    if (this.fruit.phase !== 'ready' || this.state.shotsLeft <= 0) return false;

    const nearFruit =
      Math.hypot(pointer.x - this.fruit.x, pointer.y - this.fruit.y) <= this.fruit.radius * 2.5;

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

    const visualPull = 0.56;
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

    this.fruit.prevRotation = this.fruit.rotation;
    this.fruit.rotation = launch.valid ? launch.angle * 0.25 : 0;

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
          maxTime: 1.9,
          gravityScale: this.fruit.gravityScale,
          airDrag: this.fruit.airDrag,
          restitution: this.fruit.restitution,
          spinFactor: this.fruit.spinFactor,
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

    if (!this.stateManager.consumeShot()) {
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
    f.angularVel = clamp(vx * (f.spinFactor ?? PHYSICS.LAUNCH_SPIN_FACTOR), -10, 10);
    f.bounces = 0;
    f.wallBounces = 0;
    f.flightTime = 0;
    f.caughtBasketId = null;
    f.caughtOffsetX = 0;
    f.wrongBasketCooldown = 0;

    f.scaleX = 1 + power * 0.28;
    f.scaleY = 1 - power * 0.2;

    this.fruitMotionTrail.length = 0;
    this.spawnParticles(f.x, f.y, '#fef3c7', '#fff9eb', 7, 170);
    this.audio.play('flick');
    this.clearAim();
    this.notifyHud();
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

  handleBasketCollisions(f) {
    if (f.phase !== 'flying') return false;

    for (const basket of this.baskets) {
      const hit = resolveBasketCollision(f, basket, PHYSICS);
      if (!hit) continue;

      if (hit.type === 'mouth') {
        const delivery = validateBasketDelivery(f.fruitKey, basket);
        if (delivery.accepted) {
          // Strict duplicate-score prevention per shot
          if (f.scored || this.scoredShotIds.has(f.shotId)) {
            return true;
          }

          const def = getFruitDef(f.fruitKey);
          const nextStreak = this.state.streak + 1;
          const comboMult = getComboMultiplier(nextStreak);
          const comboBonus = getComboBonus(nextStreak);
          const baseDelivery = this.level.pointsPerMatch ?? SCORING.CORRECT_DELIVERY;
          const bankBonus = f.wallBounces > 0 ? this.level.bankBonusPoints ?? 0 : 0;
          const movingBonus = basket.motion ? this.level.movingBonusPoints ?? 0 : 0;
          const specialBonus = f.isSpecial ? this.level.specialBonusPoints ?? 150 : 0;
          const diffMult = this.difficulty?.scoreMultiplier ?? 1;
          const pts = Math.round(
            (baseDelivery * comboMult + comboBonus + bankBonus + movingBonus + specialBonus) * diffMult
          );

          const recorded = this.stateManager.recordMatch(this.shotIndex, pts, comboBonus);
          if (!recorded) return true;

          f.scored = true;
          this.scoredShotIds.add(f.shotId);

          f.phase = 'caught';
          f.caughtBasketId = basket.id;
          f.caughtOffsetX = hit.offsetX ?? clamp(f.x - basket.x, -basket.width * 0.22, basket.width * 0.22);
          f.caughtOffsetY = Math.max(-basket.height * 0.14, f.y - basket.y);
          f.vx = basket.vx;
          f.vy = Math.min(f.vy * 0.22, 120);
          f.angularVel *= 0.22;
          f.respawnTimer = RESPAWN_AFTER_CAUGHT;

          basket.scaleX = 1.22;
          basket.scaleY = 0.82;
          basket.celebrateTimer = 0.56;

          this.spawnParticles(hit.hitX ?? f.x, hit.mouthY, def.juiceColor, '#fde047', 20 + nextStreak * 3, 400);
          this.spawnImpact(hit.hitX ?? f.x, hit.mouthY, nextStreak >= 2 ? '#facc15' : '#4ade80', 86 + nextStreak * 6, 0.38, true);
          this.triggerScreenShake(nextStreak >= 2 ? 7.5 : 5.5);

          const tag =
            specialBonus > 0
              ? 'GOLDEN +150!'
              : bankBonus > 0
                ? 'BANK!'
                : nextStreak >= 2
                  ? `${comboMult}× COMBO!`
                  : movingBonus > 0
                    ? 'NICE!'
                    : 'MATCH!';
          this.spawnPopup(
            `+${pts} ${tag}`,
            basket.x,
            basket.y - 82,
            nextStreak >= 2 ? '#fde047' : '#86efac',
            nextStreak >= 2 ? 1.24 : 1.1
          );

          if (nextStreak >= 2) {
            this.triggerComboBanner(nextStreak, comboMult, comboBonus);
            this.audio.play('combo', { streak: nextStreak });
          } else {
            this.audio.play('catch');
          }
          this.notifyHud();

          if (this.state.matches >= this.state.targetMatches) {
            this.scheduleFinish('win', 'target', END_DELAY_AFTER_WIN);
          }
          return true;
        }

        // Wrong basket rejection: apply -50 penalty ONCE per shot with distinct feedback
        if (f.wrongBasketCooldown <= 0) {
          f.wrongBasketCooldown = 0.42;
          f.y = hit.mouthY - f.radius * 0.4;
          f.vy = -Math.max(265, Math.abs(f.vy) * 0.56);
          f.vx = f.x < basket.x ? -195 : 195;
          f.angularVel = f.vx * 0.011;
          f.scaleX = 1.26;
          f.scaleY = 0.76;

          basket.shakeTimer = 0.4;
          basket.shakeDir = f.vx >= 0 ? -1 : 1;
          basket.rejectTimer = 0.46;

          const canPenalize = !f.penaltyApplied && !this.penalizedShotIds.has(f.shotId);
          const penaltyAmt = this.level.wrongPenalty ?? SCORING.WRONG_BASKET_PENALTY;
          if (canPenalize && this.stateManager.recordPenalty(this.shotIndex, penaltyAmt)) {
            f.penaltyApplied = true;
            this.penalizedShotIds.add(f.shotId);
            this.spawnPopup(`${penaltyAmt} WRONG!`, basket.x, basket.y - 98, '#fca5a5', 1.16);
            this.notifyHud();
          }

          this.spawnPopup(`ONLY ${delivery.expectedLabel}!`, basket.x, basket.y - 68, '#fef3c7', 0.84);
          this.spawnImpact(hit.hitX ?? f.x, hit.mouthY, '#ef4444', 66, 0.28, true);
          this.spawnParticles(f.x, hit.mouthY, '#ef4444', '#fca5a5', 12, 240);
          this.triggerScreenShake(7.5);
          this.audio.play('miss');
        }
        return false;
      }

      if (hit.type === 'rim' || hit.type === 'side') {
        f.bounces += 1;
        basket.scaleX = 1.07;
        basket.scaleY = 0.94;
        basket.shakeTimer = Math.max(basket.shakeTimer, 0.16);
        const squash = clamp(hit.impactSpeed / 820, 0.08, 0.25);
        f.scaleX = 1 - squash * 0.5;
        f.scaleY = 1 + squash * 0.5;
        this.audio.play('bounce');
        if (hit.impactSpeed > 150) {
          this.spawnImpact(hit.x, hit.y, '#fde68a', 42, 0.2, false);
          this.spawnParticles(hit.x, hit.y, '#fde68a', '#fff9eb', 6, 160);
        }
      }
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
      // Animate factory tracks & obstacles subtly while on the Menu screen
      if (this.stateManager.is(GameState.MENU)) {
        this.state.elapsed += dt;
        this.worldTime += dt;
        this.updateBasketMotion(dt, this.worldTime);
        this.updateObstacleMotion(dt, this.worldTime);
      }
      this.debug.alpha = 1;
    }

    this.debug.lastSubSteps = subSteps;
    this.state.frameCount += 1;

    this.renderFrame();
    this.rafId = requestAnimationFrame(this.loop);
  }

  handleBonusTargetChecks(f) {
    if (f.phase !== 'flying' || !Array.isArray(this.level.bonusTargets)) return;

    for (const ring of this.level.bonusTargets) {
      if (f.hitBonusIds?.has(ring.id)) continue;
      const dist = Math.hypot(f.x - ring.x, f.y - ring.y);
      if (dist <= ring.radius + f.radius * 0.45) {
        f.hitBonusIds?.add(ring.id);
        const pts = Math.round((ring.points ?? 75) * (this.difficulty?.scoreMultiplier ?? 1));
        this.stateManager.addScore(pts);
        this.spawnImpact(ring.x, ring.y, '#fde047', 68, 0.34, true);
        this.spawnParticles(ring.x, ring.y, '#facc15', '#fff9eb', 14, 280);
        this.spawnPopup(`+${pts} RING!`, ring.x, ring.y - 44, '#fde047', 1.15);
        this.audio.play('combo', { streak: 3 });
        this.notifyHud();
      }
    }
  }

  handleObstacleCollisions(f) {
    if (f.phase !== 'flying' || this.obstacles.length === 0) return false;

    const MAX_COLLISION_PASSES = 3;
    let totalBarrierHits = 0;

    for (let pass = 0; pass < MAX_COLLISION_PASSES; pass += 1) {
      let anyHit = false;

      for (const obs of this.obstacles) {
        const hit = resolveObstacleCollision(f, obs, PHYSICS);
        if (!hit) continue;

        anyHit = true;

        if (hit.type === 'hazard') {
          const def = getFruitDef(f.fruitKey);
          f.phase = 'destroyed';
          f.alpha = 0;
          f.vx = 0;
          f.vy = 0;
          f.respawnTimer = this.state.shotsLeft <= 0 ? END_DELAY_AFTER_MISS : 0.62;

          obs.hitTimer = 0.28;
          obs.scaleX = 1.24;
          obs.scaleY = 1.24;

          this.hitstopTimer = 0.06;
          this.triggerScreenShake(12);
          this.spawnImpact(hit.x, hit.y, '#ef4444', 90, 0.36, true);
          this.spawnParticles(hit.x, hit.y, def.juiceColor, '#fde047', 18, 420);
          this.spawnPopup('SPLAT!', hit.x, hit.y - 36, '#fca5a5', 1.2);
          this.audio.play('hazard');
          this.stateManager.recordShotResult(this.shotIndex, 'hazard');
          this.notifyHud();
          return true;
        }

        if (hit.type === 'barrier') {
          totalBarrierHits += 1;
          f.bounces += 1;
          f.wallBounces += 1;
          obs.hitTimer = 0.2;
          obs.scaleX = 1.18;
          obs.scaleY = 0.92;

          const squash = clamp(hit.impactSpeed / 780, 0.1, 0.28);
          f.scaleX = Math.abs(hit.nx) > Math.abs(hit.ny) ? 1 - squash : 1 + squash;
          f.scaleY = Math.abs(hit.nx) > Math.abs(hit.ny) ? 1 + squash : 1 - squash;

          if ((obs.soundCooldown ?? 0) <= 0) {
            obs.soundCooldown = 0.09;
            this.triggerScreenShake(clamp(hit.impactSpeed / 140, 3, 8));
            this.spawnImpact(hit.x, hit.y, '#fde047', 58, 0.25, true);
            this.spawnParticles(hit.x, hit.y, '#fde047', '#fff9eb', 9, 240);
            this.spawnPopup('CLANG!', hit.x, hit.y - 34, '#fde047', 0.92);
            this.audio.play('clang');
          }
        }
      }

      // Clamp back inside arena bounds after each resolution pass
      sanitizeFruitState(f, this.bounds, PHYSICS);

      if (!anyHit) break;
    }

    // Pinch-escape safety nudge if sandwiched between multiple barriers in one step
    if (totalBarrierHits >= 3) {
      f.vy = Math.min(f.vy, -240);
      sanitizeFruitState(f, this.bounds, PHYSICS);
    }

    return false;
  }

  fixedUpdate(step) {
    // Decay camera micro-shake smoothly even during brief hitstop
    this.screenShake *= Math.exp(-18 * step);
    if (this.screenShake < 0.15) this.screenShake = 0;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - step);
      return;
    }

    this.state.elapsed += step;
    this.worldTime += step;

    if (this.pendingEnd) {
      this.pendingEnd.timer -= step;
      if (this.pendingEnd.timer <= 0) {
        this.finalizeRound(this.pendingEnd.outcome, this.pendingEnd.reason);
        return;
      }
    } else {
      this.state.timeLeft = Math.max(0, this.state.timeLeft - step);
      const displaySecond = Math.ceil(this.state.timeLeft);
      if (displaySecond !== this.lastReportedSecond) {
        this.lastReportedSecond = displaySecond;
        this.notifyHud();
      }

      if (this.state.timeLeft <= 0 && this.state.matches < this.state.targetMatches) {
        this.scheduleFinish('lose', 'time', 0.08);
      }
    }

    const f = this.fruit;
    const relax = Math.min(1, step * 11);

    // Move baskets & obstacles smoothly along configured tracks
    this.updateBasketMotion(step, this.worldTime);
    this.updateObstacleMotion(step, this.worldTime);

    for (const b of this.baskets) {
      b.scaleX += (1 - b.scaleX) * relax;
      b.scaleY += (1 - b.scaleY) * relax;
      if (b.shakeTimer > 0) {
        b.shakeTimer = Math.max(0, b.shakeTimer - step);
      }
      if (b.celebrateTimer > 0) {
        b.celebrateTimer = Math.max(0, b.celebrateTimer - step);
      }
      if (b.rejectTimer > 0) {
        b.rejectTimer = Math.max(0, b.rejectTimer - step);
      }
      const shouldHighlight =
        !this.pendingEnd &&
        (f.phase === 'ready' || f.phase === 'aiming' || f.phase === 'flying') &&
        validateBasketDelivery(f.fruitKey, b).accepted;
      const targetHl = shouldHighlight ? 1 : 0;
      b.highlight += (targetHl - b.highlight) * Math.min(1, step * 7);
    }

    f.scaleX += (1 - f.scaleX) * relax;
    f.scaleY += (1 - f.scaleY) * relax;
    if (f.wrongBasketCooldown > 0) {
      f.wrongBasketCooldown = Math.max(0, f.wrongBasketCooldown - step);
    }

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

      this.fruitMotionTrail.push({ x: f.x, y: f.y, age: 0, life: 0.28 });
      if (this.fruitMotionTrail.length > FRUIT_MOTION_TRAIL_MAX) {
        this.fruitMotionTrail.shift();
      }

      if (result.bounced) {
        f.bounces += 1;
        if (result.surface === 'left' || result.surface === 'right' || result.surface === 'top') {
          f.wallBounces += 1;
        }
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
          const dustA = this.level.theme === 'factory' ? '#fde047' : '#4ade80';
          const dustB = this.level.theme === 'factory' ? '#cbd5e1' : '#86efac';
          this.spawnParticles(f.x, this.bounds.ground - 4, dustA, dustB, 6, 150);
        }
      }

      const destroyed = this.handleObstacleCollisions(f);

      if (!destroyed) {
        this.handleBonusTargetChecks(f);
        const caught = this.handleBasketCollisions(f);
        // Prevent any invalid coordinates, NaNs, or runaway velocities after all collisions
        sanitizeFruitState(f, this.bounds, PHYSICS);

        if (!caught && (result.settled || f.flightTime > 5.0)) {
          f.phase = 'settled';
          f.respawnTimer = this.state.shotsLeft <= 0 ? END_DELAY_AFTER_MISS : RESPAWN_AFTER_SETTLE;
          this.stateManager.recordShotResult(this.shotIndex, 'miss');
          this.notifyHud();
        }
      }
    } else if (f.phase === 'destroyed') {
      f.respawnTimer -= step;
      if (f.respawnTimer <= 0 && !this.pendingEnd) {
        this.spawnNextFruitOrFinish();
      }
    } else if (f.phase === 'caught') {
      // Deliver & ride smoothly inside the moving basket cavity with gentle centering
      const targetBasket = this.baskets.find((b) => b.id === f.caughtBasketId) ?? this.baskets[0];
      f.prevX = f.x;
      f.prevY = f.y;
      f.prevRotation = f.rotation;
      f.caughtOffsetX *= Math.exp(-6.5 * step);
      f.caughtOffsetY = Math.min(10, (f.caughtOffsetY ?? -6) + f.vy * step);
      f.vy = Math.min(f.vy + PHYSICS.GRAVITY * 0.45 * step, 140);
      f.x = targetBasket.x + f.caughtOffsetX;
      f.y = targetBasket.y + f.caughtOffsetY;
      f.vx = targetBasket.vx;
      f.rotation += f.angularVel * step;
      f.respawnTimer -= step;
      if (f.respawnTimer <= 0 && !this.pendingEnd) {
        this.spawnNextFruitOrFinish();
      }
    } else if (f.phase === 'settled') {
      stepFruitPhysics(f, step, this.bounds, PHYSICS);
      f.respawnTimer -= step;
      if (f.respawnTimer <= 0.28 && this.state.shotsLeft > 0) {
        f.alpha = clamp(f.respawnTimer / 0.28, 0, 1);
      }
      if (f.respawnTimer <= 0 && !this.pendingEnd) {
        this.spawnNextFruitOrFinish();
      }
    }

    for (let i = this.fruitMotionTrail.length - 1; i >= 0; i -= 1) {
      this.fruitMotionTrail[i].age += step;
      if (this.fruitMotionTrail[i].age >= this.fruitMotionTrail[i].life) {
        this.fruitMotionTrail.splice(i, 1);
      }
    }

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

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.age += step;
      if (pop.age >= pop.life) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * step;
      pop.vy *= Math.exp(-2.8 * step);
    }

    for (let i = this.impacts.length - 1; i >= 0; i -= 1) {
      const imp = this.impacts[i];
      imp.age += step;
      if (imp.age >= imp.life) {
        this.impacts.splice(i, 1);
      }
    }

    if (this.comboBanner) {
      this.comboBanner.age += step;
      if (this.comboBanner.age >= this.comboBanner.life) {
        this.comboBanner = null;
      }
    }

    this.callbacks.onFixedUpdate?.(step, this.state, this.input);
  }

  renderFrame() {
    this.renderer.render({
      level: this.level,
      state: this.state,
      input: this.input,
      fruit: this.fruit,
      nextFruitKey: this.nextFruitKey,
      fruitMotionTrail: this.fruitMotionTrail,
      launchPoints: this.launchPoints,
      activePadIndex: this.activePadIndex,
      nextPadIndex: this.nextPadIndex,
      launchAnchor: this.launchAnchor,
      aim: this.aim,
      bounds: this.bounds,
      baskets: this.baskets,
      obstacles: this.obstacles,
      particles: this.particles,
      popups: this.popups,
      impacts: this.impacts,
      comboBanner: this.comboBanner,
      screenShake: this.screenShake,
      worldTime: this.worldTime,
      speedMultiplier: this.basketSpeedMultiplier,
      obstaclePattern: this.obstaclePattern,
      debug: this.debug,
      alpha: this.debug.alpha,
      onCustomRender: this.callbacks.onRender,
    });
  }
}
