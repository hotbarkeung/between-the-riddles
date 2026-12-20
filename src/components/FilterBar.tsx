import React from 'react';
import type { HistoryEntry, RiddleFilters } from '../types.ts';

interface FilterBarProps {
  filters: RiddleFilters;
  recentBatch: HistoryEntry[];
  showSummary: boolean;
  onOpenFilters: () => void;
  onToggleSummary: () => void;
}

const SHORT_CATEGORY: Record<RiddleFilters['category'], string> = {
  Any: 'All topics',
  Wordplay: 'Wordplay',
  Logic: 'Logic',
  'Everyday Objects': 'Objects',
  'Lateral Thinking': 'Lateral',
};

const SHORT_DIFFICULTY: Record<RiddleFilters['difficulty'], string> = {
  any: 'All levels',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  recentBatch,
  showSummary,
  onOpenFilters,
  onToggleSummary,
}) => {
  const hasActiveFilter = filters.category !== 'Any' || filters.difficulty !== 'any';
  const batchSlots = [0, 1, 2, 3];

  return (
    <div className="shrink-0 py-2 flex items-center gap-2" aria-label="Filters and session progress">
      {/* Compact filter trigger matching hairline editorial styling */}
      <button
        type="button"
        onClick={onOpenFilters}
        aria-label={`Change riddle filters. Current: ${filters.category}, ${filters.difficulty}`}
        className="min-h-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-tabular shrink-0 transition-colors active:scale-[0.99]"
        style={{
          backgroundColor: hasActiveFilter ? 'var(--hit-bg)' : 'var(--surface-subtle)',
          color: hasActiveFilter ? 'var(--hit)' : 'var(--ink)',
          border: `var(--border-width) solid ${hasActiveFilter ? 'var(--hit)' : 'var(--border)'}`,
        }}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="7" y1="12" x2="17" y2="12" />
          <line x1="10" y1="18" x2="14" y2="18" />
        </svg>
        <span className="font-semibold">{SHORT_CATEGORY[filters.category]}</span>
        <span className="opacity-50" aria-hidden="true">·</span>
        <span>{SHORT_DIFFICULTY[filters.difficulty]}</span>
      </button>

      {/* Segmented 4-round session ticks echoing Read Between the Lines' StepBar */}
      <div className="flex-1 min-w-0 flex items-center gap-1" aria-label="Session round tracker">
        {batchSlots.map((slot) => {
          const entry = recentBatch[slot];
          const isSolved = entry?.vote.isCorrect === true;
          const barColor = !entry
            ? 'var(--border)'
            : isSolved
              ? entry.vote.hintUsed
                ? 'var(--nudge)'
                : 'var(--hit)'
              : 'var(--miss)';

          const glyph = !entry ? '' : isSolved ? (entry.vote.hintUsed ? '◐' : '●') : '○';

          return (
            <div key={slot} className="flex-1 flex flex-col justify-center gap-1 min-w-0">
              <div className="flex items-center justify-between text-[10px] font-tabular leading-none text-[var(--muted)] whitespace-nowrap">
                <span>0{slot + 1}</span>
                {glyph && (
                  <span
                    aria-hidden="true"
                    style={{
                      color: isSolved
                        ? entry.vote.hintUsed
                          ? 'var(--nudge)'
                          : 'var(--hit)'
                        : 'var(--miss)',
                    }}
                  >
                    {glyph}
                  </span>
                )}
              </div>
              <div
                className="w-full h-[3px] rounded-full transition-colors duration-200"
                style={{ backgroundColor: barColor }}
              />
            </div>
          );
        })}
      </div>

      {/* Optional Clipping Summary Toggle once at least 1 riddle has been answered */}
      {recentBatch.length > 0 && (
        <button
          type="button"
          onClick={onToggleSummary}
          aria-pressed={showSummary}
          aria-label={showSummary ? 'Return to active riddle' : 'Open session clipping summary'}
          className="min-h-[44px] px-2.5 rounded-lg shrink-0 text-[11px] font-tabular font-semibold transition-colors active:scale-[0.99]"
          style={{
            backgroundColor: showSummary ? 'var(--ink)' : 'var(--surface-subtle)',
            color: showSummary ? 'var(--canvas)' : 'var(--ink)',
            border: 'var(--border-width) solid var(--border)',
          }}
        >
          Card
        </button>
      )}
    </div>
  );
};
