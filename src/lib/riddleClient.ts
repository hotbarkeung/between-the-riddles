import { FALLBACK_RIDDLES } from '../data/fallbackRiddles.ts';
import type {
  FallbackNotice,
  RawRiddle,
  RiddleApiResponse,
  RiddleFilters,
  RiddleItem,
  RiddleSource,
} from '../types.ts';
import { generateSimulatedBaseVotes } from './pollMath.ts';
import {
  hashStem,
  isDuplicateStem,
  normalizeStem,
  shuffleRiddleOptions,
  validateRiddleObject,
} from './riddleSchema.ts';

/**
 * Hydrates a validated RawRiddle into a playable RiddleItem with shuffled options,
 * deterministic stem ID, and realistic solo simulated crowd baseline votes.
 */
export function materializeRiddle(
  raw: RawRiddle,
  source: RiddleSource,
  options?: { model?: string; shuffle?: boolean; rng?: () => number }
): RiddleItem {
  const prepared = options?.shuffle === false ? raw : shuffleRiddleOptions(raw, options?.rng);
  const id = hashStem(prepared.riddle);
  const correctIndex = Math.max(
    0,
    prepared.options.findIndex((o) => o.id === prepared.correctOptionId)
  );
  const baseVotes = generateSimulatedBaseVotes(id, prepared.difficulty, correctIndex);

  return {
    ...prepared,
    id,
    stemKey: normalizeStem(prepared.riddle),
    source,
    model: options?.model,
    baseVotes,
    createdAt: new Date().toISOString(),
  };
}

let remoteDailyDeck: RawRiddle[] = [];
let dailyDeckLoaded = false;

/**
 * Loads daily auto-generated riddles published to /daily-riddles.json by
 * the GitHub Actions cron (nvidia/nemotron-3.5-lightning:free), validating
 * every entry before merging it ahead of the bundled fallback deck.
 */
export async function loadDailyRiddlesDeck(fetchFn: typeof fetch = fetch): Promise<RawRiddle[]> {
  if (dailyDeckLoaded) return remoteDailyDeck;
  dailyDeckLoaded = true;
  try {
    const res = await fetchFn('/daily-riddles.json', { cache: 'no-cache' });
    if (!res.ok) return remoteDailyDeck;
    const payload = (await res.json()) as { riddles?: unknown };
    if (!Array.isArray(payload.riddles)) return remoteDailyDeck;

    const valid: RawRiddle[] = [];
    for (const entry of payload.riddles) {
      const check = validateRiddleObject(entry);
      if (check.ok) valid.push(check.riddle);
    }
    remoteDailyDeck = valid;
  } catch {
    // Offline or missing file: keep bundled deck
  }
  return remoteDailyDeck;
}

/**
 * Selects the best matching unplayed riddle from the daily + curated deck,
 * respecting Category and Difficulty filters first and falling back gracefully
 * if a narrow filter slice has already been seen.
 */
export function pickFallbackRiddle(
  filters: RiddleFilters,
  recentStems: string[],
  rng: () => number = Math.random
): RiddleItem {
  const combinedDeck =
    remoteDailyDeck.length > 0 ? [...remoteDailyDeck, ...FALLBACK_RIDDLES] : FALLBACK_RIDDLES;
  const matchesCat = (r: RawRiddle) =>
    filters.category === 'Any' || r.category === filters.category;
  const matchesDiff = (r: RawRiddle) =>
    filters.difficulty === 'any' || r.difficulty === filters.difficulty;

  const isFresh = (r: RawRiddle) => !isDuplicateStem(r.riddle, recentStems);

  const pools: RawRiddle[][] = [
    combinedDeck.filter((r) => matchesCat(r) && matchesDiff(r) && isFresh(r)),
    combinedDeck.filter((r) => matchesCat(r) && isFresh(r)),
    combinedDeck.filter((r) => matchesDiff(r) && isFresh(r)),
    combinedDeck.filter((r) => isFresh(r)),
    combinedDeck.filter((r) => matchesCat(r) && matchesDiff(r)),
    combinedDeck.filter((r) => matchesCat(r)),
    combinedDeck,
  ];

  const chosenPool = pools.find((pool) => pool.length > 0) ?? FALLBACK_RIDDLES;
  const picked = chosenPool[Math.floor(rng() * chosenPool.length)] ?? FALLBACK_RIDDLES[0];
  return materializeRiddle(picked, 'fallback', { model: 'curated-deck', shuffle: true, rng });
}

export type FetchRiddleResult =
  | { ok: true; riddle: RiddleItem }
  | { ok: false; notice: FallbackNotice; cooldownMs: number };

const DEFAULT_COOLDOWN_MS = 35_000;
const AUTH_OR_KEY_COOLDOWN_MS = 5 * 60_000;

/**
 * Calls our server-side /api/riddle route (never OpenRouter directly and never with any client API key).
 */
export async function requestLiveRiddle(
  filters: RiddleFilters,
  recentStems: string[],
  fetchFn: typeof fetch = fetch
): Promise<FetchRiddleResult> {
  try {
    const response = await fetchFn('/api/riddle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: filters.category,
        difficulty: filters.difficulty,
        recentStems: recentStems.slice(0, 20),
      }),
    });

    const data = (await response.json().catch(() => null)) as RiddleApiResponse | null;

    if (!response.ok || !data || !data.ok) {
      const code = data && !data.ok ? data.code : response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR';
      const retryAfterMs = data && !data.ok ? data.retryAfterMs : undefined;
      const message =
        data && !data.ok && data.error
          ? data.error
          : response.status === 429
            ? 'Free tier is briefly at capacity (429). Serving a curated riddle.'
            : 'Live generator unavailable right now. Serving a curated riddle.';

      const cooldownMs =
        code === 'MISSING_KEY' || code === 'AUTH_ERROR'
          ? AUTH_OR_KEY_COOLDOWN_MS
          : Math.max(DEFAULT_COOLDOWN_MS, retryAfterMs ?? 0);

      return {
        ok: false,
        notice: { code, message, retryAfterMs },
        cooldownMs,
      };
    }

    // Re-validate defensively on client before rendering
    const validated = validateRiddleObject(data.riddle);
    if (!validated.ok) {
      return {
        ok: false,
        notice: {
          code: 'INVALID_MODEL_OUTPUT',
          message: 'Received an unexpected riddle format. Serving a curated riddle instead.',
        },
        cooldownMs: 12_000,
      };
    }

    // Server already shuffled, so preserve server order (only shuffle if desired)
    const riddle = materializeRiddle(validated.riddle, 'live', {
      model: data.model,
      shuffle: false,
    });

    return { ok: true, riddle };
  } catch {
    return {
      ok: false,
      notice: {
        code: 'OFFLINE',
        message: 'Could not reach the riddle server. Playing from the curated deck.',
      },
      cooldownMs: 25_000,
    };
  }
}
