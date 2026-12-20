import type {
  HistoryEntry,
  RiddleFilters,
  RiddleItem,
  StreakRecord,
  ThemePreferences,
  VoteRecord,
} from '../types.ts';

const STORAGE_KEYS = {
  VOTES: 'btr_votes_v1',
  HISTORY: 'btr_history_v1',
  STREAK: 'btr_streak_v1',
  THEME: 'btr_theme_v1',
  RECENT_STEMS: 'btr_recent_stems_v1',
  QUEUE_CACHE: 'btr_session_queue_v1',
  COOLDOWN: 'btr_rate_cooldown_v1',
} as const;

const MAX_HISTORY_ITEMS = 40;
const MAX_RECENT_STEMS = 24;

function canUseLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function canUseSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function safeRead<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Gracefully ignore storage quota / private browsing failures
  }
}

export function getVotesMap(): Record<string, VoteRecord> {
  if (!canUseLocalStorage()) return {};
  return safeRead<Record<string, VoteRecord>>(window.localStorage, STORAGE_KEYS.VOTES, {});
}

export function saveVoteRecord(vote: VoteRecord): void {
  if (!canUseLocalStorage()) return;
  const map = getVotesMap();
  map[vote.riddleId] = vote;
  safeWrite(window.localStorage, STORAGE_KEYS.VOTES, map);
}

export function getHistory(): HistoryEntry[] {
  if (!canUseLocalStorage()) return [];
  return safeRead<HistoryEntry[]>(window.localStorage, STORAGE_KEYS.HISTORY, []);
}

export function appendHistoryEntry(entry: HistoryEntry): HistoryEntry[] {
  const existing = getHistory().filter((item) => item.riddle.id !== entry.riddle.id);
  const next = [entry, ...existing].slice(0, MAX_HISTORY_ITEMS);
  if (canUseLocalStorage()) {
    safeWrite(window.localStorage, STORAGE_KEYS.HISTORY, next);
  }
  return next;
}

export function getStreakRecord(): StreakRecord {
  if (!canUseLocalStorage()) {
    return {
      currentStreak: 0,
      maxStreak: 0,
      totalSolved: 0,
      totalMissed: 0,
      firstTryNoHintCount: 0,
      solvedWithHintCount: 0,
    };
  }
  return safeRead<StreakRecord>(window.localStorage, STORAGE_KEYS.STREAK, {
    currentStreak: 0,
    maxStreak: 0,
    totalSolved: 0,
    totalMissed: 0,
    firstTryNoHintCount: 0,
    solvedWithHintCount: 0,
  });
}

export function recordRiddleOutcome(isCorrect: boolean, hintUsed: boolean): StreakRecord {
  const prev = getStreakRecord();
  const nextStreak = isCorrect ? prev.currentStreak + 1 : 0;
  const updated: StreakRecord = {
    currentStreak: nextStreak,
    maxStreak: Math.max(prev.maxStreak, nextStreak),
    totalSolved: prev.totalSolved + (isCorrect ? 1 : 0),
    totalMissed: prev.totalMissed + (isCorrect ? 0 : 1),
    firstTryNoHintCount: prev.firstTryNoHintCount + (isCorrect && !hintUsed ? 1 : 0),
    solvedWithHintCount: prev.solvedWithHintCount + (isCorrect && hintUsed ? 1 : 0),
  };
  if (canUseLocalStorage()) {
    safeWrite(window.localStorage, STORAGE_KEYS.STREAK, updated);
  }
  return updated;
}

export function getThemePreferences(): ThemePreferences {
  if (!canUseLocalStorage()) {
    return { darkMode: false, highContrast: false };
  }
  return safeRead<ThemePreferences>(window.localStorage, STORAGE_KEYS.THEME, {
    darkMode: false,
    highContrast: false,
  });
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  if (!canUseLocalStorage()) return;
  safeWrite(window.localStorage, STORAGE_KEYS.THEME, prefs);
}

export function getRecentStems(): string[] {
  if (!canUseSessionStorage()) return [];
  return safeRead<string[]>(window.sessionStorage, STORAGE_KEYS.RECENT_STEMS, []);
}

export function recordRecentStem(stem: string): string[] {
  const cleaned = stem.replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!cleaned) return getRecentStems();
  const existing = getRecentStems().filter((s) => s !== cleaned);
  const next = [cleaned, ...existing].slice(0, MAX_RECENT_STEMS);
  if (canUseSessionStorage()) {
    safeWrite(window.sessionStorage, STORAGE_KEYS.RECENT_STEMS, next);
  }
  return next;
}

export interface SessionQueueCache {
  filterKey: string;
  current: RiddleItem | null;
  queue: RiddleItem[];
}

export function buildFilterKey(filters: RiddleFilters): string {
  return `${filters.category}|${filters.difficulty}`;
}

export function getSessionQueueCache(): SessionQueueCache {
  if (!canUseSessionStorage()) {
    return { filterKey: 'Any|any', current: null, queue: [] };
  }
  return safeRead<SessionQueueCache>(window.sessionStorage, STORAGE_KEYS.QUEUE_CACHE, {
    filterKey: 'Any|any',
    current: null,
    queue: [],
  });
}

export function saveSessionQueueCache(cache: SessionQueueCache): void {
  if (!canUseSessionStorage()) return;
  safeWrite(window.sessionStorage, STORAGE_KEYS.QUEUE_CACHE, {
    ...cache,
    queue: cache.queue.slice(0, 4),
  });
}

export interface CooldownState {
  untilMs: number;
  reasonCode: string;
  message: string;
}

export function getCooldownState(): CooldownState | null {
  if (!canUseSessionStorage()) return null;
  const state = safeRead<CooldownState | null>(
    window.sessionStorage,
    STORAGE_KEYS.COOLDOWN,
    null
  );
  if (!state || state.untilMs <= Date.now()) {
    return null;
  }
  return state;
}

export function saveCooldownState(state: CooldownState | null): void {
  if (!canUseSessionStorage()) return;
  if (!state) {
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.COOLDOWN);
    } catch {
      // Ignore
    }
    return;
  }
  safeWrite(window.sessionStorage, STORAGE_KEYS.COOLDOWN, state);
}

export function clearSessionCache(): void {
  if (!canUseSessionStorage()) return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.QUEUE_CACHE);
    window.sessionStorage.removeItem(STORAGE_KEYS.RECENT_STEMS);
    window.sessionStorage.removeItem(STORAGE_KEYS.COOLDOWN);
  } catch {
    // Ignore
  }
}
