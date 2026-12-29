import appleUrl from '../../assets/images/fruits/apple.svg';
import bananaUrl from '../../assets/images/fruits/banana.svg';
import grapeUrl from '../../assets/images/fruits/grape.svg';
import orangeUrl from '../../assets/images/fruits/orange.svg';
import strawberryUrl from '../../assets/images/fruits/strawberry.svg';
import watermelonUrl from '../../assets/images/fruits/watermelon.svg';
import basketBackUrl from '../../assets/images/basket/basket-back.svg';
import basketFrontUrl from '../../assets/images/basket/basket-front.svg';
import basketAppleBackUrl from '../../assets/images/basket/basket-apple-back.svg';
import basketAppleFrontUrl from '../../assets/images/basket/basket-apple-front.svg';
import basketOrangeBackUrl from '../../assets/images/basket/basket-orange-back.svg';
import basketOrangeFrontUrl from '../../assets/images/basket/basket-orange-front.svg';
import basketStrawberryBackUrl from '../../assets/images/basket/basket-strawberry-back.svg';
import basketStrawberryFrontUrl from '../../assets/images/basket/basket-strawberry-front.svg';
import basketBananaBackUrl from '../../assets/images/basket/basket-banana-back.svg';
import basketBananaFrontUrl from '../../assets/images/basket/basket-banana-front.svg';
import orchardBgUrl from '../../assets/images/backgrounds/orchard-bg.svg';
import factoryBgUrl from '../../assets/images/backgrounds/factory-bg.svg';
import marketBgUrl from '../../assets/images/backgrounds/market-bg.svg';
import dangerBgUrl from '../../assets/images/backgrounds/danger-factory-bg.svg';
import royalBgUrl from '../../assets/images/backgrounds/royal-arena-bg.svg';
import bumperGateUrl from '../../assets/images/obstacles/bumper-gate.svg';
import sawHazardUrl from '../../assets/images/obstacles/saw-hazard.svg';

/**
 * Consistent color palette & outline tokens shared across sprites and canvas FX.
 */
export const CARTOON_PALETTE = Object.freeze({
  outline: '#3d1f0e',
  cream: '#fff9eb',
  sun: '#facc15',
  orange: '#fb923c',
  leaf: '#22c55e',
  shadow: 'rgba(61, 31, 14, 0.28)',
});

/**
 * Reusable fruit catalog mapping keys to sprites, colors, unique physics
 * traits (gravityScale, airDrag, restitution, spinFactor), and scoring metadata.
 */
