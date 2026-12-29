export const SCORING = Object.freeze({
  CORRECT_DELIVERY: 100,
  WRONG_BASKET_PENALTY: -50,
  BANK_BONUS: 25,
  MOVING_BONUS: 20,
  STREAK_BONUS: 15,
  TIME_BONUS_PER_SEC: 2,
  SHOT_BONUS_PER_LEFT: 15,
});

/**
 * Consecutive-hit combo multiplier ladder:
 * 1 hit -> 1.0x | 2 -> 1.5x | 3 -> 2.0x | 4 -> 2.5x | 5+ -> 3.0x
 */
export function getComboMultiplier(streak) {
  const s = Math.max(0, Math.floor(Number(streak) || 0));
  if (s <= 1) return 1;
  return Math.min(3, 1 + (s - 1) * 0.5);
}

/**
 * Extra flat combo bonus awarded on consecutive hits (streak >= 2).
 */
export function getComboBonus(streak) {
  const s = Math.max(0, Math.floor(Number(streak) || 0));
  if (s <= 1) return 0;
  return Math.min(100, (s - 1) * 25);
}

/**
 * Adjustable difficulty & speed presets controlling basket speed,
 * obstacle movement patterns, and score multipliers.
 */
export const DIFFICULTY_PRESETS = Object.freeze({
  normal: {
    id: 'normal',
    label: '1.0×',
    name: 'Normal',
    speedMultiplier: 1.0,
    scoreMultiplier: 1.0,
    obstaclePattern: 'patrol',
  },
  fast: {
    id: 'fast',
    label: '1.35×',
    name: 'Fast',
    speedMultiplier: 1.35,
    scoreMultiplier: 1.25,
    obstaclePattern: 'wave',
  },
  turbo: {
    id: 'turbo',
    label: '1.7×',
    name: 'Turbo',
    speedMultiplier: 1.7,
    scoreMultiplier: 1.5,
    obstaclePattern: 'pulse',
  },
});

export const DIFFICULTY_ORDER = Object.freeze(['normal', 'fast', 'turbo']);

export function getDifficultyPreset(id) {
  return DIFFICULTY_PRESETS[id] ?? DIFFICULTY_PRESETS.normal;
}

/**
 * Level definitions for Fruit Flick.
 * Level 1: Fruit Garden Tutorial — stationary matching Apple & Orange baskets.
 * Level 2: Moving Fruit Factory — counter-moving conveyor rails, vertical
 *          hydraulic lift basket, dual launch decks, and smart 3-fruit spawning.
 */
export const TUTORIAL_LEVEL = Object.freeze({
  id: 'fruit-garden-tutorial',
  order: 1,
  name: 'Fruit Garden Tutorial',
  shortName: 'Garden Tutorial',
  bgKey: 'bg:orchard',
  theme: 'orchard',
  description: 'Match 5 apples & oranges into their baskets in 10 shots & 60 seconds!',
  fruitTypes: ['apple', 'orange'],
  spawnMode: 'queue',
  shotQueue: [
    'apple',
    'orange',
    'apple',
    'orange',
    'orange',
    'apple',
    'orange',
    'apple',
    'apple',
    'orange',
  ],
  maxShots: 10,
  timeLimit: 60,
  targetMatches: 5,
  targetScore: 500,
  targetAccuracy: 55,
  pointsPerMatch: SCORING.CORRECT_DELIVERY,
  wrongPenalty: SCORING.WRONG_BASKET_PENALTY,
  bankBonusPoints: SCORING.BANK_BONUS,
  movingBonusPoints: 0,
  streakBonusPoints: 0,
  timeBonusPerSecond: SCORING.TIME_BONUS_PER_SEC,
  shotBonusPerLeft: SCORING.SHOT_BONUS_PER_LEFT,
  lockedByDefault: false,
  unlockAfter: null,
  launchAnchor: { x: 205, y: 500 },
  launchPoints: [
    { id: 'pad-meadow', label: 'LAUNCH', x: 205, y: 500, style: 'slingshot' },
  ],
  challenges: [],
  baskets: [
    {
      id: 'basket-apple',
      fruitType: 'apple',
      acceptedFruits: ['apple'],
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      x: 785,
      y: 582,
      width: 196,
      height: 114,
      motion: null,
    },
    {
      id: 'basket-orange',
      fruitType: 'orange',
      acceptedFruits: ['orange'],
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      x: 1068,
      y: 582,
      width: 196,
      height: 114,
      motion: null,
    },
  ],
});

