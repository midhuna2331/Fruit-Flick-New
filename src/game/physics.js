import { clamp } from '../utils/math.js';

/**
 * Shared physics constants for Fruit Flick.
 * Both live simulation and dotted trajectory prediction read from these
 * values so the aiming arc matches actual fruit flight accurately.
 */
export const PHYSICS = Object.freeze({
  FIXED_STEP: 1 / 60,
  GRAVITY: 980, // virtual px / s^2
  AIR_DRAG: 0.12, // gentle linear air resistance
  MAX_DRAG_DISTANCE: 210, // virtual px for 100% power
  MIN_LAUNCH_DRAG: 18, // minimum pull to trigger a launch
  POWER_SCALE: 5.5, // maps drag px -> initial launch speed
  MAX_LAUNCH_SPEED: 1140, // virtual px / s cap
  MAX_SIM_SPEED: 1420, // hard safety cap to prevent tunneling or runaway bounces
  WALL_RESTITUTION: 0.64, // left / right / ceiling bounce
  FLOOR_RESTITUTION: 0.44, // grassy meadow bounce
  RIM_RESTITUTION: 0.56, // basket rim bounce
  SIDE_RESTITUTION: 0.52, // basket outer side bounce
  BARRIER_RESTITUTION: 0.78, // lively cartoon bounce off moving bumper gate
  GROUND_FRICTION: 0.86, // horizontal slowdown on floor impact
  GROUND_SLIDE_DRAG: 2.8, // continuous rolling/sliding friction
  REST_SPEED_THRESHOLD: 38, // speed below which the fruit settles
  LAUNCH_SPIN_FACTOR: 0.0085, // links horizontal velocity to spin
});

/**
 * Default orchard/factory playfield bounds in virtual 1280 x 720 coordinates.
 */
export const DEFAULT_BOUNDS = Object.freeze({
  left: 24,
  right: 1256,
  top: 24,
  ground: 636,
});

/**
 * Compute slingshot launch vector from a drag start (anchor) and current pointer.
 * Pulling back (down-left) aims forward (up-right).
 */
export function computeLaunchVector(anchorX, anchorY, pointerX, pointerY, config = PHYSICS) {
  const pullX = anchorX - pointerX;
  const pullY = anchorY - pointerY;
  const rawDistance = Math.hypot(pullX, pullY);

  if (rawDistance < 0.0001) {
    return {
      dx: 0,
      dy: 0,
      pullX: 0,
      pullY: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      distance: 0,
      power: 0,
      angle: 0,
      angleDeg: 0,
      valid: false,
    };
  }

  const clampedDistance = Math.min(rawDistance, config.MAX_DRAG_DISTANCE);
  const nx = pullX / rawDistance;
  const ny = pullY / rawDistance;

  const power = clamp(clampedDistance / config.MAX_DRAG_DISTANCE, 0, 1);
  const speed = Math.min(clampedDistance * config.POWER_SCALE, config.MAX_LAUNCH_SPEED);

  const vx = nx * speed;
  const vy = ny * speed;
  const angle = Math.atan2(vy, vx);
  const angleDeg = Math.round((angle * 180) / Math.PI);

  return {
    dx: -nx * clampedDistance,
    dy: -ny * clampedDistance,
    pullX: nx * clampedDistance,
    pullY: ny * clampedDistance,
    vx,
    vy,
    speed,
    distance: clampedDistance,
    power,
    angle,
    angleDeg,
    valid: rawDistance >= config.MIN_LAUNCH_DRAG,
  };
}

/**
 * Advances a moving basket smoothly along its configured axis and boundaries.
 * Supports:
 * - mode: 'linear' (configurable px/s speed with smooth boundary easing)
 * - mode: 'sine' (harmonic oscillation using rad/s speed and phase)
 * Respects `speedMultiplier` for runtime difficulty/speed tuning.
 */
