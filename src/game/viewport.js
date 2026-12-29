import { clamp } from '../utils/math.js';

export const DEFAULT_VIRTUAL_WIDTH = 1280;
export const DEFAULT_VIRTUAL_HEIGHT = 720;

/**
 * Manages responsive canvas sizing, DPR (HiDPI) backing resolution,
 * and aspect-safe virtual-to-screen coordinate scaling.
 */
export class Viewport {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.virtualWidth = options.virtualWidth ?? DEFAULT_VIRTUAL_WIDTH;
    this.virtualHeight = options.virtualHeight ?? DEFAULT_VIRTUAL_HEIGHT;
    this.minDpr = options.minDpr ?? 1;
    this.maxDpr = options.maxDpr ?? 2;

    this.viewWidth = 1;
    this.viewHeight = 1;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.backingWidth = 1;
    this.backingHeight = 1;
    this.orientation = 'landscape';

    this.onResize = options.onResize ?? null;
    this.resizeObserver = null;
    this.dprMediaQuery = null;

    this.handleResize = this.handleResize.bind(this);
    this.handleDprChange = this.handleDprChange.bind(this);
  }

  attach() {
    this.resize();
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.canvas.parentElement);
    }

    this.watchDpr();
  }

  detach() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.dprMediaQuery) {
      this.dprMediaQuery.removeEventListener('change', this.handleDprChange);
      this.dprMediaQuery = null;
    }
  }

  watchDpr() {
    if (typeof window.matchMedia !== 'function') return;

    if (this.dprMediaQuery) {
      this.dprMediaQuery.removeEventListener('change', this.handleDprChange);
    }

    this.dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.dprMediaQuery.addEventListener('change', this.handleDprChange);
  }

  handleDprChange() {
    this.watchDpr();
    this.resize();
  }

  handleResize() {
    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const rect = parent
      ? parent.getBoundingClientRect()
      : this.canvas.getBoundingClientRect();

    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = clamp(window.devicePixelRatio || 1, this.minDpr, this.maxDpr);

    const backingWidth = Math.max(1, Math.round(width * dpr));
    const backingHeight = Math.max(1, Math.round(height * dpr));

    const changed =
      width !== this.viewWidth ||
      height !== this.viewHeight ||
      dpr !== this.dpr ||
      this.canvas.width !== backingWidth ||
      this.canvas.height !== backingHeight;

    this.viewWidth = width;
    this.viewHeight = height;
    this.dpr = dpr;
    this.backingWidth = backingWidth;
    this.backingHeight = backingHeight;
    this.orientation = width >= height ? 'landscape' : 'portrait';

    if (this.canvas.width !== backingWidth) {
      this.canvas.width = backingWidth;
    }
    if (this.canvas.height !== backingHeight) {
      this.canvas.height = backingHeight;
    }

    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    // Aspect-safe "contain" scaling so the entire virtual playfield stays visible
    const scaleX = width / this.virtualWidth;
    const scaleY = height / this.virtualHeight;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (width - this.virtualWidth * this.scale) * 0.5;
    this.offsetY = (height - this.virtualHeight * this.scale) * 0.5;

    this.applyScreenTransform(this.ctx);

    if (changed && typeof this.onResize === 'function') {
      this.onResize(this);
    }

    return changed;
  }

  /** Transform for drawing full-bleed UI/backgrounds in CSS pixels. */
  applyScreenTransform(ctx = this.ctx) {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Transform for drawing game entities in virtual world coordinates. */
  applyWorldTransform(ctx = this.ctx) {
    const worldScale = this.scale * this.dpr;
    ctx.setTransform(
      worldScale,
      0,
      0,
      worldScale,
      this.offsetX * this.dpr,
      this.offsetY * this.dpr
    );
  }

  /** Convert CSS-pixel coordinates relative to the canvas into virtual world coordinates. */
  screenToWorld(screenX, screenY) {
    return {
      x: (screenX - this.offsetX) / this.scale,
      y: (screenY - this.offsetY) / this.scale,
    };
  }

  /** Convert virtual world coordinates into CSS-pixel coordinates relative to the canvas. */
  worldToScreen(worldX, worldY) {
    return {
      x: worldX * this.scale + this.offsetX,
      y: worldY * this.scale + this.offsetY,
    };
  }

  /** Convert a client (viewport) pointer event into canvas CSS + virtual world coordinates. */
  eventToCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const world = this.screenToWorld(screenX, screenY);

    return {
      screenX,
      screenY,
      x: world.x,
      y: world.y,
    };
  }

  isInsidePlayfield(worldX, worldY) {
    return (
      worldX >= 0 &&
      worldX <= this.virtualWidth &&
      worldY >= 0 &&
      worldY <= this.virtualHeight
    );
  }
}
