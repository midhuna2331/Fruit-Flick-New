import { distance } from '../utils/math.js';

const TRAIL_LIFETIME = 0.24; // seconds
const MAX_TRAIL_POINTS = 28;
const FLICK_MIN_SPEED = 450; // virtual units / sec
const FLICK_MIN_DISTANCE = 18; // virtual units

/**
 * Unified pointer (mouse, touch, stylus) and keyboard input manager.
 * Supports smooth drag-to-aim slingshot gestures as well as swipe/flick events.
 */
export class InputManager {
  constructor(canvas, viewport, handlers = {}) {
    this.canvas = canvas;
    this.viewport = viewport;
    this.handlers = handlers;

    this.pointer = {
      active: false,
      id: null,
      type: 'mouse',
      screenX: 0,
      screenY: 0,
      x: viewport.virtualWidth * 0.5,
      y: viewport.virtualHeight * 0.5,
      prevX: viewport.virtualWidth * 0.5,
      prevY: viewport.virtualHeight * 0.5,
      vx: 0,
      vy: 0,
      speed: 0,
      lastTime: 0,
      downX: 0,
      downY: 0,
      inside: false,
    };

    this.dragging = false;
    this.trail = [];
    this.keys = new Set();
    this.lastFlick = null;

    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerCancel = this.handlePointerCancel.bind(this);
    this.handlePointerLeave = this.handlePointerLeave.bind(this);
    this.handleContextMenu = this.handleContextMenu.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
  }

