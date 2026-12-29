import { CARTOON_PALETTE, drawCoverImage, drawSprite } from './assets.js';
import { PHYSICS } from './physics.js';
import { GameState } from './state.js';
import { clamp } from '../utils/math.js';

/**
 * Returns a warm cartoon power tint shifting from fresh green -> golden -> fiery orange.
 */
function getPowerColor(power) {
  if (power < 0.45) return '#4ade80';
  if (power < 0.78) return '#facc15';
  return '#fb923c';
}

/**
 * Layered Canvas 2D cartoon renderer:
 * 1. Full-bleed orchard background sprite
 * 2. Launch pedestal & ground contact shadows (height-responsive)
 * 3. Dotted parabolic aiming prediction & slingshot tension bands
 * 4. Layered woven basket (back layer → caught fruit → front rim)
 * 5. Active fruit sprite with motion trail, squash/stretch & rotation
 * 6. Juice/dust particles & optional debug telemetry HUD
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
    const {
      state,
      input,
      fruit,
      fruitMotionTrail,
      launchAnchor,
      aim,
      bounds,
      basket,
      particles,
      debug,
      alpha,
      onCustomRender,
    } = snapshot;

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

    ctx.fillStyle = state.status === GameState.PLAYING
      ? 'rgba(255, 251, 235, 0.03)'
      : 'rgba(61, 31, 14, 0.14)';
    ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);

    // 2. Virtual world space (1280 x 720 safe playfield)
    viewport.applyWorldTransform(ctx);
    this.renderPlayfieldGuides(ctx, bounds, debug.enabled);

    if (state.status === GameState.MENU) {
      this.renderMenuShowcase(ctx, state.elapsed || performance.now() / 1000);
    }

    // Wooden launch perch / pedestal on the left
    if (state.status !== GameState.MENU) {
      this.renderLaunchPad(ctx, launchAnchor, bounds, fruit);
    }

    // Height-responsive contact shadow under the fruit on the meadow floor
    if (state.status !== GameState.MENU && !fruit.caughtDepth) {
      this.renderFruitShadow(ctx, fruit, bounds, alpha);
    }

    // Dotted parabolic aiming prediction (behind slingshot & fruit)
    if (state.status === GameState.PLAYING && aim.active && aim.valid) {
      this.renderTrajectoryDots(ctx, aim);
    }

    // Elastic slingshot back band while pulling
    if (state.status === GameState.PLAYING && aim.active) {
      this.renderSlingshotBand(ctx, launchAnchor, fruit, aim, 'back', alpha);
    }

    // Flight motion trail behind moving fruit
    if (state.status !== GameState.MENU && fruitMotionTrail?.length > 1) {
      this.renderFruitMotionTrail(ctx, fruitMotionTrail, fruit.fruitKey);
    }

    // Basket back layer (behind caught fruit)
    this.renderBasketBack(ctx, basket, alpha);

    // If the fruit landed inside the basket, draw it tucked between back & front layers
    if (state.status !== GameState.MENU && fruit.caughtDepth) {
      this.renderFruitSprite(ctx, state, fruit, alpha);
    }

    // Basket front rim & woven body
    this.renderBasketFront(ctx, basket, alpha);

    // Free fruit rendered in front of basket
    if (state.status !== GameState.MENU && !fruit.caughtDepth) {
      this.renderFruitSprite(ctx, state, fruit, alpha);
    }

    // Elastic slingshot front band & power badge while aiming
    if (state.status === GameState.PLAYING && aim.active) {
      this.renderSlingshotBand(ctx, launchAnchor, fruit, aim, 'front', alpha);
      this.renderAimBadge(ctx, launchAnchor, aim);
    }

    if (typeof onCustomRender === 'function') {
      onCustomRender(ctx, { viewport, state, input, alpha, assets: this.assets });
    }

    // Particles
    this.renderParticles(ctx, particles);

    // Diegetic prompt while idle or ready
    if (state.status === GameState.PLAYING && fruit.phase === 'ready') {
      this.renderPlayHint(ctx, viewport, 'Drag back anywhere to aim & release to flick!');
    }

    // 3. Optional debug telemetry HUD
    if (debug.enabled) {
      viewport.applyScreenTransform(ctx);
      this.renderDebugHud(ctx, viewport, state, fruit, aim, input, debug);
    }
  }

  renderPlayfieldGuides(ctx, bounds, showBorder) {
    if (!showBorder) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(61, 31, 14, 0.42)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.strokeRect(
      bounds.left,
      bounds.top,
      bounds.right - bounds.left,
      bounds.ground - bounds.top
    );
    ctx.restore();
  }

  renderLaunchPad(ctx, anchor, bounds, fruit) {
    const postTopY = anchor.y + 8;
    const groundY = bounds.ground + 8;

    ctx.save();

    // Soft ground shadow under the slingshot post
    ctx.fillStyle = 'rgba(20, 83, 45, 0.36)';
    ctx.beginPath();
    ctx.ellipse(anchor.x, groundY, 44, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chunky wooden slingshot post
    ctx.fillStyle = '#9c5a27';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4.5;

    ctx.beginPath();
    ctx.roundRect(anchor.x - 13, postTopY + 12, 26, groundY - (postTopY + 10), 8);
    ctx.fill();
    ctx.stroke();

    // Left fork arm
    ctx.beginPath();
    ctx.moveTo(anchor.x - 10, postTopY + 26);
    ctx.lineTo(anchor.x - 28, postTopY - 22);
    ctx.lineTo(anchor.x - 14, postTopY - 26);
    ctx.lineTo(anchor.x, postTopY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right fork arm
    ctx.beginPath();
    ctx.moveTo(anchor.x + 10, postTopY + 26);
    ctx.lineTo(anchor.x + 28, postTopY - 22);
    ctx.lineTo(anchor.x + 14, postTopY - 26);
    ctx.lineTo(anchor.x, postTopY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle bark highlight
    ctx.strokeStyle = '#d48c38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(anchor.x - 4, postTopY + 26);
    ctx.lineTo(anchor.x - 4, groundY - 12);
    ctx.stroke();

    // Gentle pulsing grab ring when ready
    if (fruit.phase === 'ready') {
      const pulse = (Math.sin(performance.now() * 0.005) + 1) * 0.5;
      ctx.strokeStyle = `rgba(255, 249, 235, ${0.4 + pulse * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, fruit.radius + 12 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  renderSlingshotBand(ctx, anchor, fruit, aim, layer, alpha) {
    const fx = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
    const fy = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    const forkX = layer === 'back' ? anchor.x - 20 : anchor.x + 20;
    const forkY = anchor.y - 16;
    const bandColor = getPowerColor(aim.power);

    ctx.save();
    // Outer espresso outline
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(forkX, forkY);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // Colored elastic band inside
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(forkX, forkY);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.restore();
  }

  renderTrajectoryDots(ctx, aim) {
    const dots = aim.dots;
    if (!dots || dots.length === 0) return;

    const baseColor = getPowerColor(aim.power);

    ctx.save();
    for (let i = 0; i < dots.length; i += 1) {
      const d = dots[i];
      const progress = i / Math.max(1, dots.length - 1);
      const radius = Math.max(3.6, (1 - progress * 0.58) * 9.5);
      const opacity = Math.max(0.24, 1 - progress * 0.7);

      ctx.globalAlpha = opacity;
      ctx.fillStyle = d.bounced ? '#fef08a' : baseColor;
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderAimBadge(ctx, anchor, aim) {
    const pct = Math.round(aim.power * 100);
    const label = aim.valid ? `${pct}%  ·  ${-aim.angleDeg}°` : 'Pull further';
    const x = anchor.x;
    const y = anchor.y - 78;

    ctx.save();
    ctx.font = '800 16px "Trebuchet MS", system-ui, -apple-system, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(96, textW + 24);
    const pillH = 30;

    ctx.fillStyle = aim.valid ? '#fff9eb' : 'rgba(255, 249, 235, 0.85)';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - pillW * 0.5, y - pillH * 0.5, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = aim.valid ? CARTOON_PALETTE.outline : '#7c4a21';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  }

  renderFruitShadow(ctx, fruit, bounds, alpha) {
    const x = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
    const y = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    const heightAboveGround = Math.max(0, bounds.ground - fruit.radius - y);
    const norm = clamp(heightAboveGround / 480, 0, 1);

    const shadowW = fruit.radius * (0.95 + norm * 0.65);
    const shadowH = 12 * (1 - norm * 0.45);
    const opacity = (0.36 - norm * 0.24) * fruit.alpha;

    ctx.save();
    ctx.fillStyle = `rgba(20, 83, 45, ${Math.max(0.06, opacity)})`;
    ctx.beginPath();
    ctx.ellipse(x, bounds.ground + 4, shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  renderFruitMotionTrail(ctx, trail, fruitKey) {
    const { def } = this.assets.getFruit(fruitKey);
    ctx.save();
    for (let i = 1; i < trail.length; i += 1) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const t = 1 - curr.age / curr.life;
      if (t <= 0) continue;

      ctx.strokeStyle = def.sparkleColor;
      ctx.globalAlpha = t * 0.55;
      ctx.lineWidth = Math.max(2, t * 18);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderMenuShowcase(ctx, time) {
    const keys = ['apple', 'orange', 'watermelon', 'banana', 'strawberry', 'grape'];
    const cx = this.viewport.virtualWidth * 0.5;
    const baseY = 532;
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

    ctx.save();
    ctx.fillStyle = 'rgba(20, 83, 45, 0.34)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + b.height * 0.44, b.width * 0.41, 14, 0, 0, Math.PI * 2);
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

  renderFruitSprite(ctx, state, fruit, alpha) {
    const x = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
    const y = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    const rot = fruit.prevRotation + (fruit.rotation - fruit.prevRotation) * alpha;
    const size = fruit.radius * 2.5;
    const dim = (state.status === GameState.PLAYING ? 1 : 0.72) * fruit.alpha;

    const { image, def } = this.assets.getFruit(fruit.fruitKey);

    if (image) {
      drawSprite(ctx, image, x, y, {
        width: size,
        height: size,
        scaleX: fruit.scaleX,
        scaleY: fruit.scaleY,
        rotation: rot,
        alpha: dim,
        shadow: !fruit.caughtDepth,
        shadowBlur: 12,
        shadowOffsetY: 6,
      });
      return;
    }

    ctx.save();
    ctx.globalAlpha = dim;
    ctx.fillStyle = def.juiceColor;
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, fruit.radius, 0, Math.PI * 2);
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

  renderPlayHint(ctx, viewport, label) {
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

  renderDebugHud(ctx, viewport, state, fruit, aim, input, debug) {
    const speed = Math.hypot(fruit.vx, fruit.vy);
    const lines = [
      `State: ${state.status.toUpperCase()} | Phase: ${fruit.phase.toUpperCase()} | Sprites: ${this.assets.loadedCount}/${this.assets.totalCount}`,
      `FPS: ${debug.fps.toFixed(0)} | rawDt: ${(debug.rawDt * 1000).toFixed(1)}ms | clamped: ${(debug.dt * 1000).toFixed(1)}ms`,
      `Fruit: (${fruit.x.toFixed(0)}, ${fruit.y.toFixed(0)}) | v=(${fruit.vx.toFixed(0)}, ${fruit.vy.toFixed(0)}) | spd=${speed.toFixed(0)}`,
      `Aim: ${aim.active ? `${Math.round(aim.power * 100)}% @ ${-aim.angleDeg}° (${aim.dots.length} dots)` : 'idle'} | g=${PHYSICS.GRAVITY}`,
      `Viewport: ${viewport.viewWidth}x${viewport.viewHeight} (${viewport.orientation}) | DPR: ${viewport.dpr.toFixed(2)} | Scale: ${viewport.scale.toFixed(3)}`,
      `Pointer: (${input.pointer.x.toFixed(0)}, ${input.pointer.y.toFixed(0)}) | Bounces: ${fruit.bounces}`,
    ];

    const padX = 12;
    const padY = 10;
    const lineHeight = 16;
    const boxWidth = 432;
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
