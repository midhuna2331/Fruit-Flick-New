import { CARTOON_PALETTE, drawCoverImage, drawSprite } from './assets.js';
import { PHYSICS } from './physics.js';
import { GameState } from './state.js';
import { clamp } from '../utils/math.js';

function getPowerColor(power) {
  if (power < 0.45) return '#4ade80';
  if (power < 0.78) return '#facc15';
  return '#fb923c';
}

/**
 * Layered Canvas 2D cartoon renderer supporting both Orchard & Factory arenas:
 * 1. Level-specific full-bleed background sprite
 * 2. Animated factory gears, conveyor rails & hydraulic lift columns
 * 3. Single or multi-pad launch decks (active glow + NEXT pad indicator)
 * 4. Dotted parabolic aiming prediction & slingshot elastic bands
 * 5. Stationary or moving matching baskets with direction chevrons & fruit badges
 * 6. Active fruit sprite, motion trail, particles, popups & challenge chips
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

  getFallbackGradient(height, theme) {
    if (!this.fallbackGradient || this.cachedHeight !== height) {
      const grad = this.ctx.createLinearGradient(0, 0, 0, height);
      if (theme === 'factory') {
        grad.addColorStop(0, '#1e4e5f');
        grad.addColorStop(1, '#1b3a44');
      } else {
        grad.addColorStop(0, '#4fc3f7');
        grad.addColorStop(0.55, '#90e0ef');
        grad.addColorStop(1, '#22c55e');
      }
      this.fallbackGradient = grad;
      this.cachedHeight = height;
    }
    return this.fallbackGradient;
  }

  render(snapshot) {
    const { ctx, viewport } = this;
    const {
      level,
      state,
      input,
      fruit,
      nextFruitKey,
      fruitMotionTrail,
      launchPoints,
      activePadIndex,
      nextPadIndex,
      launchAnchor,
      aim,
      bounds,
      baskets,
      obstacles,
      particles,
      popups,
      impacts,
      comboBanner,
      screenShake,
      worldTime,
      speedMultiplier,
      obstaclePattern,
      debug,
      alpha,
      onCustomRender,
    } = snapshot;

    const isDanger = level.theme === 'danger';
    const isRoyal = level.theme === 'royal';
    const isFactory = level.theme === 'factory' || isDanger;
    const isMarket = level.theme === 'market' || isRoyal;
    this.configureContext();

    // 1. Level-specific full-bleed cartoon background
    viewport.applyScreenTransform(ctx);
    const bgImg = this.assets?.get(level.bgKey || 'bg:orchard');
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, viewport.viewWidth, viewport.viewHeight);
    } else {
      ctx.fillStyle = this.getFallbackGradient(viewport.viewHeight, level.theme);
      ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);
    }

    ctx.fillStyle = state.status === GameState.PLAYING
      ? 'rgba(255, 251, 235, 0.02)'
      : isDanger
        ? 'rgba(24, 12, 18, 0.34)'
        : isFactory
          ? 'rgba(15, 23, 42, 0.24)'
          : isMarket
            ? 'rgba(61, 31, 14, 0.12)'
            : 'rgba(61, 31, 14, 0.14)';
    ctx.fillRect(0, 0, viewport.viewWidth, viewport.viewHeight);

    // 2. Virtual world space (1280 x 720 safe playfield) with micro screen shake
    viewport.applyWorldTransform(ctx);
    ctx.save();
    if (screenShake > 0.1) {
      const sx = (Math.random() - 0.5) * 2 * screenShake;
      const sy = (Math.random() - 0.5) * 2 * screenShake;
      ctx.translate(sx, sy);
    }
    this.renderPlayfieldGuides(ctx, bounds, debug.enabled);

    // Animated factory gears / royal twinkling sky lanterns
    if (isDanger) {
      this.renderDangerBackgroundFx(ctx, viewport, worldTime);
      this.renderFactoryGears(ctx, worldTime * 1.45);
    } else if (isRoyal) {
      this.renderRoyalBackgroundFx(ctx, viewport, worldTime);
    } else if (isFactory) {
      this.renderFactoryGears(ctx, worldTime);
    }

    // Floating golden bonus-target rings
    if (Array.isArray(level.bonusTargets) && state.status !== GameState.MENU) {
      this.renderBonusTargets(ctx, level.bonusTargets, fruit, worldTime);
    }

    // Market stall shelves & striped awnings behind organized stall baskets
    if (isMarket) {
      for (const basket of baskets) {
        if (basket.stall) {
          this.renderMarketStall(ctx, basket, bounds);
        }
      }
    }

    // Conveyor rails & vertical hydraulic lift columns behind moving baskets
    for (const basket of baskets) {
      if (basket.motion) {
        this.renderBasketTrack(ctx, basket, bounds, worldTime);
      }
    }

    // Patrol tracks & animated moving obstacles (barrier gates & spinning saws)
    if (Array.isArray(obstacles)) {
      for (const obs of obstacles) {
        this.renderObstacleTrack(ctx, obs);
      }
    }

    if (state.status === GameState.MENU) {
      this.renderMenuShowcase(ctx, level, worldTime);
    }

    // Launch pedestal / multiple industrial launch decks / center market stand
    if (state.status !== GameState.MENU) {
      this.renderLaunchPoints(ctx, launchPoints, activePadIndex, nextPadIndex, bounds, fruit, isFactory, isMarket);
      if (nextFruitKey) {
        this.renderNextFruitBadge(ctx, launchAnchor, nextFruitKey, isFactory, isMarket);
      }
    }

    // Contact shadow under un-caught fruit
    if (state.status !== GameState.MENU && !fruit.caughtBasketId) {
      this.renderFruitShadow(ctx, fruit, bounds, alpha, isFactory);
    }

    // Dotted parabolic aiming prediction
    if (state.status === GameState.PLAYING && aim.active && aim.valid) {
      this.renderTrajectoryDots(ctx, aim);
    }

    // Slingshot back elastic band
    if (state.status === GameState.PLAYING && aim.active) {
      this.renderSlingshotBand(ctx, launchAnchor, fruit, aim, 'back', alpha);
    }

    // Fruit flight motion trail
    if (state.status !== GameState.MENU && fruitMotionTrail?.length > 1) {
      this.renderFruitMotionTrail(ctx, fruitMotionTrail, fruit.fruitKey);
    }

    // Baskets back layer
    const activePhase = state.status === GameState.PLAYING && (fruit.phase === 'ready' || fruit.phase === 'aiming' || fruit.phase === 'flying');
    for (const basket of baskets) {
      this.renderBasketBack(ctx, basket, alpha, activePhase, isFactory);
    }

    // Caught fruit renders between basket back & front rim, locked to basket interpolation
    if (state.status !== GameState.MENU && fruit.caughtBasketId) {
      const host = baskets.find((b) => b.id === fruit.caughtBasketId);
      this.renderFruitSprite(ctx, state, fruit, alpha, host);
    }

    // Baskets front layer + matching badges + target indicators + motion chevrons
    for (const basket of baskets) {
      this.renderBasketFront(ctx, basket, alpha, worldTime, activePhase);
    }

    // Free fruit in front of baskets
    if (state.status !== GameState.MENU && !fruit.caughtBasketId && fruit.phase !== 'destroyed') {
      this.renderFruitSprite(ctx, state, fruit, alpha);
      if (state.status === GameState.PLAYING && (fruit.phase === 'ready' || fruit.phase === 'aiming')) {
        this.renderActiveFruitTag(ctx, launchAnchor, fruit);
      }
    }

    // Animated barrier gates & spinning saw hazards
    if (Array.isArray(obstacles)) {
      for (const obs of obstacles) {
        this.renderObstacle(ctx, obs, alpha, worldTime);
      }
    }

    // Slingshot front elastic band & aim badge
    if (state.status === GameState.PLAYING && aim.active) {
      this.renderSlingshotBand(ctx, launchAnchor, fruit, aim, 'front', alpha);
      this.renderAimBadge(ctx, launchAnchor, aim);
    }

    if (typeof onCustomRender === 'function') {
      onCustomRender(ctx, { viewport, state, input, alpha, assets: this.assets });
    }

    // Impact shockwave rings, particles, popups & combo banner
    this.renderImpacts(ctx, impacts);
    this.renderParticles(ctx, particles);
    this.renderPopups(ctx, popups);
    if (comboBanner) {
      this.renderComboBanner(ctx, viewport, comboBanner);
    }

    // Visual challenge indicators bar (in Factory & future challenge arenas)
    if (state.status === GameState.PLAYING && Array.isArray(level.challenges) && level.challenges.length > 0) {
      this.renderChallengeIndicators(
        ctx,
        viewport,
        level.challenges,
        activePadIndex,
        launchPoints.length,
        speedMultiplier,
        obstaclePattern,
        worldTime
      );
    } else if (state.status === GameState.PLAYING && fruit.phase === 'ready' && state.shotsUsed === 0) {
      this.renderPlayHint(ctx, viewport, 'Drag back & aim for the matching basket!');
    }

    ctx.restore(); // End micro screen shake transform

    // 3. Optional debug telemetry HUD
    if (debug.enabled) {
      viewport.applyScreenTransform(ctx);
      this.renderDebugHud(ctx, viewport, level, state, fruit, baskets, obstacles, aim, input, debug);
    }
  }

  renderPlayfieldGuides(ctx, bounds, showBorder) {
    if (!showBorder) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 249, 235, 0.45)';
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

  drawGear(ctx, x, y, outerR, teeth, rotation, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#14303a';
    ctx.lineWidth = 4;

    const innerR = outerR * 0.78;
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = a0 + (0.28 / teeth) * Math.PI * 2;
      const a2 = a0 + (0.5 / teeth) * Math.PI * 2;
      const a3 = a0 + (0.78 / teeth) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#1e4e5f';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  renderRoyalBackgroundFx(ctx, viewport, time) {
    const w = viewport.virtualWidth;
    ctx.save();

    // Twinkling golden stars across the upper twilight sky
    for (let i = 0; i < 24; i += 1) {
      const sx = ((i * 197 + 43) % (w - 80)) + 40;
      const sy = ((i * 89 + 24) % 240) + 28;
      const twinkle = 0.25 + (Math.sin(time * 2.8 + i * 1.7) + 1) * 0.38;
      const r = i % 3 === 0 ? 3.2 : 2;
      ctx.fillStyle = `rgba(254, 240, 138, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft floating golden sky lanterns
    for (let i = 0; i < 7; i += 1) {
      const life = ((time * (0.045 + (i % 3) * 0.015) + i * 0.14) % 1 + 1) % 1;
      const lx = 140 + i * 168 + Math.sin(time * 0.9 + i * 2) * 18;
      const ly = 580 - life * 500;
      ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
      ctx.beginPath();
      ctx.arc(lx, ly, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(lx - 7, ly - 9, 14, 18, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderBonusTargets(ctx, bonusTargets, fruit, time) {
    ctx.save();
    for (const ring of bonusTargets) {
      const used = fruit.hitBonusIds?.has?.(ring.id);
      const pulse = (Math.sin(time * 5.2) + 1) * 0.5;
      ctx.globalAlpha = used ? 0.35 : 0.95;

      // Outer golden halo
      ctx.strokeStyle = `rgba(254, 240, 138, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius + 3 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();

      // Main ring rim
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.font = '900 11px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 4;
      const text = used ? 'HIT' : `+${ring.points}`;
      ctx.strokeText(text, ring.x, ring.y);
      ctx.fillText(text, ring.x, ring.y);
    }
    ctx.restore();
  }

  renderDangerBackgroundFx(ctx, viewport, time) {
    const w = viewport.virtualWidth;
    const h = viewport.virtualHeight;

    ctx.save();

    // 1. Pulsing overhead warning siren light cones
    const sirens = [330, 950];
    sirens.forEach((sx, idx) => {
      const sweep = Math.sin(time * 2.4 + idx * Math.PI) * 0.42;
      const pulse = 0.12 + (Math.sin(time * 5.2 + idx * 1.8) + 1) * 0.06;
      ctx.save();
      ctx.translate(sx, 48);
      ctx.rotate(sweep);
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-150, 520);
      ctx.lineTo(150, 520);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Siren core flash
      ctx.fillStyle = `rgba(254, 202, 202, ${0.4 + Math.abs(Math.sin(time * 5.2 + idx * 1.8)) * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, 48, 12, 0, Math.PI * 2);
      ctx.fill();
    });

    // 2. Soft rising steam wisps from furnace vents
    const vents = [335, 640, 945];
    for (let v = 0; v < vents.length; v += 1) {
      for (let k = 0; k < 3; k += 1) {
        const life = ((time * 0.35 + k * 0.33 + v * 0.17) % 1 + 1) % 1;
        const px = vents[v] + Math.sin(time * 1.4 + k * 2.1 + v) * 24;
        const py = 580 - life * 190;
        const r = 20 + life * 34;
        ctx.fillStyle = `rgba(254, 215, 170, ${(1 - life) * 0.08})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Rising glowing ember motes across the arena
    for (let i = 0; i < 22; i += 1) {
      const seed = i * 73.13;
      const life = ((time * (0.14 + (i % 5) * 0.03) + i * 0.19) % 1 + 1) % 1;
      const ex = ((seed * 19) % w) + Math.sin(time * 1.6 + seed) * 22;
      const ey = h - 90 - life * (h - 110);
      const er = 2.2 + (i % 3) * 1.2;
      ctx.fillStyle = i % 2 === 0
        ? `rgba(251, 146, 60, ${(1 - life) * 0.75})`
        : `rgba(254, 240, 138, ${(1 - life) * 0.65})`;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  renderFactoryGears(ctx, time) {
    ctx.save();
    ctx.globalAlpha = 0.36;
    this.drawGear(ctx, 515, 290, 56, 10, time * 0.55, '#fbbf24');
    this.drawGear(ctx, 600, 342, 38, 8, -time * 0.85, '#5eead4');
    this.drawGear(ctx, 1052, 232, 46, 9, time * 0.65, '#fb923c');
    this.drawGear(ctx, 1110, 540, 40, 8, -time * 0.72, '#fde047');
    ctx.restore();
  }

  renderBasketTrack(ctx, basket, bounds, time) {
    const { axis, min, max } = basket.motion;
    ctx.save();

    if (axis === 'x') {
      const y = basket.y + basket.height * 0.42;
      const startX = min - 46;
      const endX = max + 46;
      const trackW = endX - startX;

      // Support struts down to floor if rail is elevated
      if (y < bounds.ground - 36) {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = CARTOON_PALETTE.outline;
        ctx.lineWidth = 3.5;
        ctx.fillRect(startX + 12, y + 10, 14, bounds.ground - y - 6);
        ctx.strokeRect(startX + 12, y + 10, 14, bounds.ground - y - 6);
        ctx.fillRect(endX - 26, y + 10, 14, bounds.ground - y - 6);
        ctx.strokeRect(endX - 26, y + 10, 14, bounds.ground - y - 6);
      }

      // Main conveyor rail beam
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(startX, y - 10, trackW, 20, 10);
      ctx.fill();
      ctx.stroke();

      // Animated scrolling rollers/ticks following actual basket motion speed
      const speedPx = basket.motion.speedPx ?? basket.motion.speed * 42;
      const offset = ((time * speedPx * 0.45) % 36 + 36) % 36;
      ctx.fillStyle = '#94a3b8';
      for (let rx = startX + 20 + offset; rx < endX - 18; rx += 36) {
        ctx.beginPath();
        ctx.arc(rx, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // End-stop caution bumpers
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(startX - 8, y - 16, 18, 32, 6);
      ctx.roundRect(endX - 10, y - 16, 18, 32, 6);
      ctx.fill();
      ctx.stroke();
    } else if (axis === 'y') {
      const x = basket.x;
      const topY = min - 48;
      const bottomY = bounds.ground + 8;

      // Guide rails behind elevator
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - 16, topY, 32, bottomY - topY, 10);
      ctx.fill();
      ctx.stroke();

      // Bright hydraulic piston shaft below the basket
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(x - 9, basket.y + basket.height * 0.36, 18, Math.max(8, bottomY - (basket.y + basket.height * 0.36)), 5);
      ctx.fill();
      ctx.stroke();

      // Top cap bumper
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(x - 28, topY - 8, 56, 18, 6);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  renderMarketStall(ctx, basket, bounds) {
    const shelfY = basket.y + basket.height * 0.42;
    const shelfW = basket.width + 34;
    const shelfLeft = basket.x - shelfW * 0.5;
    const awningTopY = basket.y - basket.height * 0.96;
    const awningColor = basket.awningColor || basket.accent;

    ctx.save();
    // Wooden vertical legs down to cobblestone floor
    ctx.fillStyle = '#9c5a27';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4;
    ctx.fillRect(shelfLeft + 10, shelfY, 12, Math.max(12, bounds.ground - shelfY + 6));
    ctx.strokeRect(shelfLeft + 10, shelfY, 12, Math.max(12, bounds.ground - shelfY + 6));
    ctx.fillRect(shelfLeft + shelfW - 22, shelfY, 12, Math.max(12, bounds.ground - shelfY + 6));
    ctx.strokeRect(shelfLeft + shelfW - 22, shelfY, 12, Math.max(12, bounds.ground - shelfY + 6));

    // Wooden awning poles behind upper basket
    ctx.fillStyle = '#b47136';
    ctx.fillRect(shelfLeft + 12, awningTopY + 18, 9, shelfY - awningTopY - 18);
    ctx.strokeRect(shelfLeft + 12, awningTopY + 18, 9, shelfY - awningTopY - 18);
    ctx.fillRect(shelfLeft + shelfW - 21, awningTopY + 18, 9, shelfY - awningTopY - 18);
    ctx.strokeRect(shelfLeft + shelfW - 21, awningTopY + 18, 9, shelfY - awningTopY - 18);

    // Thick wooden display counter shelf under the basket
    ctx.fillStyle = '#d48c38';
    ctx.beginPath();
    ctx.roundRect(shelfLeft - 6, shelfY - 4, shelfW + 12, 18, 6);
    ctx.fill();
    ctx.stroke();

    // Cute striped scalloped market awning overhead (leaves plenty of drop clearance!)
    const stripes = 5;
    const stripeW = (shelfW + 16) / stripes;
    const aLeft = shelfLeft - 8;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? awningColor : '#fff9eb';
      ctx.beginPath();
      ctx.roundRect(aLeft + i * stripeW, awningTopY - 16, stripeW, 24, [6, 6, 12, 12]);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  renderLaunchPoints(ctx, launchPoints, activePadIndex, nextPadIndex, bounds, fruit, isFactory, isMarket) {
    for (let i = 0; i < launchPoints.length; i += 1) {
      const pt = launchPoints[i];
      const isActive = i === activePadIndex;
      const isNext = i === nextPadIndex && launchPoints.length > 1;

      if (isMarket) {
        this.renderMarketLaunchPad(ctx, pt, bounds, fruit, isActive);
      } else if (!isFactory) {
        this.renderOrchardLaunchPad(ctx, pt, bounds, fruit, isActive);
      } else {
        this.renderFactoryLaunchPad(ctx, pt, bounds, fruit, isActive, isNext);
      }
    }
  }

  renderMarketLaunchPad(ctx, anchor, bounds, fruit, isActive) {
    const platY = anchor.y + 38;
    const groundY = bounds.ground + 6;

    ctx.save();
    // Ground contact shadow
    ctx.fillStyle = 'rgba(61, 31, 14, 0.25)';
    ctx.beginPath();
    ctx.ellipse(anchor.x, groundY, 64, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Festive wooden market stand base
    ctx.fillStyle = '#d48c38';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4;
    ctx.fillRect(anchor.x - 24, platY + 12, 48, groundY - platY - 10);
    ctx.strokeRect(anchor.x - 24, platY + 12, 48, groundY - platY - 10);

    // Striped top cap
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.roundRect(anchor.x - 58, platY, 116, 20, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9eb';
    ctx.font = '900 11px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◄  PLAZA  ►', anchor.x, platY + 11);

    // Center slingshot forks
    const postTopY = anchor.y + 8;
    ctx.fillStyle = '#9c5a27';
    ctx.beginPath();
    ctx.moveTo(anchor.x - 10, platY);
    ctx.lineTo(anchor.x - 28, postTopY - 22);
    ctx.lineTo(anchor.x - 14, postTopY - 26);
    ctx.lineTo(anchor.x, platY - 12);
    ctx.lineTo(anchor.x + 14, postTopY - 26);
    ctx.lineTo(anchor.x + 28, postTopY - 22);
    ctx.lineTo(anchor.x + 10, platY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isActive && fruit.phase === 'ready') {
      const pulse = (Math.sin(performance.now() * 0.0055) + 1) * 0.5;
      ctx.strokeStyle = `rgba(255, 249, 235, ${0.48 + pulse * 0.42})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, fruit.radius + 12 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderOrchardLaunchPad(ctx, anchor, bounds, fruit, isActive) {
    const postTopY = anchor.y + 8;
    const groundY = bounds.ground + 8;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 83, 45, 0.36)';
    ctx.beginPath();
    ctx.ellipse(anchor.x, groundY, 44, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9c5a27';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 4.5;

    ctx.beginPath();
    ctx.roundRect(anchor.x - 13, postTopY + 12, 26, groundY - (postTopY + 10), 8);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(anchor.x - 10, postTopY + 26);
    ctx.lineTo(anchor.x - 28, postTopY - 22);
    ctx.lineTo(anchor.x - 14, postTopY - 26);
    ctx.lineTo(anchor.x, postTopY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(anchor.x + 10, postTopY + 26);
    ctx.lineTo(anchor.x + 28, postTopY - 22);
    ctx.lineTo(anchor.x + 14, postTopY - 26);
    ctx.lineTo(anchor.x, postTopY + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#d48c38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(anchor.x - 4, postTopY + 26);
    ctx.lineTo(anchor.x - 4, groundY - 12);
    ctx.stroke();

    if (isActive && fruit.phase === 'ready') {
      const pulse = (Math.sin(performance.now() * 0.005) + 1) * 0.5;
      ctx.strokeStyle = `rgba(255, 249, 235, ${0.42 + pulse * 0.38})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, fruit.radius + 12 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  renderFactoryLaunchPad(ctx, pt, bounds, fruit, isActive, isNext) {
    const platY = pt.y + 42;
    ctx.save();
    ctx.globalAlpha = isActive ? 1 : 0.68;

    // Suspension cables (upper crane deck) or support column (lower deck)
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.fillStyle = '#475569';
    ctx.lineWidth = 4;

    if (pt.style === 'factory-crane') {
      // Overhead steel cables down to floating crane deck
      ctx.beginPath();
      ctx.moveTo(pt.x - 36, 26);
      ctx.lineTo(pt.x - 36, platY);
      ctx.moveTo(pt.x + 36, 26);
      ctx.lineTo(pt.x + 36, platY);
      ctx.stroke();
    } else {
      ctx.fillRect(pt.x - 16, platY + 14, 32, bounds.ground - platY - 8);
      ctx.strokeRect(pt.x - 16, platY + 14, 32, bounds.ground - platY - 8);
    }

    // Steel launch platform base
    ctx.fillStyle = isActive ? '#fbbf24' : '#64748b';
    ctx.beginPath();
    ctx.roundRect(pt.x - 52, platY, 104, 22, 8);
    ctx.fill();
    ctx.stroke();

    // Platform label
    ctx.fillStyle = isActive ? CARTOON_PALETTE.outline : '#e2e8f0';
    ctx.font = '900 11px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isNext ? `${pt.label} · NEXT` : pt.label, pt.x, platY + 12);

    // Slingshot brass forks on the active deck
    if (isActive) {
      const postTopY = pt.y + 8;
      ctx.fillStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pt.x - 10, platY);
      ctx.lineTo(pt.x - 28, postTopY - 22);
      ctx.lineTo(pt.x - 14, postTopY - 26);
      ctx.lineTo(pt.x, platY - 12);
      ctx.lineTo(pt.x + 14, postTopY - 26);
      ctx.lineTo(pt.x + 28, postTopY - 22);
      ctx.lineTo(pt.x + 10, platY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (fruit.phase === 'ready') {
        const pulse = (Math.sin(performance.now() * 0.006) + 1) * 0.5;
        ctx.strokeStyle = `rgba(94, 234, 212, ${0.5 + pulse * 0.45})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, fruit.radius + 11 + pulse * 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  renderNextFruitBadge(ctx, anchor, nextFruitKey, isFactory, isMarket) {
    const { image, def } = this.assets.getFruit(nextFruitKey);
    if (!image) return;

    const x = isMarket ? anchor.x : isFactory ? 84 : anchor.x - 94;
    const y = isMarket ? 44 : isFactory ? 560 : anchor.y + 88;

    ctx.save();
    ctx.fillStyle = def.badgeBg || 'rgba(255, 249, 235, 0.94)';
    ctx.strokeStyle = def.accentColor || CARTOON_PALETTE.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x - 36, y - 40, 72, 74, 16);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - 38, y - 42, 76, 78, 17);
    ctx.stroke();

    ctx.fillStyle = CARTOON_PALETTE.outline;
    ctx.font = '900 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEXT', x, y - 24);

    drawSprite(ctx, image, x, y + 6, { width: 44, height: 44 });
    ctx.restore();
  }

  renderActiveFruitTag(ctx, anchor, fruit) {
    const { def } = this.assets.getFruit(fruit.fruitKey);
    const label = `${def.label.toUpperCase()} · ${def.trait}`;
    const x = anchor.x;
    const y = anchor.y + 82;

    ctx.save();
    ctx.font = '900 12px "Trebuchet MS", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(108, textW + 24);
    const pillH = 24;

    ctx.fillStyle = def.accentColor;
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - pillW * 0.5, y - pillH * 0.5, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  }

  renderSlingshotBand(ctx, anchor, fruit, aim, layer, alpha) {
    const fx = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
    const fy = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    const forkX = layer === 'back' ? anchor.x - 20 : anchor.x + 20;
    const forkY = anchor.y - 16;
    const bandColor = getPowerColor(aim.power);

    ctx.save();
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(forkX, forkY);
    ctx.lineTo(fx, fy);
    ctx.stroke();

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
    const y = Math.max(58, anchor.y - 76);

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

  renderFruitShadow(ctx, fruit, bounds, alpha, isFactory) {
    const x = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
    const y = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    const heightAboveGround = Math.max(0, bounds.ground - fruit.radius - y);
    const norm = clamp(heightAboveGround / 480, 0, 1);

    const shadowW = fruit.radius * (0.95 + norm * 0.65);
    const shadowH = 12 * (1 - norm * 0.45);
    const opacity = (0.36 - norm * 0.24) * fruit.alpha;

    ctx.save();
    ctx.fillStyle = isFactory
      ? `rgba(15, 23, 42, ${Math.max(0.08, opacity)})`
      : `rgba(20, 83, 45, ${Math.max(0.06, opacity)})`;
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

  renderMenuShowcase(ctx, level, time) {
    const keys = level.fruitTypes || ['apple', 'orange'];
    const cx = this.viewport.virtualWidth * 0.5;
    const baseY = level.theme === 'factory' ? 500 : 515;
    const spacing = keys.length >= 3 ? 136 : 160;

    keys.forEach((key, i) => {
      const { image } = this.assets.getFruit(key);
      if (!image) return;
      const offset = (i - (keys.length - 1) * 0.5) * spacing;
      const bob = Math.sin(time * 2.4 + i * 1.1) * 10;
      const tilt = Math.sin(time * 1.5 + i * 1.1) * 0.08;
      drawSprite(ctx, image, cx + offset, baseY + bob, {
        width: 84,
        height: 84,
        rotation: tilt,
        shadow: true,
        shadowOffsetY: 8,
        shadowBlur: 10,
      });
    });
  }

  getBasketTransform(basket, alpha) {
    const shake =
      basket.shakeTimer > 0
        ? Math.sin(basket.shakeTimer * 48) * 7 * (basket.shakeTimer / 0.32) * basket.shakeDir
        : 0;
    return {
      x: basket.prevX + (basket.x - basket.prevX) * alpha + shake,
      y: basket.prevY + (basket.y - basket.prevY) * alpha,
      scaleX: basket.scaleX,
      scaleY: basket.scaleY,
      width: basket.width,
      height: basket.height,
    };
  }

  renderBasketBack(ctx, basket, alpha, showHighlight, isFactory) {
    const { back: img } = this.assets.getBasketSprites(basket.fruitType);
    if (!img) return;
    const b = this.getBasketTransform(basket, alpha);
    const isTarget = showHighlight && basket.highlight > 0.15;
    const basketAlpha = showHighlight && !isTarget ? 0.8 : 1;

    if (isTarget) {
      ctx.save();
      ctx.globalAlpha = basket.highlight * 0.45;
      ctx.fillStyle = basket.accent;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - 6, b.width * 0.64, b.height * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!basket.motion) {
      ctx.save();
      ctx.fillStyle = isFactory ? 'rgba(15, 23, 42, 0.34)' : 'rgba(20, 83, 45, 0.34)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + b.height * 0.44, b.width * 0.41, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawSprite(ctx, img, b.x, b.y, {
      width: b.width,
      height: b.height,
      scaleX: b.scaleX,
      scaleY: b.scaleY,
      alpha: basketAlpha,
    });
  }

  renderBasketFront(ctx, basket, alpha, time, showHighlight) {
    const { front: img } = this.assets.getBasketSprites(basket.fruitType);
    if (!img) return;
    const b = this.getBasketTransform(basket, alpha);
    const isTarget = showHighlight && basket.highlight > 0.15;
    const basketAlpha = showHighlight && !isTarget ? 0.8 : 1;

    drawSprite(ctx, img, b.x, b.y, {
      width: b.width,
      height: b.height,
      scaleX: b.scaleX,
      scaleY: b.scaleY,
      alpha: basketAlpha,
      shadow: true,
      shadowBlur: 12,
      shadowOffsetY: 6,
    });

    // Pulsing dashed target ring around the active matching basket's mouth
    if (isTarget) {
      const pulse = (Math.sin(time * 6) + 1) * 0.5;
      ctx.save();
      ctx.globalAlpha = basket.highlight * (0.6 + pulse * 0.35);
      ctx.strokeStyle = '#fff9eb';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - b.height * 0.12, b.width * 0.42, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Matching celebration aura pulse when a fruit is delivered correctly (+100)
    if (basket.celebrateTimer > 0) {
      const t = basket.celebrateTimer / 0.56;
      ctx.save();
      ctx.globalAlpha = t * 0.72;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(
        b.x,
        b.y - 2,
        b.width * (0.48 + (1 - t) * 0.2),
        b.height * (0.48 + (1 - t) * 0.2),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // Rejection red warning ring & cross flash on incorrect basket (-50)
    if (basket.rejectTimer > 0) {
      const t = basket.rejectTimer / 0.46;
      ctx.save();
      ctx.globalAlpha = t * 0.8;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - 2, b.width * 0.5, b.height * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Fruit emblem badge
    const badgeY = b.y + 16;
    const badgeR = 21;
    const { image: fruitIcon } = this.assets.getFruit(basket.fruitType);

    ctx.save();
    ctx.fillStyle = basket.badgeBg;
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(b.x, badgeY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (fruitIcon) {
      drawSprite(ctx, fruitIcon, b.x, badgeY, { width: 32, height: 32 });
    }

    // Label pill beneath basket
    const labelY = b.y + b.height * 0.56;
    ctx.font = '900 12px "Trebuchet MS", system-ui, sans-serif';
    const textW = ctx.measureText(basket.label).width;
    const pillW = Math.max(76, textW + 18);
    const pillH = 21;
    ctx.fillStyle = basket.accent;
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(b.x - pillW * 0.5, labelY - pillH * 0.5, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(basket.label, b.x, labelY + 1);

    // Motion direction chevron beside moving baskets
    if (basket.motion) {
      const dir = basket.motion.axis === 'x' ? Math.sign(basket.vx || 1) : Math.sign(basket.vy || 1);
      const chevron = basket.motion.axis === 'x' ? (dir >= 0 ? '►' : '◄') : dir >= 0 ? '▼' : '▲';
      const cx = basket.motion.axis === 'x' ? b.x + dir * (b.width * 0.54) : b.x - b.width * 0.56;
      const cy = basket.motion.axis === 'x' ? b.y : b.y + dir * 24;

      ctx.font = '900 20px "Trebuchet MS", system-ui, sans-serif';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 5;
      ctx.strokeText(chevron, cx, cy);
      ctx.fillStyle = '#fde047';
      ctx.fillText(chevron, cx, cy);
    }

    // Bouncing TARGET badge & arrow over matching basket
    if (isTarget) {
      const bob = Math.sin(time * 5.4) * 6;
      const ay = b.y - b.height * 0.66 + bob;
      ctx.globalAlpha = basket.highlight;
      ctx.fillStyle = basket.accent;
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3.5;

      // Down arrow
      ctx.beginPath();
      ctx.moveTo(b.x - 13, ay - 12);
      ctx.lineTo(b.x + 13, ay - 12);
      ctx.lineTo(b.x, ay + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp TARGET pill right above arrow
      const tagW = 66;
      const tagH = 20;
      ctx.beginPath();
      ctx.roundRect(b.x - tagW * 0.5, ay - 36, tagW, tagH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 10px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TARGET', b.x, ay - 25);
    }

    ctx.restore();
  }

  renderChallengeIndicators(ctx, viewport, challenges, activePadIndex, totalPads, speedMultiplier, obstaclePattern, time) {
    ctx.save();
    ctx.font = '900 12px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const items = challenges.map((c) => {
      if (c.id === 'pads') {
        return { ...c, label: `DECK ${activePadIndex + 1}/${totalPads}` };
      }
      if (c.id === 'moving') {
        const mult = Number(speedMultiplier || 1);
        return { ...c, label: `SPEED ${mult === Math.floor(mult) ? `${mult}.0` : mult}×` };
      }
      if (c.id === 'pattern') {
        return { ...c, label: (obstaclePattern || 'patrol').toUpperCase() };
      }
      return c;
    });

    const gap = 10;
    const widths = items.map((item) => Math.max(96, ctx.measureText(item.label).width + 28));
    const totalW = widths.reduce((sum, w) => sum + w, 0) + gap * (items.length - 1);
    let x = (viewport.virtualWidth - totalW) * 0.5;
    const y = 36;
    const hasMarketNext = items.some((c) => c.id === 'direction');
    if (hasMarketNext) {
      // Shift slightly lower so center NEXT badge stays completely clear
      x = Math.max(24, x);
    }

    items.forEach((item, i) => {
      const w = widths[i];
      const h = 26;
      const cy = hasMarketNext ? 104 : y;
      const pulse = item.id === 'moving' ? 0.88 + Math.sin(time * 4.2) * 0.12 : 1;

      ctx.globalAlpha = pulse;
      ctx.fillStyle = hasMarketNext ? 'rgba(61, 31, 14, 0.82)' : 'rgba(20, 48, 58, 0.88)';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, cy - h * 0.5, w, h, 999);
      ctx.fill();
      ctx.stroke();

      // Indicator dot
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(x + 12, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff9eb';
      ctx.fillText(item.label, x + w * 0.5 + 5, cy + 1);
      x += w + gap;
    });

    ctx.restore();
  }

  renderFruitSprite(ctx, state, fruit, alpha, hostBasket = null) {
    let x;
    let y;
    if (hostBasket) {
      // Lock caught fruit directly to host basket interpolation so it rides with 0px jitter
      const bx = hostBasket.prevX + (hostBasket.x - hostBasket.prevX) * alpha;
      const by = hostBasket.prevY + (hostBasket.y - hostBasket.prevY) * alpha;
      x = bx + (fruit.caughtOffsetX ?? 0);
      y = by + (fruit.caughtOffsetY ?? 0);
    } else {
      x = fruit.prevX + (fruit.x - fruit.prevX) * alpha;
      y = fruit.prevY + (fruit.y - fruit.prevY) * alpha;
    }
    const rot = fruit.prevRotation + (fruit.rotation - fruit.prevRotation) * alpha;
    const size = fruit.radius * 2.5;
    const dim = (state.status === GameState.PLAYING ? 1 : 0.72) * fruit.alpha;

    const { image, def } = this.assets.getFruit(fruit.fruitKey);

    if (fruit.isSpecial && state.status === GameState.PLAYING) {
      const pulse = (Math.sin(performance.now() * 0.009) + 1) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.5 + pulse * 0.35;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(x, y, fruit.radius * (1.28 + pulse * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (image) {
      drawSprite(ctx, image, x, y, {
        width: size,
        height: size,
        scaleX: fruit.scaleX,
        scaleY: fruit.scaleY,
        rotation: rot,
        alpha: dim,
        shadow: !fruit.caughtBasketId,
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

  renderObstacleTrack(ctx, obs) {
    if (obs.type === 'rotator') {
      const r = obs.width * 0.5 + 8;
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 3;

      if (obs.rotationMode === 'swing' && Number.isFinite(obs.minAngle) && Number.isFinite(obs.maxAngle)) {
        // Draw explicit swing rotation boundary pie-arc on both ends of the blade
        const lo = Math.min(obs.minAngle, obs.maxAngle);
        const hi = Math.max(obs.minAngle, obs.maxAngle);
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, r, lo, hi);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, r, lo + Math.PI, hi + Math.PI);
        ctx.stroke();

        // Crisp boundary stop pegs
        ctx.setLineDash([]);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = CARTOON_PALETTE.outline;
        ctx.lineWidth = 2.5;
        for (const a of [lo, hi, lo + Math.PI, hi + Math.PI]) {
          ctx.beginPath();
          ctx.arc(obs.x + Math.cos(a) * r, obs.y + Math.sin(a) * r, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Full 360° dashed rotation envelope
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (!obs.motion) return;
    const pattern = obs.motion.pattern || obs.pattern || 'patrol';
    const { axis, min, max } = obs.motion;

    ctx.save();
    if (pattern === 'zigzag' || pattern === 'figure8') {
      const { minX, maxX, minY, maxY } = obs.motion;
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.48)';
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 3;
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);

      ctx.setLineDash([]);
      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 2;
      for (const [cx, cy] of [
        [minX, minY],
        [maxX, minY],
        [minX, maxY],
        [maxX, maxY],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (axis === 'y') {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.48)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(obs.x, min - 22);
      ctx.lineTo(obs.x, max + 22);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(obs.x, min - 22, 8, 0, Math.PI * 2);
      ctx.arc(obs.x, max + 22, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(min - 18, obs.y);
      ctx.lineTo(max + 18, obs.y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(min - 18, obs.y, 7, 0, Math.PI * 2);
      ctx.arc(max + 18, obs.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  renderObstacle(ctx, obs, alpha, time) {
    const x = obs.prevX + (obs.x - obs.prevX) * alpha;
    const y = obs.prevY + (obs.y - obs.prevY) * alpha;
    const rot = obs.prevRotation + (obs.rotation - obs.prevRotation) * alpha;
    const img = this.assets?.get(obs.spriteKey);

    if (obs.type === 'rotator') {
      const halfW = obs.width * 0.5;
      const halfH = obs.height * 0.5;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(obs.scaleX, obs.scaleY);

      // Drop shadow
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH + 6, obs.width, obs.height, halfH);
      ctx.fill();
      ctx.restore();

      // Armored steel rotating paddle body
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, obs.width, obs.height, halfH);
      ctx.fill();
      ctx.stroke();

      // Alternating yellow-amber caution bands along the blade
      ctx.fillStyle = '#facc15';
      for (const sx of [-halfW + 18, halfW - 36]) {
        ctx.beginPath();
        ctx.roundRect(sx, -halfH + 4, 18, obs.height - 8, 4);
        ctx.fill();
      }

      // Rounded brass tip bumper caps
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(-halfW + 8, 0, halfH - 2, 0, Math.PI * 2);
      ctx.arc(halfW - 8, 0, halfH - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bright impact flash on fruit deflection
      if (obs.hitTimer > 0) {
        ctx.globalAlpha = Math.min(0.75, obs.hitTimer * 3.8);
        ctx.fillStyle = '#fff9eb';
        ctx.beginPath();
        ctx.roundRect(-halfW, -halfH, obs.width, obs.height, halfH);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Center bolted pivot hub
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Subtle directional spin arrow (↻ CW / ↺ CCW) beside the hub
      const dir = obs.rotationDir >= 0 ? 1 : -1;
      const arrow = dir > 0 ? '↻' : '↺';
      ctx.save();
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 4;
      const ay = y - (obs.width * 0.5 + 22);
      ctx.strokeText(arrow, x, ay);
      ctx.fillStyle = '#fde047';
      ctx.fillText(arrow, x, ay);
      ctx.restore();
      return;
    }

    if (obs.type === 'hazard') {
      // Subtle pulsing danger halo & warning triangle indicator around spinning saw
      const pulse = (Math.sin(time * 7.5) + 1) * 0.5;
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${0.18 + pulse * 0.18})`;
      ctx.beginPath();
      ctx.arc(x, y, obs.radius + 11 + pulse * 6, 0, Math.PI * 2);
      ctx.fill();

      // Tiny overhead hazard warning diamond/exclamation chip
      const wy = y - obs.radius - 16 - pulse * 2;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, wy - 9);
      ctx.lineTo(x + 9, wy + 7);
      ctx.lineTo(x - 9, wy + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = CARTOON_PALETTE.outline;
      ctx.font = '900 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', x, wy + 2);
      ctx.restore();

      const size = obs.radius * 2.25;
      if (img) {
        drawSprite(ctx, img, x, y, {
          width: size,
          height: size,
          scaleX: obs.scaleX,
          scaleY: obs.scaleY,
          rotation: rot,
          shadow: true,
          shadowBlur: 10,
          shadowOffsetY: 5,
        });
      }
      return;
    }

    // Moving barrier gate
    if (img) {
      drawSprite(ctx, img, x, y, {
        width: obs.width + 18,
        height: obs.height + 16,
        scaleX: obs.scaleX,
        scaleY: obs.scaleY,
        shadow: true,
        shadowBlur: 10,
        shadowOffsetY: 5,
      });
    }

    // Brief warm white flash when struck
    // Brief warm white flash when struck, or golden telegraph ring while pulsing/holding
    // Brief warm white flash when struck, or pulsing warning glow near reversals/holds
    if ((obs.warningLevel ?? 0) > 0.45 && obs.type === 'barrier') {
      ctx.save();
      ctx.globalAlpha = (obs.warningLevel - 0.3) * 0.65;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - obs.width * 0.5 - 5, y - obs.height * 0.5 - 5, obs.width + 10, obs.height + 10, 12);
      ctx.stroke();
      ctx.restore();
    }

    if (obs.patternHold) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 6]);
      if (obs.type === 'hazard') {
        ctx.beginPath();
        ctx.arc(x, y, obs.radius + 14, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.roundRect(x - obs.width * 0.5 - 6, y - obs.height * 0.5 - 6, obs.width + 12, obs.height + 12, 12);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (obs.hitTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.65, obs.hitTimer * 3.5);
      ctx.fillStyle = '#fff9eb';
      ctx.beginPath();
      ctx.roundRect(x - obs.width * 0.5, y - obs.height * 0.5, obs.width, obs.height, 10);
      ctx.fill();
      ctx.restore();
    }
  }

  renderImpacts(ctx, impacts) {
    if (!impacts || impacts.length === 0) return;

    ctx.save();
    for (let i = 0; i < impacts.length; i += 1) {
      const imp = impacts[i];
      const p = clamp(imp.age / imp.life, 0, 1);
      const r = imp.radius + (imp.maxRadius - imp.radius) * (1 - (1 - p) * (1 - p));
      const alpha = Math.max(0, 1 - p);

      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = imp.color;
      ctx.lineWidth = Math.max(2, (1 - p) * 9);
      ctx.beginPath();
      ctx.arc(imp.x, imp.y, r, 0, Math.PI * 2);
      ctx.stroke();

      if (imp.starburst) {
        ctx.strokeStyle = '#fff9eb';
        ctx.lineWidth = Math.max(1.5, (1 - p) * 4.5);
        const rays = 8;
        for (let k = 0; k < rays; k += 1) {
          const ang = (Math.PI * 2 * k) / rays + 0.2;
          const r0 = r * 0.62;
          const r1 = r * 1.16;
          ctx.beginPath();
          ctx.moveTo(imp.x + Math.cos(ang) * r0, imp.y + Math.sin(ang) * r0);
          ctx.lineTo(imp.x + Math.cos(ang) * r1, imp.y + Math.sin(ang) * r1);
          ctx.stroke();
        }
      }
    }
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

  renderComboBanner(ctx, viewport, banner) {
    const p = clamp(banner.age / banner.life, 0, 1);
    const pop = p < 0.16 ? 0.55 + (p / 0.16) * 0.62 : p < 0.28 ? 1.17 - ((p - 0.16) / 0.12) * 0.17 : 1;
    const alpha = p > 0.72 ? (1 - p) / 0.28 : 1;
    const x = viewport.virtualWidth * 0.5;
    const y = 186 - p * 26;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(x, y);
    ctx.scale(pop, pop);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "Trebuchet MS", system-ui, sans-serif';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 10;
    ctx.strokeText(banner.label, 0, 0);
    ctx.fillStyle = banner.color;
    ctx.fillText(banner.label, 0, 0);

    if (banner.sub) {
      ctx.font = '900 20px "Trebuchet MS", system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(banner.sub, 0, 34);
      ctx.fillStyle = '#fff9eb';
      ctx.fillText(banner.sub, 0, 34);
    }

    ctx.restore();
  }

  renderPopups(ctx, popups) {
    if (!popups || popups.length === 0) return;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < popups.length; i += 1) {
      const pop = popups[i];
      const t = 1 - pop.age / pop.life;
      if (t <= 0) continue;

      const punch = pop.age < 0.14 ? 0.75 + (pop.age / 0.14) * 0.4 : 1.05;
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.font = `900 ${Math.round(24 * pop.scale * punch)}px "Trebuchet MS", system-ui, sans-serif`;
      ctx.strokeStyle = CARTOON_PALETTE.outline;
      ctx.lineWidth = 6;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }

    ctx.restore();
  }

  renderPlayHint(ctx, viewport, label) {
    const x = viewport.virtualWidth * 0.5;
    const y = 38;

    ctx.save();
    ctx.font = '800 21px "Trebuchet MS", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = CARTOON_PALETTE.outline;
    ctx.lineWidth = 6;
    ctx.strokeText(label, x, y);
    ctx.fillStyle = CARTOON_PALETTE.cream;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  renderDebugHud(ctx, viewport, level, state, fruit, baskets, obstacles, aim, input, debug) {
    const speed = Math.hypot(fruit.vx, fruit.vy);
    const lines = [
      `Level: ${level.shortName} | Goal: ${state.matches}/${state.targetMatches} | Phase: ${fruit.phase.toUpperCase()}`,
      `Shots: ${state.shotsLeft}/${state.maxShots} | Time: ${state.timeLeft.toFixed(1)}s | Score: ${state.score}`,
      `FPS: ${debug.fps.toFixed(0)} | rawDt: ${(debug.rawDt * 1000).toFixed(1)}ms | clamped: ${(debug.dt * 1000).toFixed(1)}ms`,
      `Fruit: ${fruit.fruitKey.toUpperCase()} [${fruit.trait}] g=${(fruit.gravityScale ?? 1).toFixed(2)}x drag=${(fruit.airDrag ?? 0.12).toFixed(2)} rest=${(fruit.restitution ?? 0.64).toFixed(2)}`,
      `Aim: ${aim.active ? `${Math.round(aim.power * 100)}% @ ${-aim.angleDeg}°` : 'idle'} | g=${PHYSICS.GRAVITY}`,
      `Viewport: ${viewport.viewWidth}x${viewport.viewHeight} | DPR: ${viewport.dpr.toFixed(2)} | Ptr: (${input.pointer.x.toFixed(0)}, ${input.pointer.y.toFixed(0)})`,
    ];

    for (const b of baskets) {
      if (!b.motion) continue;
      const v = b.motion.axis === 'x' ? b.vx : b.vy;
      lines.push(
        `Basket ${b.label}: ${b.motion.axis}=${b[b.motion.axis].toFixed(0)} [${b.motion.min}..${b.motion.max}] v=${v.toFixed(0)}px/s`
      );
    }

    if (Array.isArray(obstacles)) {
      for (const o of obstacles) {
        if (o.type !== 'rotator') continue;
        const deg = Math.round(((o.rotation ?? 0) * 180) / Math.PI);
        lines.push(
          `Rotator ${o.label}: ${deg}° (${o.rotationMode}) w=${(o.angularVel ?? 0).toFixed(2)}rad/s`
        );
      }
    }

    const padX = 12;
    const padY = 10;
    const lineHeight = 16;
    const boxWidth = 442;
    const boxHeight = padY * 2 + lines.length * lineHeight;
    const x = 12;
    const y = 12;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 40, 48, 0.9)';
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