export function stepBasketMotion(basket, step, time = 0, speedMultiplier = 1) {
  basket.prevX = basket.x;
  basket.prevY = basket.y;

  const motion = basket.motion;
  if (!motion || step <= 0) {
    basket.vx = 0;
    basket.vy = 0;
    return;
  }

  const axis = motion.axis === 'y' ? 'y' : 'x';
  const min = Math.min(motion.min, motion.max);
  const max = Math.max(motion.min, motion.max);
  const span = max - min;

  if (span <= 0.001) {
    basket[axis] = min;
    basket.vx = 0;
    basket.vy = 0;
    return;
  }

  if (motion.mode === 'linear') {
    const baseSpeed = Math.max(0, (motion.speedPx ?? motion.speed ?? 120) * speedMultiplier);
    const easeZone = Math.min(motion.edgeEase ?? 42, span * 0.35);
    const minEdgeFactor = motion.minEdgeFactor ?? 0.28;

    let dir = basket.motionDir ?? (motion.direction >= 0 ? 1 : -1);
    const current = basket[axis];

    // Smoothly ease speed down as basket approaches either boundary
    const distToMin = Math.max(0, current - min);
    const distToMax = Math.max(0, max - current);
    const distAhead = dir > 0 ? distToMax : distToMin;

    let easeFactor = 1;
    if (easeZone > 0 && distAhead < easeZone) {
      const t = clamp(distAhead / easeZone, 0, 1);
      // Smoothstep easing curve so turnaround feels weighty and natural
      const smooth = t * t * (3 - 2 * t);
      easeFactor = minEdgeFactor + (1 - minEdgeFactor) * smooth;
    }

    let next = current + dir * baseSpeed * easeFactor * step;

    if (next >= max) {
      const overshoot = next - max;
      next = Math.max(min, max - overshoot);
      dir = -1;
    } else if (next <= min) {
      const overshoot = min - next;
      next = Math.min(max, min + overshoot);
      dir = 1;
    }

    basket.motionDir = dir;
    const velocity = (next - current) / step;
    basket[axis] = next;
    if (axis === 'x') {
      basket.vx = velocity;
      basket.vy = 0;
    } else {
      basket.vy = velocity;
      basket.vx = 0;
    }
    return;
  }

  // Default / harmonic sine motion
  const angularSpeed = (motion.speed ?? 1) * speedMultiplier;
  const phase = motion.phase ?? 0;
  const mid = (min + max) * 0.5;
  const amp = span * 0.5;

  const angle = basket.motionPhase ?? phase;
  const nextAngle = angle + angularSpeed * step;
  basket.motionPhase = nextAngle;

  const nextPos = mid + Math.sin(nextAngle) * amp;
  const velocity = (nextPos - basket[axis]) / step;
  basket[axis] = nextPos;

  if (axis === 'x') {
    basket.vx = velocity;
    basket.vy = 0;
  } else {
    basket.vy = velocity;
    basket.vx = 0;
  }
}

/**
 * Returns collision geometry for a basket at the given center coordinates.
 */
export function getBasketGeometry(basket, centerX = basket.x, centerY = basket.y) {
  const rimY = centerY - basket.height * 0.14;
  const halfOuterRim = basket.width * 0.43;
  // Optional `mouthScale` keeps visually smaller targets fairly catchable
  const innerMouthHalf = basket.width * (basket.mouthScale ?? 0.34);
  const bodyTop = rimY + 6;
  const bodyBottom = centerY + basket.height * 0.44;
  const bodyHalfTop = basket.width * 0.39;

  return {
    rimY,
    leftRim: { x: centerX - halfOuterRim, y: rimY, r: 9 },
    rightRim: { x: centerX + halfOuterRim, y: rimY, r: 9 },
    innerMouthHalf,
    bodyTop,
    bodyBottom,
    bodyLeft: centerX - bodyHalfTop,
    bodyRight: centerX + bodyHalfTop,
  };
}

/**
 * Resolves a circle-vs-circle bounce against a moving basket rim point,
 * factoring in the basket's linear velocity for realistic momentum transfer.
 */
function collideCircleMovingPoint(body, pt, basketVx, basketVy, restitution) {
  const dx = body.x - pt.x;
  const dy = body.y - pt.y;
  const dist = Math.hypot(dx, dy);
  const minDist = body.radius + pt.r;

  if (dist >= minDist || dist < 0.0001) return null;

  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  body.x += nx * overlap;
  body.y += ny * overlap;

  const relVx = body.vx - basketVx;
  const relVy = body.vy - basketVy;
  const relVn = relVx * nx + relVy * ny;

  if (relVn < 0) {
    const impactSpeed = Math.abs(relVn);
    body.vx -= (1 + restitution) * relVn * nx;
    body.vy -= (1 + restitution) * relVn * ny;
    body.angularVel = clamp(body.vx * PHYSICS.LAUNCH_SPIN_FACTOR, -9, 9);
    return { hit: true, impactSpeed, nx, ny };
  }

  return null;
}

/**
 * Accurate swept collision check between a moving fruit and a moving basket:
 * 1. Swept mouth-plane crossing (interpolates both fruit & basket across step)
 * 2. Relative-velocity left/right rim bumper deflection
 * 3. Relative-velocity outer side-wall deflection (prevents horizontal tunneling)
 */
