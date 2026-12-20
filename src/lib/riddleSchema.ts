import type {
  Difficulty,
  OptionId,
  RawRiddle,
  RiddleOption,
} from '../types.ts';

export const OPTION_IDS: readonly OptionId[] = ['A', 'B', 'C', 'D'] as const;
const VALID_DIFFICULTIES = new Set<Difficulty>(['easy', 'medium', 'hard']);

function stripControlChars(input: string): string {
  // Preserve newlines for multi-line riddles while removing ASCII control characters
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function sanitizeSingleLine(input: string, maxLen: number): string {
  return stripControlChars(input)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function sanitizeRiddleText(input: string, maxLen = 480): string {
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

export function normalizeCategoryLabel(raw: string): string {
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

export function normalizeStem(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'`‘’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashStem(text: string): string {
  const normalized = normalizeStem(text);
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `r-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function isDuplicateStem(candidateRiddle: string, recentStems: string[]): boolean {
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

/**
 * Strips markdown code fences and extracts the first balanced JSON object `{ ... }`
 * safely while respecting JSON string literals and backslash escapes.
 */
export function extractJsonObjectString(rawText: string): string | null {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;

  // Prefer fenced code block contents if present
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

export type ValidationResult =
  | { ok: true; riddle: RawRiddle }
  | { ok: false; reason: string };

export function validateRiddleObject(value: unknown): ValidationResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'Root JSON value must be an object.' };
  }

  const obj = value as Record<string, unknown>;

  if (typeof obj.riddle !== 'string') {
    return { ok: false, reason: 'Field "riddle" must be a string.' };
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
  const difficultyRaw = obj.difficulty.trim().toLowerCase() as Difficulty;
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

  if (!Array.isArray(obj.options) || obj.options.length !== 4) {
    return { ok: false, reason: 'Field "options" must be an array of exactly 4 items.' };
  }

  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const optionsList: RiddleOption[] = [];

  for (let i = 0; i < 4; i += 1) {
    const entry = obj.options[i];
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
      difficulty: difficultyRaw,
      hint,
      options: optionsList as [RiddleOption, RiddleOption, RiddleOption, RiddleOption],
      correctOptionId,
      explanation,
    },
  };
}

export function parseAndValidateRiddlePayload(rawText: string): ValidationResult {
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

  return validateRiddleObject(parsed);
}

/**
 * Fisher-Yates shuffles option order and re-labels visual slots A-D cleanly
 * while keeping `correctOptionId` pointing to the right option text.
 */
export function shuffleRiddleOptions(
  riddle: RawRiddle,
  rng: () => number = Math.random
): RawRiddle {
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
    if (item.isCorrect) {
      nextCorrect = slotId;
    }
    return { id: slotId, text: item.text };
  }) as [RiddleOption, RiddleOption, RiddleOption, RiddleOption];

  return {
    ...riddle,
    options: nextOptions,
    correctOptionId: nextCorrect,
  };
}
