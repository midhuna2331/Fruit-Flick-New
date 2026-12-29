import appleUrl from '../../assets/images/fruits/apple.svg';
import bananaUrl from '../../assets/images/fruits/banana.svg';
import grapeUrl from '../../assets/images/fruits/grape.svg';
import orangeUrl from '../../assets/images/fruits/orange.svg';
import strawberryUrl from '../../assets/images/fruits/strawberry.svg';
import watermelonUrl from '../../assets/images/fruits/watermelon.svg';
import basketBackUrl from '../../assets/images/basket/basket-back.svg';
import basketFrontUrl from '../../assets/images/basket/basket-front.svg';
import orchardBgUrl from '../../assets/images/backgrounds/orchard-bg.svg';
import factoryBgUrl from '../../assets/images/backgrounds/factory-bg.svg';
import marketBgUrl from '../../assets/images/backgrounds/market-bg.svg';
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
 * Reusable fruit catalog mapping keys to sprites, juice colors, and gameplay metadata.
 */
export const FRUIT_DEFS = Object.freeze({
  apple: {
    key: 'apple',
    label: 'Apple',
    spriteKey: 'fruit:apple',
    src: appleUrl,
    points: 1,
    radius: 38,
    juiceColor: '#ff5c5c',
    sparkleColor: '#fecaca',
  },
  orange: {
    key: 'orange',
    label: 'Orange',
    spriteKey: 'fruit:orange',
    src: orangeUrl,
    points: 1,
    radius: 38,
    juiceColor: '#fb923c',
    sparkleColor: '#fed7aa',
  },
  watermelon: {
    key: 'watermelon',
    label: 'Watermelon',
    spriteKey: 'fruit:watermelon',
    src: watermelonUrl,
    points: 2,
    radius: 42,
    juiceColor: '#f43f5e',
    sparkleColor: '#fbcfe8',
  },
  banana: {
    key: 'banana',
    label: 'Banana',
    spriteKey: 'fruit:banana',
    src: bananaUrl,
    points: 1,
    radius: 38,
    juiceColor: '#facc15',
    sparkleColor: '#fef08a',
  },
  strawberry: {
    key: 'strawberry',
    label: 'Strawberry',
    spriteKey: 'fruit:strawberry',
    src: strawberryUrl,
    points: 2,
    radius: 36,
    juiceColor: '#f43f5e',
    sparkleColor: '#fda4af',
  },
  grape: {
    key: 'grape',
    label: 'Grape',
    spriteKey: 'fruit:grape',
    src: grapeUrl,
    points: 2,
    radius: 38,
    juiceColor: '#a855f7',
    sparkleColor: '#e9d5ff',
  },
});

export const FRUIT_KEYS = Object.freeze(Object.keys(FRUIT_DEFS));

export const SPRITE_MANIFEST = Object.freeze({
  'fruit:apple': appleUrl,
  'fruit:orange': orangeUrl,
  'fruit:watermelon': watermelonUrl,
  'fruit:banana': bananaUrl,
  'fruit:strawberry': strawberryUrl,
  'fruit:grape': grapeUrl,
  'basket:back': basketBackUrl,
  'basket:front': basketFrontUrl,
  'bg:orchard': orchardBgUrl,
  'bg:factory': factoryBgUrl,
  'bg:market': marketBgUrl,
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
    const def = FRUIT_DEFS[fruitKey] ?? FRUIT_DEFS.orange;
    return {
      def,
      image: this.get(def.spriteKey),
    };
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