export function resolveBasketCollision(body, basket, config = PHYSICS) {
  const bPrevX = basket.prevX ?? basket.x;
  const bPrevY = basket.prevY ?? basket.y;
  const bVx = basket.vx ?? 0;
  const bVy = basket.vy ?? 0;

  const prevGeom = getBasketGeometry(basket, bPrevX, bPrevY);
  const geom = getBasketGeometry(basket, basket.x, basket.y);

  // 1. Swept downward mouth crossing relative to the moving basket rim
  const relPrevY = body.prevY - prevGeom.rimY;
  const relCurrY = body.y - geom.rimY;
  const relVy = body.vy - bVy;

  if (relVy > 0 && relPrevY <= 12 && relCurrY >= -6) {
    const denom = relCurrY - relPrevY;
    const t = Math.abs(denom) > 0.0001 ? clamp(-relPrevY / denom, 0, 1) : 1;
    const hitFruitX = body.prevX + (body.x - body.prevX) * t;
    const hitBasketX = bPrevX + (basket.x - bPrevX) * t;
    const hitMouthY = prevGeom.rimY + (geom.rimY - prevGeom.rimY) * t;

    if (Math.abs(hitFruitX - hitBasketX) <= geom.innerMouthHalf) {
      return {
        type: 'mouth',
        basket,
        mouthY: hitMouthY,
        hitX: hitFruitX,
        offsetX: clamp(hitFruitX - hitBasketX, -basket.width * 0.24, basket.width * 0.24),
        impactSpeed: Math.hypot(body.vx - bVx, relVy),
      };
    }
  }

  // 2. Relative-velocity rim bumper collisions
  const rimHits = [geom.leftRim, geom.rightRim];
  for (const rim of rimHits) {
    const res = collideCircleMovingPoint(body, rim, bVx, bVy, config.RIM_RESTITUTION);
    if (res?.hit) {
      return { type: 'rim', basket, impactSpeed: res.impactSpeed, x: rim.x, y: rim.y };
    }
  }

  // 3. Relative-velocity side wall collisions (including basket sweeping into the fruit)
  if (body.y + body.radius * 0.4 > geom.bodyTop && body.y - body.radius * 0.4 < geom.bodyBottom) {
    const relPrevLeft = (body.prevX + body.radius) - prevGeom.bodyLeft;
    const relCurrLeft = (body.x + body.radius) - geom.bodyLeft;
    const relVx = body.vx - bVx;

    if (relPrevLeft <= 8 && relCurrLeft >= 0 && relVx > 0) {
      body.x = geom.bodyLeft - body.radius;
      const impactSpeed = Math.abs(relVx);
      body.vx = bVx - impactSpeed * config.SIDE_RESTITUTION;
      return { type: 'side', basket, impactSpeed, x: geom.bodyLeft, y: body.y };
    }

    const relPrevRight = (body.prevX - body.radius) - prevGeom.bodyRight;
    const relCurrRight = (body.x - body.radius) - geom.bodyRight;

    if (relPrevRight >= -8 && relCurrRight <= 0 && relVx < 0) {
      body.x = geom.bodyRight + body.radius;
      const impactSpeed = Math.abs(relVx);
      body.vx = bVx + impactSpeed * config.SIDE_RESTITUTION;
      return { type: 'side', basket, impactSpeed, x: geom.bodyRight, y: body.y };
    }

    // Fallback separation if fruit was overtaken by the basket lower wall
    if (body.x > geom.bodyLeft && body.x < geom.bodyRight && body.y > geom.bodyTop + 14) {
      const distLeft = Math.abs(body.x - geom.bodyLeft);
      const distRight = Math.abs(body.x - geom.bodyRight);
      if (distLeft < distRight) {
        body.x = geom.bodyLeft - body.radius;
        body.vx = Math.min(bVx - 120, bVx - Math.abs(relVx) * config.SIDE_RESTITUTION);
      } else {
        body.x = geom.bodyRight + body.radius;
        body.vx = Math.max(bVx + 120, bVx + Math.abs(relVx) * config.SIDE_RESTITUTION);
      }
      return { type: 'side', basket, impactSpeed: Math.max(150, Math.abs(relVx)), x: body.x, y: body.y };
    }
  }

  return null;
}

/**
 * Advances a moving obstacle (barrier gate or spinning saw hazard) smoothly
 * along its configured bounds using selectable movement patterns:
 * - 'patrol': steady linear sweep with smooth boundary easing
 * - 'wave': harmonic sine weaving patrol
 * - 'pulse': fast burst across the lane followed by a brief readable hold
 */
