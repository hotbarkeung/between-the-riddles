import type { Difficulty, OptionId } from '../types.ts';

/**
 * Simple deterministic PRNG seeded from a riddle ID so simulated solo crowd
 * baselines remain stable across renders and reloads.
 */
function seededUnit(seed: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Generates realistic solo/demo baseline vote counts for a riddle.
 * Explicitly NOT presented as live multi-user community telemetry.
 */
export function generateSimulatedBaseVotes(
  riddleId: string,
  difficulty: Difficulty,
  correctIndex: number
): [number, number, number, number] {
  const totalPool = 720 + Math.round(seededUnit(riddleId, 11) * 980);

  // Target share range for the correct answer based on difficulty
  const [minCorrect, maxCorrect] =
    difficulty === 'easy'
      ? [0.48, 0.68]
      : difficulty === 'medium'
        ? [0.32, 0.50]
        : [0.20, 0.36];

  const correctShare =
    minCorrect + seededUnit(riddleId, 23) * (maxCorrect - minCorrect);

  const remaining = 1 - correctShare;
  const distractorWeights = [0, 1, 2].map(
    (offset) => 0.4 + seededUnit(riddleId, 37 + offset * 17) * 0.9
  );
  const weightSum = distractorWeights.reduce((acc, w) => acc + w, 0);

  const counts: [number, number, number, number] = [0, 0, 0, 0];
  let distractorCursor = 0;
  for (let i = 0; i < 4; i += 1) {
    if (i === correctIndex) {
      counts[i] = Math.max(25, Math.round(totalPool * correctShare));
    } else {
      const share = (distractorWeights[distractorCursor] / weightSum) * remaining;
      counts[i] = Math.max(25, Math.round(totalPool * share));
      distractorCursor += 1;
    }
  }

  return counts;
}

/**
 * Exact Largest Remainder Method reused from Read Between the Lines
 * so displayed poll percentages always sum to 100%.
 */
export function computePollStats(
  baseVotes: [number, number, number, number],
  options: readonly { id: OptionId }[],
  selectedOptionId: OptionId | null
): { total: number; counts: number[]; percentages: number[] } {
  const adjusted = options.map((opt, idx) => {
    const base = Number.isFinite(baseVotes[idx]) && baseVotes[idx] >= 0 ? baseVotes[idx] : 180;
    return selectedOptionId === opt.id ? base + 1 : base;
  });

  const total = adjusted.reduce((acc, val) => acc + val, 0) || 1;
  const rawQuotas = adjusted.map((count) => (count / total) * 100);
  const floors = rawQuotas.map((q) => Math.floor(q));
  let remainderToDistribute = 100 - floors.reduce((a, b) => a + b, 0);

  const orderByRemainder = rawQuotas
    .map((q, idx) => ({ idx, rem: q - floors[idx] }))
    .sort((a, b) => b.rem - a.rem);

  const percentages = [...floors];
  for (let i = 0; i < orderByRemainder.length && remainderToDistribute > 0; i += 1) {
    percentages[orderByRemainder[i].idx] += 1;
    remainderToDistribute -= 1;
  }

  return { total, counts: adjusted, percentages };
}