export const FACTORY_LEVEL = Object.freeze({
  id: 'moving-fruit-factory',
  order: 2,
  name: 'Moving Fruit Factory',
  shortName: 'Fruit Factory',
  bgKey: 'bg:factory',
  theme: 'factory',
  description: 'Match 5 fruits into moving baskets in 9 shots & 55 seconds!',
  fruitTypes: ['apple', 'orange', 'watermelon'],
  spawnMode: 'balanced',
  spawnWeights: {
    apple: 1.0,
    orange: 1.0,
    watermelon: 0.95,
  },
  maxShots: 9,
  timeLimit: 55,
  targetMatches: 5,
  targetScore: 550,
  targetAccuracy: 65,
  pointsPerMatch: SCORING.CORRECT_DELIVERY,
  wrongPenalty: SCORING.WRONG_BASKET_PENALTY,
  bankBonusPoints: SCORING.BANK_BONUS,
  movingBonusPoints: SCORING.MOVING_BONUS,
  streakBonusPoints: SCORING.STREAK_BONUS,
  timeBonusPerSecond: SCORING.TIME_BONUS_PER_SEC,
  shotBonusPerLeft: SCORING.SHOT_BONUS_PER_LEFT,
  lockedByDefault: false,
  unlockAfter: null,
  launchAnchor: { x: 175, y: 516 },
  launchPoints: [
    { id: 'pad-lower', label: 'DECK A', x: 175, y: 516, style: 'factory-pad' },
    { id: 'pad-upper', label: 'DECK B', x: 225, y: 342, style: 'factory-crane' },
  ],
  challenges: [
    { id: 'moving', label: 'SPEED 1.0×', color: '#facc15' },
    { id: 'pattern', label: 'PATROL', color: '#ef4444' },
    { id: 'pads', label: '2 LAUNCH DECKS', color: '#5eead4' },
    { id: 'fruits', label: '3 FRUITS', color: '#fb7185' },
  ],
  obstacles: [
    {
      id: 'factory-gate',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'GATE',
      x: 458,
      y: 356,
      width: 40,
      height: 126,
      restitution: 0.78,
      motion: {
        mode: 'linear',
        axis: 'y',
        min: 235,
        max: 492,
        speedPx: 96,
        direction: 1,
        edgeEase: 36,
        minEdgeFactor: 0.28,
      },
    },
    {
      id: 'factory-saw',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW',
      x: 745,
      y: 432,
      radius: 32,
      hitRadius: 27,
      spinSpeed: 5.2,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 575,
        max: 915,
        speedPx: 118,
        direction: -1,
        edgeEase: 40,
        minEdgeFactor: 0.28,
      },
    },
    {
      id: 'factory-rotator-swing',
      type: 'rotator',
      label: 'SWING',
      x: 356,
      y: 224,
      width: 122,
      height: 20,
      restitution: 0.84,
      rotationMode: 'swing',
      minAngle: -1.05,
      maxAngle: 1.05,
      initialAngle: 0,
      angularSpeed: 1.45,
      direction: 1,
      motion: null,
    },
  ],
  baskets: [
    {
      id: 'factory-apple',
      fruitType: 'apple',
      acceptedFruits: ['apple'],
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      x: 760,
      y: 288,
      width: 176,
      height: 104,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 585,
        max: 955,
        speedPx: 145, // configurable horizontal px/s
        direction: 1, // starts moving right
        edgeEase: 44, // smooth turnaround zone near boundaries
        minEdgeFactor: 0.25,
      },
    },
    {
      id: 'factory-orange',
      fruitType: 'orange',
      acceptedFruits: ['orange'],
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      x: 760,
      y: 576,
      width: 176,
      height: 104,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 545,
        max: 945,
        speedPx: 185, // faster counter-moving lower conveyor
        direction: -1, // starts moving left
        edgeEase: 48,
        minEdgeFactor: 0.25,
      },
    },
    {
      id: 'factory-watermelon',
      fruitType: 'watermelon',
      acceptedFruits: ['watermelon'],
      label: 'MELONS',
      accent: '#e11d48',
      badgeBg: '#ffe4e6',
      x: 1146,
      y: 410,
      width: 168,
      height: 100,
      motion: {
        mode: 'linear',
        axis: 'y',
        min: 255,
        max: 540,
        speedPx: 115,
        direction: 1,
        edgeEase: 36,
        minEdgeFactor: 0.25,
      },
    },
  ],
});