export function stepObstacleMotion(obstacle, step, time = 0, speedMultiplier = 1) {
  // Rotating barrier support ('continuous' 360° spin or 'swing' bounded oscillation)
  if (obstacle.type === 'rotator') {
    obstacle.prevX = obstacle.x;
    obstacle.prevY = obstacle.y;
    obstacle.prevRotation = obstacle.rotation ?? obstacle.initialAngle ?? 0;
    obstacle.vx = 0;
    obstacle.vy = 0;

    const baseSpeed = Math.max(0, obstacle.angularSpeed ?? obstacle.spinSpeed ?? 1.6);
    const speed = baseSpeed * speedMultiplier;
    const mode = obstacle.rotationMode ?? 'continuous';
    let dir = obstacle.rotationDir ?? (obstacle.direction >= 0 ? 1 : -1);
    let angle = obstacle.prevRotation;

    if (mode === 'swing') {
      const minA = Number.isFinite(obstacle.minAngle) ? obstacle.minAngle : -Math.PI * 0.45;
      const maxA = Number.isFinite(obstacle.maxAngle) ? obstacle.maxAngle : Math.PI * 0.45;
      const lo = Math.min(minA, maxA);
      const hi = Math.max(minA, maxA);
      const span = Math.max(0.05, hi - lo);
      const easeZone = Math.min(0.28, span * 0.25);

      const distAhead = dir > 0 ? Math.max(0, hi - angle) : Math.max(0, angle - lo);
      let ease = 1;
      if (easeZone > 0 && distAhead < easeZone) {
        const t = clamp(distAhead / easeZone, 0, 1);
        ease = 0.25 + 0.75 * (t * t * (3 - 2 * t));
      }

      angle += dir * speed * ease * step;
      if (angle >= hi) {
        angle = hi - Math.min(span, angle - hi);
        dir = -1;
      } else if (angle <= lo) {
        angle = lo + Math.min(span, lo - angle);
        dir = 1;
      }
      angle = clamp(angle, lo, hi);
      obstacle.rotationDir = dir;
    } else {
      angle += dir * speed * step;
      obstacle.rotationDir = dir;
    }

    obstacle.angularVel = (angle - obstacle.prevRotation) / Math.max(step, 1 / 120);
    obstacle.rotation = angle;
    obstacle.patternHold = false;

    if (obstacle.hitTimer > 0) {
      obstacle.hitTimer = Math.max(0, obstacle.hitTimer - step);
    }
    return;
  }

  const pattern = obstacle.motion?.pattern || obstacle.pattern || 'patrol';

  if (obstacle.motion && pattern === 'zigzag') {
    const {
      minX = obstacle.x - 60,
      maxX = obstacle.x + 60,
      minY = obstacle.y - 40,
      maxY = obstacle.y + 40,
      speedX = 88,
      speedY = 66,
    } = obstacle.motion;

    obstacle.prevX = obstacle.x;
    obstacle.prevY = obstacle.y;

    let dxDir = obstacle.zigDirX ?? (obstacle.motion.dirX >= 0 ? 1 : -1);
    let dyDir = obstacle.zigDirY ?? (obstacle.motion.dirY >= 0 ? 1 : -1);

    let nextX = obstacle.x + dxDir * speedX * speedMultiplier * step;
    let nextY = obstacle.y + dyDir * speedY * speedMultiplier * step;
    let nearEdge = false;

    if (nextX >= maxX) {
      nextX = maxX - (nextX - maxX);
      dxDir = -1;
      nearEdge = true;
    } else if (nextX <= minX) {
      nextX = minX + (minX - nextX);
      dxDir = 1;
      nearEdge = true;
    }

    if (nextY >= maxY) {
      nextY = maxY - (nextY - maxY);
      dyDir = -1;
      nearEdge = true;
    } else if (nextY <= minY) {
      nextY = minY + (minY - nextY);
      dyDir = 1;
      nearEdge = true;
    }

    obstacle.x = clamp(nextX, minX, maxX);
    obstacle.y = clamp(nextY, minY, maxY);
    obstacle.vx = (obstacle.x - obstacle.prevX) / Math.max(step, 1 / 120);
    obstacle.vy = (obstacle.y - obstacle.prevY) / Math.max(step, 1 / 120);
    obstacle.zigDirX = dxDir;
    obstacle.zigDirY = dyDir;
    obstacle.patternHold = false;
    obstacle.warningLevel = nearEdge ? 1 : Math.max(0, (obstacle.warningLevel ?? 0) - step * 3);
  } else if (obstacle.motion && pattern === 'figure8') {
    const {
      minX = obstacle.x - 60,
      maxX = obstacle.x + 60,
      minY = obstacle.y - 36,
      maxY = obstacle.y + 36,
      speed = 1.6,
      phase = 0,
    } = obstacle.motion;

    obstacle.prevX = obstacle.x;
    obstacle.prevY = obstacle.y;

    const midX = (minX + maxX) * 0.5;
    const midY = (minY + maxY) * 0.5;
    const ampX = (maxX - minX) * 0.5;
    const ampY = (maxY - minY) * 0.5;

    const ang = (obstacle.motionPhase ?? phase) + speed * speedMultiplier * step;
    obstacle.motionPhase = ang;

    obstacle.x = clamp(midX + Math.sin(ang) * ampX, minX, maxX);
    obstacle.y = clamp(midY + Math.sin(ang * 2) * ampY, minY, maxY);
    obstacle.vx = (obstacle.x - obstacle.prevX) / Math.max(step, 1 / 120);
    obstacle.vy = (obstacle.y - obstacle.prevY) / Math.max(step, 1 / 120);
    obstacle.patternHold = false;
    obstacle.warningLevel = Math.abs(Math.sin(ang)) > 0.85 ? 0.75 : 0.2;
  } else if (obstacle.motion && pattern === 'wave') {
    const { axis = 'x', min, max, speedPx = 110, phase = 0 } = obstacle.motion;
    const span = Math.max(1, max - min);
    const omega = (speedPx * 1.45 * speedMultiplier) / (span * 0.5);
    const waveAngle = (obstacle.motionPhase ?? phase) + omega * step;
    obstacle.motionPhase = waveAngle;

    const mid = (min + max) * 0.5;
    const nextPos = mid + Math.sin(waveAngle) * (span * 0.5);
    const prevPos = obstacle[axis];
    obstacle[`prev${axis.toUpperCase()}`] = prevPos;
    obstacle[axis] = nextPos;
    obstacle.prevX = axis === 'x' ? prevPos : obstacle.x;
    obstacle.prevY = axis === 'y' ? prevPos : obstacle.y;
    obstacle.vx = axis === 'x' ? (nextPos - prevPos) / Math.max(step, 1 / 120) : 0;
    obstacle.vy = axis === 'y' ? (nextPos - prevPos) / Math.max(step, 1 / 120) : 0;
    obstacle.patternHold = false;
  } else if (obstacle.motion && pattern === 'pulse') {
    // Surge across the track quickly, then briefly hold at the boundary so players can time gaps
    const hold = obstacle.holdTimer ?? 0;
    if (hold > 0) {
      obstacle.prevX = obstacle.x;
      obstacle.prevY = obstacle.y;
      obstacle.vx = 0;
      obstacle.vy = 0;
      obstacle.holdTimer = Math.max(0, hold - step);
      obstacle.patternHold = true;
    } else {
      const prevDir = obstacle.motionDir ?? (obstacle.motion.direction >= 0 ? 1 : -1);
      stepBasketMotion(obstacle, step, time, speedMultiplier * 1.38);
      obstacle.patternHold = false;
      if (obstacle.motionDir !== prevDir) {
        obstacle.holdTimer = Math.max(0.28, 0.52 / Math.max(0.8, speedMultiplier));
        obstacle.patternHold = true;
      }
    }
  } else {
    obstacle.patternHold = false;
    stepBasketMotion(obstacle, step, time, speedMultiplier);
  }

  if (obstacle.spinSpeed) {
    obstacle.prevRotation = obstacle.rotation ?? 0;
    const spinBoost = obstacle.patternHold ? 0.55 : pattern === 'pulse' ? 1.25 : 1;
    obstacle.rotation =
      (obstacle.rotation ?? 0) + obstacle.spinSpeed * speedMultiplier * spinBoost * step;
  }

  if (obstacle.hitTimer > 0) {
    obstacle.hitTimer = Math.max(0, obstacle.hitTimer - step);
  }
  if (obstacle.soundCooldown > 0) {
    obstacle.soundCooldown = Math.max(0, obstacle.soundCooldown - step);
  }
  if (obstacle.patternHold) {
    obstacle.warningLevel = 1;
  } else if (!Number.isFinite(obstacle.warningLevel)) {
    obstacle.warningLevel = 0;
  } else if (pattern !== 'zigzag' && pattern !== 'figure8') {
    const warnTarget =
      obstacle.motion &&
      Math.min(
        Math.abs(obstacle[obstacle.motion.axis] - obstacle.motion.min),
        Math.abs(obstacle.motion.max - obstacle[obstacle.motion.axis])
      ) < 28
        ? 0.85
        : 0.15;
    obstacle.warningLevel += (warnTarget - obstacle.warningLevel) * Math.min(1, step * 8);
  }
}

