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
  MAX_DRAG_DISTANCE: 195, // virtual px for 100% power
  MIN_LAUNCH_DRAG: 18, // minimum pull to trigger a launch
  POWER_SCALE: 5.5, // maps drag px -> initial launch speed
  MAX_LAUNCH_SPEED: 1080, // virtual px / s cap
  WALL_RESTITUTION: 0.64, // left / right / ceiling bounce
  FLOOR_RESTITUTION: 0.44, // grassy meadow bounce
  GROUND_FRICTION: 0.86, // horizontal slowdown on floor impact
  GROUND_SLIDE_DRAG: 2.8, // continuous rolling/sliding friction
  REST_SPEED_THRESHOLD: 38, // speed below which the fruit settles
  LAUNCH_SPIN_FACTOR: 0.0085, // links horizontal velocity to spin
});

/**
 * Default orchard playfield bounds in virtual 1280 x 720 coordinates.
 */
export const DEFAULT_BOUNDS = Object.freeze({
  left: 24,
  right: 1256,
  top: 24,
  ground: 636, // meadow floor surface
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
    dx: -nx * clampedDistance, // pulled fruit offset from anchor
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
 * Step a single fruit body forward by `dt` seconds with natural gravity,
 * light air drag, realistic rotation, and boundary bounce physics.
 */
export function stepFruitPhysics(body, dt, bounds = DEFAULT_BOUNDS, config = PHYSICS) {
  body.prevX = body.x;
  body.prevY = body.y;
  body.prevRotation = body.rotation;

  // Apply gravity and subtle air drag (semi-implicit Euler)
  const dragFactor = Math.max(0, 1 - config.AIR_DRAG * dt);
  body.vx *= dragFactor;
  body.vy = body.vy * dragFactor + config.GRAVITY * dt;

  body.x += body.vx * dt;
  body.y += body.vy * dt;

  // Keep fruit rotation coupled naturally to motion
  body.rotation += body.angularVel * dt;

  const r = body.radius;
  const minX = bounds.left + r;
  const maxX = bounds.right - r;
  const minY = bounds.top + r;
  const maxY = bounds.ground - r;

  let bounced = false;
  let surface = null;
  let impactSpeed = 0;

  // Left boundary
  if (body.x < minX) {
    body.x = minX;
    impactSpeed = Math.abs(body.vx);
    body.vx = impactSpeed * config.WALL_RESTITUTION;
    body.angularVel = clamp(body.vy * config.LAUNCH_SPIN_FACTOR, -9, 9);
    bounced = impactSpeed > 30;
    surface = 'left';
  } else if (body.x > maxX) {
    // Right boundary
    body.x = maxX;
    impactSpeed = Math.abs(body.vx);
    body.vx = -impactSpeed * config.WALL_RESTITUTION;
    body.angularVel = clamp(-body.vy * config.LAUNCH_SPIN_FACTOR, -9, 9);
    bounced = impactSpeed > 30;
    surface = 'right';
  }

  // Top ceiling boundary
  if (body.y < minY) {
    body.y = minY;
    impactSpeed = Math.max(impactSpeed, Math.abs(body.vy));
    body.vy = Math.abs(body.vy) * config.WALL_RESTITUTION;
    bounced = impactSpeed > 30;
    surface = 'top';
  }

  // Ground / meadow boundary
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

    // Rolling angular velocity when touching the ground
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
    dotInterval = 0.055, // seconds between prediction dots
    maxDots = 22,
    maxBounces = 1,
    maxTime = 1.6,
  } = options;

  const sim = {
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    vx,
    vy,
    radius,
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