export const MARKET_LEVEL = Object.freeze({
  id: 'colorful-fruit-market',
  order: 3,
  name: 'Colorful Fruit Market',
  shortName: 'Fruit Market',
  bgKey: 'bg:market',
  theme: 'market',
  description: 'Chain combos & match 5 fruits in 8 shots & 50 seconds!',
  fruitTypes: ['apple', 'orange', 'strawberry', 'banana'],
  spawnMode: 'balanced',
  spawnWeights: {
    apple: 1.0,
    orange: 1.0,
    strawberry: 1.0,
    banana: 1.0,
  },
  maxShots: 8,
  timeLimit: 50,
  targetMatches: 5,
  targetScore: 750,
  targetAccuracy: 70,
  pointsPerMatch: SCORING.CORRECT_DELIVERY,
  wrongPenalty: SCORING.WRONG_BASKET_PENALTY,
  bankBonusPoints: SCORING.BANK_BONUS,
  movingBonusPoints: SCORING.MOVING_BONUS,
  streakBonusPoints: SCORING.STREAK_BONUS,
  timeBonusPerSecond: SCORING.TIME_BONUS_PER_SEC,
  shotBonusPerLeft: SCORING.SHOT_BONUS_PER_LEFT,
  lockedByDefault: true,
  unlockAfter: 'moving-fruit-factory',
  launchAnchor: { x: 640, y: 522 },
  launchPoints: [
    { id: 'market-center', label: 'PLAZA', x: 640, y: 522, style: 'market-stand' },
  ],
  challenges: [
    { id: 'direction', label: 'LEFT & RIGHT', color: '#ec4899' },
    { id: 'stalls', label: '4 STALLS', color: '#facc15' },
    { id: 'fruits', label: '4 FRUITS', color: '#4ade80' },
  ],
  obstacles: [
    {
      id: 'market-cart-sign',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'SIGN',
      x: 640,
      y: 268,
      width: 36,
      height: 112,
      restitution: 0.8,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 485,
        max: 795,
        speedPx: 98,
        direction: 1,
        edgeEase: 36,
        minEdgeFactor: 0.28,
      },
    },
  ],
  baskets: [
    {
      id: 'market-apple',
      fruitType: 'apple',
      acceptedFruits: ['apple'],
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      awningColor: '#ef4444',
      x: 196,
      y: 300,
      width: 162,
      height: 96,
      stall: true,
      motion: null,
    },
    {
      id: 'market-orange',
      fruitType: 'orange',
      acceptedFruits: ['orange'],
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      awningColor: '#f97316',
      x: 244,
      y: 540,
      width: 162,
      height: 96,
      stall: true,
      motion: null,
    },
    {
      id: 'market-strawberry',
      fruitType: 'strawberry',
      acceptedFruits: ['strawberry'],
      label: 'BERRIES',
      accent: '#e11d48',
      badgeBg: '#ffe4e6',
      awningColor: '#f43f5e',
      x: 1084,
      y: 300,
      width: 162,
      height: 96,
      stall: true,
      motion: null,
    },
    {
      id: 'market-banana',
      fruitType: 'banana',
      acceptedFruits: ['banana'],
      label: 'BANANAS',
      accent: '#eab308',
      badgeBg: '#fef9c3',
      awningColor: '#eab308',
      x: 1036,
      y: 540,
      width: 162,
      height: 96,
      stall: true,
      motion: null,
    },
  ],
});

