import { GameState } from './state.js';

/**
 * Layered Canvas 2D renderer supporting full-bleed backgrounds,
 * aspect-safe virtual world drawing, flick trails, and a debug overlay.
 */
export class Renderer {
  constructor(viewport) {
    this.viewport = viewport;
    this.ctx = viewport.ctx;
    this.backgroundGradient = null;
    this.cachedGradientHeight = 0;
  }

  configureContext() {
    const { ctx } = this;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  getBackgroundGradient(height) {
    if (!this.backgroundGradient || this.cachedGradientHeight !== height) {
      const grad = this.ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#122620');
      grad.addColorStop(0.55, '#0d1a16');
      grad.addColorStop(1, '#08100d');
      this.backgroundGradient = grad;
      this.cachedGradientHeight = height;
    }
    return this.backgroundGradient;
  }

  render(snapshot) {
    const { ctx, viewport } = this;
    const { state, input, demo, debug, alpha, onCustomRender } = snapshot;

    this.configureContext();

    // 1. Screen-space full-bleed background
    viewport.applyScreenTransform(ctx);
    ctx.fillStyle = this.getBackgroundGradient(viewport.viewHeight);
    ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);

    // Subtle radial spotlight centered behind the playfield
    const cx = viewport.viewWidth * 0.5;
    const cy = viewport.viewHeight * 0.5;
    const radius = Math.max(viewport.viewWidth, viewport.viewHeight) * 0.65;
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
    glow.addColorStop(0, 'rgba(34, 197, 94, 0.09)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);

    // 2. Virtual world space (scaled and letterboxed safely)
    viewport.applyWorldTransform(ctx);
    this.renderPlayfieldFrame(ctx, viewport);
    this.renderDemoTarget(ctx, state, demo, alpha);

    if (typeof onCustomRender === 'function') {
      onCustomRender(ctx, { viewport, state, input, alpha });
    }

    this.renderFlickTrail(ctx, input.trail);

    // 3. Screen-space debug overlay (optional)
    if (debug.enabled) {
      viewport.applyScreenTransform(ctx);
      this.renderDebugHud(ctx, viewport, state, input, debug);
    }
  }

  renderPlayfieldFrame(ctx, viewport) {
    const w = viewport.virtualWidth;
    const h = viewport.virtualHeight;

    ctx.save();

    // Playfield surface
    ctx.fillStyle = 'rgba(15, 31, 26, 0.58)';
    ctx.fillRect(0, 0, w, h);

    // Crisp virtual grid
    const gridStep = 80;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridStep; x < w; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = gridStep; y < h; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Safe-zone corner guides
    const cornerLen = 28;
    const pad = 20;
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(pad, pad + cornerLen);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + cornerLen, pad);
    // Top-right
    ctx.moveTo(w - pad - cornerLen, pad);
    ctx.lineTo(w - pad, pad);
    ctx.lineTo(w - pad, pad + cornerLen);
    // Bottom-left
    ctx.moveTo(pad, h - pad - cornerLen);
    ctx.lineTo(pad, h - pad);
    ctx.lineTo(pad + cornerLen, h - pad);
    // Bottom-right
    ctx.moveTo(w - pad - cornerLen, h - pad);
    ctx.lineTo(w - pad, h - pad);
    ctx.lineTo(w - pad, h - pad - cornerLen);
    ctx.stroke();

    // Outer border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);

    ctx.restore();
  }

  renderDemoTarget(ctx, state, demo, alpha) {
    // Interpolated position between previous and current fixed-step physics state
    const x = demo.prevX + (demo.x - demo.prevX) * alpha;
    const y = demo.prevY + (demo.y - demo.prevY) * alpha;
    const r = demo.radius;
    const dim = state.status === GameState.PLAYING ? 1 : 0.45;

    ctx.save();
    ctx.globalAlpha = dim;

    // Soft ground shadow / aura
    ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Fruit body placeholder
    const bodyGrad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    bodyGrad.addColorStop(0, '#fdba74');
    bodyGrad.addColorStop(0.55, '#f97316');
    bodyGrad.addColorStop(1, '#c2410c');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Leaf
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.28, y - r * 0.98, r * 0.38, r * 0.18, -0.45, 0, Math.PI * 2);
    ctx.fill();

    // Hint label when actively playing
    if (state.status === GameState.PLAYING) {
      ctx.fillStyle = 'rgba(244, 247, 245, 0.65)';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Flick or drag across the canvas — engine ready',
        this.viewport.virtualWidth * 0.5,
        this.viewport.virtualHeight - 40
      );
    }

    ctx.restore();
  }

  renderFlickTrail(ctx, trail) {
    if (!trail || trail.length < 2) return;

    ctx.save();
    for (let i = 1; i < trail.length; i += 1) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const t = 1 - curr.age / curr.life;
      if (t <= 0) continue;

      ctx.strokeStyle = `rgba(253, 186, 116, ${Math.min(0.95, t * 0.95)})`;
      ctx.lineWidth = Math.max(1, t * 12);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderDebugHud(ctx, viewport, state, input, debug) {
    const lines = [
      `State: ${state.status.toUpperCase()}`,
      `FPS: ${debug.fps.toFixed(0)} | rawDt: ${(debug.rawDt * 1000).toFixed(1)}ms | clamped: ${(debug.dt * 1000).toFixed(1)}ms`,
      `Steps: ${debug.lastSubSteps} | alpha: ${debug.alpha.toFixed(2)} | frames: ${state.frameCount}`,
      `Viewport: ${viewport.viewWidth}x${viewport.viewHeight} (${viewport.orientation}) | DPR: ${viewport.dpr.toFixed(2)}`,
      `Buffer: ${viewport.backingWidth}x${viewport.backingHeight} | Scale: ${viewport.scale.toFixed(3)}`,
      `Pointer: (${input.pointer.x.toFixed(0)}, ${input.pointer.y.toFixed(0)}) | speed: ${input.pointer.speed.toFixed(0)}`,
    ];

    const padX = 12;
    const padY = 10;
    const lineHeight = 16;
    const boxWidth = 390;
    const boxHeight = padY * 2 + lines.length * lineHeight;
    const x = 12;
    const y = 12;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 13, 11, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, boxWidth, boxHeight);
    ctx.strokeRect(x, y, boxWidth, boxHeight);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], x + padX, y + padY + i * lineHeight);
    }

    ctx.restore();
  }
}