/**
 * Resolves a flying fruit against a moving obstacle:
 * - 'barrier': rounded AABB bounce with momentum transfer from moving gate
 * - 'hazard': circle-vs-circle danger hit trigger
 */
/**
 * Accurate Circle vs Oriented Bounding Box (OBB) collision for rotating barriers.
 * Includes exact tangential velocity deflection from the spinning arm so tip hits
 * fling fruits much more dynamically than hits near the center pivot.
 */
export function resolveRotatorCollision(body, obstacle, config = PHYSICS) {
  const angle = obstacle.rotation ?? 0;
  const omega = obstacle.angularVel ?? 0;
  const halfW = (obstacle.width ?? 130) * 0.5;
  const halfH = (obstacle.height ?? 20) * 0.5;

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  // Transform fruit center into barrier's local unrotated space
  const relX = body.x - obstacle.x;
  const relY = body.y - obstacle.y;
  const localX = relX * cos + relY * sin;
  const localY = -relX * sin + relY * cos;

  const closestLocalX = clamp(localX, -halfW, halfW);
  const closestLocalY = clamp(localY, -halfH, halfH);

  const dxLocal = localX - closestLocalX;
  const dyLocal = localY - closestLocalY;
  const dist = Math.hypot(dxLocal, dyLocal);

  if (dist >= body.radius) {
    return null;
  }

  let nxLocal = 0;
  let nyLocal = 0;
  let overlap = 0;

  if (dist < 0.0001) {
    const penX = halfW - Math.abs(localX);
    const penY = halfH - Math.abs(localY);
    if (penX < penY) {
      nxLocal = localX >= 0 ? 1 : -1;
      overlap = penX + body.radius;
    } else {
      nyLocal = localY >= 0 ? 1 : -1;
      overlap = penY + body.radius;
    }
  } else {
    nxLocal = dxLocal / dist;
    nyLocal = dyLocal / dist;
    overlap = body.radius - dist;
  }

  // Transform normal and contact point back into world space
  const nx = nxLocal * cos - nyLocal * sin;
  const ny = nxLocal * sin + nyLocal * cos;
  const contactX = obstacle.x + closestLocalX * cos - closestLocalY * sin;
  const contactY = obstacle.y + closestLocalX * sin + closestLocalY * cos;

  // Separate fruit cleanly outside the rotating arm
  body.x += nx * (overlap + 0.6);
  body.y += ny * (overlap + 0.6);

  // Exact tangential velocity of the spinning barrier at the contact point: v = omega x r
  const armX = contactX - obstacle.x;
  const armY = contactY - obstacle.y;
  const armVx = -omega * armY;
  const armVy = omega * armX;
  const tangentialSpeed = Math.hypot(armVx, armVy);

  const relVx = body.vx - armVx;
  const relVy = body.vy - armVy;
  const relVn = relVx * nx + relVy * ny;
  const restitution = obstacle.restitution ?? config.BARRIER_RESTITUTION;
  const impactSpeed = Math.abs(relVn);

  if (relVn < 0) {
    body.vx -= (1 + restitution) * relVn * nx;
    body.vy -= (1 + restitution) * relVn * ny;
    // Slight angular kick imparted by the rotating surface
    body.angularVel = clamp(
      body.angularVel * 0.5 + (omega * 0.8 + body.vx * config.LAUNCH_SPIN_FACTOR),
      -12,
      12
    );
  } else {
    // If rotating blade swept forward from behind, impart tangential nudge
    body.vx += armVx * 0.55;
    body.vy += armVy * 0.55;
  }

  return {
    type: 'barrier',
    subType: 'rotator',
    obstacle,
    x: contactX,
    y: contactY,
    nx,
    ny,
    impactSpeed: Math.max(impactSpeed, tangentialSpeed * 0.7, 150),
    tangentialSpeed,
  };
}

