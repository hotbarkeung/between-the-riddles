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

function stripCoreAnswer(text: string): string {
  return normalizeStem(text)
    .replace(
      /^(?:(?:the\s+word|the\s+phrase|a|an|the|some|one|pair\s+of|metal|wooden|plastic|desk|folding|pocket|keyed|bar|winged|fever|drafting|slot)\s+)+/i,
      ''
    )
    .trim();
}

function getCoreAnswerKey(r: RawRiddle): string {
  const correct = r.options.find((o) => o.id === r.correctOptionId)?.text ?? '';
  const core = stripCoreAnswer(correct);
  return core ? `${normalizeStem(r.category)}::${core}` : '';
}

/**
 * Merges daily auto-generated riddles ahead of the bundled 60-riddle deck,
 * removing duplicate stems and overlapping same-category answers (e.g. Zipper).
 */
export function buildMergedCuratedDeck(
  dailyRiddles: RawRiddle[] = remoteDailyDeck,
  bundledRiddles: RawRiddle[] = FALLBACK_RIDDLES
): Array<{ riddle: RawRiddle; source: 'daily' | 'fallback' }> {
  const merged: Array<{ riddle: RawRiddle; source: 'daily' | 'fallback' }> = [];
  const seenStems: string[] = [];
  const seenAnswers = new Set<string>();

  const tryAdd = (riddle: RawRiddle, source: 'daily' | 'fallback') => {
    if (isDuplicateStem(riddle.riddle, seenStems)) return;
    const answerKey = getCoreAnswerKey(riddle);
    if (answerKey && riddle.category === 'Everyday Objects' && seenAnswers.has(answerKey)) {
      return;
    }
    seenStems.push(riddle.riddle);
    if (answerKey && riddle.category === 'Everyday Objects') {
      seenAnswers.add(answerKey);
    }
    merged.push({ riddle, source });
  };

  for (const r of dailyRiddles) tryAdd(r, 'daily');
  for (const r of bundledRiddles) tryAdd(r, 'fallback');
  return merged;
}

export function getCuratedDeckStats(): { total: number; dailyCount: number; curatedCount: number } {
  const merged = buildMergedCuratedDeck();
  const dailyCount = merged.filter((m) => m.source === 'daily').length;
  return {
    total: merged.length,
    dailyCount,
    curatedCount: merged.length - dailyCount,
  };
}

/**
 * Loads daily auto-generated riddles published to /daily-riddles.json by
 * the GitHub Actions cron, validating every entry before merging it ahead
 * of the 60-riddle curated deck.
 */
export async function loadDailyRiddlesDeck(
  fetchFn: typeof fetch = fetch,
  options?: { force?: boolean }
): Promise<RawRiddle[]> {
  if (dailyDeckLoaded && !options?.force) return remoteDailyDeck;
  dailyDeckLoaded = true;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetchFn('/daily-riddles.json', {
      cache: 'no-cache',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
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
    // Offline or missing file: keep bundled 60-riddle deck
  }
  return remoteDailyDeck;
}

/**
 * Selects the best matching unplayed riddle instantaneously (0ms) from the
 * deduplicated daily + 60-riddle curated deck, respecting Category and
 * Difficulty filters first and falling back gracefully if a narrow slice is exhausted.
 */
export function pickFallbackRiddle(
  filters: RiddleFilters,
  recentStems: string[],
  rng: () => number = Math.random
): RiddleItem {
  const combinedDeck = buildMergedCuratedDeck();
  const matchesCat = (entry: { riddle: RawRiddle }) =>
    filters.category === 'Any' || entry.riddle.category === filters.category;
  const matchesDiff = (entry: { riddle: RawRiddle }) =>
    filters.difficulty === 'any' || entry.riddle.difficulty === filters.difficulty;
  const isFresh = (entry: { riddle: RawRiddle }) => !isDuplicateStem(entry.riddle.riddle, recentStems);

  const pools = [
    combinedDeck.filter((e) => matchesCat(e) && matchesDiff(e) && isFresh(e)),
    combinedDeck.filter((e) => matchesCat(e) && isFresh(e)),
    combinedDeck.filter((e) => matchesDiff(e) && isFresh(e)),
    combinedDeck.filter((e) => isFresh(e)),
    combinedDeck.filter((e) => matchesCat(e) && matchesDiff(e)),
    combinedDeck.filter((e) => matchesCat(e)),
    combinedDeck,
  ];

  const chosenPool = pools.find((pool) => pool.length > 0) ?? combinedDeck;
  const picked = chosenPool[Math.floor(rng() * chosenPool.length)] ?? {
    riddle: FALLBACK_RIDDLES[0],
    source: 'fallback' as const,
  };
  return materializeRiddle(picked.riddle, picked.source, {
    model: picked.source === 'daily' ? 'daily-verified-deck' : 'curated-deck',
    shuffle: true,
    rng,
  });
}

export type FetchRiddleResult =
  | { ok: true; riddle: RiddleItem }
  | { ok: false; notice: FallbackNotice; cooldownMs: number };

const DEFAULT_COOLDOWN_MS = 20_000;
const AUTH_OR_KEY_COOLDOWN_MS = 5 * 60_000;

/**
 * Calls our server-side /api/riddle route (never OpenRouter directly and never with any client API key).
 */
export async function requestLiveRiddle(
  filters: RiddleFilters,
  recentStems: string[],
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal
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
      signal,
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
