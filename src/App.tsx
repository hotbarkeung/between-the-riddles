import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomSheets } from './components/BottomSheets.tsx';
import { FilterBar } from './components/FilterBar.tsx';
import { RiddlePollCard } from './components/RiddlePollCard.tsx';
import { ShareCard } from './components/ShareCard.tsx';
import { TopBar, type ActiveSheet } from './components/TopBar.tsx';
import {
  getCuratedDeckStats,
  loadDailyRiddlesDeck,
  pickFallbackRiddle,
  requestLiveRiddle,
} from './lib/riddleClient.ts';
import {
  appendHistoryEntry,
  buildFilterKey,
  clearSessionCache,
  getHistory,
  getRecentStems,
  getSessionQueueCache,
  getStreakRecord,
  getThemePreferences,
  getVotesMap,
  recordRecentStem,
  recordRiddleOutcome,
  saveCooldownState,
  saveSessionQueueCache,
  saveThemePreferences,
  saveVoteRecord,
} from './lib/storage.ts';
import type {
  FallbackNotice,
  HistoryEntry,
  OptionId,
  RiddleFilters,
  RiddleItem,
  StreakRecord,
  ThemePreferences,
  VoteRecord,
} from './types.ts';

function readInitialRiddle(initialFilters: RiddleFilters): RiddleItem {
  const targetKey = buildFilterKey(initialFilters);
  const cached = getSessionQueueCache();
  if (cached.filterKey === targetKey && cached.current) {
    return {
      ...cached.current,
      source:
        cached.current.source === 'fallback' || cached.current.source === 'daily'
          ? cached.current.source
          : 'cache',
    };
  }
  const instant = pickFallbackRiddle(initialFilters, getRecentStems());
  recordRecentStem(instant.riddle);
  saveSessionQueueCache({ filterKey: targetKey, current: instant, queue: [] });
  return instant;
}

