/**
 * Level definitions for Fruit Flick.
 * Start with the Fruit Garden Tutorial featuring apples, oranges,
 * two stationary matching baskets, 10 shots, and a 60-second timer.
 */
export const TUTORIAL_LEVEL = Object.freeze({
  id: 'fruit-garden-tutorial',
  name: 'Fruit Garden Tutorial',
  description: 'Match 5 fruits into their matching baskets!',
  fruitTypes: ['apple', 'orange'],
  // Balanced 10-shot queue: 5 apples and 5 oranges in an engaging order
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
  timeLimit: 60, // seconds
  targetMatches: 5,
  pointsPerMatch: 10,
  bankBonusPoints: 5,
  timeBonusPerSecond: 1,
  shotBonusPerLeft: 5,
  launchAnchor: { x: 205, y: 500 },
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
    },
  ],
});

/**
 * Returns the fruit key for a 0-based shot index in a level.
 */
export function getShotFruit(level, shotIndex) {
  if (Array.isArray(level.shotQueue) && level.shotQueue.length > 0) {
    return level.shotQueue[shotIndex % level.shotQueue.length];
  }
  const pool = level.fruitTypes || ['apple', 'orange'];
  return pool[shotIndex % pool.length];
}