export function resolveObstacleCollision(body, obstacle, config = PHYSICS) {
  if (obstacle.type === 'rotator') {
    return resolveRotatorCollision(body, obstacle, config);
  }

  const oVx = obstacle.vx ?? 0;
  const oVy = obstacle.vy ?? 0;

  if (obstacle.type === 'hazard') {
    const hazardR = obstacle.hitRadius ?? obstacle.radius ?? 28;
    const dx = body.x - obstacle.x;
    const dy = body.y - obstacle.y;
    const dist = Math.hypot(dx, dy);
    const minDist = body.radius * 0.85 + hazardR;

    if (dist <= minDist) {
      const nx = dist > 0.0001 ? dx / dist : 0;
      const ny = dist > 0.0001 ? dy / dist : -1;
      return {
        type: 'hazard',
        obstacle,
        x: obstacle.x + nx * hazardR,
        y: obstacle.y + ny * hazardR,
        nx,
        ny,
        impactSpeed: Math.hypot(body.vx - oVx, body.vy - oVy),
      };
    }

    return null;
  }

  // Moving padded barrier (rounded rectangle vs circle)
  const halfW = (obstacle.width ?? 36) * 0.5;
  const halfH = (obstacle.height ?? 120) * 0.5;
  const closestX = clamp(body.x, obstacle.x - halfW, obstacle.x + halfW);
  const closestY = clamp(body.y, obstacle.y - halfH, obstacle.y + halfH);

  let dx = body.x - closestX;
  let dy = body.y - closestY;
  let dist = Math.hypot(dx, dy);

  if (dist >= body.radius) {
    return null;
  }

  // If center penetrated completely inside the barrier box, push out nearest face
  let nx = 0;
  let ny = 0;
  let overlap = 0;

  if (dist < 0.0001) {
    const penLeft = Math.abs(body.x - (obstacle.x - halfW));
    const penRight = Math.abs(obstacle.x + halfW - body.x);
    const penTop = Math.abs(body.y - (obstacle.y - halfH));
    const penBottom = Math.abs(obstacle.y + halfH - body.y);
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

    if (minPen === penLeft) {
      nx = -1;
      overlap = penLeft + body.radius;
    } else if (minPen === penRight) {
      nx = 1;
      overlap = penRight + body.radius;
    } else if (minPen === penTop) {
      ny = -1;
      overlap = penTop + body.radius;
    } else {
      ny = 1;
      overlap = penBottom + body.radius;
    }
  } else {
    nx = dx / dist;
    ny = dy / dist;
    overlap = body.radius - dist;
  }

  body.x += nx * (overlap + 0.5);
  body.y += ny * (overlap + 0.5);

  const relVx = body.vx - oVx;
  const relVy = body.vy - oVy;
  const relVn = relVx * nx + relVy * ny;
  const restitution = obstacle.restitution ?? config.BARRIER_RESTITUTION;
  const impactSpeed = Math.abs(relVn);

  if (relVn < 0) {
    body.vx -= (1 + restitution) * relVn * nx;
    body.vy -= (1 + restitution) * relVn * ny;
    body.angularVel = clamp(body.vx * config.LAUNCH_SPIN_FACTOR, -10, 10);
  } else if (Math.abs(oVx) > 10 || Math.abs(oVy) > 10) {
    body.vx += oVx * 0.45;
    body.vy += oVy * 0.45;
  }

  return {
    type: 'barrier',
    obstacle,
    x: closestX,
    y: closestY,
    nx,
    ny,
    impactSpeed: Math.max(impactSpeed, 140),
  };
}

