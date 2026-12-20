import {
  isDuplicateStem,
  parseAndValidateRiddlePayload,
  shuffleRiddleOptions,
} from '../src/lib/riddleSchema.ts';
import type {
  CategoryFilter,
  DifficultyFilter,
  RawRiddle,
  RiddleApiResponse,
} from '../src/types.ts';
import { RIDDLE_CATEGORIES } from '../src/types.ts';

export const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_FREE_MODEL = 'nvidia/nemotron-3.5-lightning:free';

const REQUEST_TIMEOUT_MS = 25_000;
const MAX_CAPACITY_RETRIES = 2; // Up to 3 HTTP attempts on 429/5xx
const MAX_RETRY_AFTER_MS = 4_000;
const MAX_REQUEST_BODY_BYTES = 16_384;
const MAX_RECENT_STEMS = 20;
const MAX_STEM_LENGTH = 220;

const ALLOWED_CATEGORIES = new Set<string>(['Any', ...RIDDLE_CATEGORIES]);
const ALLOWED_DIFFICULTIES = new Set<DifficultyFilter>(['any', 'easy', 'medium', 'hard']);

const SYSTEM_PROMPT = `You are a master editorial riddle writer crafting sharp, original, unambiguous riddles for a minimalist publication in the spirit of "Read Between the Lines" (clever, dry, understated, zero filler, zero clichés).

Return ONLY a single strict JSON object matching this exact schema (no markdown fences, no commentary):
{
  "riddle": "string (1–3 concise, engaging lines; use \\n between lines if helpful)",
  "category": "Wordplay | Logic | Everyday Objects | Lateral Thinking",
  "difficulty": "easy | medium | hard",
  "hint": "string (one subtle nudge pointing toward a key clue without giving away the answer)",
  "options": [
    { "id": "A", "text": "string" },
    { "id": "B", "text": "string" },
    { "id": "C", "text": "string" },
    { "id": "D", "text": "string" }
  ],
  "correctOptionId": "A | B | C | D",
  "explanation": "string (1–2 crisp sentences explaining why the answer fits every clue)"
}

Quality & fairness rules:
1. Originality: Avoid tired textbook riddles ("what has keys that can't open locks", "what gets wetter as it dries", "I speak without a mouth", "what has hands but can't clap", "echo", "shadow", "map", "towel", "piano", "clock", "candle", "envelope", "stamp", "comb", "needle", "hole", "tomorrow", "silence", "breath", "darkness"). Invent a fresh, surprising premise.
2. Unambiguity: Exactly ONE option must satisfy ALL clues in the riddle. Check every clue against your distractors before answering.
3. Balanced distractors: All 3 wrong options must be genuinely plausible and closely match the format, word count, capitalization, grammar, and tone of the right answer so readers cannot guess by length or style.
4. No leaks: Do not put the answer word inside the riddle or hint, and do not mark any option as correct in its text.
5. Keep the riddle concise (1–3 crisp lines), witty, and readable on a mobile card.`;

export interface EnvLike {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

export interface GeneratorDependencies {
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  rngFn?: () => number;
  env?: EnvLike;
}

interface ParsedRequestPayload {
  category: CategoryFilter;
  difficulty: DifficultyFilter;
  recentStems: string[];
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Mirrors Read Between the Lines' secret cleanup so accidental
 * "OPENROUTER_API_KEY=..." prefixes, quotes, or whitespace never break auth.
 */
export function normalizeOpenRouterKey(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^OPENROUTER_API_KEY=/i, '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, '');
}

/**
 * Strictly enforces zero-cost OpenRouter routing. Paid models are rejected
 * and fall back to "nvidia/nemotron-3.5-lightning:free".
 */
export function resolveFreeModel(override?: string): string {
  const cleaned = override?.trim();
  if (!cleaned) return DEFAULT_FREE_MODEL;
  if (cleaned === 'openrouter/free') return 'openrouter/free';
  if (/^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(cleaned)) {
    return cleaned;
  }
  console.warn(
    `[openrouter] Ignoring non-free OPENROUTER_MODEL override; enforcing ${DEFAULT_FREE_MODEL}.`
  );
  return DEFAULT_FREE_MODEL;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), MAX_RETRY_AFTER_MS);
  }
  const parsedDate = Date.parse(headerValue);
  if (!Number.isNaN(parsedDate)) {
    return Math.min(Math.max(0, parsedDate - Date.now()), MAX_RETRY_AFTER_MS);
  }
  return null;
}

