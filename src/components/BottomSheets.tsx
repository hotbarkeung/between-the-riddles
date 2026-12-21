import React, { useEffect, useState } from 'react';
import {
  RIDDLE_CATEGORIES,
  type CategoryFilter,
  type DifficultyFilter,
  type HistoryEntry,
  type RiddleFilters,
  type StreakRecord,
  type ThemePreferences,
} from '../types.ts';
import type { ActiveSheet } from './TopBar.tsx';

interface BottomSheetsProps {
  activeSheet: ActiveSheet;
  onClose: () => void;
  filters: RiddleFilters;
  onApplyFilters: (next: RiddleFilters) => void;
  onGenerateLive: () => void;
  streak: StreakRecord;
  history: HistoryEntry[];
  deckTotal: number;
  dailyCount: number;
  onReviewEntry: (entry: HistoryEntry) => void;
  onResetCache: () => void;
  theme: ThemePreferences;
  onUpdateTheme: (next: ThemePreferences) => void;
}

const CATEGORY_OPTIONS: readonly CategoryFilter[] = ['Any', ...RIDDLE_CATEGORIES];
const DIFFICULTY_OPTIONS: readonly { value: DifficultyFilter; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

export const BottomSheets: React.FC<BottomSheetsProps> = ({
  activeSheet,
  onClose,
  filters,
  onApplyFilters,
  onGenerateLive,
  streak,
  history,
  deckTotal,
  dailyCount,
  onReviewEntry,
  onResetCache,
  theme,
  onUpdateTheme,
}) => {
  const [draftCategory, setDraftCategory] = useState<CategoryFilter>(filters.category);
  const [draftDifficulty, setDraftDifficulty] = useState<DifficultyFilter>(filters.difficulty);

  useEffect(() => {
    if (activeSheet === 'filters') {
      setDraftCategory(filters.category);
      setDraftDifficulty(filters.difficulty);
    }
  }, [activeSheet, filters]);

  useEffect(() => {
    if (!activeSheet) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSheet, onClose]);

  if (!activeSheet) return null;

  const sheetTitle =
    activeSheet === 'filters'
      ? 'Category & Difficulty'
      : activeSheet === 'streak'
        ? 'Riddle Record & Streak'
        : activeSheet === 'history'
          ? 'Session History & Deck'
          : 'How to Play & Display';

  const totalAttempts = streak.totalSolved + streak.totalMissed;
  const accuracyPct = totalAttempts > 0 ? Math.round((streak.totalSolved / totalAttempts) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottom-sheet-title"
    >
      <div
        className="w-full max-w-[420px] rounded-t-2xl p-5 safe-sheet-padding max-h-[82dvh] overflow-y-auto overscroll-contain animate-sheet-in"
        style={{
          backgroundColor: 'var(--card)',
          borderTop: 'var(--border-width) solid var(--border)',
          borderLeft: 'var(--border-width) solid var(--border)',
          borderRight: 'var(--border-width) solid var(--border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-2 pb-3 editorial-hairline-b">
          <h2 id="bottom-sheet-title" className="font-editorial text-lg font-semibold">
            {sheetTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-sm font-tabular"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: 'var(--border-width) solid var(--border)',
            }}
          >
            ✕
          </button>
        </div>

        {/* FILTERS SHEET */}
        {activeSheet === 'filters' && (
          <div className="pt-4 space-y-4">
            <div>
              <span className="font-tabular uppercase tracking-wider text-[10px] font-semibold text-[var(--muted)] block mb-2">
                Category
              </span>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORY_OPTIONS.map((cat) => {
                  const selected = draftCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDraftCategory(cat)}
                      aria-pressed={selected}
                      className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium text-left transition-colors active:scale-[0.99] ${
                        cat === 'Any' ? 'col-span-2' : ''
                      }`}
                      style={{
                        backgroundColor: selected ? 'var(--hit-bg)' : 'var(--surface-subtle)',
                        color: selected ? 'var(--hit)' : 'var(--ink)',
                        border: `var(--border-width) solid ${selected ? 'var(--hit)' : 'var(--border)'}`,
                      }}
                    >
                      {cat === 'Any' ? 'All Categories (Mixed)' : cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="font-tabular uppercase tracking-wider text-[10px] font-semibold text-[var(--muted)] block mb-2">
                Difficulty
              </span>
              <div className="grid grid-cols-4 gap-2">
                {DIFFICULTY_OPTIONS.map((diff) => {
                  const selected = draftDifficulty === diff.value;
                  return (
                    <button
                      key={diff.value}
                      type="button"
                      onClick={() => setDraftDifficulty(diff.value)}
                      aria-pressed={selected}
                      className="min-h-[44px] px-2 py-2 rounded-lg text-xs font-medium text-center transition-colors active:scale-[0.99]"
                      style={{
                        backgroundColor: selected ? 'var(--hit-bg)' : 'var(--surface-subtle)',
                        color: selected ? 'var(--hit)' : 'var(--ink)',
                        border: `var(--border-width) solid ${selected ? 'var(--hit)' : 'var(--border)'}`,
                      }}
                    >
                      {diff.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onApplyFilters({ category: draftCategory, difficulty: draftDifficulty });
                onClose();
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-lg font-medium text-sm transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--ink)',
                color: 'var(--canvas)',
              }}
            >
              Apply Filters & Deal Instant Riddle
            </button>

            <button
              type="button"
              onClick={() => {
                onApplyFilters({ category: draftCategory, difficulty: draftDifficulty });
                onClose();
                onGenerateLive();
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg font-medium text-xs font-tabular transition-colors active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
                color: 'var(--ink)',
              }}
            >
              Or Generate 1 Live AI Riddle (Optional)
            </button>

            <p className="text-[11px] text-[var(--muted)] text-center leading-snug">
              Deals instantaneously from {deckTotal} unique riddles with zero repeats until exhausted.
            </p>
          </div>
        )}

        {/* STREAK & STATS SHEET */}
        {activeSheet === 'streak' && (
          <div className="pt-4 space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div
                className="p-3 rounded-lg"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <div className="font-tabular text-2xl font-semibold">{streak.currentStreak}</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">Streak</div>
              </div>
              <div
                className="p-3 rounded-lg"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <div className="font-tabular text-2xl font-semibold">{streak.maxStreak}</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">Best</div>
              </div>
              <div
                className="p-3 rounded-lg"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <div className="font-tabular text-2xl font-semibold">{accuracyPct}%</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">Accuracy</div>
              </div>
            </div>

            <div
              className="p-3.5 rounded-lg space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
              }}
            >
              <div className="font-tabular uppercase tracking-wider text-[10px] font-semibold text-[var(--muted)]">
                Lifetime Riddle Accuracy
              </div>
              <div className="flex items-center justify-between">
                <span>● Solved (no hint)</span>
                <span className="font-tabular font-semibold">{streak.firstTryNoHintCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>◐ Solved (with hint)</span>
                <span className="font-tabular font-semibold">{streak.solvedWithHintCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>○ Missed</span>
                <span className="font-tabular font-semibold">{streak.totalMissed}</span>
              </div>
            </div>
          </div>
        )}

        {/* HISTORY & QUEUE SHEET */}
        {activeSheet === 'history' && (
          <div className="pt-4 space-y-3">
            <div
              className="p-3 rounded-lg flex items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
              }}
            >
              <div>
                <span className="font-tabular uppercase tracking-wider text-[10px] font-semibold text-[var(--muted)] block">
                  Instant Verified Deck
                </span>
                <span>
                  {deckTotal} unique riddles ready
                  {dailyCount > 0
                    ? ` (${dailyCount} daily + ${Math.max(0, deckTotal - dailyCount)} curated)`
                    : ' (curated library)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onResetCache();
                  onClose();
                }}
                className="min-h-[44px] px-3 rounded-lg text-[11px] font-tabular font-semibold shrink-0"
                style={{
                  backgroundColor: 'var(--card)',
                  border: 'var(--border-width) solid var(--border)',
                  color: 'var(--ink)',
                }}
              >
                Reset
              </button>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-4 text-center">
                Solved riddles from your sessions will appear here for review.
              </p>
            ) : (
              <div className="space-y-2">
                {history.map((entry) => {
                  const firstLine = entry.riddle.riddle.split('\n')[0] ?? entry.riddle.riddle;
                  return (
                    <button
                      key={entry.riddle.id}
                      type="button"
                      onClick={() => {
                        onReviewEntry(entry);
                        onClose();
                      }}
                      className="w-full min-h-[52px] px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors active:scale-[0.99]"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        border: 'var(--border-width) solid var(--border)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{firstLine}</div>
                        <div className="text-[10px] font-tabular text-[var(--muted)] mt-0.5 uppercase">
                          {entry.riddle.category} · {entry.riddle.difficulty} ·{' '}
                          {entry.riddle.source === 'daily'
                            ? 'Daily'
                            : entry.riddle.source === 'fallback'
                              ? 'Curated'
                              : 'AI'}
                        </div>
                      </div>
                      <span
                        className="shrink-0 text-xs font-tabular font-semibold"
                        style={{
                          color: entry.vote.isCorrect
                            ? entry.vote.hintUsed
                              ? 'var(--nudge)'
                              : 'var(--hit)'
                            : 'var(--miss)',
                        }}
                      >
                        {entry.vote.isCorrect ? (entry.vote.hintUsed ? '◐' : '●') : '○'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* HELP & SETTINGS SHEET */}
        {activeSheet === 'settings' && (
          <div className="pt-4 space-y-4">
            <div
              className="p-3.5 rounded-lg space-y-2 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
              }}
            >
              <div className="font-tabular uppercase tracking-wider text-[10px] font-semibold text-[var(--muted)]">
                How to Play Between the Riddles
              </div>
              <p>
                <strong>1. Read & Nudge:</strong> Each card delivers a crisp 1–3 line riddle with a
                category/difficulty pill and an optional collapsible hint.
              </p>
              <p>
                <strong>2. One-Tap Poll:</strong> Pick one of the four shuffled options to lock
                your vote, view the simulated solo poll bars, and reveal the explanation.
              </p>
              <p>
                <strong>3. Instant + Optional Free AI:</strong> Normal play deals instantly from
                60 curated riddles plus a daily auto-generated deck. Tap <strong>Live AI</strong>{' '}
                anytime to generate & verify a fresh riddle via free OpenRouter models (
                <code>z-ai/glm-5.3:free</code>, <code>google/gemma-4-26b-a4b-it:free</code>,{' '}
                <code>google/gemma-4-31b-it:free</code>, <code>recursive/flint-v1.1:free</code>,{' '}
                <code>openrouter/free</code>) — zero paid fallbacks.
              </p>
            </div>

            {/* Theme Toggles */}
            <div className="space-y-2">
              <button
                type="button"
                role="switch"
                aria-checked={theme.darkMode}
                onClick={() =>
                  onUpdateTheme({
                    ...theme,
                    darkMode: !theme.darkMode,
                  })
                }
                className="w-full min-h-[52px] px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">Warm Dark Mode</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug">
                    Evening newsprint palette (#161514)
                  </div>
                </div>
                <span
                  className="shrink-0 px-2.5 py-1 rounded text-xs font-tabular font-semibold"
                  style={{
                    backgroundColor: theme.darkMode ? 'var(--hit)' : 'var(--card)',
                    color: theme.darkMode ? 'var(--hit-ink)' : 'var(--muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {theme.darkMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={theme.highContrast}
                onClick={() =>
                  onUpdateTheme({
                    ...theme,
                    highContrast: !theme.highContrast,
                  })
                }
                className="w-full min-h-[52px] px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">High-Contrast Mode</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug">
                    2px crisp borders & colorblind-safe 🟦/🟧 share grid
                  </div>
                </div>
                <span
                  className="shrink-0 px-2.5 py-1 rounded text-xs font-tabular font-semibold"
                  style={{
                    backgroundColor: theme.highContrast ? 'var(--hit)' : 'var(--card)',
                    color: theme.highContrast ? 'var(--hit-ink)' : 'var(--muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {theme.highContrast ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