export const FRUIT_DEFS = Object.freeze({
  apple: {
    key: 'apple',
    label: 'Apple',
    shortLabel: 'APPLES',
    trait: 'CLASSIC',
    spriteKey: 'fruit:apple',
    src: appleUrl,
    points: 10,
    radius: 38,
    accentColor: '#ef4444',
    badgeBg: '#fee2e2',
    juiceColor: '#ff5c5c',
    sparkleColor: '#fecaca',
    weight: 1.0,
    gravityScale: 1.0,
    airDrag: 0.12,
    restitution: 0.64,
    spinFactor: 0.0085,
  },
  orange: {
    key: 'orange',
    label: 'Orange',
    shortLabel: 'ORANGES',
    trait: 'BOUNCY',
    spriteKey: 'fruit:orange',
    src: orangeUrl,
    points: 10,
    radius: 39,
    accentColor: '#f97316',
    badgeBg: '#ffedd5',
    juiceColor: '#fb923c',
    sparkleColor: '#fed7aa',
    weight: 1.12,
    gravityScale: 1.08,
    airDrag: 0.1,
    restitution: 0.72,
    spinFactor: 0.0095,
  },
  strawberry: {
    key: 'strawberry',
    label: 'Strawberry',
    shortLabel: 'BERRIES',
    trait: 'LIGHT',
    spriteKey: 'fruit:strawberry',
    src: strawberryUrl,
    points: 14,
    radius: 35,
    accentColor: '#e11d48',
    badgeBg: '#ffe4e6',
    juiceColor: '#f43f5e',
    sparkleColor: '#fda4af',
    weight: 0.84,
    gravityScale: 0.88,
    airDrag: 0.15,
    restitution: 0.56,
    spinFactor: 0.011,
  },
  banana: {
    key: 'banana',
    label: 'Banana',
    shortLabel: 'BANANAS',
    trait: 'SPIN',
    spriteKey: 'fruit:banana',
    src: bananaUrl,
    points: 12,
    radius: 38,
    accentColor: '#eab308',
    badgeBg: '#fef9c3',
    juiceColor: '#facc15',
    sparkleColor: '#fef08a',
    weight: 0.92,
    gravityScale: 0.95,
    airDrag: 0.11,
    restitution: 0.6,
    spinFactor: 0.0125,
  },
  watermelon: {
    key: 'watermelon',
    label: 'Watermelon',
    shortLabel: 'MELONS',
    trait: 'HEAVY',
    spriteKey: 'fruit:watermelon',
    src: watermelonUrl,
    points: 15,
    radius: 42,
    accentColor: '#e11d48',
    badgeBg: '#ffe4e6',
    juiceColor: '#f43f5e',
    sparkleColor: '#fbcfe8',
    weight: 1.24,
    gravityScale: 1.14,
    airDrag: 0.08,
    restitution: 0.54,
    spinFactor: 0.007,
  },
  grape: {
    key: 'grape',
    label: 'Grape',
    shortLabel: 'GRAPES',
    trait: 'FLOATY',
    spriteKey: 'fruit:grape',
    src: grapeUrl,
    points: 12,
    radius: 38,
    accentColor: '#9333ea',
    badgeBg: '#f3e8ff',
    juiceColor: '#a855f7',
    sparkleColor: '#e9d5ff',
    weight: 0.86,
    gravityScale: 0.9,
    airDrag: 0.14,
    restitution: 0.58,
    spinFactor: 0.01,
  },
});

export const CORE_FRUIT_KEYS = Object.freeze(['apple', 'orange', 'strawberry', 'banana']);
export const FRUIT_KEYS = Object.freeze(Object.keys(FRUIT_DEFS));

/**
 * Normalizes a fruit identifier string for reliable type comparisons.
 */
