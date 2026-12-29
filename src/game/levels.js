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
  targetScore: 50,
  targetAccuracy: 55,
  pointsPerMatch: 10,
  bankBonusPoints: 5,
  movingBonusPoints: 0,
  streakBonusPoints: 0,
  timeBonusPerSecond: 1,
  shotBonusPerLeft: 5,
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
  targetScore: 120,
  targetAccuracy: 65,
  pointsPerMatch: 15,
  bankBonusPoints: 10,
  movingBonusPoints: 5,
  streakBonusPoints: 5,
  timeBonusPerSecond: 1,
  shotBonusPerLeft: 5,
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
  ],
  baskets: [
    {
      id: 'factory-apple',
      fruitType: 'apple',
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

export const STARLIGHT_LEVEL = Object.freeze({
  id: 'starlight-orchard',
  order: 3,
  name: 'Starlight Orchard',
  shortName: 'Level 3',
  bgKey: 'bg:factory',
  theme: 'starlight',
  description: 'Match 6 fruits in 8 shots & 50 seconds under turbo factory hazards!',
  fruitTypes: ['apple', 'orange', 'watermelon'],
  spawnMode: 'balanced',
  spawnWeights: {
    apple: 1.0,
    orange: 1.0,
    watermelon: 1.0,
  },
  maxShots: 8,
  timeLimit: 50,
  targetMatches: 6,
  targetScore: 165,
  targetAccuracy: 75,
  pointsPerMatch: 20,
  bankBonusPoints: 12,
  movingBonusPoints: 8,
  streakBonusPoints: 6,
  timeBonusPerSecond: 1,
  shotBonusPerLeft: 6,
  lockedByDefault: true,
  unlockAfter: 'moving-fruit-factory',
  launchAnchor: { x: 175, y: 516 },
  launchPoints: [
    { id: 'star-lower', label: 'DECK A', x: 175, y: 516, style: 'factory-pad' },
    { id: 'star-upper', label: 'DECK B', x: 225, y: 316, style: 'factory-crane' },
  ],
  challenges: [
    { id: 'moving', label: 'SPEED 1.0×', color: '#c084fc' },
    { id: 'pattern', label: 'PULSE', color: '#f472b6' },
    { id: 'pads', label: '2 LAUNCH DECKS', color: '#5eead4' },
    { id: 'fruits', label: '3 FRUITS', color: '#fb7185' },
  ],
  obstacles: [
    {
      id: 'star-gate',
      type: 'barrier',
      spriteKey: 'obs:barrier',
      label: 'GATE',
      x: 452,
      y: 356,
      width: 40,
      height: 132,
      restitution: 0.82,
      motion: {
        mode: 'linear',
        axis: 'y',
        min: 220,
        max: 496,
        speedPx: 128,
        direction: 1,
        edgeEase: 32,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'star-saw',
      type: 'hazard',
      spriteKey: 'obs:hazard',
      label: 'SAW',
      x: 760,
      y: 432,
      radius: 32,
      hitRadius: 27,
      spinSpeed: 6.4,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 560,
        max: 930,
        speedPx: 152,
        direction: -1,
        edgeEase: 34,
        minEdgeFactor: 0.3,
      },
    },
  ],
  baskets: [
    {
      id: 'star-apple',
      fruitType: 'apple',
      label: 'APPLES',
      accent: '#ef4444',
      badgeBg: '#fee2e2',
      x: 760,
      y: 282,
      width: 170,
      height: 100,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 575,
        max: 955,
        speedPx: 175,
        direction: 1,
        edgeEase: 36,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'star-orange',
      fruitType: 'orange',
      label: 'ORANGES',
      accent: '#f97316',
      badgeBg: '#ffedd5',
      x: 760,
      y: 578,
      width: 170,
      height: 100,
      motion: {
        mode: 'linear',
        axis: 'x',
        min: 540,
        max: 945,
        speedPx: 210,
        direction: -1,
        edgeEase: 36,
        minEdgeFactor: 0.3,
      },
    },
    {
      id: 'star-watermelon',
      fruitType: 'watermelon',
      label: 'MELONS',
      accent: '#e11d48',
      badgeBg: '#ffe4e6',
      x: 1146,
      y: 410,
      width: 164,
      height: 98,
      motion: {
        mode: 'linear',
        axis: 'y',
        min: 245,
        max: 542,
        speedPx: 145,
        direction: 1,
        edgeEase: 32,
        minEdgeFactor: 0.3,
      },
    },
  ],
});

export const LEVELS = Object.freeze([TUTORIAL_LEVEL, FACTORY_LEVEL, STARLIGHT_LEVEL]);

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
