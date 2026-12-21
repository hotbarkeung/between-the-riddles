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
      verified?: boolean;
      verifierModel?: string;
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
  OPENROUTER_VERIFIER_MODEL?: string;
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
export const DEFAULT_FREE_MODEL = 'z-ai/glm-5.3:free';
export const FALLBACK_GENERATOR_MODELS: readonly string[] = [
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'recursive/flint-v1.1:free',
  'openrouter/free',
];
export const DEFAULT_VERIFIER_MODEL = 'z-ai/glm-5.3:free';
export const FALLBACK_VERIFIER_MODEL = 'prime-intellect/intellect-4:free';
export const SECONDARY_VERIFIER_MODEL = 'google/gemma-4-31b-it:free';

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

const REQUEST_TIMEOUT_MS = 18_000;
const MAX_CAPACITY_RETRIES = 2; // Up to 3 HTTP attempts on 429/5xx
const MAX_RETRY_AFTER_MS = 4_000;
const MAX_REQUEST_BODY_BYTES = 16_384;
const MAX_RECENT_STEMS = 20;
const MAX_STEM_LENGTH = 220;

const SYSTEM_PROMPT = `You are a senior puzzle editor for a literary magazine crafting original, clever, strictly unambiguous riddles (dry, understated, zero filler, zero clichés).

Return ONLY one raw JSON object matching this exact schema (no markdown fences, no commentary):
{
  "riddle": "string (1-3 concise lines; use \\n between lines)",
  "category": "Wordplay | Logic | Everyday Objects | Lateral Thinking",
  "difficulty": "easy | medium | hard",
  "hint": "string (one subtle nudge pointing to a clue without naming the answer)",
  "options": [
    { "id": "A", "text": "string" },
    { "id": "B", "text": "string" },
    { "id": "C", "text": "string" },
    { "id": "D", "text": "string" }
  ],
  "correctOptionId": "A | B | C | D",
  "explanation": "string (1-2 crisp sentences proving why the correct option satisfies every clue and why distractors fail)"
}

HARD BANS (instant rejection):
1. NEVER use the "I have [a/an] X, but no Y" / "yet no Y" formula (e.g., "head but no body", "spine but no bones", "cities but no houses", "neck but no head", "hands but cannot clap", "keys that open no locks").
2. NEVER use textbook riddles or classic answers: map, atlas, globe, coin, book, novel, clock, watch, piano, towel, echo, shadow, candle, stamp, envelope, comb, needle, hole, tomorrow, silence, breath, darkness, mirror, egg, sponge, footsteps, secret, promise, river, wind, fire, keyboard, coffin, glove, age, bed, letter M.
3. NEVER put synonyms, subtypes, or overlapping items among the 4 options (for example: NEVER include both "map" and "globe"/"atlas", or both "novel" and "biography"/"comic book", or both "clock" and "watch").
4. NEVER leak the answer word verbatim in "riddle" or "hint".

CATEGORY RULES (strictly obey the requested category):
- Wordplay: Must hinge on spelling, letter drop, letter reversal, anagram, or homophone with an exact, verifiable transformation (e.g., "drop my first letter..."). Do NOT write vague grammar/meta jokes.
- Logic: Must give explicit concrete constraints (order, counts, labels, weights, positions) with ONE mathematically unique answer. No puns.
- Everyday Objects: Describe vivid physical action, mechanism, or context of ONE specific modern/household item — zero "I have X but no Y" phrasing. Check that NO distractor shares all clues.
- Lateral Thinking: Present a brief, concrete scenario with one overlooked assumption (timing, sensory medium, setting, or game context). Do NOT write a "What am I?" object riddle.

OPTION BALANCE:
- Keep all 4 options concise (1-6 words each), identical grammatical form (e.g., all "A [adj] [noun]" or all "The word \\"...\\""), and similar character length.
- Verify BEFORE responding: read each distractor against EVERY clue in your riddle; if even one distractor also fits, rewrite the clue or swap that distractor.`;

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

