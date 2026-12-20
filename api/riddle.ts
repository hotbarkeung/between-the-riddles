type OptionId = 'A' | 'B' | 'C' | 'D';
type Difficulty = 'easy' | 'medium' | 'hard';
type DifficultyFilter = 'any' | Difficulty;
type CategoryFilter = 'Any' | 'Wordplay' | 'Logic' | 'Everyday Objects' | 'Lateral Thinking';

interface RiddleOption {
  id: OptionId;
  text: string;
}

interface RawRiddle {
  riddle: string;
  category: string;
  difficulty: Difficulty;
  hint: string;
  options: [RiddleOption, RiddleOption, RiddleOption, RiddleOption];
  correctOptionId: OptionId;
  explanation: string;
}

type ApiErrorCode =
  | 'MISSING_KEY'
  | 'AUTH_ERROR'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'INVALID_MODEL_OUTPUT'
  | 'BAD_REQUEST'
  | 'TIMEOUT'
  | 'NETWORK_ERROR';

type RiddleApiResponse =
  | {
      ok: true;
      riddle: RawRiddle;
      model: string;
      attempts: number;
    }
  | {
      ok: false;
      code: ApiErrorCode;
      error: string;
      retryable: boolean;
      retryAfterMs?: number;
    };

type ValidationSuccess = { ok: true; riddle: RawRiddle };
type ValidationFailure = { ok: false; reason: string };
type ValidationResult = ValidationSuccess | ValidationFailure;

type UpstreamSuccess = { ok: true; content: string; modelUsed: string };
type UpstreamFailure = {
  ok: false;
  status: number;
  code: 'AUTH_ERROR' | 'RATE_LIMITED' | 'UPSTREAM_ERROR' | 'TIMEOUT' | 'NETWORK_ERROR';
  message: string;
  retryable: boolean;
  retryAfterMs?: number;
};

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

export const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
export const DEFAULT_FREE_MODEL = 'nvidia/nemotron-3.5-lightning:free';

const OPTION_IDS: readonly OptionId[] = ['A', 'B', 'C', 'D'];
const VALID_DIFFICULTIES = new Set<string>(['easy', 'medium', 'hard']);
const ALLOWED_CATEGORIES = new Set<string>([
  'Any',
  'Wordplay',
  'Logic',
  'Everyday Objects',
  'Lateral Thinking',
]);
const ALLOWED_DIFFICULTIES = new Set<string>(['any', 'easy', 'medium', 'hard']);

const REQUEST_TIMEOUT_MS = 25_000;
const MAX_CAPACITY_RETRIES = 2; // Up to 3 HTTP attempts on 429/5xx
const MAX_RETRY_AFTER_MS = 4_000;
const MAX_REQUEST_BODY_BYTES = 16_384;
const MAX_RECENT_STEMS = 20;
const MAX_STEM_LENGTH = 220;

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

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function sanitizeSingleLine(input: string, maxLen: number): string {
  return stripControlChars(input).replace(/\s+/g, ' ').trim().slice(0, maxLen).trim();
}

function sanitizeRiddleText(input: string, maxLen = 480): string {
  const cleaned = stripControlChars(input)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .slice(0, 4)
    .join('\n')
    .trim();

  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

function normalizeCategoryLabel(raw: string): string {
  const cleaned = sanitizeSingleLine(raw, 40);
  if (!cleaned) return 'General';

  const lower = cleaned.toLowerCase();
  if (lower.includes('wordplay') || lower.includes('pun') || lower.includes('linguistic')) {
    return 'Wordplay';
  }
  if (lower.includes('logic') || lower.includes('deduct') || lower.includes('math')) {
    return 'Logic';
  }
  if (lower.includes('everyday') || lower.includes('object') || lower.includes('household')) {
    return 'Everyday Objects';
  }
  if (lower.includes('lateral') || lower.includes('creative') || lower.includes('perspective')) {
    return 'Lateral Thinking';
  }

  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'`‘’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuplicateStem(candidateRiddle: string, recentStems: string[]): boolean {
  const candNorm = normalizeStem(candidateRiddle);
  if (!candNorm) return true;
  const candPrefix = candNorm.slice(0, 52);

  for (const stem of recentStems) {
    const stemNorm = normalizeStem(stem);
    if (!stemNorm) continue;
    if (candNorm === stemNorm) return true;
    if (candPrefix.length >= 28 && stemNorm.startsWith(candPrefix)) return true;
    const stemPrefix = stemNorm.slice(0, 52);
    if (stemPrefix.length >= 28 && candNorm.startsWith(stemPrefix)) return true;
  }

  return false;
}

function extractJsonObjectString(rawText: string): string | null {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  const start = candidate.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = start; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return candidate.slice(start, i + 1);
        }
      }
    }
  }

  return null;
}