export const App: React.FC = () => {
  const [filters, setFilters] = useState<RiddleFilters>({
    category: 'Any',
    difficulty: 'any',
  });
  const [currentRiddle, setCurrentRiddle] = useState<RiddleItem>(() =>
    readInitialRiddle({ category: 'Any', difficulty: 'any' })
  );
  const [reviewEntry, setReviewEntry] = useState<HistoryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGeneratingLive, setIsGeneratingLive] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [votesMap, setVotesMap] = useState<Record<string, VoteRecord>>(() => getVotesMap());
  const [history, setHistory] = useState<HistoryEntry[]>(() => getHistory());
  const [sessionBatch, setSessionBatch] = useState<HistoryEntry[]>([]);
  const [riddleNumber, setRiddleNumber] = useState(1);
  const [streak, setStreak] = useState<StreakRecord>(() => getStreakRecord());
  const [theme, setTheme] = useState<ThemePreferences>(() => getThemePreferences());
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<FallbackNotice | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [deckStats, setDeckStats] = useState(() => getCuratedDeckStats());

  const epochRef = useRef(0);
  const liveAbortRef = useRef<AbortController | null>(null);
  const preLiveRiddleRef = useRef<RiddleItem | null>(null);
  const didHydrateDailyRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const currentRef = useRef<RiddleItem>(currentRiddle);
  const filtersRef = useRef<RiddleFilters>(filters);

  currentRef.current = currentRiddle;
  filtersRef.current = filters;

  // Sync Warm Paper / Warm Dark / High-Contrast theme attributes + mobile chrome theme-color
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.darkMode ? 'dark' : 'light';
    root.dataset.contrast = theme.highContrast ? 'high' : 'normal';

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const color = theme.highContrast
        ? theme.darkMode
          ? '#000000'
          : '#FFFFFF'
        : theme.darkMode
          ? '#161514'
          : '#FAF9F6';
      metaTheme.setAttribute('content', color);
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (liveAbortRef.current) liveAbortRef.current.abort();
    };
  }, []);

  // Quietly load /daily-riddles.json in the background without blocking frame 0 (0ms boot!)
  useEffect(() => {
    if (didHydrateDailyRef.current) return;
    didHydrateDailyRef.current = true;
    void loadDailyRiddlesDeck().then(() => {
      setDeckStats(getCuratedDeckStats());
    });
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const persistSnapshot = useCallback((nextCurrent: RiddleItem, activeFilters: RiddleFilters) => {
    saveSessionQueueCache({
      filterKey: buildFilterKey(activeFilters),
      current: nextCurrent,
      queue: [],
    });
  }, []);

  const dealInstantRiddle = useCallback(
    (targetFilters: RiddleFilters, opts?: { excludeCurrent?: boolean }) => {
      if (liveAbortRef.current) {
        liveAbortRef.current.abort();
        liveAbortRef.current = null;
      }
      epochRef.current += 1;
      setIsLoading(false);
      setIsGeneratingLive(false);
      setReviewEntry(null);
      setShowSummary(false);
      setHintOpen(false);
      setHintUsed(false);
      setFallbackNotice(null);

      const recent = [
        ...getRecentStems(),
        ...(opts?.excludeCurrent !== false ? [currentRef.current.riddle] : []),
      ];
      const next = pickFallbackRiddle(targetFilters, recent);
      recordRecentStem(next.riddle);
      currentRef.current = next;
      setCurrentRiddle(next);
      persistSnapshot(next, targetFilters);
      return next;
    },
    [persistSnapshot]
  );

  const handleGenerateLive = useCallback(
    async (overrideFilters?: RiddleFilters) => {
      const targetFilters = overrideFilters ?? filtersRef.current;
      if (liveAbortRef.current) {
        liveAbortRef.current.abort();
      }
      const controller = new AbortController();
      liveAbortRef.current = controller;
      const epoch = epochRef.current + 1;
      epochRef.current = epoch;
      preLiveRiddleRef.current = currentRef.current;

      setReviewEntry(null);
      setShowSummary(false);
      setHintOpen(false);
      setHintUsed(false);
      setFallbackNotice(null);
      saveCooldownState(null);
      setIsGeneratingLive(true);
      setIsLoading(true);
      showToast('Generating a live free-AI riddle…');

      const recent = [...getRecentStems(), currentRef.current.riddle].slice(0, 20);
      const res = await requestLiveRiddle(targetFilters, recent, fetch, controller.signal);

      if (controller.signal.aborted || epoch !== epochRef.current) {
        return;
      }

      liveAbortRef.current = null;
      setIsGeneratingLive(false);
      setIsLoading(false);

      if (res.ok) {
        recordRecentStem(res.riddle.riddle);
        currentRef.current = res.riddle;
        setCurrentRiddle(res.riddle);
        setRiddleNumber((n) => n + 1);
        setFallbackNotice(null);
        persistSnapshot(res.riddle, targetFilters);
        return;
      }

      // On 429 / slow / offline, keep play instant with a fresh curated riddle & quiet notice
      const fallback = pickFallbackRiddle(targetFilters, recent);
      recordRecentStem(fallback.riddle);
      currentRef.current = fallback;
      setCurrentRiddle(fallback);
      setFallbackNotice(res.notice);
      persistSnapshot(fallback, targetFilters);
    },
    [persistSnapshot, showToast]
  );

  const handleCancelLive = useCallback(() => {
    if (liveAbortRef.current) {
      liveAbortRef.current.abort();
      liveAbortRef.current = null;
    }
    epochRef.current += 1;
    setIsGeneratingLive(false);
    setIsLoading(false);
    setFallbackNotice(null);
    if (preLiveRiddleRef.current) {
      currentRef.current = preLiveRiddleRef.current;
      setCurrentRiddle(preLiveRiddleRef.current);
      preLiveRiddleRef.current = null;
    }
    showToast('Returned to instant curated deck.');
  }, [showToast]);

  const handleUpdateTheme = useCallback((next: ThemePreferences) => {
    setTheme(next);
    saveThemePreferences(next);
  }, []);

  const handleApplyFilters = useCallback(
    (nextFilters: RiddleFilters) => {
      setFilters(nextFilters);
      filtersRef.current = nextFilters;
      setRiddleNumber((n) => n + 1);
      showToast(
        nextFilters.category === 'Any' && nextFilters.difficulty === 'any'
          ? 'Showing all topics & levels.'
          : `Filter: ${nextFilters.category} · ${nextFilters.difficulty}`
      );
      dealInstantRiddle(nextFilters, { excludeCurrent: true });
    },
    [dealInstantRiddle, showToast]
  );

  const handleToggleHint = useCallback(() => {
    setHintOpen((prev) => {
      const next = !prev;
      if (next) setHintUsed(true);
      return next;
    });
  }, []);

  const handleVote = useCallback(
    (optionId: OptionId) => {
      if (reviewEntry) return;
      if (votesMap[currentRiddle.id]) return;

      const isCorrect = optionId === currentRiddle.correctOptionId;
      const vote: VoteRecord = {
        riddleId: currentRiddle.id,
        selectedOptionId: optionId,
        isCorrect,
        hintUsed,
        votedAt: new Date().toISOString(),
      };

      saveVoteRecord(vote);
      setVotesMap((prev) => ({ ...prev, [currentRiddle.id]: vote }));

      const entry: HistoryEntry = { riddle: currentRiddle, vote };
      const updatedHistory = appendHistoryEntry(entry);
      setHistory(updatedHistory);
      setSessionBatch((prev) => {
        const next = [...prev, entry];
        return next.length > 4 ? [entry] : next;
      });

      const updatedStreak = recordRiddleOutcome(isCorrect, hintUsed);
      setStreak(updatedStreak);
    },
    [currentRiddle, reviewEntry, votesMap, hintUsed]
  );

  const handleNextRiddle = useCallback(() => {
    setRiddleNumber((n) => n + 1);
    dealInstantRiddle(filtersRef.current, { excludeCurrent: true });
  }, [dealInstantRiddle]);

  const handleReviewEntry = useCallback((entry: HistoryEntry) => {
    setReviewEntry(entry);
    setShowSummary(false);
    setHintOpen(false);
  }, []);

  const handleExitReview = useCallback(() => {
    setReviewEntry(null);
    setHintOpen(false);
  }, []);

  const handleResetCache = useCallback(() => {
    clearSessionCache();
    setSessionBatch([]);
    setRiddleNumber(1);
    dealInstantRiddle(filtersRef.current, { excludeCurrent: false });
    showToast('Fresh deck shuffle ready.');
  }, [dealInstantRiddle, showToast]);

  const displayedRiddle = reviewEntry ? reviewEntry.riddle : currentRiddle;
  const displayedVote = reviewEntry
    ? reviewEntry.vote
    : votesMap[currentRiddle.id] ?? null;

  return (
    <div className="w-full h-[100dvh] overflow-hidden">
      <div className="w-full max-w-[420px] h-full mx-auto flex flex-col safe-shell-padding">
        {/* Zone 1: Minimal Editorial Top Bar */}
        <TopBar
          riddleNumber={riddleNumber}
          source={displayedRiddle.source}
          streakCount={streak.currentStreak}
          isReviewing={Boolean(reviewEntry)}
          onOpenSheet={(sheet) => setActiveSheet(sheet)}
          onExitReview={handleExitReview}
        />

        {/* Zone 2: Hairline Filters + 4-Round Session Progress Bar */}
        <FilterBar
          filters={filters}
          recentBatch={sessionBatch}
          showSummary={showSummary}
          onOpenFilters={() => setActiveSheet('filters')}
          onToggleSummary={() => setShowSummary((prev) => !prev)}
        />

        {/* Zone 3: Single Centered Stage Card */}
        <main className="flex-1 min-h-0 flex flex-col justify-center py-1">
          {showSummary ? (
            <ShareCard
              batch={sessionBatch}
              streak={streak}
              highContrast={theme.highContrast}
              onShowToast={showToast}
              onContinue={() => setShowSummary(false)}
              onOpenHistory={() => setActiveSheet('history')}
            />
          ) : (
            <RiddlePollCard
              riddle={displayedRiddle}
              isLoading={isLoading && !reviewEntry}
              isGeneratingLive={isGeneratingLive}
              hintOpen={hintOpen}
              vote={displayedVote}
              fallbackNotice={reviewEntry ? null : fallbackNotice}
              deckTotal={deckStats.total}
              onToggleHint={handleToggleHint}
              onVote={handleVote}
              onNext={reviewEntry ? handleExitReview : handleNextRiddle}
              onGenerateLive={() => void handleGenerateLive()}
              onCancelLive={handleCancelLive}
              onOpenSummary={() => setShowSummary(true)}
              showBatchPrompt={sessionBatch.length >= 4}
              isReviewing={Boolean(reviewEntry)}
            />
          )}
        </main>
      </div>

      {/* Toast Notifications */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-sm animate-editorial-in pointer-events-none"
          style={{
            bottom: 'max(20px, calc(env(safe-area-inset-bottom) + 12px))',
            backgroundColor: 'var(--ink)',
            color: 'var(--canvas)',
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* Navigation Bottom Sheets */}
      <BottomSheets
        activeSheet={activeSheet}
        onClose={() => setActiveSheet(null)}
        filters={filters}
        onApplyFilters={handleApplyFilters}
        onGenerateLive={() => void handleGenerateLive(filtersRef.current)}
        streak={streak}
        history={history}
        deckTotal={deckStats.total}
        dailyCount={deckStats.dailyCount}
        onReviewEntry={handleReviewEntry}
        onResetCache={handleResetCache}
        theme={theme}
        onUpdateTheme={handleUpdateTheme}
      />
    </div>
  );
};

export default App;
