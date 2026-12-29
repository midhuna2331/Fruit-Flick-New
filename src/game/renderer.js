import { CARTOON_PALETTE, drawCoverImage, drawSprite } from './assets.js';
import { GameState } from './state.js';

/**
 * Layered Canvas 2D cartoon renderer:
 * 1. Full-bleed orchard background sprite
 * 2. Subtle playfield frame & drifting ambient sparkles
 * 3. Layered woven basket (back layer → interior → front rim)
 * 4. Fruit sprites with squash/stretch, rotation & drop shadows
 * 5. Juice sparkle particles & cartoon flick trail
 * 6. Optional debug telemetry HUD
 */
export class Renderer {
  constructor(viewport, assets) {
    this.viewport = viewport;
    this.assets = assets;
    this.ctx = viewport.ctx;
    this.fallbackGradient = null;
    this.cachedHeight = 0;
  }

  configureContext() {
    const { ctx } = this;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  getFallbackGradient(height) {
    if (!this.fallbackGradient || this.cachedHeight !== height) {
      const grad = this.ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#4fc3f7');
      grad.addColorStop(0.55, '#90e0ef');
      grad.addColorStop(1, '#22c55e');
      this.fallbackGradient = grad;
      this.cachedHeight = height;
    }
    return this.fallbackGradient;
  }

  render(snapshot) {
    const { ctx, viewport } = this;
    const { state, input, demo, basket, particles, debug, alpha, onCustomRender } = snapshot;

    this.configureContext();

    // 1. Full-bleed cartoon orchard background
    viewport.applyScreenTransform(ctx);
    const bgImg = this.assets?.get('bg:orchard');
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, viewport.viewWidth, viewport.viewHeight);
    } else {
      ctx.fillStyle = this.getFallbackGradient(viewport.viewHeight);
      ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);
    }

    // Gentle sunlit veil so sprites stay the clear focal point
    ctx.fillStyle = state.status === GameState.PLAYING
      ? 'rgba(255, 251, 235, 0.04)'
      : 'rgba(61, 31, 14, 0.14)';
    ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);

    // 2. Virtual world space (1280 x 720 safe playfield)
    viewport.applyWorldTransform(ctx);
    this.renderPlayfieldGuides(ctx, viewport, debug.enabled);

    // Showcase row of reusable fruits when on the menu screen
    if (state.status === GameState.MENU) {
      this.renderMenuShowcase(ctx, state.elapsed || performance.now() / 1000);
    }

    // Basket back layer (fruits can tuck realistically behind basket front)
    this.renderBasketBack(ctx, basket, alpha);

    // Active bouncing fruit sprite
    if (state.status !== GameState.MENU) {
      this.renderFruitSprite(ctx, state, demo, alpha);
    }

    // Basket front layer
    this.renderBasketFront(ctx, basket, alpha);

    if (typeof onCustomRender === 'function') {
      onCustomRender(ctx, { viewport, state, input, alpha, assets: this.assets });
    }

    // Juice/sparkle particles
    this.renderParticles(ctx, particles);

    // Cartoon flick ribbon trail
    this.renderFlickTrail(ctx, input.trail);

    // Optional diegetic hint during play
    if (state.status === GameState.PLAYING) {
      this.renderPlayHint(ctx, viewport);
    }

    // 3. Screen-space debug telemetry HUD
    if (debug.enabled) {
      viewport.applyScreenTransform(ctx);
      this.renderDebugHud(ctx, viewport, state, input, debug);
    }
  }

  renderPlayfieldGuides(ctx, viewport, showBorder) {
    if (!showBorder) return;

    const w = viewport.virtualWidth;
    const h = viewport.virtualHeight;
    ctx.save();
    ctx.strokeStyle = 'rgba(61, 31, 14, 0.35)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.restore();
  }

  renderMenuShowcase(ctx, time) {
    const keys = ['apple', 'orange', 'watermelon', 'banana', 'strawberry', 'grape'];
    const cx = this.viewport.virtualWidth * 0.5;
    const baseY = 540;
    const spacing = 128;

    keys.forEach((key, i) => {
      const { image } = this.assets.getFruit(key);
      if (!image) return;
      const offset = (i - (keys.length - 1) * 0.5) * spacing;
      const bob = Math.sin(time * 2.2 + i * 0.85) * 10;
      const tilt = Math.sin(time * 1.4 + i * 1.1) * 0.08;
      drawSprite(ctx, image, cx + offset, baseY + bob, {
        width: 82,
        height: 82,
        rotation: tilt,
        shadow: true,
        shadowOffsetY: 8,
        shadowBlur: 10,
      });
    });
  }

  getBasketInterpolated(basket, alpha) {
    return {
      x: basket.prevX + (basket.x - basket.prevX) * alpha,
      y: basket.prevY + (basket.y - basket.prevY) * alpha,
      scaleX: basket.scaleX,
      scaleY: basket.scaleY,
      width: basket.width,
      height: basket.height,
    };
  }

  renderBasketBack(ctx, basket, alpha) {
    const img = this.assets?.get('basket:back');
    if (!img) return;
    const b = this.getBasketInterpolated(basket, alpha);

    // Grounded contact shadow under basket
    ctx.save();
    ctx.fillStyle = 'rgba(20, 83, 45, 0.34)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + b.height * 0.44, b.width * 0.4, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawSprite(ctx, img, b.x, b.y, {
      width: b.width,
      height: b.height,
      scaleX: b.scaleX,
      scaleY: b.scaleY,
    });
  }

  renderBasketFront(ctx, basket, alpha) {
    const img = this.assets?.get('basket:front');
    if (!img) return;
    const b = this.getBasketInterpolated(basket, alpha);

    drawSprite(ctx, img, b.x, b.y, {
      width: b.width,
      height: b.height,
      scaleX: b.scaleX,
      scaleY: b.scaleY,
      shadow: true,
      shadowBlur: 12,
      shadowOffsetY: 6,
    });
  }

  renderFruitSprite(ctx, state, demo, alpha) {
    const x = demo.prevX + (demo.x - demo.prevX) * alpha;
    const y = demo.prevY + (demo.y - demo.prevY) * alpha;
    const rot = demo.prevRotation + (demo.rotation - demo.prevRotation) * alpha;
    const size = demo.radius * 2.5;
    const dim = state.status === GameState.PLAYING ? 1 : 0.72;

    const { image, def } = this.assets.getFruit(demo.fruitKey);

    if (image) {
      drawSprite(ctx, image, x, y, {
        width: size,
        height: size,
        scaleX: demo.scaleX,
        scaleY: demo.scaleY,
        rotation: rot,
        alpha: dim,
        shadow: true,
        shadowBlur: 14,
        shadowOffsetY: 8,
      });
      return;
    }

    // Minimal cartoon fallback while SVG decodes
    ctx.save();
    ctx.globalAlpha = dim;
    ctx.fillStyle = def.juiceColor;
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, demo.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  renderParticles(ctx, particles) {
    if (!particles || particles.length === 0) return;

    ctx.save();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const t = 1 - p.age / p.life;
      if (t <= 0) continue;

      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 2;

      const r = p.radius * (0.45 + t * 0.65);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderFlickTrail(ctx, trail) {
    if (!trail || trail.length < 2) return;

    ctx.save();
    // Espresso outer stroke for crisp cartoon readability over bright sky
    for (let i = 1; i < trail.length; i += 1) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const t = 1 - curr.age / curr.life;
      if (t <= 0) continue;

      ctx.strokeStyle = `rgba(61, 31, 14, ${Math.min(0.65, t * 0.65)})`;
      ctx.lineWidth = Math.max(2, t * 18);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }

    // Bright cream-gold inner ribbon
    for (let i = 1; i < trail.length; i += 1) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const t = 1 - curr.age / curr.life;
      if (t <= 0) continue;

      ctx.strokeStyle = `rgba(255, 249, 235, ${Math.min(0.95, t * 0.95)})`;
      ctx.lineWidth = Math.max(1, t * 10);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderPlayHint(ctx, viewport) {
    const label = 'Flick the fruit to swap & score!';
    const x = viewport.virtualWidth * 0.5;
    const y = 38;

    ctx.save();
    ctx.font = '800 20px "Trebuchet MS", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 6;
    ctx.strokeText(label, x, y);
    ctx.fillStyle = CARTOON_PALETTE.cream;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  renderDebugHud(ctx, viewport, state, input, debug) {
    const lines = [
      `State: ${state.status.toUpperCase()} | Sprites: ${this.assets.loadedCount}/${this.assets.totalCount}`,
      `FPS: ${debug.fps.toFixed(0)} | rawDt: ${(debug.rawDt * 1000).toFixed(1)}ms | clamped: ${(debug.dt * 1000).toFixed(1)}ms`,
      `Steps: ${debug.lastSubSteps} | alpha: ${debug.alpha.toFixed(2)} | frames: ${state.frameCount}`,
      `Viewport: ${viewport.viewWidth}x${viewport.viewHeight} (${viewport.orientation}) | DPR: ${viewport.dpr.toFixed(2)}`,
      `Buffer: ${viewport.backingWidth}x${viewport.backingHeight} | Scale: ${viewport.scale.toFixed(3)}`,
      `Pointer: (${input.pointer.x.toFixed(0)}, ${input.pointer.y.toFixed(0)}) | speed: ${input.pointer.speed.toFixed(0)}`,
    ];

    const padX = 12;
    const padY = 10;
    const lineHeight = 16;
    const boxWidth = 408;
    const boxHeight = padY * 2 + lines.length * lineHeight;
    const x = 12;
    const y = 12;

    ctx.save();
    ctx.fillStyle = 'rgba(42, 22, 10, 0.88)';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, boxWidth, boxHeight);
    ctx.strokeRect(x, y, boxWidth, boxHeight);

    ctx.fillStyle = '#fef3c7';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], x + padX, y + padY + i * lineHeight);
    }

    ctx.restore();
  }
}