export function normalizeFruitType(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

/**
 * Returns the full definition for a fruit key, falling back safely to apple.
 */
export function getFruitDef(fruitKey) {
  const key = normalizeFruitType(fruitKey);
  return FRUIT_DEFS[key] ?? FRUIT_DEFS.apple;
}

/**
 * Strictly checks whether a fruit type matches a target basket's expected fruit type.
 */
export function isFruitMatch(fruitType, basketFruitType) {
  const a = normalizeFruitType(fruitType);
  const b = normalizeFruitType(basketFruitType);
  return a.length > 0 && b.length > 0 && a === b;
}

/**
 * Strictly validates whether a basket may accept a given fruit.
 * Checks `basket.acceptedFruits` (if explicitly configured) or falls back
 * to `[basket.fruitType]`. Each basket accepts ONLY its assigned fruit(s).
 */
export function validateBasketDelivery(fruitType, basket) {
  const actual = normalizeFruitType(fruitType);
  const assignedList =
    Array.isArray(basket?.acceptedFruits) && basket.acceptedFruits.length > 0
      ? basket.acceptedFruits.map(normalizeFruitType).filter(Boolean)
      : [normalizeFruitType(basket?.fruitType)].filter(Boolean);

  const accepted = actual.length > 0 && assignedList.includes(actual);
  return {
    accepted,
    actualType: actual,
    expectedTypes: assignedList,
    expectedLabel: basket?.label ?? (assignedList[0] ? getFruitDef(assignedList[0]).shortLabel : 'MATCHING FRUIT'),
    reason: accepted ? 'match' : 'mismatch',
  };
}

export const SPRITE_MANIFEST = Object.freeze({
  'fruit:apple': appleUrl,
  'fruit:orange': orangeUrl,
  'fruit:watermelon': watermelonUrl,
  'fruit:banana': bananaUrl,
  'fruit:strawberry': strawberryUrl,
  'fruit:grape': grapeUrl,
  'basket:back': basketBackUrl,
  'basket:front': basketFrontUrl,
  'basket:apple:back': basketAppleBackUrl,
  'basket:apple:front': basketAppleFrontUrl,
  'basket:orange:back': basketOrangeBackUrl,
  'basket:orange:front': basketOrangeFrontUrl,
  'basket:strawberry:back': basketStrawberryBackUrl,
  'basket:strawberry:front': basketStrawberryFrontUrl,
  'basket:banana:back': basketBananaBackUrl,
  'basket:banana:front': basketBananaFrontUrl,
  'bg:orchard': orchardBgUrl,
  'bg:factory': factoryBgUrl,
  'bg:market': marketBgUrl,
  'bg:danger': dangerBgUrl,
  'bg:royal': royalBgUrl,
  'obs:barrier': bumperGateUrl,
  'obs:hazard': sawHazardUrl,
});

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite: ${src}`));
    img.src = src;
  });
}

/**
 * Preloads and caches SVG/raster sprites for fast Canvas 2D rendering.
 */
export class AssetManager {
  constructor(manifest = SPRITE_MANIFEST) {
    this.manifest = manifest;
    this.images = new Map();
    this.loadedCount = 0;
    this.totalCount = Object.keys(manifest).length;
    this.ready = false;
    this.loadPromise = null;
  }

  get progress() {
    if (this.totalCount === 0) return 1;
    return this.loadedCount / this.totalCount;
  }

  preload(onProgress) {
    if (this.loadPromise) return this.loadPromise;

    const entries = Object.entries(this.manifest);
    this.totalCount = entries.length;
    this.loadedCount = 0;

    this.loadPromise = Promise.all(
      entries.map(async ([key, src]) => {
        try {
          const img = await loadImage(src);
          this.images.set(key, img);
        } catch (err) {
          console.warn(err.message);
        } finally {
          this.loadedCount += 1;
          onProgress?.(this.progress, this.loadedCount, this.totalCount);
        }
      })
    ).then(() => {
      this.ready = true;
      return this;
    });

    return this.loadPromise;
  }

  get(key) {
    return this.images.get(key) ?? null;
  }

  getFruit(fruitKey) {
    const def = getFruitDef(fruitKey);
    return {
      def,
      image: this.get(def.spriteKey),
    };
  }

  getBasketSprites(fruitType) {
    const key = normalizeFruitType(fruitType);
    const back = this.get(`basket:${key}:back`) ?? this.get('basket:back');
    const front = this.get(`basket:${key}:front`) ?? this.get('basket:front');
    return { back, front };
  }
}

/**
 * Reusable sprite drawing helper with center anchoring, squash/stretch,
 * rotation, flipping, alpha, and optional cartoon drop shadow.
 */
export function drawSprite(ctx, img, x, y, options = {}) {
  if (!img) return false;

  const {
    width = img.naturalWidth || 128,
    height = img.naturalHeight || 128,
    anchorX = 0.5,
    anchorY = 0.5,
    scaleX = 1,
    scaleY = 1,
    rotation = 0,
    alpha = 1,
    flipX = false,
    shadow = false,
    shadowColor = CARTOON_PALETTE.shadow,
    shadowBlur = 10,
    shadowOffsetY = 6,
  } = options;

  ctx.save();
  ctx.translate(x, y);
  if (rotation !== 0) ctx.rotate(rotation);
  ctx.scale(flipX ? -scaleX : scaleX, scaleY);
  ctx.globalAlpha *= alpha;

  if (shadow) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = shadowOffsetY;
  }

  ctx.drawImage(img, -width * anchorX, -height * anchorY, width, height);
  ctx.restore();
  return true;
}

/**
 * Draws an image to fill a target rectangle preserving aspect ratio (CSS "cover").
 */
export function drawCoverImage(ctx, img, destX, destY, destW, destH) {
  if (!img) return false;

  const srcW = img.naturalWidth || 1280;
  const srcH = img.naturalHeight || 720;
  const srcAspect = srcW / srcH;
  const destAspect = destW / destH;

  let drawW = destW;
  let drawH = destH;
  let drawX = destX;
  let drawY = destY;

  if (destAspect > srcAspect) {
    drawH = destW / srcAspect;
    drawY = destY - (drawH - destH) * 0.5;
  } else {
    drawW = destH * srcAspect;
    drawX = destX - (drawW - destW) * 0.5;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  return true;
}