function computeBackoffMs(attemptIndex: number, retryAfterHeader: string | null, rng: () => number): number {
  const retryAfter = parseRetryAfterMs(retryAfterHeader);
  if (retryAfter !== null) return Math.max(250, retryAfter);
  const base = attemptIndex === 0 ? 850 : 2100;
  const jitter = Math.round(rng() * 350);
  return Math.min(base + jitter, MAX_RETRY_AFTER_MS);
}

function buildUserPrompt(payload: ParsedRequestPayload): string {
  const requestedCategory =
    payload.category === 'Any'
      ? 'any of: Wordplay, Logic, Everyday Objects, or Lateral Thinking (pick one clearly)'
      : payload.category;

  const requestedDifficulty =
    payload.difficulty === 'any'
      ? 'easy, medium, or hard (vary naturally)'
      : payload.difficulty;

  const stemsBlock =
    payload.recentStems.length > 0
      ? payload.recentStems.map((s) => `- ${s}`).join('\n')
      : '(none yet)';

  return [
    `Generate 1 brand-new clever riddle.`,
    `Requested category: ${requestedCategory}`,
    `Requested difficulty: ${requestedDifficulty}`,
    ``,
    `Do NOT repeat, paraphrase, or reuse the premise/answer of these recent riddles:`,
    stemsBlock,
  ].join('\n');
}

function extractErrorMessage(bodyText: string, fallback: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: unknown } | string };
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim().slice(0, 220);
    }
    if (
      parsed.error &&
      typeof parsed.error === 'object' &&
      typeof parsed.error.message === 'string' &&
      parsed.error.message.trim()
    ) {
      return parsed.error.message.trim().slice(0, 220);
    }
  } catch {
    // Non-JSON upstream error body
  }
  return fallback;
}

function isUnsupportedParamError(status: number, bodyText: string): boolean {
  if (status !== 400 && status !== 422) return false;
  return /response_format|plugins|response-healing|reasoning|unsupported|unrecognized|not supported/i.test(
    bodyText
  );
}

function sanitizeRequestPayload(raw: unknown): ParsedRequestPayload {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const rawCategory = typeof obj.category === 'string' ? obj.category.trim() : 'Any';
  const category = (ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Any') as CategoryFilter;

  const rawDiff = typeof obj.difficulty === 'string' ? obj.difficulty.trim().toLowerCase() : 'any';
  const difficulty = (
    ALLOWED_DIFFICULTIES.has(rawDiff as DifficultyFilter) ? rawDiff : 'any'
  ) as DifficultyFilter;

  const recentStems: string[] = [];
  if (Array.isArray(obj.recentStems)) {
    for (const item of obj.recentStems) {
      if (typeof item !== 'string') continue;
      const cleaned = item.replace(/\s+/g, ' ').trim().slice(0, MAX_STEM_LENGTH);
      if (cleaned) recentStems.push(cleaned);
      if (recentStems.length >= MAX_RECENT_STEMS) break;
    }
  }

  return { category, difficulty, recentStems };
}

function jsonResponse(body: RiddleApiResponse, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      ...extraHeaders,
    },
  });
}

async function callOpenRouterAttempt(options: {
  fetchFn: typeof fetch;
  sleepFn: (ms: number) => Promise<void>;
  rngFn: () => number;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  referer?: string;
}): Promise<
  | { ok: true; content: string; modelUsed: string }
  | {
      ok: false;
      status: number;
      code: 'AUTH_ERROR' | 'RATE_LIMITED' | 'UPSTREAM_ERROR' | 'TIMEOUT' | 'NETWORK_ERROR';
      message: string;
      retryable: boolean;
      retryAfterMs?: number;
    }