  attach() {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  detach() {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }

  reset() {
    if (this.dragging) {
      this.dragging = false;
      this.handlers.onDragCancel?.();
    }
    this.pointer.active = false;
    this.pointer.id = null;
    this.pointer.vx = 0;
    this.pointer.vy = 0;
    this.pointer.speed = 0;
    this.trail.length = 0;
    this.keys.clear();
  }

  isKeyDown(code) {
    return this.keys.has(code);
  }

  update(dt) {
    for (let i = this.trail.length - 1; i >= 0; i -= 1) {
      this.trail[i].age += dt;
      if (this.trail[i].age >= TRAIL_LIFETIME) {
        this.trail.splice(i, 1);
      }
    }

    const damping = Math.exp(-12 * dt);
    this.pointer.vx *= damping;
    this.pointer.vy *= damping;
    this.pointer.speed = Math.hypot(this.pointer.vx, this.pointer.vy);
  }

  pushTrailPoint(x, y) {
    this.trail.push({
      x,
      y,
      age: 0,
      life: TRAIL_LIFETIME,
    });

    if (this.trail.length > MAX_TRAIL_POINTS) {
      this.trail.shift();
    }
  }

  updatePointerCoords(event, isInitial = false) {
    const now = performance.now();
    const coords = this.viewport.eventToCoords(event);
    const p = this.pointer;

    if (isInitial || p.lastTime === 0) {
      p.prevX = coords.x;
      p.prevY = coords.y;
      p.vx = 0;
      p.vy = 0;
      p.speed = 0;
    } else {
      const dt = Math.max((now - p.lastTime) / 1000, 1 / 240);
      p.prevX = p.x;
      p.prevY = p.y;
      const instVx = (coords.x - p.x) / dt;
      const instVy = (coords.y - p.y) / dt;
      p.vx = p.vx * 0.35 + instVx * 0.65;
      p.vy = p.vy * 0.35 + instVy * 0.65;
      p.speed = Math.hypot(p.vx, p.vy);
    }

    p.screenX = coords.screenX;
    p.screenY = coords.screenY;
    p.x = coords.x;
    p.y = coords.y;
    p.type = event.pointerType || 'mouse';
    p.lastTime = now;
    p.inside = this.viewport.isInsidePlayfield(coords.x, coords.y);
  }

  handleContextMenu(event) {
    if (this.dragging) {
      event.preventDefault();
      this.cancelActiveDrag();
    }
  }

  cancelActiveDrag() {
    if (!this.pointer.active) return;

    try {
      if (this.pointer.id !== null) {
        this.canvas.releasePointerCapture?.(this.pointer.id);
      }
    } catch {
      // Ignore release errors
    }

    const wasDragging = this.dragging;
    this.dragging = false;
    this.pointer.active = false;
    this.pointer.id = null;
    this.pointer.vx = 0;
    this.pointer.vy = 0;
    this.pointer.speed = 0;

    if (wasDragging) {
      this.handlers.onDragCancel?.();
    }
  }

  handlePointerDown(event) {
    // Cancel active drag if user right-clicks
    if (event.button === 2) {
      if (this.dragging) {
        this.cancelActiveDrag();
      }
      return;
    }

    // Only accept primary mouse button for mouse pointers
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.pointer.active && this.pointer.id !== event.pointerId) return;

    this.canvas.focus?.();
    try {
      this.canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    this.pointer.active = true;
    this.pointer.id = event.pointerId;
    this.trail.length = 0;

    this.updatePointerCoords(event, true);
    this.pointer.downX = this.pointer.x;
    this.pointer.downY = this.pointer.y;

    this.handlers.onPointerDown?.({ ...this.pointer });

    const startedDrag = this.handlers.onDragStart?.({ ...this.pointer });
    if (startedDrag) {
      this.dragging = true;
    } else {
      this.pushTrailPoint(this.pointer.x, this.pointer.y);
    }
  }

  handlePointerMove(event) {
    if (this.pointer.active && this.pointer.id !== event.pointerId) return;

    this.updatePointerCoords(event, false);

    if (this.dragging) {
      this.handlers.onDragMove?.({ ...this.pointer });
      this.handlers.onPointerMove?.({ ...this.pointer });
      return;
    }

    if (this.pointer.active) {
      const segDist = distance(
        this.pointer.prevX,
        this.pointer.prevY,
        this.pointer.x,
        this.pointer.y
      );

      if (segDist >= 2) {
        this.pushTrailPoint(this.pointer.x, this.pointer.y);
      }

      if (this.pointer.speed >= FLICK_MIN_SPEED && segDist >= FLICK_MIN_DISTANCE * 0.5) {
        this.lastFlick = {
          x: this.pointer.x,
          y: this.pointer.y,
          vx: this.pointer.vx,
          vy: this.pointer.vy,
          speed: this.pointer.speed,
          time: performance.now(),
        };
        this.handlers.onFlick?.(this.lastFlick);
      }
    }

    this.handlers.onPointerMove?.({ ...this.pointer });
  }

  handlePointerUp(event) {
    if (this.pointer.id !== null && this.pointer.id !== event.pointerId) return;

    this.updatePointerCoords(event, false);

    try {
      this.canvas.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore if not captured
    }

    if (this.dragging) {
      this.dragging = false;
      this.pointer.active = false;
      this.pointer.id = null;
      this.handlers.onDragEnd?.({ ...this.pointer });
      this.handlers.onPointerUp?.({ ...this.pointer });
      return;
    }

    const totalDist = distance(
      this.pointer.downX,
      this.pointer.downY,
      this.pointer.x,
      this.pointer.y
    );

    if (totalDist >= FLICK_MIN_DISTANCE && this.pointer.speed >= FLICK_MIN_SPEED * 0.6) {
      this.lastFlick = {
        x: this.pointer.x,
        y: this.pointer.y,
        vx: this.pointer.vx,
        vy: this.pointer.vy,
        speed: this.pointer.speed,
        time: performance.now(),
      };
      this.handlers.onFlick?.(this.lastFlick);
    }

    this.pointer.active = false;
    this.pointer.id = null;
    this.handlers.onPointerUp?.({ ...this.pointer });
  }

  handlePointerCancel(event) {
    if (this.pointer.id !== null && this.pointer.id !== event.pointerId) return;
    this.cancelActiveDrag();
    this.handlers.onPointerUp?.({ ...this.pointer });
  }

  handlePointerLeave() {
    this.pointer.inside = false;
  }

  handleKeyDown(event) {
    const { code } = event;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      event.preventDefault();
    }

    const isRepeat = this.keys.has(code);
    this.keys.add(code);

    if (!isRepeat) {
      this.handlers.onKeyDown?.(code, event);
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
    this.handlers.onKeyUp?.(event.code, event);
  }

  handleBlur() {
    this.reset();
  }
}