/**
 * Safety guard preventing invalid fruit movement:
 * - Guards against NaN / Infinity values
 * - Caps maximum velocity to prevent tunneling
 * - Strictly clamps position inside arena boundaries after all collisions
 */
export function sanitizeFruitState(body, bounds = DEFAULT_BOUNDS, config = PHYSICS) {
  const r = Number.isFinite(body.radius) && body.radius > 0 ? body.radius : 36;
  const minX = bounds.left + r;
  const maxX = bounds.right - r;
  const minY = bounds.top + r;
  const maxY = bounds.ground - r;

  if (!Number.isFinite(body.x) || !Number.isFinite(body.y)) {
    body.x = (minX + maxX) * 0.5;
    body.y = (minY + maxY) * 0.5;
    body.prevX = body.x;
    body.prevY = body.y;
    body.vx = 0;
    body.vy = 0;
    return true;
  }

  if (!Number.isFinite(body.vx) || !Number.isFinite(body.vy)) {
    body.vx = 0;
    body.vy = 0;
  }

  if (!Number.isFinite(body.rotation)) body.rotation = 0;
  if (!Number.isFinite(body.angularVel)) body.angularVel = 0;

  // Hard velocity cap to prevent runaway bounces or tunneling
  const maxSpd = config.MAX_SIM_SPEED ?? 1420;
  const spd = Math.hypot(body.vx, body.vy);
  if (spd > maxSpd) {
    const scale = maxSpd / spd;
    body.vx *= scale;
    body.vy *= scale;
  }

  let clamped = false;
  if (body.x < minX) {
    body.x = minX;
    if (body.vx < 0) body.vx = -body.vx * config.WALL_RESTITUTION;
    clamped = true;
  } else if (body.x > maxX) {
    body.x = maxX;
    if (body.vx > 0) body.vx = -body.vx * config.WALL_RESTITUTION;
    clamped = true;
  }

  if (body.y < minY) {
    body.y = minY;
    if (body.vy < 0) body.vy = -body.vy * config.WALL_RESTITUTION;
    clamped = true;
  } else if (body.y > maxY) {
    body.y = maxY;
    if (body.vy > 0) body.vy = 0;
    clamped = true;
  }

  return clamped;
}

/**
 * Step a single fruit body forward by `dt` seconds with natural gravity,
 * light air drag, realistic rotation, and boundary bounce physics.
 */