const CLICHE_STEM_PATTERNS: readonly RegExp[] = [
  /\bi have\b[^.?!]{0,40}\b(?:but|yet)\s+no\b/i,
  /\bwhat has\b[^.?!]{0,40}\b(?:but|yet)\s+(?:no|can'?t|cannot|never)\b/i,
  /\bcities\b[^.?!]{0,25}\bno houses\b/i,
  /\bmountains\b[^.?!]{0,25}\bno trees\b/i,
  /\bhead\b[^.?!]{0,25}\bno body\b/i,
  /\bspine\b[^.?!]{0,25}\bno bones\b/i,
  /\bneck\b[^.?!]{0,25}\bno head\b/i,
  /\bhands\b[^.?!]{0,25}\b(?:can'?t|cannot|no)\s+clap\b/i,
  /\bkeys\b[^.?!]{0,25}\b(?:can'?t|cannot|no)\s+(?:open|unlock|locks?)\b/i,
  /\bwetter\b[^.?!]{0,25}\bdries\b/i,
  /\bspeaks?\s+without\s+a\s+mouth\b/i,
  /\bhears?\s+without\s+ears\b/i,
  /\bmore\s+of\s+it\b[^.?!]{0,25}\bless\s+you\s+see\b/i,
  /\bgoes\s+up\b[^.?!]{0,25}\bnever\s+comes\s+down\b/i,
  /\balways\s+in\s+front\s+of\s+you\b[^.?!]{0,25}\bcan'?t\s+see\b/i,
  /\b(?:must|has\s+to)\s+be\s+broken\b[^.?!]{0,25}\bbefore\b/i,
  /\btail\b[^.?!]{0,20}\bno\s+(?:body|dog|cat)\b/i,
];

const BANNED_CLASSIC_ANSWERS = new Set<string>([
  'map',
  'atlas',
  'globe',
  'coin',
  'penny',
  'quarter',
  'book',
  'novel',
  'clock',
  'watch',
  'piano',
  'towel',
  'echo',
  'shadow',
  'candle',
  'stamp',
  'postage stamp',
  'envelope',
  'comb',
  'needle',
  'hole',
  'tomorrow',
  'silence',
  'breath',
  'darkness',
  'mirror',
  'egg',
  'sponge',
  'footsteps',
  'secret',
  'promise',
  'river',
  'wind',
  'fire',
  'keyboard',
  'coffin',
  'glove',
  'age',
  'bed',
  'coat rack',
]);

const AMBIGUITY_CLUSTERS: readonly (readonly string[])[] = [
  ['map', 'atlas', 'globe', 'chart', 'satellite image'],
  ['novel', 'book', 'biography', 'comic book', 'dictionary', 'encyclopedia', 'textbook', 'magazine'],
  ['clock', 'watch', 'stopwatch', 'timer', 'hourglass', 'sundial'],
  ['coin', 'penny', 'nickel', 'dime', 'quarter', 'dollar'],
  ['river', 'stream', 'creek', 'brook', 'canal'],
  ['mirror', 'reflection', 'glass', 'window'],
  ['shadow', 'silhouette', 'shade'],
  ['chair', 'stool', 'bench', 'sofa', 'couch'],
  ['lamp', 'candle', 'flashlight', 'lantern', 'torch'],
  ['cup', 'mug', 'glass', 'goblet', 'tumbler'],
  ['pen', 'pencil', 'marker', 'crayon'],
  ['notebook', 'journal', 'diary', 'notepad'],
];

const STOP_WORDS = new Set<string>([
  'a',
  'an',
  'the',
  'word',
  'phrase',
  'literal',
  'single',
  'small',
  'large',
  'old',
  'new',
  'desk',
  'pocket',
  'wooden',
  'metal',
  'plastic',
  'paper',
  'red',
  'blue',
  'dark',
  'quiet',
  'loud',
  'it',
  'is',
  'was',
  'were',
  'they',
  'she',
  'he',
  'in',
  'on',
  'at',
  'to',
  'of',
  'for',
  'with',
  'from',
  'by',
  'and',
  'or',
  'that',
  'this',
  'no',
  'not',
]);

function stripLeadingDeterminers(optionText: string): string {
  return normalizeStem(optionText)
    .replace(/^(?:the\s+word|the\s+phrase|a|an|the|some|one)\s+/i, '')
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function checkRiddleQuality(
  riddle: RawRiddle,
  options?: { strictBalance?: boolean }
): { ok: true } | { ok: false; hard: boolean; reason: string } {
  const combinedStem = `${riddle.riddle}`;

  // 1. Cliché template detection (hard reject)
  for (const pattern of CLICHE_STEM_PATTERNS) {
    if (pattern.test(combinedStem)) {
      return {
        ok: false,
        hard: true,
        reason: 'Cliché riddle formula detected (avoid "I have X, but no Y" or classic textbook phrasing).',
      };
    }
  }

  const correctOpt = riddle.options.find((o) => o.id === riddle.correctOptionId);
  if (!correctOpt) {
    return { ok: false, hard: true, reason: 'Missing correct option.' };
  }

  // 2. Classic overused answer ban (hard reject)
  const coreAnswer = stripLeadingDeterminers(correctOpt.text);
  if (BANNED_CLASSIC_ANSWERS.has(coreAnswer)) {
    return {
      ok: false,
      hard: true,
      reason: `Overused classic riddle answer "${coreAnswer}" is banned; invent an original premise and answer.`,
    };
  }

  // 3. Synonym / subtype ambiguity cluster check across the 4 options (hard reject)
  const strippedOptions = riddle.options.map((o) => stripLeadingDeterminers(o.text));
  for (const cluster of AMBIGUITY_CLUSTERS) {
    const matches = strippedOptions.filter((opt) =>
      cluster.some((term) => opt === term || opt.endsWith(` ${term}`))
    );
    if (matches.length >= 2) {
      return {
        ok: false,
        hard: true,
        reason: `Ambiguous overlapping options detected (${matches.join(' vs. ')}). All 4 options must be mutually exclusive.`,
      };
    }
  }

  // 4. Direct answer leak inside riddle or hint (hard reject)
  const isWordplayTransformation = riddle.category === 'Wordplay';
  if (!isWordplayTransformation && coreAnswer.length >= 4 && !coreAnswer.includes(' ')) {
    const leakRe = new RegExp(`\\b${escapeRegExp(coreAnswer)}\\b`, 'i');
    if (leakRe.test(riddle.riddle)) {
      return {
        ok: false,
        hard: true,
        reason: `Riddle text leaks the answer "${coreAnswer}" verbatim.`,
      };
    }
    if (riddle.hint && leakRe.test(riddle.hint)) {
      return {
        ok: false,
        hard: true,
        reason: `Hint leaks the answer "${coreAnswer}" verbatim.`,
      };
    }
  } else if (isWordplayTransformation && coreAnswer.length >= 4 && !coreAnswer.includes(' ')) {
    // Even in Wordplay, never give the exact answer word away verbatim
    const leakRe = new RegExp(`\\b${escapeRegExp(coreAnswer)}\\b`, 'i');
    if (leakRe.test(riddle.riddle) || (riddle.hint && leakRe.test(riddle.hint))) {
      return {
        ok: false,
        hard: true,
        reason: `Wordplay riddle or hint leaks the exact target word "${coreAnswer}".`,
      };
    }
  }

  // 5. Reject options that are near-duplicates sharing all significant content words
  const tokenSets = strippedOptions.map(
    (s) => new Set(s.split(' ').filter((w) => w.length >= 3 && !STOP_WORDS.has(w)))
  );
  for (let i = 0; i < tokenSets.length; i += 1) {
    for (let j = i + 1; j < tokenSets.length; j += 1) {
      const a = tokenSets[i];
      const b = tokenSets[j];
      if (a.size === 0 || b.size === 0) continue;
      const intersection = [...a].filter((w) => b.has(w)).length;
      const minSize = Math.min(a.size, b.size);
      if (minSize >= 2 && intersection / minSize >= 0.8) {
        return {
          ok: false,
          hard: true,
          reason: 'Two options share nearly identical wording and may both look correct.',
        };
      }
    }
  }

  // 6. Soft balance check (triggers retry on attempt 0): prevent giveaway option length skew
  if (options?.strictBalance !== false) {
    const lengths = riddle.options.map((o) => o.text.trim().length);
    const minLen = Math.min(...lengths);
    const maxLen = Math.max(...lengths);
    const correctLen = correctOpt.text.trim().length;
    const distractorLengths = riddle.options
      .filter((o) => o.id !== riddle.correctOptionId)
      .map((o) => o.text.trim().length);
    const avgDistractorLen =
      distractorLengths.reduce((acc, n) => acc + n, 0) / distractorLengths.length;

    if (
      (maxLen > 24 && maxLen / Math.max(1, minLen) > 2.4) ||
      (correctLen > 22 && correctLen > avgDistractorLen * 1.65)
    ) {
      return {
        ok: false,
        hard: false,
        reason: 'Option lengths are unbalanced; keep all 4 choices closely matched in word count and format.',
      };
    }

    if (!riddle.hint || riddle.hint.length < 12) {
      return {
        ok: false,
        hard: false,
        reason: 'Provide a concise, subtle editorial hint.',
      };
    }
  }

  return { ok: true };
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
 * and fall back to the provided free default model.
 */
export function resolveFreeModel(
  override?: string,
  fallback: string = DEFAULT_FREE_MODEL
): string {
  const cleaned = override ? override.trim() : '';
  if (!cleaned) return fallback;
  if (cleaned === 'openrouter/free') return 'openrouter/free';
  if (/^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(cleaned)) {
    return cleaned;
  }
  console.warn(`[openrouter] Ignoring non-free model override; enforcing ${fallback}.`);
  return fallback;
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
    `Generate 1 brand-new, original, strictly unambiguous riddle.`,
    `Requested category: ${requestedCategory}`,
    `Requested difficulty: ${requestedDifficulty}`,
    ``,
    `Return ONLY one raw JSON object with this exact shape:`,
    `{`,
    `  "riddle": "1-3 concise lines",`,
    `  "category": "Wordplay | Logic | Everyday Objects | Lateral Thinking",`,
    `  "difficulty": "easy | medium | hard",`,
    `  "hint": "one subtle nudge without naming the answer",`,
    `  "options": [`,
    `    { "id": "A", "text": "option 1" },`,
    `    { "id": "B", "text": "option 2" },`,
    `    { "id": "C", "text": "option 3" },`,
    `    { "id": "D", "text": "option 4" }`,
    `  ],`,
    `  "correctOptionId": "A | B | C | D",`,
    `  "explanation": "1-2 crisp sentences explaining why ONLY the answer fits every clue"`,
    `}`,
    ``,
    `Before outputting, verify:`,
    `1. NO "I have X, but no Y" phrasing and NO classic riddles (coin, map, globe, atlas, book, novel, clock, shadow, echo, candle, towel, mirror, etc.).`,
    `2. "options" is a JSON array of EXACTLY 4 mutually exclusive, similarly worded, similar-length choices (NO synonyms or subtypes).`,
    `3. Exactly ONE choice satisfies EVERY clue.`,
    `4. The requested category and difficulty are honored accurately.`,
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

const VERIFIER_SYSTEM_PROMPT = `You are a ruthless puzzle fact-checker and logic critic. Audit the candidate riddle JSON strictly for factual, mechanical, mathematical, spelling, and distractor flaws.

Return ONLY one raw JSON object matching this exact schema (no markdown fences, no commentary):
{
  "factAndLogicCheck": "step-by-step verification of EVERY clue, letter count, reversal/anagram/drop, math constraint, and real-world physical property",
  "distractorCheck": "check EACH wrong option against EVERY clue in the riddle; flag any wrong option that also fits or reverses into a real English word",
  "categoryCheck": "confirm the riddle genuinely matches its stated category and neither the riddle nor hint leaks the answer",
  "pass": true,
  "confidence": 5,
  "issues": []
}

Automatic FAIL criteria (set "pass": false and list every concrete flaw in "issues"):
1. Wrong letter count, broken reversal/anagram/letter-drop, or a distractor that ALSO produces a valid English word under the same wordplay rule.
2. Broken logic/sequence constraint (e.g., claiming something reverses or swaps while the correct option leaves it unchanged, or multiple solutions exist).
3. Physically false or nonsensical description of an everyday object (e.g., claiming a keyboard has "spinning drum keys" or a coat rack has a "neck").
4. More than one option fits all clues, or an explanation contradicts the riddle.
5. Cliché textbook filler, vague abstract prose, or answer word leaked verbatim in riddle/hint.
Be skeptical: only set "pass": true and "confidence" >= 4 if every clue and distractor holds up cleanly. If "pass" is true, leave "issues": [] and put any non-blocking observations inside "distractorCheck" or "categoryCheck" instead.`;

type CriticVerdict =
  | { ok: true; pass: true; confidence: number; modelUsed: string }
  | { ok: true; pass: false; confidence: number; issues: string[]; modelUsed: string }
  | { ok: false; upstream: UpstreamFailure }
  | { ok: false; reason: string };

function parseCriticVerdict(rawText: string, modelUsed: string): CriticVerdict {
  const jsonSlice = extractJsonObjectString(rawText);
  if (!jsonSlice) {
    return { ok: false, reason: 'Verifier output did not contain a valid JSON object.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonSlice);
  } catch {
    return { ok: false, reason: 'Verifier output contained malformed JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Verifier root JSON must be an object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.pass !== 'boolean') {
    return { ok: false, reason: 'Verifier field "pass" must be a boolean.' };
  }

  const confidenceRaw = Number(obj.confidence);
  const confidence = Number.isFinite(confidenceRaw) ? Math.max(1, Math.min(5, Math.round(confidenceRaw))) : 0;

  const issues: string[] = [];
  if (Array.isArray(obj.issues)) {
    for (const item of obj.issues) {
      if (typeof item === 'string' && item.trim()) {
        issues.push(sanitizeSingleLine(item, 200));
      }
      if (issues.length >= 4) break;
    }
  }

  // Trust the critic's explicit boolean verdict when confidence >= 4,
  // even if a model adds non-blocking notes in `issues` while setting pass=true.
  if (obj.pass && confidence >= 4) {
    return { ok: true, pass: true, confidence, modelUsed };
  }

  if (issues.length === 0) {
    issues.push(
      obj.pass
        ? `Verifier confidence too low (${confidence}/5) to accept unambiguously.`
        : 'Verifier rejected factual, logical, or distractor integrity.'
    );
  }
  return { ok: true, pass: false, confidence, issues, modelUsed };
}

async function verifyRiddleWithCritic(options: {
  riddle: RawRiddle;
  fetchFn: typeof fetch;
  sleepFn: (ms: number) => Promise<void>;
  rngFn: () => number;
  apiKey: string;
  model: string;
  fallbackModels?: string[];
  referer?: string;
}): Promise<CriticVerdict> {
  const messages: ChatMessage[] = [
    { role: 'system', content: VERIFIER_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Audit this candidate riddle strictly for flaws:\n${JSON.stringify(options.riddle, null, 2)}`,
    },
  ];

  const candidates = [options.model, ...(options.fallbackModels ?? [])].filter(
    (m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx
  );

  let lastUpstreamFailure: UpstreamFailure | null = null;
  for (let i = 0; i < candidates.length; i += 1) {
    const candidateModel = candidates[i];
    const hasBackup = i + 1 < candidates.length;
    const upstream = await callOpenRouterAttempt({
      fetchFn: options.fetchFn,
      sleepFn: options.sleepFn,
      rngFn: options.rngFn,
      apiKey: options.apiKey,
      model: candidateModel,
      messages,
      referer: options.referer,
      temperature: 0.1,
      maxTokens: 3072,
      isVerifier: true,
      maxCapacityRetries: hasBackup ? 0 : MAX_CAPACITY_RETRIES,
    });

    if (!upstream.ok) {
      const fail = upstream as UpstreamFailure;
      lastUpstreamFailure = fail;
      const shouldTryBackup =
        hasBackup &&
        (fail.status === 429 || fail.status >= 500 || fail.code === 'TIMEOUT') &&
        !/per-day|daily/i.test(fail.message);
      if (shouldTryBackup) {
        console.warn(
          `[openrouter] Verifier ${candidateModel} returned ${fail.code}; trying free backup ${candidates[i + 1]}.`
        );
        continue;
      }
      return { ok: false, upstream: fail };
    }

    const okUpstream = upstream as UpstreamSuccess;
    const verdict = parseCriticVerdict(okUpstream.content, okUpstream.modelUsed);
    if (!verdict.ok && hasBackup) {
      console.warn(
        `[openrouter] Verifier ${candidateModel} returned unreadable JSON; trying free backup ${candidates[i + 1]}.`
      );
      continue;
    }
    return verdict;
  }

  return {
    ok: false,
    upstream: lastUpstreamFailure ?? {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Free verifier models are temporarily unavailable.',
      retryable: true,
    },
  };
}

async function callOpenRouterAttempt(options: {
  fetchFn: typeof fetch;
  sleepFn: (ms: number) => Promise<void>;
  rngFn: () => number;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  referer?: string;
  temperature?: number;
  maxTokens?: number;
  isVerifier?: boolean;
  maxCapacityRetries?: number;
}): Promise<UpstreamSuccess | UpstreamFailure> {
  const maxRetries = options.maxCapacityRetries ?? MAX_CAPACITY_RETRIES;
  let includeStrictJsonExtras = true;
  const lowerModel = options.model.toLowerCase();
  const supportsResponseFormat = !(
    lowerModel.includes('nemotron-3-ultra') ||
    lowerModel.includes('nemotron-3.5-lightning') ||
    lowerModel.includes('nemotron-3-nano-omni')
  );

  for (let capacityAttempt = 0; capacityAttempt <= maxRetries; capacityAttempt += 1) {
    const requestBody: Record<string, unknown> = {
      model: options.model,
      temperature: options.temperature ?? 0.85,
      max_tokens: options.maxTokens ?? 2048,
      messages: options.messages,
    };

    if (includeStrictJsonExtras) {
      if (supportsResponseFormat) {
        requestBody.response_format = { type: 'json_object' };
      }
      requestBody.plugins = [{ id: 'response-healing' }];
      if (lowerModel.includes('nemotron')) {
        requestBody.reasoning = { enabled: false };
      } else if (
        lowerModel.includes('intellect-4') ||
        lowerModel.includes('glm') ||
        lowerModel.includes('gemma-4') ||
        lowerModel.includes('flint')
      ) {
        requestBody.reasoning = { effort: 'low' };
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
        `[openrouter] ${options.model} ${isTimeout ? 'Timeout' : 'Network failure'} on attempt ${capacityAttempt + 1}.`
      );
      if (capacityAttempt < maxRetries) {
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
          `[openrouter] Empty content from ${options.model} (finish_reason=${String(data?.choices?.[0]?.finish_reason ?? 'unknown')}).`
        );
        if (capacityAttempt < maxRetries) {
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
      console.warn(`[openrouter] Retrying ${options.model} without optional JSON/reasoning extras.`);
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
      const rlRemaining = res.headers.get('x-ratelimit-remaining');
      const rlLimit = res.headers.get('x-ratelimit-limit');
      const waitMs = computeBackoffMs(
        capacityAttempt,
        res.headers.get('retry-after'),
        options.rngFn
      );
      const isDailyCap =
        /per-day|daily/i.test(errText) || (rlRemaining === '0' && Boolean(rlLimit));
      console.warn(
        `[openrouter] ${options.model} HTTP 429 (rem=${rlRemaining ?? '?'}/${rlLimit ?? '?'}, attempt ${capacityAttempt + 1}/${maxRetries + 1}): ${errMsg}`
      );
      if (!isDailyCap && capacityAttempt < maxRetries) {
        await options.sleepFn(waitMs);
        continue;
      }
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED',
        message: isDailyCap
          ? `OpenRouter daily free quota reached (${rlRemaining ?? '0'}/${rlLimit ?? '50'} remaining, resets 00:00 UTC). Serving a curated riddle meanwhile.`
          : 'OpenRouter free tier is temporarily at capacity (HTTP 429). Serving a curated riddle meanwhile.',
        retryable: !isDailyCap,
        retryAfterMs: isDailyCap ? 5 * 60_000 : Math.max(15_000, waitMs * 4),
      };
    }

    if (res.status === 502 || res.status === 503 || res.status === 504) {
      console.warn(`[openrouter] ${options.model} HTTP ${res.status} (attempt ${capacityAttempt + 1}).`);
      if (capacityAttempt < maxRetries) {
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

    console.error(`[openrouter] ${options.model} non-retryable HTTP ${res.status}: ${errMsg}`);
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
  const model = resolveFreeModel(env.OPENROUTER_MODEL, DEFAULT_FREE_MODEL);
  const verifierModel = resolveFreeModel(
    env.OPENROUTER_VERIFIER_MODEL,
    DEFAULT_VERIFIER_MODEL
  );
  const generatorChain = [model, ...FALLBACK_GENERATOR_MODELS].filter(
    (m, idx, arr) => arr.indexOf(m) === idx
  );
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

  const baseUserPrompt = buildUserPrompt(payload);
  let lastValidationReason = 'Invalid model JSON response.';
  let generatorIdx = 0;

  for (let formatAttempt = 0; formatAttempt < 2; formatAttempt += 1) {
    const attemptUserPrompt =
      formatAttempt === 0
        ? baseUserPrompt
        : `${baseUserPrompt}\n\nIMPORTANT CORRECTION (previous draft rejected: ${lastValidationReason}): Write a completely fresh, factually accurate, strictly unambiguous riddle with 4 mutually exclusive, equal-length options and all required fields populated. Return ONLY raw JSON.`;

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: attemptUserPrompt },
    ];

    let upstream: UpstreamSuccess | UpstreamFailure | null = null;
    while (generatorIdx < generatorChain.length) {
      const candidateModel = generatorChain[generatorIdx];
      const hasBackup = generatorIdx + 1 < generatorChain.length;
      const attemptRes = await callOpenRouterAttempt({
        fetchFn,
        sleepFn,
        rngFn,
        apiKey,
        model: candidateModel,
        messages,
        referer,
        maxCapacityRetries: hasBackup ? 0 : MAX_CAPACITY_RETRIES,
      });

      if (attemptRes.ok) {
        upstream = attemptRes;
        break;
      }

      const fail = attemptRes as UpstreamFailure;
      upstream = fail;
      const isAuthOrDailyCap =
        fail.code === 'AUTH_ERROR' || /daily free quota/i.test(fail.message);
      if (!hasBackup || isAuthOrDailyCap) {
        break;
      }
      console.warn(
        `[openrouter] Generator ${candidateModel} returned ${fail.code}; trying free backup ${generatorChain[generatorIdx + 1]}.`
      );
      generatorIdx += 1;
    }

    if (!upstream || !upstream.ok) {
      const fail = (upstream ?? {
        ok: false,
        status: 502,
        code: 'UPSTREAM_ERROR',
        message: 'Unable to reach OpenRouter free tier.',
        retryable: true,
      }) as UpstreamFailure;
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
      continue;
    }

    const validResult = validation as ValidationSuccess;
    if (
      formatAttempt === 0 &&
      payload.recentStems.length > 0 &&
      isDuplicateStem(validResult.riddle.riddle, payload.recentStems)
    ) {
      lastValidationReason = 'Model repeated a recent riddle stem.';
      console.warn('[openrouter] Model repeated a recent riddle stem; retrying once.');
      continue;
    }

    const quality = checkRiddleQuality(validResult.riddle, {
      strictBalance: formatAttempt === 0,
    });
    if (!quality.ok) {
      const qFail = quality as { ok: false; hard: boolean; reason: string };
      lastValidationReason = qFail.reason;
      console.warn(
        `[openrouter] Quality gate rejected attempt ${formatAttempt + 1} (hard=${String(qFail.hard)}): ${qFail.reason}`
      );
      if (formatAttempt === 0 || qFail.hard) {
        continue;
      }
    }

    const preferredBackups = [
      FALLBACK_VERIFIER_MODEL,
      SECONDARY_VERIFIER_MODEL,
      'nvidia/nemotron-3.5-lightning:free',
      'openrouter/free',
    ];
    const verifierBackups = [
      ...preferredBackups.filter((m) => m !== verifierModel && m !== okUpstream.modelUsed),
      ...(okUpstream.modelUsed !== verifierModel && preferredBackups.includes(okUpstream.modelUsed)
        ? [okUpstream.modelUsed]
        : []),
    ];
    const critic = await verifyRiddleWithCritic({
      riddle: validResult.riddle,
      fetchFn,
      sleepFn,
      rngFn,
      apiKey,
      model: verifierModel,
      fallbackModels: verifierBackups,
      referer,
    });

    if (!critic.ok) {
      if ('upstream' in critic) {
        const cFail = critic.upstream;
        return {
          status: cFail.status,
          body: {
            ok: false,
            code: cFail.code,
            error: cFail.message,
            retryable: cFail.retryable,
            retryAfterMs: cFail.retryAfterMs,
          },
        };
      }
      const cErr = critic as { ok: false; reason: string };
      lastValidationReason = cErr.reason;
      console.warn(`[openrouter] Verifier output invalid on attempt ${formatAttempt + 1}: ${cErr.reason}`);
      continue;
    }

    const criticOk = critic as
      | { ok: true; pass: true; confidence: number; modelUsed: string }
      | { ok: true; pass: false; confidence: number; issues: string[]; modelUsed: string };

    if (!criticOk.pass) {
      const failCritic = criticOk as { ok: true; pass: false; confidence: number; issues: string[]; modelUsed: string };
      lastValidationReason = `Critic rejected (${failCritic.confidence}/5): ${failCritic.issues.join('; ')}`;
      console.warn(`[openrouter] ${lastValidationReason}`);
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
        verified: true,
        verifierModel: criticOk.modelUsed,
      },
    };
  }

  return {
    status: 502,
    body: {
      ok: false,
      code: 'INVALID_MODEL_OUTPUT',
      error: `Model output could not be verified (${lastValidationReason}). Serving a curated riddle.`,
      retryable: true,
    },
  };
}

export function handleRiddleHealthRequest(env: EnvLike = process.env): Response {
  const configured = Boolean(normalizeOpenRouterKey(env.OPENROUTER_API_KEY));
  const model = resolveFreeModel(env.OPENROUTER_MODEL, DEFAULT_FREE_MODEL);
  const verifierModel = resolveFreeModel(
    env.OPENROUTER_VERIFIER_MODEL,
    DEFAULT_VERIFIER_MODEL
  );
  return new Response(
    JSON.stringify({
      ok: true,
      configured,
      model,
      generatorFallbacks: FALLBACK_GENERATOR_MODELS,
      verifierModel,
      verifierFallbacks: [
        FALLBACK_VERIFIER_MODEL,
        SECONDARY_VERIFIER_MODEL,
        'nvidia/nemotron-3.5-lightning:free',
        'openrouter/free',
      ].filter((m) => m !== verifierModel),
      criticEnabled: true,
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
