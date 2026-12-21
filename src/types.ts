export type OptionId = 'A' | 'B' | 'C' | 'D';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type DifficultyFilter = 'any' | Difficulty;

export const RIDDLE_CATEGORIES = [
  'Wordplay',
  'Logic',
  'Everyday Objects',
  'Lateral Thinking',
] as const;

export type RiddleCategory = (typeof RIDDLE_CATEGORIES)[number];

export type CategoryFilter = 'Any' | RiddleCategory;

export interface RiddleOption {
  id: OptionId;
  text: string;
}

export interface RawRiddle {
  riddle: string;
  category: string;
  difficulty: Difficulty;
  hint: string;
  options: [RiddleOption, RiddleOption, RiddleOption, RiddleOption];
  correctOptionId: OptionId;
  explanation: string;
}

export type RiddleSource = 'live' | 'daily' | 'cache' | 'fallback';

export interface RiddleItem extends RawRiddle {
  id: string;
  stemKey: string;
  source: RiddleSource;
  model?: string;
  baseVotes: [number, number, number, number];
  createdAt: string;
}

export interface RiddleFilters {
  category: CategoryFilter;
  difficulty: DifficultyFilter;
}

export interface VoteRecord {
  riddleId: string;
  selectedOptionId: OptionId;
  isCorrect: boolean;
  hintUsed: boolean;
  votedAt: string;
}

export interface HistoryEntry {
  riddle: RiddleItem;
  vote: VoteRecord;
}

export interface StreakRecord {
  currentStreak: number;
  maxStreak: number;
  totalSolved: number;
  totalMissed: number;
  firstTryNoHintCount: number;
  solvedWithHintCount: number;
}

export interface ThemePreferences {
  darkMode: boolean;
  highContrast: boolean;
}

export type ApiErrorCode =
  | 'MISSING_KEY'
  | 'AUTH_ERROR'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'INVALID_MODEL_OUTPUT'
  | 'BAD_REQUEST'
  | 'TIMEOUT'
  | 'NETWORK_ERROR';

export interface RiddleApiSuccess {
  ok: true;
  riddle: RawRiddle;
  model: string;
  attempts: number;
  usedFallbackReason?: never;
}

export interface RiddleApiError {
  ok: false;
  code: ApiErrorCode;
  error: string;
  retryable: boolean;
  retryAfterMs?: number;
}

export type RiddleApiResponse = RiddleApiSuccess | RiddleApiError;

export interface FallbackNotice {
  code: ApiErrorCode | 'OFFLINE';
  message: string;
  retryAfterMs?: number;
}