export const DANGER_FACTORY_LEVEL = Object.freeze({
  id: 'dangerous-fruit-factory',
  order: 4,
  name: 'Dangerous Fruit Factory',
  shortName: 'Danger Factory',
  bgKey: 'bg:danger',
  theme: 'danger',
  description: 'Small baskets, 3 launch decks & 6 barriers! Match 4 in 7 shots & 45s.',
  fruitTypes: ['apple', 'orange', 'strawberry'],
  spawnMode: 'balanced',
  spawnWeights: {
    apple: 1.0,
    orange: 1.0,
    strawberry: 1.0,
  },
  maxShots: 7,
  timeLimit: 45,
  targetMatches: 4,
  targetScore: 700,
  targetAccuracy: 70,
  pointsPerMatch: SCORING.CORRECT_DELIVERY,
  wrongPenalty: SCORING.WRONG_BASKET_PENALTY,
  bankBonusPoints: 40,
  movingBonusPoints: 35,
  streakBonusPoints: 20,
  timeBonusPerSecond: SCORING.TIME_BONUS_PER_SEC,
  shotBonusPerLeft: SCORING.SHOT_BONUS_PER_LEFT,
  lockedByDefault: true,
  unlockAfter: 'colorful-fruit-market',
  launchAnchor: { x: 152, y: 540 },
  launchPoints: [
    { id: 'forge-low', label: 'FORGE A', x: 152, y: 540, style: 'factory-pad' },
    { id: 'forge-high', label: 'FORGE B', x: 190, y: 290, style: 'factory-crane' },
    { id: 'forge-mid', label: 'FORGE C', x: 140, y: 418, style: 'factory-pad' },
  ],
  challenges: [
    { id: 'small', label: 'SMALL TARGETS', color: '#fb923c' },
    { id: 'moving', label: 'SPEED 1.0×', color: '#facc15' },
    { id: 'barriers', label: '6 OBSTACLES', color: '#ef4444' },
    { id: 'pads', label: 'FORGE 1/3', color: '#5eead4' },
  ],
  obstacles: [
    {
      id: 'danger-gate-upper',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'GATE 1',
      x: 420,
      y: 292,
      width: 34,
      height: 102,
      restitution: 0.82,
      motion: {
        mode: 'linear',
        pattern: 'pulse',
        axis: 'y',
        min: 225,
        max: 365,
        speedPx: 126,
        direction: 1,
        edgeEase: 30,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-gate-lower',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'GATE 2',
      x: 495,
      y: 496,
      width: 34,
      height: 92,
      restitution: 0.82,
      motion: {
        mode: 'linear',
        pattern: 'wave',
        axis: 'y',
        min: 445,
        max: 545,
        speedPx: 112,
        direction: -1,
        edgeEase: 28,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-gate-zigzag',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'ZIGZAG',
      x: 320,
      y: 165,
      width: 30,
      height: 68,
      restitution: 0.84,
      motion: {
        pattern: 'zigzag',
        minX: 278,
        maxX: 364,
        minY: 120,
        maxY: 214,
        speedX: 94,
        speedY: 74,
        dirX: 1,
        dirY: 1,
      },
    },
    {
      id: 'danger-saw-mid',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW 1',
      x: 745,
      y: 418,
      radius: 30,
      hitRadius: 25,
      spinSpeed: 7.6,
      motion: {
        mode: 'linear',
        pattern: 'patrol',
        axis: 'x',
        min: 580,
        max: 915,
        speedPx: 176,
        direction: 1,
        edgeEase: 34,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-saw-right',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW 2',
      x: 1030,
      y: 405,
      radius: 26,
      hitRadius: 22,
      spinSpeed: -8.2,
      motion: {
        mode: 'linear',
        pattern: 'pulse',
        axis: 'y',
        min: 315,
        max: 495,
        speedPx: 140,
        direction: -1,
        edgeEase: 30,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-rotator-mid',
      type: 'rotator',
      label: 'SPINNER',
      x: 322,
      y: 416,
      width: 124,
      height: 20,
      restitution: 0.86,
      rotationMode: 'continuous',
      initialAngle: 0.3,
      angularSpeed: 2.05,
      direction: 1,
      motion: null,
    },
  ],
  baskets: [
    {
      id: 'danger-apple',
      fruitType: 'apple',
      acceptedFruits: ['apple'],
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      x: 735,
      y: 256,
      width: 126,
      height: 78,
      mouthScale: 0.42, // ~105.8px fair catch mouth for 76px apple
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 560,
        max: 910,
        speedPx: 205,
        direction: 1,
        edgeEase: 34,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-orange',
      fruitType: 'orange',
      acceptedFruits: ['orange'],
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      x: 735,
      y: 578,
      width: 126,
      height: 78,
      mouthScale: 0.42, // ~105.8px fair catch mouth for 78px orange
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 525,
        max: 925,
        speedPx: 230,
        direction: -1,
        edgeEase: 34,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'danger-strawberry',
      fruitType: 'strawberry',
      acceptedFruits: ['strawberry'],
      label: 'BERRIES',
      accent: '#e11d48',
      badgeBg: '#ffe4e6',
      x: 1152,
      y: 390,
      width: 124,
      height: 76,
      mouthScale: 0.42, // ~104.2px fair catch mouth for 70px strawberry
      motion: {
        mode: 'linear',
        axis: 'y',
        min: 240,
        max: 536,
        speedPx: 172,
        direction: 1,
        edgeEase: 30,
        minEdgeFactor: 0.3,
      },
    },
  ],
});

export const ROYAL_ORCHARD_LEVEL = Object.freeze({
  id: 'royal-orchard',
  order: 5,
  name: 'Royal Ultimate Arena',
  shortName: 'Ultimate',
  bgKey: 'bg:royal',
  theme: 'royal',
  description: 'Hit golden bonus rings & match all 4 fruits across the royal terrace!',
  fruitTypes: ['apple', 'orange', 'strawberry', 'banana'],
  spawnMode: 'balanced',
  spawnWeights: {
    apple: 1.0,
    orange: 1.0,
    strawberry: 1.0,
    banana: 1.0,
  },
  maxShots: 8,
  timeLimit: 60,
  targetMatches: 5,
  targetScore: 1050,
  targetAccuracy: 70,
  specialShotIndices: [2, 5],
  specialBonusPoints: 150,
  pointsPerMatch: SCORING.CORRECT_DELIVERY,
  wrongPenalty: SCORING.WRONG_BASKET_PENALTY,
  bankBonusPoints: 45,
  movingBonusPoints: 40,
  streakBonusPoints: 25,
  timeBonusPerSecond: SCORING.TIME_BONUS_PER_SEC,
  shotBonusPerLeft: 25,
  lockedByDefault: true,
  unlockAfter: 'dangerous-fruit-factory',
  launchAnchor: { x: 640, y: 530 },
  launchPoints: [
    { id: 'royal-center', label: 'ROYAL PAD', x: 640, y: 530, style: 'market-stand' },
  ],
  challenges: [
    { id: 'direction', label: 'LEFT & RIGHT', color: '#facc15' },
    { id: 'moving', label: 'SPEED 1.0×', color: '#5eead4' },
    { id: 'rings', label: 'BONUS RINGS', color: '#fde047' },
    { id: 'fruits', label: '4 FRUITS', color: '#f472b6' },
  ],
  bonusTargets: [
    { id: 'ring-left', x: 425, y: 395, radius: 34, points: 150, label: '+150!' },
    { id: 'ring-right', x: 855, y: 395, radius: 34, points: 150, label: '+150!' },
    { id: 'ring-crown', x: 640, y: 122, radius: 32, points: 150, label: '+150!' },
  ],
  obstacles: [
    {
      id: 'royal-sign',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'CROWN GATE',
      x: 640,
      y: 196,
      width: 34,
      height: 100,
      restitution: 0.84,
      motion: {
        mode: 'linear',
        pattern: 'wave',
        axis: 'x',
        min: 500,
        max: 780,
        speedPx: 124,
        direction: 1,
        edgeEase: 32,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'royal-spinner',
      type: 'rotator',
      label: 'CROWN',
      x: 640,
      y: 342,
      width: 118,
      height: 18,
      restitution: 0.86,
      rotationMode: 'continuous',
      initialAngle: 0,
      angularSpeed: 1.8,
      direction: -1,
      motion: null,
    },
    {
      id: 'royal-saw-left',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW L',
      x: 305,
      y: 422,
      radius: 24,
      hitRadius: 20,
      spinSpeed: 6.6,
      motion: null,
    },
    {
      id: 'royal-saw-right',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW R',
      x: 975,
      y: 422,
      radius: 24,
      hitRadius: 20,
      spinSpeed: -6.6,
      motion: null,
    },
  ],
  baskets: [
    {
      id: 'royal-apple',
      fruitType: 'apple',
      acceptedFruits: ['apple'],
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      x: 185,
      y: 480,
      width: 142,
      height: 84,
      mouthScale: 0.41,
      motion: null,
    },
    {
      id: 'royal-orange',
      fruitType: 'orange',
      acceptedFruits: ['orange'],
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      x: 365,
      y: 250,
      width: 142,
      height: 84,
      mouthScale: 0.41,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 270,
        max: 430,
        speedPx: 92,
        direction: 1,
        edgeEase: 28,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'royal-strawberry',
      fruitType: 'strawberry',
      acceptedFruits: ['strawberry'],
      label: 'BERRIES',
      accent: '#e11d48',
      badgeBg: '#ffe4e6',
      x: 915,
      y: 250,
      width: 142,
      height: 84,
      mouthScale: 0.41,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 850,
        max: 1010,
        speedPx: 92,
        direction: -1,
        edgeEase: 28,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'royal-banana',
      fruitType: 'banana',
      acceptedFruits: ['banana'],
      label: 'BANANAS',
      accent: '#eab308',
      badgeBg: '#fef9c3',
      x: 1095,
      y: 480,
      width: 142,
      height: 84,
      mouthScale: 0.41,
      motion: null,
    },
  ],
});

export const LEVELS = Object.freeze([
  TUTORIAL_LEVEL,
  FACTORY_LEVEL,
  MARKET_LEVEL,
  DANGER_FACTORY_LEVEL,
  ROYAL_ORCHARD_LEVEL,
]);

/**
 * Evaluates a level's objectives and returns checklist rows + 0–3 star reward.
 */
export function evaluateLevelObjectives(level, stats) {
  const matches = Number(stats.matches) || 0;
  const score = Number(stats.score) || 0;
  const accuracyPct = Number(stats.accuracyPct) || 0;

  const targetMatches = level.targetMatches ?? 5;
  const targetScore = level.targetScore ?? 50;
  const targetAccuracy = level.targetAccuracy ?? 60;

  const goalMet = matches >= targetMatches;
  const scoreMet = score >= targetScore;
  const accuracyMet = accuracyPct >= targetAccuracy;

  const objectives = [
    {
      id: 'matches',
      label: `Match ${targetMatches} fruits`,
      current: `${matches}/${targetMatches}`,
      met: goalMet,
      required: true,
    },
    {
      id: 'score',
      label: `Score ${targetScore}+ pts`,
      current: `${score}/${targetScore}`,
      met: scoreMet,
      required: false,
    },
    {
      id: 'accuracy',
      label: `Accuracy ${targetAccuracy}%+`,
      current: `${accuracyPct}%/${targetAccuracy}%`,
      met: accuracyMet,
      required: false,
    },
  ];

  let stars = 0;
  if (goalMet) {
    stars = 1;
    if (scoreMet && accuracyMet) {
      stars = 3;
    } else if (scoreMet || accuracyMet) {
      stars = 2;
    }
  }

  return {
    objectives,
    stars,
    goalMet,
    scoreMet,
    accuracyMet,
  };
}

export function getLevelById(id) {
  return LEVELS.find((lvl) => lvl.id === id) ?? TUTORIAL_LEVEL;
}

export function getNextLevel(currentId) {
  const idx = LEVELS.findIndex((lvl) => lvl.id === currentId);
  if (idx < 0 || idx + 1 >= LEVELS.length) return null;
  return LEVELS[idx + 1];
}

/**
 * Generates the fruit queue for a level run.
 * - 'queue' mode returns the level's exact ordered shotQueue.
 * - 'balanced' mode generates a fresh randomized queue that guarantees
 *   every basket's fruit appears multiple times and prevents back-to-back repeats.
 */
export function buildShotQueue(level) {
  if (level.spawnMode === 'queue' && Array.isArray(level.shotQueue) && level.shotQueue.length > 0) {
    return [...level.shotQueue];
  }

  const types = level.fruitTypes || ['apple', 'orange'];
  const count = level.maxShots || 10;
  const weights = level.spawnWeights || {};
  const queue = [];
  const counts = Object.fromEntries(types.map((t) => [t, 0]));
  const minEach = Math.min(2, Math.floor(count / types.length));

  while (queue.length < count) {
    const prev = queue.length > 0 ? queue[queue.length - 1] : null;
    const remainingSlots = count - queue.length;
    const needy = types.filter((t) => counts[t] < minEach && t !== prev);

    let pool;
    if (needy.length > 0 && remainingSlots <= types.reduce((s, t) => s + Math.max(0, minEach - counts[t]), 0) + 1) {
      pool = needy;
    } else {
      const nonRepeat = types.filter((t) => t !== prev);
      pool = nonRepeat.length > 0 ? nonRepeat : types;
    }

    let totalW = 0;
    for (const t of pool) {
      const base = weights[t] ?? 1;
      const balanceBoost = 1 / (1 + counts[t] * 0.45);
      totalW += base * balanceBoost;
    }

    let roll = Math.random() * totalW;
    let pick = pool[0];
    for (const t of pool) {
      const base = weights[t] ?? 1;
      const balanceBoost = 1 / (1 + counts[t] * 0.45);
      roll -= base * balanceBoost;
      if (roll <= 0) {
        pick = t;
        break;
      }
    }

    queue.push(pick);
    counts[pick] += 1;
  }

  return queue;
}

/**
 * Returns the fruit key for a 0-based shot index in a level/queue.
 */
export function getShotFruit(level, shotIndex, activeQueue = null) {
  const source = Array.isArray(activeQueue) && activeQueue.length > 0 ? activeQueue : level.shotQueue;
  if (Array.isArray(source) && source.length > 0) {
    return source[shotIndex % source.length];
  }
  const pool = level.fruitTypes || ['apple', 'orange'];
  return pool[shotIndex % pool.length];
}