> {
  let includeStrictJsonExtras = true;

  for (let capacityAttempt = 0; capacityAttempt <= MAX_CAPACITY_RETRIES; capacityAttempt += 1) {
    const requestBody: Record<string, unknown> = {
      model: options.model,
      temperature: 0.85,
      max_tokens: 4096,
      messages: options.messages,
    };

    if (includeStrictJsonExtras) {
      requestBody.response_format = { type: 'json_object' };
      requestBody.plugins = [{ id: 'response-healing' }];
      // Disable reasoning on Nvidia Nemotron so it outputs JSON directly (~8s)
      // instead of exhausting max_tokens on internal thinking tokens.
      if (options.model.toLowerCase().includes('nemotron')) {
        requestBody.reasoning = { enabled: false };
      }
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'Between the Riddles',
    };
    if (options.referer) {
      headers['HTTP-Referer'] = options.referer;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let res: Response;
    try {
      res = await options.fetchFn(OPENROUTER_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      console.error(
        `[openrouter] ${isTimeout ? 'Timeout' : 'Network failure'} on attempt ${capacityAttempt + 1}.`
      );
      if (capacityAttempt < MAX_CAPACITY_RETRIES) {
        await options.sleepFn(computeBackoffMs(capacityAttempt, null, options.rngFn));
        continue;
      }
      return {
        ok: false,
        status: isTimeout ? 504 : 502,
        code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: isTimeout
          ? 'OpenRouter took too long to respond on the free tier.'
          : 'Could not reach OpenRouter right now.',
        retryable: true,
      };
    } finally {
      clearTimeout(timeoutId);
    }

    if (res.ok) {
      let data: {
        model?: unknown;
        choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }>;
      };
      try {
        data = (await res.json()) as typeof data;
      } catch {
        return {
          ok: false,
          status: 502,
          code: 'UPSTREAM_ERROR',
          message: 'OpenRouter returned an unreadable response envelope.',
          retryable: true,
        };
      }

      const content = data?.choices?.[0]?.message?.content;
      const modelUsed =
        typeof data?.model === 'string' && data.model.trim()
          ? data.model.trim()
          : options.model;

      if (typeof content !== 'string' || !content.trim()) {
        console.warn(
          `[openrouter] Empty content from upstream (finish_reason=${String(data?.choices?.[0]?.finish_reason ?? 'unknown')}).`
        );
        if (capacityAttempt < MAX_CAPACITY_RETRIES) {
          await options.sleepFn(computeBackoffMs(capacityAttempt, null, options.rngFn));
          continue;
        }
        return {
          ok: false,
          status: 502,
          code: 'UPSTREAM_ERROR',
          message: 'Free model returned an empty reply.',
          retryable: true,
        };
      }

      return { ok: true, content, modelUsed };
    }

    const errText = await res.text().catch(() => '');
    const errMsg = extractErrorMessage(errText, `OpenRouter HTTP ${res.status}`);

    // If a routed free model rejects plugins, reasoning, or response_format, retry once without them
    if (includeStrictJsonExtras && isUnsupportedParamError(res.status, errText)) {
      console.warn('[openrouter] Retrying free model without optional JSON/reasoning extras.');
      includeStrictJsonExtras = false;
      capacityAttempt -= 1;
      continue;
    }

    // Fail fast on authentication / permission errors (never leak the key)
    if (res.status === 401 || res.status === 403) {
      console.error(`[openrouter] Auth error HTTP ${res.status}.`);
      return {
        ok: false,
        status: res.status,
        code: 'AUTH_ERROR',
        message: 'OpenRouter rejected the server API key. Check OPENROUTER_API_KEY in your environment.',
        retryable: false,
      };
    }

    // HTTP 429 provider capacity / rate limit -> bounded exponential backoff + jitter
    if (res.status === 429) {
      const waitMs = computeBackoffMs(
        capacityAttempt,
        res.headers.get('retry-after'),
        options.rngFn
      );
      console.warn(
        `[openrouter] HTTP 429 capacity limit (attempt ${capacityAttempt + 1}/${MAX_CAPACITY_RETRIES + 1}).`
      );
      if (capacityAttempt < MAX_CAPACITY_RETRIES) {
        await options.sleepFn(waitMs);
        continue;
      }
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED',
        message: 'OpenRouter free tier is temporarily at capacity (HTTP 429). Serving a curated riddle meanwhile.',
        retryable: true,
        retryAfterMs: Math.max(15_000, waitMs * 4),
      };
    }

    // Transient 5xx errors -> retry with backoff
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      console.warn(`[openrouter] Upstream HTTP ${res.status} (attempt ${capacityAttempt + 1}).`);
      if (capacityAttempt < MAX_CAPACITY_RETRIES) {
        await options.sleepFn(computeBackoffMs(capacityAttempt, null, options.rngFn));
        continue;
      }
      return {
        ok: false,
        status: res.status,
        code: 'UPSTREAM_ERROR',
        message: 'Free model provider is temporarily unavailable.',
        retryable: true,
      };
    }

    console.error(`[openrouter] Non-retryable HTTP ${res.status}: ${errMsg}`);
    return {
      ok: false,
      status: res.status >= 400 && res.status < 600 ? res.status : 502,
      code: 'UPSTREAM_ERROR',
      message: errMsg,
      retryable: false,
    };
  }

  return {
    ok: false,
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Unable to reach OpenRouter free tier.',
    retryable: true,
  };
}

