import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BottomSheets } from './components/BottomSheets.tsx';
import { FilterBar } from './components/FilterBar.tsx';
import { RiddlePollCard } from './components/RiddlePollCard.tsx';
import { ShareCard } from './components/ShareCard.tsx';
import { TopBar, type ActiveSheet } from './components/TopBar.tsx';
import {
  loadDailyRiddlesDeck,
  pickFallbackRiddle,
  requestLiveRiddle,
} from './lib/riddleClient.ts';
import {
  appendHistoryEntry,
  buildFilterKey,
  clearSessionCache,
  getCooldownState,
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

const PREFETCH_TARGET = 2;
const PREFETCH_MIN_GAP_MS = 2800;

export const App: React.FC = () => {
  const [filters, setFilters] = useState<RiddleFilters>({
    category: 'Any',
    difficulty: 'any',
  });
  const [currentRiddle, setCurrentRiddle] = useState<RiddleItem | null>(null);
  const [reviewEntry, setReviewEntry] = useState<HistoryEntry | null>(null);
  const [queue, setQueue] = useState<RiddleItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPrefetching, setIsPrefetching] = useState(false);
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

  const epochRef = useRef(0);
  const inFlightRef = useRef(false);
  const didBootstrapRef = useRef(false);
  const lastApiCallRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const prefetchTimerRef = useRef<number | null>(null);
  const queueRef = useRef<RiddleItem[]>([]);
  const currentRef = useRef<RiddleItem | null>(null);
  const filtersRef = useRef<RiddleFilters>(filters);

  queueRef.current = queue;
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
      if (prefetchTimerRef.current !== null) window.clearTimeout(prefetchTimerRef.current);
    };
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

  const persistQueueSnapshot = useCallback(
    (nextCurrent: RiddleItem | null, nextQueue: RiddleItem[], activeFilters: RiddleFilters) => {
      saveSessionQueueCache({
        filterKey: buildFilterKey(activeFilters),
        current: nextCurrent,
        queue: nextQueue,
      });
    },
    []
  );

  const schedulePrefetch = useCallback(
    (targetFilters: RiddleFilters, epoch: number) => {
      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }

      if (getCooldownState()) return;
      if (queueRef.current.length >= PREFETCH_TARGET) return;
      if (inFlightRef.current) return;

      const elapsed = Date.now() - lastApiCallRef.current;
      const delayMs = Math.max(650, PREFETCH_MIN_GAP_MS - elapsed);

      prefetchTimerRef.current = window.setTimeout(() => {
        prefetchTimerRef.current = null;
        if (epoch !== epochRef.current) return;
        if (inFlightRef.current) return;
        if (getCooldownState()) return;
        if (queueRef.current.length >= PREFETCH_TARGET) return;

        void (async () => {
          inFlightRef.current = true;
          setIsPrefetching(true);
          lastApiCallRef.current = Date.now();

          const recent = [
            ...getRecentStems(),
            ...(currentRef.current ? [currentRef.current.riddle] : []),
            ...queueRef.current.map((q) => q.riddle),
          ].slice(0, 20);

          const res = await requestLiveRiddle(targetFilters, recent);
          inFlightRef.current = false;
          setIsPrefetching(false);

          if (epoch !== epochRef.current) return;

          if (res.ok) {
            saveCooldownState(null);
            recordRecentStem(res.riddle.riddle);
            const alreadyPresent =
              currentRef.current?.stemKey === res.riddle.stemKey ||
              queueRef.current.some((q) => q.stemKey === res.riddle.stemKey);

            if (!alreadyPresent) {
              const nextQueue = [...queueRef.current, res.riddle].slice(0, PREFETCH_TARGET);
              queueRef.current = nextQueue;
              setQueue(nextQueue);
              persistQueueSnapshot(currentRef.current, nextQueue, targetFilters);
            }

            if (queueRef.current.length < PREFETCH_TARGET) {
              schedulePrefetch(targetFilters, epoch);
            }
          } else {
            saveCooldownState({
              untilMs: Date.now() + res.cooldownMs,
              reasonCode: res.notice.code,
              message: res.notice.message,
            });
          }
        })();
      }, delayMs);
    },
    [persistQueueSnapshot]
  );

  const loadFreshRiddle = useCallback(
    async (
      targetFilters: RiddleFilters,
      options?: { bypassCache?: boolean; forceRetry?: boolean }
    ) => {
      const epoch = epochRef.current + 1;
      epochRef.current = epoch;

      if (prefetchTimerRef.current !== null) {
        window.clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }

      setReviewEntry(null);
      setShowSummary(false);
      setHintOpen(false);
      setHintUsed(false);

      if (options?.forceRetry) {
        saveCooldownState(null);
        setFallbackNotice(null);
      }

      // 1. Check session cache on initial boot
      const targetKey = buildFilterKey(targetFilters);
      if (!options?.bypassCache) {
        const cached = getSessionQueueCache();
        if (cached.filterKey === targetKey && cached.current) {
          const restoredCurrent: RiddleItem = {
            ...cached.current,
            source: cached.current.source === 'fallback' ? 'fallback' : 'cache',
          };
          setCurrentRiddle(restoredCurrent);
          setQueue(cached.queue);
          setIsLoading(false);

          const activeCooldown = getCooldownState();
          if (activeCooldown) {
            setFallbackNotice({
              code: activeCooldown.reasonCode as FallbackNotice['code'],
              message: activeCooldown.message,
            });
          } else {
            setFallbackNotice(null);
            schedulePrefetch(targetFilters, epoch);
          }
          return;
        }
      }

      // 2. If in cooldown (e.g., 429 or missing API key), serve curated fallback immediately
      const existingCooldown = getCooldownState();
      if (existingCooldown && !options?.forceRetry) {
        const stems = [
          ...getRecentStems(),
          ...(currentRef.current ? [currentRef.current.riddle] : []),
        ];
        const fallback = pickFallbackRiddle(targetFilters, stems);
        recordRecentStem(fallback.riddle);
        setCurrentRiddle(fallback);
        setQueue([]);
        setIsLoading(false);
        setFallbackNotice({
          code: existingCooldown.reasonCode as FallbackNotice['code'],
          message: existingCooldown.message,
        });
        persistQueueSnapshot(fallback, [], targetFilters);
        return;
      }

      // 3. Call server-side /api/riddle (strictly openrouter/free)
      setIsLoading(true);
      setQueue([]);
      inFlightRef.current = true;
      lastApiCallRef.current = Date.now();

      const recent = [
        ...getRecentStems(),
        ...(currentRef.current ? [currentRef.current.riddle] : []),
      ].slice(0, 20);

      const res = await requestLiveRiddle(targetFilters, recent);
      inFlightRef.current = false;

      if (epoch !== epochRef.current) return;

      if (res.ok) {
        saveCooldownState(null);
        recordRecentStem(res.riddle.riddle);
        setFallbackNotice(null);
        setCurrentRiddle(res.riddle);
        setIsLoading(false);
        persistQueueSnapshot(res.riddle, [], targetFilters);
        schedulePrefetch(targetFilters, epoch);
        return;
      }

      // 4. Graceful fallback deck on HTTP 429 / missing key / malformed JSON / offline
      saveCooldownState({
        untilMs: Date.now() + res.cooldownMs,
        reasonCode: res.notice.code,
        message: res.notice.message,
      });

      const fallback = pickFallbackRiddle(targetFilters, recent);
      recordRecentStem(fallback.riddle);
      setFallbackNotice(res.notice);
      setCurrentRiddle(fallback);
      setIsLoading(false);
      persistQueueSnapshot(fallback, [], targetFilters);
    },
    [persistQueueSnapshot, schedulePrefetch]
  );

  // Initial session hydration (guarded against React StrictMode double-fire in dev)
  useEffect(() => {
    if (didBootstrapRef.current) return;
    didBootstrapRef.current = true;
    void loadDailyRiddlesDeck().finally(() => {
      void loadFreshRiddle(filtersRef.current, { bypassCache: false });
    });
  }, [loadFreshRiddle]);

  const handleUpdateTheme = useCallback((next: ThemePreferences) => {
    setTheme(next);
    saveThemePreferences(next);
  }, []);

  const handleApplyFilters = useCallback(
    (nextFilters: RiddleFilters) => {
      setFilters(nextFilters);
      setRiddleNumber((n) => n + 1);
      showToast(
        nextFilters.category === 'Any' && nextFilters.difficulty === 'any'
          ? 'Showing all topics & levels.'
          : `Filter: ${nextFilters.category} · ${nextFilters.difficulty}`
      );
      void loadFreshRiddle(nextFilters, { bypassCache: true });
    },
    [loadFreshRiddle, showToast]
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
      if (!currentRiddle || reviewEntry) return;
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

      // Keep background buffer topped up while user reads the explanation
      schedulePrefetch(filtersRef.current, epochRef.current);
    },
    [currentRiddle, reviewEntry, votesMap, hintUsed, schedulePrefetch]
  );

  const handleNextRiddle = useCallback(() => {
    setReviewEntry(null);
    setShowSummary(false);
    setHintOpen(false);
    setHintUsed(false);
    setRiddleNumber((n) => n + 1);

    // 1. Instant transition if pre-fetched riddle is queued
    if (queueRef.current.length > 0) {
      const [nextRiddle, ...rest] = queueRef.current;
      queueRef.current = rest;
      currentRef.current = nextRiddle;
      setQueue(rest);
      setCurrentRiddle(nextRiddle);
      setFallbackNotice(null);
      persistQueueSnapshot(nextRiddle, rest, filtersRef.current);
      schedulePrefetch(filtersRef.current, epochRef.current);
      return;
    }

    // 2. If rate-limited/missing key, deal immediately from the curated deck
    const cooldown = getCooldownState();
    if (cooldown) {
      const stems = [
        ...getRecentStems(),
        ...(currentRef.current ? [currentRef.current.riddle] : []),
      ];
      const fallback = pickFallbackRiddle(filtersRef.current, stems);
      recordRecentStem(fallback.riddle);
      setCurrentRiddle(fallback);
      setFallbackNotice({
        code: cooldown.reasonCode as FallbackNotice['code'],
        message: cooldown.message,
      });
      persistQueueSnapshot(fallback, [], filtersRef.current);
      return;
    }

    // 3. Otherwise request a fresh live riddle
    void loadFreshRiddle(filtersRef.current, { bypassCache: true });
  }, [loadFreshRiddle, persistQueueSnapshot, schedulePrefetch]);

  const handleRetryLive = useCallback(() => {
    showToast('Retrying Nvidia free model…');
    void loadFreshRiddle(filtersRef.current, { bypassCache: true, forceRetry: true });
  }, [loadFreshRiddle, showToast]);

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
    setQueue([]);
    setSessionBatch([]);
    setFallbackNotice(null);
    setRiddleNumber(1);
    showToast('Session cache cleared.');
    void loadFreshRiddle(filtersRef.current, { bypassCache: true, forceRetry: true });
  }, [loadFreshRiddle, showToast]);

  const displayedRiddle = reviewEntry ? reviewEntry.riddle : currentRiddle;
  const displayedVote = reviewEntry
    ? reviewEntry.vote
    : currentRiddle
      ? votesMap[currentRiddle.id] ?? null
      : null;

  return (
    <div className="w-full h-[100dvh] overflow-hidden">
      <div className="w-full max-w-[420px] h-full mx-auto flex flex-col safe-shell-padding">
        {/* Zone 1: Minimal Editorial Top Bar */}
        <TopBar
          riddleNumber={riddleNumber}
          source={displayedRiddle?.source ?? null}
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
              hintOpen={hintOpen}
              vote={displayedVote}
              fallbackNotice={reviewEntry ? null : fallbackNotice}
              queueCount={queue.length}
              isPrefetching={isPrefetching}
              onToggleHint={handleToggleHint}
              onVote={handleVote}
              onNext={reviewEntry ? handleExitReview : handleNextRiddle}
              onRetryLive={handleRetryLive}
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
        streak={streak}
        history={history}
        queueCount={queue.length}
        isPrefetching={isPrefetching}
        onReviewEntry={handleReviewEntry}
        onResetCache={handleResetCache}
        theme={theme}
        onUpdateTheme={handleUpdateTheme}
      />
    </div>
  );
};

export default App;
