import React, { useEffect, useMemo, useState } from 'react';
import { computePollStats } from '../lib/pollMath.ts';
import type { FallbackNotice, OptionId, RiddleItem, VoteRecord } from '../types.ts';

interface RiddlePollCardProps {
  riddle: RiddleItem | null;
  isLoading: boolean;
  isGeneratingLive: boolean;
  hintOpen: boolean;
  vote: VoteRecord | null;
  fallbackNotice: FallbackNotice | null;
  deckTotal: number;
  onToggleHint: () => void;
  onVote: (optionId: OptionId) => void;
  onNext: () => void;
  onGenerateLive: () => void;
  onCancelLive: () => void;
  onOpenSummary?: () => void;
  showBatchPrompt?: boolean;
  isReviewing?: boolean;
}

export const RiddlePollCard: React.FC<RiddlePollCardProps> = ({
  riddle,
  isLoading,
  isGeneratingLive,
  hintOpen,
  vote,
  fallbackNotice,
  deckTotal,
  onToggleHint,
  onVote,
  onNext,
  onGenerateLive,
  onCancelLive,
  onOpenSummary,
  showBatchPrompt,
  isReviewing,
}) => {
  const hasVoted = vote !== null;
  const [animateBars, setAnimateBars] = useState(false);
  const [countProgress, setCountProgress] = useState(0);

  const stats = useMemo(() => {
    if (!riddle) return { total: 0, counts: [0, 0, 0, 0], percentages: [0, 0, 0, 0] };
    return computePollStats(riddle.baseVotes, riddle.options, vote?.selectedOptionId ?? null);
  }, [riddle, vote?.selectedOptionId]);

  useEffect(() => {
    if (!hasVoted || !riddle) {
      setAnimateBars(false);
      setCountProgress(0);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setAnimateBars(true);
      setCountProgress(1);
      return;
    }

    setAnimateBars(false);
    setCountProgress(0);

    let rafId = 0;
    const durationMs = 380;
    const startTime = performance.now();

    rafId = requestAnimationFrame(() => {
      setAnimateBars(true);
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const ratio = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - ratio, 3);
        setCountProgress(eased);
        if (ratio < 1) {
          rafId = requestAnimationFrame(tick);
        }
      };
      rafId = requestAnimationFrame(tick);
    });

    return () => cancelAnimationFrame(rafId);
  }, [hasVoted, riddle?.id, vote?.selectedOptionId]);

  // Quiet editorial loading state inside the single card container
  if (isLoading || !riddle) {
    return (
      <section
        aria-busy="true"
        aria-live="polite"
        className="editorial-card rounded-xl p-4 sm:p-5 flex flex-col max-h-full overflow-hidden animate-editorial-in"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 editorial-hairline-b">
          <span className="text-[11px] font-tabular uppercase tracking-[0.08em] text-[var(--muted)] font-medium">
            TYPESETTING RIDDLE
          </span>
          <span
            className="text-[11px] font-tabular px-2 py-0.5 rounded"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--muted)' }}
          >
            free-tier AI
          </span>
        </div>

        <div className="py-6 space-y-3 animate-editorial-pulse">
          <div className="h-5 w-11/12 rounded" style={{ backgroundColor: 'var(--surface-subtle)' }} />
          <div className="h-5 w-4/5 rounded" style={{ backgroundColor: 'var(--surface-subtle)' }} />
          <div className="h-5 w-3/5 rounded" style={{ backgroundColor: 'var(--surface-subtle)' }} />
        </div>

        <div className="space-y-2 animate-editorial-pulse">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-12 w-full rounded-lg"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
              }}
            />
          ))}
        </div>

        <p className="mt-4 text-xs font-tabular text-center text-[var(--muted)]">
          {isGeneratingLive
            ? 'Generating & fact-checking a fresh free-AI riddle…'
            : 'Preparing your next riddle…'}
        </p>

        {isGeneratingLive && (
          <button
            type="button"
            onClick={onCancelLive}
            className="mt-3 min-h-[44px] w-full rounded-lg text-xs font-tabular font-semibold transition-colors active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: 'var(--border-width) solid var(--border)',
              color: 'var(--ink)',
            }}
          >
            Use Instant Curated Riddle Instead
          </button>
        )}
      </section>
    );
  }

  const isCorrect = vote?.isCorrect ?? false;
  const correctOption = riddle.options.find((o) => o.id === riddle.correctOptionId);

  return (
    <section
      key={riddle.id}
      aria-labelledby={`riddle-heading-${riddle.id}`}
      className="editorial-card rounded-xl p-4 sm:p-5 flex flex-col max-h-full overflow-hidden animate-editorial-in"
    >
      {/* Pinned Meta Row: Category + Difficulty Pill & Status Badge */}
      <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 editorial-hairline-b">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-tabular uppercase tracking-[0.08em] text-[var(--muted)] font-medium truncate">
            {riddle.category}
          </span>
          <span
            className="shrink-0 text-[10px] font-tabular uppercase tracking-wider px-1.5 py-0.5 rounded font-semibold"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color:
                riddle.difficulty === 'hard'
                  ? 'var(--miss)'
                  : riddle.difficulty === 'medium'
                    ? 'var(--nudge)'
                    : 'var(--hit)',
              border: '1px solid var(--border)',
            }}
          >
            {riddle.difficulty}
          </span>
        </div>

        {!hasVoted ? (
          <span
            className="shrink-0 text-[11px] font-tabular px-2 py-0.5 rounded"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--muted)',
            }}
          >
            1 Tap Vote
          </span>
        ) : (
          <span
            className="shrink-0 text-[11px] font-tabular font-semibold px-2 py-0.5 rounded"
            style={{
              backgroundColor: isCorrect
                ? vote.hintUsed
                  ? 'var(--nudge-bg)'
                  : 'var(--hit-bg)'
                : 'var(--miss-bg)',
              color: isCorrect
                ? vote.hintUsed
                  ? 'var(--nudge)'
                  : 'var(--hit)'
                : 'var(--miss)',
            }}
          >
            {isCorrect ? (vote.hintUsed ? '◐ Solved w/ Hint' : '● Solved') : '○ Missed'}
          </span>
        )}
      </div>

      {/* Scrollable Middle Body (keeps pinned Next CTA inside viewport on short screens) */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5"
        style={{ scrollbarWidth: 'thin' }}
      >
        {/* Quiet Non-Blocking Live AI Notice */}
        {fallbackNotice && (
          <div
            role="status"
            className="mt-2.5 px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-[11px] leading-snug"
            style={{
              backgroundColor: 'var(--nudge-bg)',
              borderLeft: '3px solid var(--nudge)',
              color: 'var(--ink)',
            }}
          >
            <span className="min-w-0">{fallbackNotice.message}</span>
            <button
              type="button"
              onClick={onGenerateLive}
              className="shrink-0 px-2 py-1 rounded text-[10px] font-tabular font-semibold uppercase tracking-wider underline underline-offset-2"
              style={{ color: 'var(--nudge)' }}
            >
              Retry AI
            </button>
          </div>
        )}

        {/* Hero Riddle Text */}
        <div className="pt-3.5 pb-2.5">
          <h2
            id={`riddle-heading-${riddle.id}`}
            className="font-editorial text-[1.1rem] sm:text-[1.16rem] leading-[1.36] font-normal text-[var(--ink)] whitespace-pre-line"
          >
            {riddle.riddle}
          </h2>
        </div>

        {/* Optional Subtle Hint Toggle */}
        {riddle.hint && (
          <div className="mb-2.5">
            <button
              type="button"
              onClick={onToggleHint}
              aria-expanded={hintOpen}
              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors active:scale-[0.99]"
              style={{
                backgroundColor: hintOpen ? 'var(--nudge-bg)' : 'var(--surface-subtle)',
                color: hintOpen ? 'var(--nudge)' : 'var(--muted)',
                border: 'var(--border-width) solid var(--border)',
              }}
            >
              <span aria-hidden="true" className="font-tabular">
                {hintOpen ? '−' : '+'}
              </span>
              <span>{hintOpen ? 'Hide hint' : 'Show hint'}</span>
            </button>

            {hintOpen && (
              <div
                className="mt-2 px-3.5 py-2.5 rounded-lg text-xs leading-relaxed animate-editorial-in"
                style={{
                  backgroundColor: 'var(--nudge-bg)',
                  color: 'var(--ink)',
                  borderLeft: '3px solid var(--nudge)',
                }}
              >
                <span className="font-tabular uppercase tracking-wider text-[10px] font-semibold block mb-0.5 text-[var(--nudge)]">
                  Editorial Hint
                </span>
                {riddle.hint}
              </div>
            )}
          </div>
        )}

        {/* 4 Interactive Poll Options / Animated Split Result Bars */}
        <div
          className="flex flex-col gap-2 pb-1"
          role="group"
          aria-label={hasVoted ? 'Poll results and answer reveal' : 'Riddle answer poll'}
        >
          {riddle.options.map((opt, idx) => {
            const isPicked = vote?.selectedOptionId === opt.id;
            const isAnswer = opt.id === riddle.correctOptionId;
            const targetPct = stats.percentages[idx] ?? 0;
            const displayedPct = Math.round(targetPct * countProgress);

            if (!hasVoted) {
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onVote(opt.id)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-lg text-left flex items-center gap-3 transition-all active:scale-[0.99]"
                  style={{
                    backgroundColor: 'var(--card)',
                    border: 'var(--border-width) solid var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <span
                    className="w-6 h-6 rounded text-xs font-tabular font-semibold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--muted)',
                    }}
                  >
                    {opt.id}
                  </span>
                  <span className="text-[0.9rem] leading-snug">{opt.text}</span>
                </button>
              );
            }

            const isWrongPick = isPicked && !isAnswer;
            const borderColor = isAnswer
              ? 'var(--hit)'
              : isWrongPick
                ? 'var(--miss)'
                : 'var(--border)';
            const barFillColor = isAnswer
              ? 'var(--hit-bg)'
              : isWrongPick
                ? 'var(--miss-bg)'
                : 'var(--surface-subtle)';

            return (
              <div
                key={opt.id}
                className="relative w-full min-h-[50px] rounded-lg overflow-hidden px-3 py-2 flex items-center justify-between gap-2.5"
                style={{
                  backgroundColor: 'var(--card)',
                  border: `var(--border-width) solid ${borderColor}`,
                }}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 transition-[width] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: animateBars ? `${targetPct}%` : '0%',
                    backgroundColor: barFillColor,
                  }}
                />

                <div className="relative z-10 min-w-0 flex-1 flex items-center gap-2.5">
                  <span
                    className="w-6 h-6 rounded text-xs font-tabular font-semibold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isAnswer
                        ? 'var(--hit)'
                        : isWrongPick
                          ? 'var(--miss)'
                          : 'var(--card)',
                      color: isAnswer
                        ? 'var(--hit-ink)'
                        : isWrongPick
                          ? 'var(--miss-ink)'
                          : 'var(--muted)',
                      border:
                        isAnswer || isWrongPick
                          ? 'none'
                          : '1px solid var(--border)',
                    }}
                    aria-hidden="true"
                  >
                    {isAnswer ? '✓' : isWrongPick ? '✕' : opt.id}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[0.88rem] leading-snug ${
                          isAnswer || isPicked ? 'font-semibold' : ''
                        } ${isWrongPick ? 'line-through opacity-85' : ''}`}
                      >
                        {opt.text}
                      </span>
                      {isPicked && (
                        <span
                          className="text-[10px] font-tabular uppercase tracking-wider px-1.5 py-0.5 rounded font-semibold"
                          style={{
                            backgroundColor: isAnswer ? 'var(--hit)' : 'var(--miss)',
                            color: isAnswer ? 'var(--hit-ink)' : 'var(--miss-ink)',
                          }}
                        >
                          Your vote
                        </span>
                      )}
                      {isAnswer && !isPicked && (
                        <span
                          className="text-[10px] font-tabular uppercase tracking-wider px-1.5 py-0.5 rounded font-semibold"
                          style={{
                            backgroundColor: 'var(--hit)',
                            color: 'var(--hit-ink)',
                          }}
                        >
                          Answer
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="relative z-10 font-tabular text-sm font-semibold shrink-0">
                  {displayedPct}%
                </span>
              </div>
            );
          })}
        </div>

        {/* Honest Solo / Simulated Poll Distribution Label */}
        <p className="mt-1.5 text-[11px] font-tabular text-[var(--muted)]">
          {hasVoted
            ? `Simulated solo poll (${stats.total.toLocaleString()} demo votes) · your vote saved locally`
            : 'Solo mode · poll splits use a demo baseline + your local vote'}
        </p>

        {/* Animated Reveal Explanation */}
        {hasVoted && (
          <div
            className="mt-3 px-3.5 py-2.5 rounded-lg animate-editorial-in"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              borderLeft: `3px solid ${isCorrect ? 'var(--hit)' : 'var(--ink)'}`,
            }}
          >
            <span
              className="font-tabular uppercase tracking-[0.08em] text-[10px] font-semibold block mb-0.5"
              style={{ color: isCorrect ? 'var(--hit)' : 'var(--muted)' }}
            >
              {isCorrect
                ? 'Correct — sharp read'
                : `Answer: ${riddle.correctOptionId}${correctOption ? ` · ${correctOption.text}` : ''}`}
            </span>
            <p className="text-[0.85rem] leading-relaxed text-[var(--ink)]">
              {riddle.explanation}
            </p>
          </div>
        )}
      </div>

      {/* Pinned Bottom Action Row */}
      {hasVoted && (
        <div className="shrink-0 mt-3 pt-3 editorial-hairline-t animate-editorial-in space-y-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onNext}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--ink)',
                color: 'var(--canvas)',
              }}
            >
              <span>{isReviewing ? 'Back to Active Riddle' : 'Next Riddle'}</span>
              <span aria-hidden="true">→</span>
            </button>

            {showBatchPrompt && onOpenSummary && (
              <button
                type="button"
                onClick={onOpenSummary}
                className="min-h-[48px] px-3.5 py-2.5 rounded-lg font-medium text-xs font-tabular transition-colors active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                  color: 'var(--ink)',
                }}
              >
                Clipping
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] font-tabular text-[var(--muted)]">
            <span className="truncate">
              {riddle.source === 'live' && riddle.model
                ? `Live AI · ${riddle.model}`
                : riddle.source === 'daily'
                  ? 'Daily verified deck · instant'
                  : riddle.source === 'cache'
                    ? 'Cached AI · instant'
                    : `Curated deck (${deckTotal} ready) · instant`}
            </span>
            {!isReviewing && (
              <button
                type="button"
                onClick={onGenerateLive}
                className="shrink-0 px-2 py-1 rounded font-semibold underline underline-offset-2 transition-colors hover:opacity-80"
                style={{ color: 'var(--ink)' }}
              >
                New Live AI
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle pre-vote instant footer so users can also trigger optional Live AI on demand */}
      {!hasVoted && !isReviewing && (
        <div className="shrink-0 mt-2.5 pt-2 editorial-hairline-t flex items-center justify-between gap-2 text-[10px] font-tabular text-[var(--muted)]">
          <span>{deckTotal} instant riddles · zero wait</span>
          <button
            type="button"
            onClick={onGenerateLive}
            className="shrink-0 px-2 py-1 rounded font-semibold transition-colors active:scale-[0.99]"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: 'var(--border-width) solid var(--border)',
              color: 'var(--ink)',
            }}
          >
            Live AI ↻
          </button>
        </div>
      )}
    </section>
  );
};