export function stepFruitPhysics(body, dt, bounds = DEFAULT_BOUNDS, config = PHYSICS) {
  body.prevX = body.x;
  body.prevY = body.y;
  body.prevRotation = body.rotation;

  // Honor per-fruit physical traits (orange = bouncy, strawberry = light, etc.)
  const airDrag = Number.isFinite(body.airDrag) ? body.airDrag : config.AIR_DRAG;
  const gravityScale = Number.isFinite(body.gravityScale) ? body.gravityScale : 1;
  const wallRest = Number.isFinite(body.restitution) ? body.restitution : config.WALL_RESTITUTION;
  const spinFactor = Number.isFinite(body.spinFactor) ? body.spinFactor : config.LAUNCH_SPIN_FACTOR;

  const dragFactor = Math.max(0, 1 - airDrag * dt);
  body.vx *= dragFactor;
  body.vy = body.vy * dragFactor + config.GRAVITY * gravityScale * dt;

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.rotation += body.angularVel * dt;

  const r = body.radius;
  const minX = bounds.left + r;
  const maxX = bounds.right - r;
  const minY = bounds.top + r;
  const maxY = bounds.ground - r;

  let bounced = false;
  let surface = null;
  let impactSpeed = 0;

  if (body.x < minX) {
    body.x = minX;
    impactSpeed = Math.abs(body.vx);
    body.vx = impactSpeed * wallRest;
    body.angularVel = clamp(body.vy * spinFactor, -9, 9);
    bounced = impactSpeed > 30;
    surface = 'left';
  } else if (body.x > maxX) {
    body.x = maxX;
    impactSpeed = Math.abs(body.vx);
    body.vx = -impactSpeed * wallRest;
    body.angularVel = clamp(-body.vy * spinFactor, -9, 9);
    bounced = impactSpeed > 30;
    surface = 'right';
  }

  if (body.y < minY) {
    body.y = minY;
    impactSpeed = Math.max(impactSpeed, Math.abs(body.vy));
    body.vy = Math.abs(body.vy) * wallRest;
    bounced = impactSpeed > 30;
    surface = 'top';
  }

  let onGround = false;
  if (body.y >= maxY) {
    body.y = maxY;
    onGround = true;

    const downSpeed = Math.abs(body.vy);
    if (downSpeed > 75) {
      impactSpeed = Math.max(impactSpeed, downSpeed);
      body.vy = -downSpeed * config.FLOOR_RESTITUTION;
      body.vx *= config.GROUND_FRICTION;
      bounced = true;
      surface = 'ground';
    } else {
      body.vy = 0;
      const slideDamp = Math.exp(-config.GROUND_SLIDE_DRAG * dt);
      body.vx *= slideDamp;
      if (Math.abs(body.vx) < 8) {
        body.vx = 0;
      }
    }

    body.angularVel = body.vx / Math.max(12, r);
  }

  const speed = Math.hypot(body.vx, body.vy);
  const settled = onGround && speed < config.REST_SPEED_THRESHOLD && Math.abs(body.vy) < 1;

  return {
    bounced,
    surface,
    impactSpeed,
    onGround,
    settled,
  };
}

/**
 * Predict a dotted parabolic trajectory matching the exact simulation step.
 * Optionally bounces off left/right/top walls for trick-shot aiming.
 */
export function predictTrajectory(startX, startY, vx, vy, radius, options = {}) {
  const {
    bounds = DEFAULT_BOUNDS,
    config = PHYSICS,
    dotInterval = 0.055,
    maxDots = 24,
    maxBounces = 1,
    maxTime = 1.9,
    gravityScale = 1,
    airDrag = config.AIR_DRAG,
    restitution = config.WALL_RESTITUTION,
    spinFactor = config.LAUNCH_SPIN_FACTOR,
  } = options;

  const sim = {
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    vx,
    vy,
    radius,
    gravityScale,
    airDrag,
    restitution,
    spinFactor,
    rotation: 0,
    prevRotation: 0,
    angularVel: 0,
  };

  const points = [];
  const step = config.FIXED_STEP;
  let elapsed = 0;
  let nextDotTime = dotInterval;
  let bounces = 0;

  while (elapsed < maxTime && points.length < maxDots) {
    const result = stepFruitPhysics(sim, step, bounds, config);
    elapsed += step;

    if (result.bounced) {
      if (result.surface === 'ground') {
        points.push({ x: sim.x, y: sim.y, t: elapsed, bounced: true, surface: 'ground' });
        break;
      }
      bounces += 1;
      if (bounces > maxBounces) {
        break;
      }
    }

    if (elapsed >= nextDotTime) {
      points.push({
        x: sim.x,
        y: sim.y,
        t: elapsed,
        bounced: bounces > 0,
        surface: null,
      });
      nextDotTime += dotInterval;
    }

    if (result.settled) break;
  }

  return points;
}