function parseAndValidateRiddlePayload(rawText: string): ValidationResult {
  const jsonSlice = extractJsonObjectString(rawText);
  if (!jsonSlice) {
    return { ok: false, reason: 'Model output did not contain a valid JSON object.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonSlice);
  } catch {
    return { ok: false, reason: 'Model output contained malformed JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Root JSON value must be an object.' };
  }

  let obj = parsed as Record<string, unknown>;
  // Unwrap harmless wrapper objects (e.g., { riddles: [item] } or { data: item })
  if (obj.options === undefined) {
    if (Array.isArray(obj.riddles) && obj.riddles.length > 0 && obj.riddles[0] && typeof obj.riddles[0] === 'object') {
      obj = obj.riddles[0] as Record<string, unknown>;
    } else if (obj.riddle && typeof obj.riddle === 'object' && !Array.isArray(obj.riddle)) {
      obj = obj.riddle as Record<string, unknown>;
    } else if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      obj = obj.data as Record<string, unknown>;
    }
  }

  if (typeof obj.riddle !== 'string') {
    return {
      ok: false,
      reason: `Field "riddle" must be a string (keys=${Object.keys(obj).join(',')}).`,
    };
  }
  const riddle = sanitizeRiddleText(obj.riddle);
  if (riddle.length < 12) {
    return { ok: false, reason: 'Field "riddle" is too short or empty.' };
  }

  if (typeof obj.category !== 'string' || !sanitizeSingleLine(obj.category, 40)) {
    return { ok: false, reason: 'Field "category" must be a non-empty string.' };
  }
  const category = normalizeCategoryLabel(obj.category);

  if (typeof obj.difficulty !== 'string') {
    return { ok: false, reason: 'Field "difficulty" must be easy, medium, or hard.' };
  }
  const difficultyRaw = obj.difficulty.trim().toLowerCase();
  if (!VALID_DIFFICULTIES.has(difficultyRaw)) {
    return { ok: false, reason: 'Field "difficulty" must be "easy", "medium", or "hard".' };
  }

  let hint = '';
  if (obj.hint !== undefined && obj.hint !== null) {
    if (typeof obj.hint !== 'string') {
      return { ok: false, reason: 'Field "hint" must be a string when provided.' };
    }
    hint = sanitizeSingleLine(obj.hint, 240);
  }

  // Normalize options array, or { A, B, C, D } map, or 4-string array while enforcing exact count 4
  let normalizedRawOptions: unknown[] | null = null;
  if (Array.isArray(obj.options)) {
    normalizedRawOptions = obj.options.map((entry, idx) => {
      if (typeof entry === 'string') {
        return { id: OPTION_IDS[idx], text: entry };
      }
      return entry;
    });
  } else if (obj.options && typeof obj.options === 'object') {
    const optMap = obj.options as Record<string, unknown>;
    if (OPTION_IDS.every((id) => typeof optMap[id] === 'string' || typeof optMap[id.toLowerCase()] === 'string')) {
      normalizedRawOptions = OPTION_IDS.map((id) => ({
        id,
        text: optMap[id] ?? optMap[id.toLowerCase()],
      }));
    }
  }

  if (!normalizedRawOptions || normalizedRawOptions.length !== 4) {
    const optShape = Array.isArray(obj.options)
      ? `array(${obj.options.length})`
      : obj.options && typeof obj.options === 'object'
        ? `object(${Object.keys(obj.options as Record<string, unknown>).join(',')})`
        : typeof obj.options;
    return {
      ok: false,
      reason: `Field "options" must be an array of exactly 4 items (got ${optShape}; keys=${Object.keys(obj).join(',')}).`,
    };
  }

  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const optionsList: RiddleOption[] = [];

  for (let i = 0; i < 4; i += 1) {
    const entry = normalizedRawOptions[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, reason: `Option ${i + 1} must be an object with "id" and "text".` };
    }
    const entryObj = entry as Record<string, unknown>;
    const rawId = typeof entryObj.id === 'string' ? entryObj.id.trim().toUpperCase() : '';
    if (!OPTION_IDS.includes(rawId as OptionId)) {
      return { ok: false, reason: `Option ${i + 1} has invalid id "${rawId}".` };
    }
    if (seenIds.has(rawId)) {
      return { ok: false, reason: `Duplicate option id "${rawId}".` };
    }
    if (typeof entryObj.text !== 'string') {
      return { ok: false, reason: `Option "${rawId}" text must be a string.` };
    }
    const text = sanitizeSingleLine(entryObj.text, 140);
    if (!text) {
      return { ok: false, reason: `Option "${rawId}" text cannot be empty.` };
    }
    const normText = normalizeStem(text);
    if (seenTexts.has(normText)) {
      return { ok: false, reason: 'All 4 options must be distinct.' };
    }

    seenIds.add(rawId);
    seenTexts.add(normText);
    optionsList.push({ id: rawId as OptionId, text });
  }

  if (typeof obj.correctOptionId !== 'string') {
    return { ok: false, reason: 'Field "correctOptionId" must be A, B, C, or D.' };
  }
  const correctOptionId = obj.correctOptionId.trim().toUpperCase() as OptionId;
  if (!OPTION_IDS.includes(correctOptionId) || !seenIds.has(correctOptionId)) {
    return { ok: false, reason: 'Field "correctOptionId" must match one of A, B, C, or D.' };
  }

  if (typeof obj.explanation !== 'string') {
    return { ok: false, reason: 'Field "explanation" must be a string.' };
  }
  const explanation = sanitizeSingleLine(obj.explanation, 420);
  if (explanation.length < 10) {
    return { ok: false, reason: 'Field "explanation" is too short or empty.' };
  }

  return {
    ok: true,
    riddle: {
      riddle,
      category,
      difficulty: difficultyRaw as Difficulty,
      hint,
      options: optionsList as [RiddleOption, RiddleOption, RiddleOption, RiddleOption],
      correctOptionId,
      explanation,
    },
  };
}