export async function generateRiddleFromOpenRouter(
  payload: ParsedRequestPayload,
  deps: GeneratorDependencies = {},
  referer?: string
): Promise<{ status: number; body: RiddleApiResponse }> {
  const env = deps.env ?? process.env;
  const apiKey = normalizeOpenRouterKey(env.OPENROUTER_API_KEY);
  const model = resolveFreeModel(env.OPENROUTER_MODEL);
  const fetchFn = deps.fetchFn ?? fetch;
  const sleepFn = deps.sleepFn ?? defaultSleep;
  const rngFn = deps.rngFn ?? Math.random;

  if (!apiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        code: 'MISSING_KEY',
        error: 'OPENROUTER_API_KEY is not configured on the server. Playing from the curated fallback deck.',
        retryable: false,
      },
    };
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(payload) },
  ];

  // One graceful retry for malformed JSON, schema failure, or duplicate riddle stem
  let lastValidationReason = 'Invalid model JSON response.';
  for (let formatAttempt = 0; formatAttempt < 2; formatAttempt += 1) {
    const upstream = await callOpenRouterAttempt({
      fetchFn,
      sleepFn,
      rngFn,
      apiKey,
      model,
      messages,
      referer,
    });

    if (!upstream.ok) {
      return {
        status: upstream.status,
        body: {
          ok: false,
          code: upstream.code,
          error: upstream.message,
          retryable: upstream.retryable,
          retryAfterMs: upstream.retryAfterMs,
        },
      };
    }

    const validation = parseAndValidateRiddlePayload(upstream.content);
    if (!validation.ok) {
      lastValidationReason = validation.reason;
      console.warn(
        `[openrouter] Model output failed validation on attempt ${formatAttempt + 1}: ${validation.reason}`
      );
      if (formatAttempt === 0) {
        messages.push({
          role: 'assistant',
          content: upstream.content.slice(0, 1200),
        });
        messages.push({
          role: 'user',
          content: `Your previous reply was invalid (${validation.reason}). Respond ONLY with a single raw JSON object matching the exact schema with 4 distinct options (A, B, C, D), valid correctOptionId, difficulty (easy|medium|hard), riddle, category, hint, and explanation.`,
        });
        continue;
      }
      break;
    }

    if (
      formatAttempt === 0 &&
      payload.recentStems.length > 0 &&
      isDuplicateStem(validation.riddle.riddle, payload.recentStems)
    ) {
      console.warn('[openrouter] Model repeated a recent riddle stem; retrying once.');
      messages.push({
        role: 'assistant',
        content: upstream.content.slice(0, 1200),
      });
      messages.push({
        role: 'user',
        content:
          'That riddle duplicates one in the recent list. Generate a completely different riddle with a new answer and return ONLY the raw JSON object.',
      });
      continue;
    }

    const shuffled: RawRiddle = shuffleRiddleOptions(validation.riddle, rngFn);
    return {
      status: 200,
      body: {
        ok: true,
        riddle: shuffled,
        model: upstream.modelUsed,
        attempts: formatAttempt + 1,
      },
    };
  }

  return {
    status: 502,
    body: {
      ok: false,
      code: 'INVALID_MODEL_OUTPUT',
      error: `Model output could not be validated (${lastValidationReason}). Serving a curated riddle.`,
      retryable: true,
    },
  };
}

export function handleRiddleHealthRequest(env: EnvLike = process.env): Response {
  const configured = Boolean(normalizeOpenRouterKey(env.OPENROUTER_API_KEY));
  const model = resolveFreeModel(env.OPENROUTER_MODEL);
  return new Response(
    JSON.stringify({
      ok: true,
      configured,
      model,
      freeOnly: true,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}

export async function handleRiddlePostRequest(
  request: Request,
  deps: GeneratorDependencies = {}
): Promise<Response> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: 'Request payload is too large.',
        retryable: false,
      },
      413
    );
  }

  let parsedBody: unknown = {};
  try {
    const text = await request.text();
    if (text.length > MAX_REQUEST_BODY_BYTES) {
      return jsonResponse(
        {
          ok: false,
          code: 'BAD_REQUEST',
          error: 'Request payload is too large.',
          retryable: false,
        },
        413
      );
    }
    parsedBody = text.trim() ? JSON.parse(text) : {};
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: 'BAD_REQUEST',
        error: 'Request body must be valid JSON.',
        retryable: false,
      },
      400
    );
  }

  const sanitized = sanitizeRequestPayload(parsedBody);
  const referer = request.headers.get('origin') ?? undefined;
  const result = await generateRiddleFromOpenRouter(sanitized, deps, referer);

  const extraHeaders: Record<string, string> = {};
  if (!result.body.ok && result.body.retryAfterMs) {
    extraHeaders['Retry-After'] = String(Math.ceil(result.body.retryAfterMs / 1000));
  }

  return jsonResponse(result.body, result.status, extraHeaders);
}
