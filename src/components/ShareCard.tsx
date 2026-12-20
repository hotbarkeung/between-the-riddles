import React, { useMemo, useState } from 'react';
import type { HistoryEntry, StreakRecord } from '../types.ts';

interface ShareCardProps {
  batch: HistoryEntry[];
  streak: StreakRecord;
  highContrast: boolean;
  onShowToast: (message: string) => void;
  onContinue: () => void;
  onOpenHistory: () => void;
}

function getEmoji(entry: HistoryEntry | undefined, highContrast: boolean): string {
  if (!entry) return '·';
  if (entry.vote.isCorrect) {
    if (entry.vote.hintUsed) return highContrast ? '🟧' : '🟨';
    return highContrast ? '🟦' : '⬛';
  }
  return '⬜';
}

function getGlyph(entry: HistoryEntry | undefined): string {
  if (!entry) return '–';
  if (entry.vote.isCorrect) return entry.vote.hintUsed ? '◐' : '●';
  return '○';
}

function computeEditorialRank(solved: number, total: number, noHint: number): {
  title: string;
  caption: string;
} {
  if (total === 0) {
    return {
      title: 'Awaiting First Entry',
      caption: 'Answer a riddle to print your session clipping.',
    };
  }
  const ratio = solved / total;
  if (ratio === 1 && noHint === total) {
    return {
      title: 'Chief Riddle Inspector',
      caption: 'Clean sweep without touching a single editorial hint.',
    };
  }
  if (ratio >= 0.75) {
    return {
      title: 'Sharp Between the Lines',
      caption: 'Even the misleading distractors rarely fooled you.',
    };
  }
  if (ratio >= 0.4) {
    return {
      title: 'Methodical Thinker',
      caption: 'Steady deduction with an eye for the second reading.',
    };
  }
  return {
    title: 'Fearless Literal Reader',
    caption: 'The trick phrasing earned this round—the next deck awaits.',
  };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const ShareCard: React.FC<ShareCardProps> = ({
  batch,
  streak,
  highContrast,
  onShowToast,
  onContinue,
  onOpenHistory,
}) => {
  const [copiedRecently, setCopiedRecently] = useState(false);

  const summary = useMemo(() => {
    const total = batch.length;
    const solved = batch.filter((e) => e.vote.isCorrect).length;
    const noHint = batch.filter((e) => e.vote.isCorrect && !e.vote.hintUsed).length;
    const rank = computeEditorialRank(solved, total, noHint);

    const emojiGrid = batch.map((e) => getEmoji(e, highContrast)).join('');
    const shareText = [
      `Between the Riddles · Session (${solved}/${total} solved)`,
      `${emojiGrid || '⬜'} · Streak: ${streak.currentStreak}`,
      `Rank: ${rank.title}`,
    ].join('\n');

    return { total, solved, rank, shareText };
  }, [batch, streak.currentStreak, highContrast]);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(summary.shareText);
    if (ok) {
      setCopiedRecently(true);
      onShowToast('Clipping copied to clipboard.');
      window.setTimeout(() => setCopiedRecently(false), 2400);
    } else {
      onShowToast('Unable to access clipboard automatically.');
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: 'Between the Riddles',
        text: summary.shareText,
      });
    } catch {
      // User cancelled share dialog
    }
  };

  return (
    <section
      aria-labelledby="clipping-heading"
      className="editorial-card rounded-xl p-4 sm:p-5 flex flex-col max-h-full overflow-y-auto overscroll-contain animate-editorial-in"
    >
      {/* Newspaper Clipping Header */}
      <div className="flex items-center justify-between gap-2 pb-3 editorial-hairline-b">
        <span className="text-[11px] font-tabular uppercase tracking-[0.08em] text-[var(--muted)] font-medium">
          SESSION CLIPPING
        </span>
        <span className="text-[11px] font-tabular text-[var(--muted)]">
          Streak: {streak.currentStreak}
        </span>
      </div>

      {/* Editorial Rank Title */}
      <div className="py-4 editorial-hairline-b text-center">
        <p className="text-[11px] font-tabular uppercase tracking-[0.1em] text-[var(--muted)] mb-1">
          Latest Round ({summary.solved}/{summary.total} solved)
        </p>
        <h2
          id="clipping-heading"
          className="font-editorial text-[1.42rem] sm:text-[1.52rem] leading-tight font-semibold text-[var(--ink)]"
        >
          {summary.rank.title}
        </h2>
        <p className="mt-1.5 text-xs text-[var(--muted)] leading-relaxed max-w-[32ch] mx-auto">
          {summary.rank.caption}
        </p>
      </div>

      {/* Visual Emoji + Glyph Grid */}
      <div className="py-3.5 editorial-hairline-b">
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((idx) => {
            const entry = batch[idx];
            const label = !entry
              ? 'Not yet played'
              : entry.vote.isCorrect
                ? entry.vote.hintUsed
                  ? 'Solved with hint'
                  : 'Solved cleanly'
                : 'Missed';
            return (
              <div
                key={idx}
                aria-label={`Riddle ${idx + 1}: ${label}`}
                className="rounded-lg py-2 px-1.5 flex flex-col items-center justify-center gap-1"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: 'var(--border-width) solid var(--border)',
                }}
              >
                <span className="text-lg leading-none" aria-hidden="true">
                  {getEmoji(entry, highContrast)}
                </span>
                <span className="text-[10px] font-tabular text-[var(--muted)]">
                  0{idx + 1} {getGlyph(entry)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-3 text-[11px] font-tabular text-[var(--muted)]">
          <span>{highContrast ? '🟦' : '⬛'} ● no hint</span>
          <span>{highContrast ? '🟧' : '🟨'} ◐ hint</span>
          <span>⬜ ○ missed</span>
        </div>
      </div>

      {/* Plain-Text Share Receipt Preview */}
      <div className="my-3.5">
        <pre
          className="p-3 rounded-lg text-xs font-tabular leading-relaxed whitespace-pre-wrap select-all overflow-x-auto"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: 'var(--border-width) solid var(--border)',
            color: 'var(--ink)',
          }}
        >
          {summary.shareText}
        </pre>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.99]"
            style={{
              backgroundColor: copiedRecently ? 'var(--hit)' : 'var(--ink)',
              color: copiedRecently ? 'var(--hit-ink)' : 'var(--canvas)',
            }}
          >
            <span>{copiedRecently ? 'Copied to Clipboard ✓' : 'Copy Result'}</span>
          </button>

          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              aria-label="Share result via system share sheet"
              className="min-h-[48px] px-4 py-3 rounded-lg font-medium text-sm flex items-center justify-center transition-transform active:scale-[0.99]"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: 'var(--border-width) solid var(--border)',
                color: 'var(--ink)',
              }}
            >
              Share…
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="w-full min-h-[44px] px-3 py-2.5 rounded-lg text-xs font-medium transition-colors active:scale-[0.99]"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            border: 'var(--border-width) solid var(--border)',
            color: 'var(--ink)',
          }}
        >
          Back to Active Riddle →
        </button>

        <button
          type="button"
          onClick={onOpenHistory}
          className="w-full min-h-[44px] px-3 py-2.5 rounded-lg text-xs font-medium transition-colors active:scale-[0.99]"
          style={{
            backgroundColor: 'transparent',
            color: 'var(--muted)',
          }}
        >
          Browse History
        </button>
      </div>
    </section>
  );
};