function shuffleRiddleOptions(riddle: RawRiddle, rng: () => number): RawRiddle {
  const tagged = riddle.options.map((opt) => ({
    text: opt.text,
    isCorrect: opt.id === riddle.correctOptionId,
  }));

  for (let i = tagged.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = tagged[i];
    tagged[i] = tagged[j];
    tagged[j] = tmp;
  }

  let nextCorrect: OptionId = 'A';
  const nextOptions = tagged.map((item, idx) => {
    const slotId = OPTION_IDS[idx];
    if (item.isCorrect) nextCorrect = slotId;
    return { id: slotId, text: item.text };
  }) as [RiddleOption, RiddleOption, RiddleOption, RiddleOption];

  return {
    ...riddle,
    options: nextOptions,
    correctOptionId: nextCorrect,
  };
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
  const cleaned = override ? override.trim() : '';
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

function computeBackoffMs(
  attemptIndex: number,
  retryAfterHeader: string | null,
  rng: () => number
): number {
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
    `Return ONLY a raw JSON object with this exact shape:`,
    `{`,
    `  "riddle": "1-3 concise lines",`,
    `  "category": "Wordplay | Logic | Everyday Objects | Lateral Thinking",`,
    `  "difficulty": "easy | medium | hard",`,
    `  "hint": "subtle nudge without naming the answer",`,
    `  "options": [`,
    `    { "id": "A", "text": "option 1" },`,
    `    { "id": "B", "text": "option 2" },`,
    `    { "id": "C", "text": "option 3" },`,
    `    { "id": "D", "text": "option 4" }`,
    `  ],`,
    `  "correctOptionId": "A | B | C | D",`,
    `  "explanation": "1-2 crisp sentences"`,
    `}`,
    ``,
    `Important: "options" MUST be a JSON array containing EXACTLY 4 objects (A, B, C, D).`,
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
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const rawCategory = typeof obj.category === 'string' ? obj.category.trim() : 'Any';
  const category = (ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'Any') as CategoryFilter;

  const rawDiff = typeof obj.difficulty === 'string' ? obj.difficulty.trim().toLowerCase() : 'any';
  const difficulty = (
    ALLOWED_DIFFICULTIES.has(rawDiff) ? rawDiff : 'any'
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

function jsonResponse(
  body: RiddleApiResponse,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      ...(extraHeaders ?? {}),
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
}): Promise<UpstreamSuccess | UpstreamFailure> {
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
        typeof data?.model === 'string' && data.model.trim() ? data.model.trim() : options.model;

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

    if (includeStrictJsonExtras && isUnsupportedParamError(res.status, errText)) {
      console.warn('[openrouter] Retrying free model without optional JSON/reasoning extras.');
      includeStrictJsonExtras = false;
      capacityAttempt -= 1;
      continue;
    }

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
      const fail = upstream as UpstreamFailure;
      return {
        status: fail.status,
        body: {
          ok: false,
          code: fail.code,
          error: fail.message,
          retryable: fail.retryable,
          retryAfterMs: fail.retryAfterMs,
        },
      };
    }

    const okUpstream = upstream as UpstreamSuccess;
    const validation = parseAndValidateRiddlePayload(okUpstream.content);
    if (!validation.ok) {
      const invalid = validation as ValidationFailure;
      lastValidationReason = invalid.reason;
      console.warn(
        `[openrouter] Model output failed validation on attempt ${formatAttempt + 1}: ${invalid.reason}`
      );
      if (formatAttempt === 0) {
        messages.push({
          role: 'assistant',
          content: okUpstream.content.slice(0, 1200),
        });
        messages.push({
          role: 'user',
          content: `Your previous reply was invalid (${invalid.reason}). Respond ONLY with a single raw JSON object matching the exact schema with 4 distinct options (A, B, C, D), valid correctOptionId, difficulty (easy|medium|hard), riddle, category, hint, and explanation.`,
        });
        continue;
      }
      break;
    }

    const validResult = validation as ValidationSuccess;
    if (
      formatAttempt === 0 &&
      payload.recentStems.length > 0 &&
      isDuplicateStem(validResult.riddle.riddle, payload.recentStems)
    ) {
      console.warn('[openrouter] Model repeated a recent riddle stem; retrying once.');
      messages.push({
        role: 'assistant',
        content: okUpstream.content.slice(0, 1200),
      });
      messages.push({
        role: 'user',
        content:
          'That riddle duplicates one in the recent list. Generate a completely different riddle with a new answer and return ONLY the raw JSON object.',
      });
      continue;
    }

    const shuffled = shuffleRiddleOptions(validResult.riddle, rngFn);
    return {
      status: 200,
      body: {
        ok: true,
        riddle: shuffled,
        model: okUpstream.modelUsed,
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
  if (!result.body.ok) {
    const errBody = result.body as Extract<RiddleApiResponse, { ok: false }>;
    if (errBody.retryAfterMs) {
      extraHeaders['Retry-After'] = String(Math.ceil(errBody.retryAfterMs / 1000));
    }
  }

  return jsonResponse(result.body, result.status, extraHeaders);
}

export async function GET(): Promise<Response> {
  return handleRiddleHealthRequest(process.env);
}

export async function POST(request: Request): Promise<Response> {
  return handleRiddlePostRequest(request, { env: process.env });
}
