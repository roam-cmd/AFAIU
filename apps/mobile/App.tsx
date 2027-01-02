import "./global.css";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Keyboard, Platform, View } from "react-native";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  useFonts,
  Jura_400Regular,
  Jura_500Medium,
  Jura_600SemiBold,
  Jura_700Bold,
} from "@expo-google-fonts/jura";
import {
  FloatingNavBar,
  type NavTabId,
} from "@/components/ui/FloatingNavBar";
import type { FolderViewMode } from "@/components/visuals/FolderCabinet";
import { MiniTimerBar } from "@/components/ui/MiniTimerBar";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { ThemeProvider } from "@/components/ui/theme-provider";
import {
  ImportLessonSheet,
  type ImportDraftState,
} from "@/components/lessons/ImportLessonSheet";
import { DateDialModal } from "@/components/visuals/DateDialModal";
import {
  GridBackground,
  type GridPulsePoint,
} from "@/components/visuals/GridBackground";
import { IntroGridOverlay } from "@/components/visuals/IntroGridOverlay";
import {
  ClockScreen,
  type ClockPrefillTarget,
} from "@/screens/ClockScreen";
import { EditLessonScreen } from "@/screens/EditLessonScreen";
import { FeynmanScreen } from "@/screens/FeynmanScreen";
import { HomeScreen } from "@/screens/HomeScreen";
import { JourneyScreen } from "@/screens/JourneyScreen";
import {
  LessonDetailScreen,
  type ConnectMode,
} from "@/screens/LessonDetailScreen";
import { OnboardingTutorialScreen } from "@/screens/OnboardingTutorialScreen";
import { PracticeScreen } from "@/screens/PracticeScreen";
import { SectionDetailScreen } from "@/screens/SectionDetailScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { UpdateAvailableScreen } from "@/screens/UpdateAvailableScreen";
import {
  calculateNextReview,
  isReviewDue,
  sortDueConceptsOldestFirst,
} from "@/services/feynmanEngine";
import {
  createHomeEntry,
  createTabEntry,
  patchTopNavEntry,
  popNavEntry,
  pushNavEntry,
  replaceTopNavEntry,
  stripDeletedLessonEntries,
  type ClockTabMode,
  type DateDialViewMode,
  type NavEntry,
  type ScreenMode,
} from "@/services/navStack";
import {
  deleteSectionAndLessons,
  ensureSection,
  extendClockSession,
  getActiveClockState,
  getAppMeta,
  getPomodoroConfig,
  initDatabase,
  listClockSessions,
  listConceptLinks,
  listConcepts,
  listSections,
  moveConceptsToCategory,
  removeConceptLink,
  renameSection,
  saveActiveClockState,
  saveClockSession,
  saveFeynmanReview,
  savePomodoroConfig,
  setAppMeta,
  softDeleteClockSession,
  softDeleteConcept,
  softDeleteConceptsBatch,
  toggleConceptCompleted,
  updateClockSession,
  updateConceptsOrder,
  upsertConceptLink,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  DEFAULT_POMODORO_CONFIG,
  type ActiveClockState,
  type ClockSession,
  type PomodoroConfig,
} from "@/schemas/clock";
import {
  MIN_SAVE_DURATION_SECONDS,
  computeClockAnalytics,
  computeElapsedMs,
  formatStudyDuration,
  getNextPomodoroPhase,
  getPomodoroPhaseDurationMs,
  isCountdownComplete,
  splitElapsedByLocalDay,
  toLocalDateKey,
} from "@/services/clockEngine";
import {
  CLOCK_ACTION_FINISH,
  CLOCK_ACTION_PAUSE,
  CLOCK_ACTION_RESUME,
  cancelClockCompletionAlarm,
  dismissActiveClockNotification,
  fireClockCompletionChime,
  scheduleClockCompletionAlarm,
  showActiveClockNotification,
} from "@/services/clockNotificationService";
import type { ConceptLink, Section } from "@/schemas/lesson";
import { hasAnyAiKey } from "@/services/aiLessonService";
import {
  checkForOtaUpdate,
  fetchAndReloadOtaUpdate,
  type OtaUpdateStatus,
} from "@/services/appUpdates";
import { syncSpacedReviewNotifications } from "@/services/reviewNotificationService";

type PendingConfirm =
  | {
      kind: "discardImport" | "discardSettings" | "exitFeynman" | "discardEdit";
      title: string;
      message: string;
      confirmLabel: string;
      cancelLabel: string;
    }
  | null;

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyDraft(defaultSection: string): ImportDraftState {
  return {
    content: "",
    title: "",
    selectedSection: defaultSection,
    newSectionName: "",
    creatingNewSection: false,
    aiMode: "enhance",
    aiDraft: null,
  };
}

function AfaiuApp() {
  const [fontsLoaded] = useFonts({
    Jura_400Regular,
    Jura_500Medium,
    Jura_600SemiBold,
    Jura_700Bold,
  });
  const [showIntro, setShowIntro] = useState(true);
  const [gridPulse, setGridPulse] = useState<GridPulsePoint | null>(null);
  const [concepts, setConcepts] = useState<ConceptWithProgress[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [conceptLinks, setConceptLinks] = useState<ConceptLink[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [navStack, setNavStack] = useState<NavEntry[]>(() => [createHomeEntry()]);
  const currentNav = navStack[navStack.length - 1] ?? createHomeEntry();
  const previousNav = navStack.length >= 2 ? navStack[navStack.length - 2] : null;
  const mode = currentNav.mode;
  const activeSectionName = currentNav.activeSectionName;
  const selectedSlug = currentNav.selectedSlug;

  const pushNav = useCallback((partial: {
    mode: ScreenMode;
    selectedSlug?: string | null;
    activeSectionName?: string | null;
    dateDialView?: DateDialViewMode;
    clockTab?: ClockTabMode;
  }) => {
    setNavStack((prev) =>
      pushNavEntry(prev, {
        mode: partial.mode,
        selectedSlug: partial.selectedSlug ?? null,
        activeSectionName: partial.activeSectionName ?? null,
        dateDialView: partial.dateDialView ?? "dial",
        clockTab: partial.clockTab ?? "timer",
      })
    );
  }, []);

  const popNav = useCallback(() => {
    setNavStack((prev) => popNavEntry(prev).stack);
  }, []);

  const patchTopNav = useCallback((patch: Partial<NavEntry>) => {
    setNavStack((prev) => patchTopNavEntry(prev, patch));
  }, []);

  const replaceTopNav = useCallback((partial: {
    mode: ScreenMode;
    selectedSlug?: string | null;
    activeSectionName?: string | null;
    dateDialView?: DateDialViewMode;
    clockTab?: ClockTabMode;
  }) => {
    setNavStack((prev) =>
      replaceTopNavEntry(prev, {
        mode: partial.mode,
        selectedSlug: partial.selectedSlug ?? null,
        activeSectionName: partial.activeSectionName ?? null,
        dateDialView: partial.dateDialView ?? "dial",
        clockTab: partial.clockTab ?? "timer",
      })
    );
  }, []);

  const resetToTab = useCallback(
    (tab: "home" | "practice" | "journey" | "dateDial") => {
      if (tab === "home") {
        setNavStack([createHomeEntry()]);
      } else {
        setNavStack([createHomeEntry(), createTabEntry(tab)]);
      }
    },
    []
  );

  const [reviewQueueSlugs, setReviewQueueSlugs] = useState<string[]>([]);
  const [reviewQueueIndex, setReviewQueueIndex] = useState(0);
  const [pendingNotifReview, setPendingNotifReview] = useState(false);

  // Productivity Clock & Study Record state
  const [clockSessions, setClockSessions] = useState<ClockSession[]>([]);
  const [activeClock, setActiveClock] = useState<ActiveClockState | null>(null);
  const [pomodoroConfig, setPomodoroConfig] = useState<PomodoroConfig>(
    DEFAULT_POMODORO_CONFIG
  );
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());
  const [clockPrefillTarget, setClockPrefillTarget] =
    useState<ClockPrefillTarget | null>(null);
  const [clockNotice, setClockNotice] = useState<string | null>(null);
  const [pendingClockAction, setPendingClockAction] = useState<
    "open" | "pause" | "resume" | "finish" | null
  >(null);
  const completingClockRef = useRef(false);
  const [feynmanDirty, setFeynmanDirty] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [focusAttemptId, setFocusAttemptId] = useState<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showEv = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEv = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEv, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [practiceSessionActive, setPracticeSessionActive] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const [importDraft, setImportDraft] = useState<ImportDraftState>(() =>
    createEmptyDraft("General")
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasAiKey, setHasAiKey] = useState(false);
  const [otaUpdate, setOtaUpdate] = useState<OtaUpdateStatus | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [createFolderRequestId, setCreateFolderRequestId] = useState(0);
  const [folderViewMode, setFolderViewMode] = useState<FolderViewMode>("cabinet");

  const handleChangeFolderViewMode = useCallback((next: FolderViewMode) => {
    setFolderViewMode(next);
    void setAppMeta("folder_view_mode", next);
  }, []);

  const loadLibrary = useCallback(async () => {
    try {
      setError(null);
      await initDatabase();
      const [
        conceptRows,
        sectionRows,
        linkRows,
        aiConnected,
        onboardingDone,
        clockRows,
        savedActiveClock,
        savedPomoCfg,
        savedFolderViewMode,
      ] = await Promise.all([
        listConcepts(),
        listSections(),
        listConceptLinks(),
        hasAnyAiKey(),
        getAppMeta("onboarding_completed"),
        listClockSessions(),
        getActiveClockState(),
        getPomodoroConfig(),
        getAppMeta("folder_view_mode"),
      ]);
      if (savedFolderViewMode === "list" || savedFolderViewMode === "cabinet") {
        setFolderViewMode(savedFolderViewMode);
      }
      setConcepts(conceptRows);
      setSections(sectionRows);
      setConceptLinks(linkRows);
      setHasAiKey(aiConnected);
      setClockSessions(clockRows);
      setActiveClock(savedActiveClock);
      setPomodoroConfig(savedPomoCfg);
      setClockNowMs(Date.now());
      if (onboardingDone !== "1") {
        setNavStack([
          createHomeEntry(),
          { ...createHomeEntry(), mode: "tutorial" },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load your library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
    void checkForOtaUpdate().then((status) => {
      if (status.available) {
        setOtaUpdate(status);
      }
    });
  }, [loadLibrary]);

  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const actionId = response.actionIdentifier;
      const dataAction = response.notification.request.content.data?.action;
      if (actionId === CLOCK_ACTION_PAUSE) {
        setPendingClockAction("pause");
      } else if (actionId === CLOCK_ACTION_RESUME) {
        setPendingClockAction("resume");
      } else if (actionId === CLOCK_ACTION_FINISH) {
        setPendingClockAction("finish");
      } else if (dataAction === "open_clock") {
        setPendingClockAction("open");
      } else if (dataAction === "start_due_review") {
        setPendingNotifReview(true);
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handleResponse);
    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      void syncSpacedReviewNotifications(concepts);
    }
  }, [concepts, loading]);

  const completionsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const concept of concepts) {
      if (!concept.completedAt) continue;
      const key = toDateKey(new Date(concept.completedAt));
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [concepts]);

  const dueByDate = useMemo(() => {
    const map = new Map<string, number>();
    const todayStr = toDateKey(new Date());
    for (const concept of concepts) {
      if (!concept.nextReviewAt) continue;
      const key = toDateKey(new Date(concept.nextReviewAt));
      const effectiveKey = key < todayStr ? todayStr : key;
      map.set(effectiveKey, (map.get(effectiveKey) ?? 0) + 1);
    }
    return map;
  }, [concepts]);

  const dueTodayCount = useMemo(
    () => concepts.filter((c) => isReviewDue(c.nextReviewAt)).length,
    [concepts]
  );

  const clockTodayKey = toLocalDateKey(clockNowMs);
  const clockAnalytics = useMemo(
    () =>
      computeClockAnalytics(
        clockSessions,
        concepts,
        new Date(`${clockTodayKey}T12:00:00`)
      ),
    [clockSessions, concepts, clockTodayKey]
  );

  const resolveLinkedNotifLabel = useCallback(
    (state: ActiveClockState): string | null => {
      const lesson = state.conceptId
        ? concepts.find((c) => c.id === state.conceptId)?.title
        : null;
      const parts = [state.sectionName, lesson].filter(Boolean);
      return parts.length > 0 ? parts.join(" · ") : null;
    },
    [concepts]
  );

  const handleStartClock = useCallback(
    async (params: {
      mode: "stopwatch" | "countdown" | "pomodoro";
      title: string;
      sectionName: string | null;
      conceptId: string | null;
      targetDurationMs: number | null;
      pomodoroConfig?: PomodoroConfig;
    }) => {
      const now = Date.now();
      const cfg = params.pomodoroConfig ?? pomodoroConfig;
      const next: ActiveClockState = {
        status: "running",
        mode: params.mode,
        phase: "focus",
        title: params.title,
        sectionName: params.sectionName,
        conceptId: params.conceptId,
        sessionStartedAtMs: now,
        segmentStartedAtMs: now,
        accumulatedMs: 0,
        targetDurationMs: params.targetDurationMs,
        pomodoroRound: 1,
        pomodoroConfig: cfg,
      };
      setClockNotice(null);
      setClockNowMs(now);
      setActiveClock(next);
      await saveActiveClockState(next);
      await showActiveClockNotification(next, resolveLinkedNotifLabel(next));
      await scheduleClockCompletionAlarm(next);
    },
    [pomodoroConfig, resolveLinkedNotifLabel]
  );

  const handleContinueStopwatch = useCallback(
    async (session: ClockSession) => {
      const now = Date.now();
      const sameDay = toLocalDateKey(session.startedAt) === toLocalDateKey(now);
      const next: ActiveClockState = {
        status: "running",
        mode: "stopwatch",
        phase: "focus",
        title: session.title,
        sectionName: session.sectionName,
        conceptId: session.conceptId,
        sessionStartedAtMs: now,
        segmentStartedAtMs: now,
        accumulatedMs: 0,
        targetDurationMs: null,
        pomodoroRound: 1,
        pomodoroConfig,
        continueSessionId: sameDay ? session.id : null,
        continueBaseSeconds: sameDay ? session.durationSeconds : 0,
      };
      setClockNotice(null);
      setClockNowMs(now);
      setActiveClock(next);
      await saveActiveClockState(next);
      await showActiveClockNotification(next, resolveLinkedNotifLabel(next));
      await cancelClockCompletionAlarm();
    },
    [pomodoroConfig, resolveLinkedNotifLabel]
  );

  const handlePauseClock = useCallback(async () => {
    if (!activeClock || activeClock.status !== "running") return;
    const now = Date.now();
    const next: ActiveClockState = {
      ...activeClock,
      status: "paused",
      accumulatedMs: computeElapsedMs(activeClock, now),
      segmentStartedAtMs: null,
    };
    setClockNowMs(now);
    setActiveClock(next);
    await saveActiveClockState(next);
    await cancelClockCompletionAlarm();
    await showActiveClockNotification(next, resolveLinkedNotifLabel(next));
  }, [activeClock, resolveLinkedNotifLabel]);

  const handleResumeClock = useCallback(async () => {
    if (!activeClock || activeClock.status !== "paused") return;
    const now = Date.now();
    const next: ActiveClockState = {
      ...activeClock,
      status: "running",
      segmentStartedAtMs: now,
    };
    setClockNowMs(now);
    setActiveClock(next);
    await saveActiveClockState(next);
    await showActiveClockNotification(next, resolveLinkedNotifLabel(next));
    await scheduleClockCompletionAlarm(next);
  }, [activeClock, resolveLinkedNotifLabel]);

  const handleCompleteOrFinishClock = useCallback(
    async (options?: {
      stateOverride?: ActiveClockState;
      autoCompleted?: boolean;
      advancePomodoro?: boolean;
    }) => {
      const target = options?.stateOverride ?? activeClock;
      if (!target || completingClockRef.current) return;
      completingClockRef.current = true;
      try {
        const now = Date.now();
        const rawElapsedMs =
          options?.autoCompleted && target.targetDurationMs !== null
            ? target.targetDurationMs
            : computeElapsedMs(target, now);
        const durationSeconds = Math.floor(rawElapsedMs / 1000);
        const isFocusPhase = target.phase === "focus";

        // Save focus sessions that meet the 10-second minimum guard
        let savedNotice: string | null = null;
        if (isFocusPhase && durationSeconds >= MIN_SAVE_DURATION_SECONDS) {
          const exactCompletionMs =
            options?.autoCompleted &&
            target.targetDurationMs !== null &&
            target.segmentStartedAtMs !== null
              ? target.segmentStartedAtMs +
                Math.max(0, target.targetDurationMs - target.accumulatedMs)
              : now;
          const endMs = Math.min(now, exactCompletionMs);
          const segments = splitElapsedByLocalDay(
            target.sessionStartedAtMs,
            Math.max(target.sessionStartedAtMs, endMs),
            durationSeconds
          );

          // Same-day continue merges into the existing session row; cross-day splits cleanly
          const continueRow = target.continueSessionId
            ? clockSessions.find(
                (s) => s.id === target.continueSessionId && !s.deletedAt
              ) ?? null
            : null;
          let mergedIntoExisting = false;

          for (let i = 0; i < segments.length; i += 1) {
            const seg = segments[i];
            if (
              i === 0 &&
              continueRow &&
              toLocalDateKey(continueRow.startedAt) === seg.dateKey
            ) {
              await extendClockSession({
                id: continueRow.id,
                addDurationSeconds: seg.durationSeconds,
                endedAt: seg.endedAtIso,
              });
              mergedIntoExisting = true;
            } else {
              await saveClockSession({
                title: target.title,
                mode: target.mode,
                durationSeconds: seg.durationSeconds,
                startedAt: seg.startedAtIso,
                endedAt: seg.endedAtIso,
                sectionName: target.sectionName,
                conceptId: target.conceptId,
              });
            }
          }

          const refreshed = await listClockSessions();
          setClockSessions(refreshed);
          const totalDisplay =
            mergedIntoExisting && continueRow
              ? formatStudyDuration(continueRow.durationSeconds + (segments[0]?.durationSeconds ?? 0))
              : formatStudyDuration(durationSeconds);
          savedNotice = mergedIntoExisting
            ? `Added ${formatStudyDuration(durationSeconds)} to "${target.title}" (${totalDisplay} today).`
            : segments.length > 1
              ? `Saved ${formatStudyDuration(durationSeconds)} split across ${segments.length} days.`
              : `Saved ${formatStudyDuration(durationSeconds)} for "${target.title}".`;
        } else if (isFocusPhase && durationSeconds > 0) {
          savedNotice = `Session under ${MIN_SAVE_DURATION_SECONDS}s was not saved.`;
        }

        // Advance Pomodoro automatically between focus and break phases
        if (target.mode === "pomodoro" && options?.advancePomodoro) {
          const nextStep = getNextPomodoroPhase(
            target.phase,
            target.pomodoroRound,
            target.pomodoroConfig
          );
          const nextDurationMs = getPomodoroPhaseDurationMs(
            nextStep.phase,
            target.pomodoroConfig
          );
          const nextState: ActiveClockState = {
            ...target,
            status: "running",
            phase: nextStep.phase,
            pomodoroRound: nextStep.round,
            sessionStartedAtMs: now,
            segmentStartedAtMs: now,
            accumulatedMs: 0,
            targetDurationMs: nextDurationMs,
          };
          setClockNowMs(now);
          setActiveClock(nextState);
          await saveActiveClockState(nextState);
          await showActiveClockNotification(
            nextState,
            resolveLinkedNotifLabel(nextState)
          );
          if (options?.autoCompleted) {
            void fireClockCompletionChime(target);
          }
          await scheduleClockCompletionAlarm(nextState);
          setClockNotice(
            savedNotice ??
              (nextStep.phase === "focus"
                ? `Break ended — Focus Round #${nextStep.round} started.`
                : "Break started.")
          );
          return;
        }

        setActiveClock(null);
        await saveActiveClockState(null);
        await cancelClockCompletionAlarm();
        await dismissActiveClockNotification();
        if (options?.autoCompleted) {
          void fireClockCompletionChime(target);
        }
        if (savedNotice) setClockNotice(savedNotice);
      } finally {
        completingClockRef.current = false;
      }
    },
    [activeClock, clockSessions, resolveLinkedNotifLabel]
  );

  const handleDiscardClock = useCallback(async () => {
    setActiveClock(null);
    await saveActiveClockState(null);
    await cancelClockCompletionAlarm();
    await dismissActiveClockNotification();
    setClockNotice("Timer discarded.");
  }, []);

  // Immediately auto-complete a restored timer on cold start if it passed 00:00 while closed
  useEffect(() => {
    if (loading || !activeClock || activeClock.status !== "running") return;
    if (isCountdownComplete(activeClock, Date.now())) {
      void handleCompleteOrFinishClock({
        stateOverride: activeClock,
        autoCompleted: true,
        advancePomodoro: activeClock.mode === "pomodoro",
      });
    }
  }, [loading, activeClock, handleCompleteOrFinishClock]);

  // Only schedule targeted completion timeout + 60s notification refresh + midnight rollover
  // (1s UI ticks live inside MiniTimerBar & ClockScreen so typing/pasting never freezes!)
  useEffect(() => {
    if (!activeClock || activeClock.status !== "running") return;

    const now = Date.now();
    let completeTimer: ReturnType<typeof setTimeout> | null = null;
    if (activeClock.targetDurationMs !== null) {
      const elapsed = computeElapsedMs(activeClock, now);
      const remaining = Math.max(0, activeClock.targetDurationMs - elapsed);
      completeTimer = setTimeout(() => {
        void handleCompleteOrFinishClock({
          stateOverride: activeClock,
          autoCompleted: true,
          advancePomodoro: activeClock.mode === "pomodoro",
        });
      }, remaining + 250);
    }

    const notifInterval = setInterval(() => {
      void showActiveClockNotification(
        activeClock,
        resolveLinkedNotifLabel(activeClock)
      );
      const curDay = toLocalDateKey(Date.now());
      setClockNowMs((prev) => (toLocalDateKey(prev) === curDay ? prev : Date.now()));
    }, 60_000);

    return () => {
      if (completeTimer) clearTimeout(completeTimer);
      clearInterval(notifInterval);
    };
  }, [activeClock, handleCompleteOrFinishClock, resolveLinkedNotifLabel]);

  // Immediately catch up wall-clock time when app returns from background
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      const now = Date.now();
      setClockNowMs(now);
      if (
        activeClock &&
        activeClock.status === "running" &&
        isCountdownComplete(activeClock, now)
      ) {
        void handleCompleteOrFinishClock({
          stateOverride: activeClock,
          autoCompleted: true,
          advancePomodoro: activeClock.mode === "pomodoro",
        });
      }
    });
    return () => sub.remove();
  }, [activeClock, handleCompleteOrFinishClock]);

  // Handle upper notification bar action buttons (Pause / Resume / Finish / Open)
  useEffect(() => {
    if (!pendingClockAction || loading) return;
    const action = pendingClockAction;
    setPendingClockAction(null);
    void Notifications.clearLastNotificationResponseAsync?.();
    if (action === "open") {
      pushNav({ mode: "clock", selectedSlug, activeSectionName });
    } else if (action === "pause") {
      void handlePauseClock();
    } else if (action === "resume") {
      void handleResumeClock();
    } else if (action === "finish") {
      void handleCompleteOrFinishClock();
    }
  }, [
    pendingClockAction,
    loading,
    pushNav,
    selectedSlug,
    activeSectionName,
    handlePauseClock,
    handleResumeClock,
    handleCompleteOrFinishClock,
  ]);

  const hasUnsavedImportDraft = useMemo(
    () =>
      importDraft.content.trim().length > 0 ||
      importDraft.title.trim().length > 0 ||
      importDraft.aiDraft !== null,
    [importDraft]
  );

  const sectionNameList = useMemo(
    () => sections.map((s) => s.name),
    [sections]
  );

  const goHome = useCallback(() => {
    setPendingConfirm(null);
    setReviewQueueSlugs([]);
    setReviewQueueIndex(0);
    setFeynmanDirty(false);
    setNavStack([createHomeEntry()]);
  }, []);

  const performCloseImport = useCallback(() => {
    setPendingConfirm(null);
    setImportDraft(createEmptyDraft(sectionNameList[0] ?? "General"));
    popNav();
  }, [popNav, sectionNameList]);

  const requestCloseImport = useCallback(() => {
    if (hasUnsavedImportDraft) {
      setPendingConfirm({
        kind: "discardImport",
        title: "Discard unsaved lesson?",
        message: "Your pasted notes haven't been saved yet.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseImport();
  }, [hasUnsavedImportDraft, performCloseImport]);

  const performCloseSettings = useCallback(() => {
    setPendingConfirm(null);
    setSettingsDirty(false);
    popNav();
  }, [popNav]);

  const requestCloseSettings = useCallback(() => {
    if (settingsDirty) {
      setPendingConfirm({
        kind: "discardSettings",
        title: "Discard unsaved key?",
        message: "You typed an API key that hasn't been saved yet.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseSettings();
  }, [settingsDirty, performCloseSettings]);

  const performCloseFeynman = useCallback(() => {
    setPendingConfirm(null);
    setFeynmanDirty(false);
    setReviewQueueSlugs([]);
    setReviewQueueIndex(0);
    popNav();
  }, [popNav]);

  const requestCloseFeynman = useCallback(() => {
    if (feynmanDirty) {
      setPendingConfirm({
        kind: "exitFeynman",
        title: "Exit Feynman session?",
        message: "Your written explanation hasn't been saved yet.",
        confirmLabel: "Exit",
        cancelLabel: "Keep Practicing",
      });
      return;
    }
    performCloseFeynman();
  }, [feynmanDirty, performCloseFeynman]);

  const performCloseEdit = useCallback(() => {
    setPendingConfirm(null);
    setEditDirty(false);
    popNav();
  }, [popNav]);

  const requestCloseEdit = useCallback(() => {
    if (editDirty) {
      setPendingConfirm({
        kind: "discardEdit",
        title: "Discard lesson edits?",
        message: "Your unsaved changes to this lesson will be lost.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseEdit();
  }, [editDirty, performCloseEdit]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (pendingConfirm) {
        setPendingConfirm(null);
        return true;
      }
      if (mode === "tutorial") {
        void setAppMeta("onboarding_completed", "1");
        popNav();
        return true;
      }
      if (mode === "dateDial" || mode === "journey") {
        popNav();
        return true;
      }
      if (mode === "clock") {
        setClockPrefillTarget(null);
        popNav();
        return true;
      }
      if (mode === "practice" && !practiceSessionActive) {
        popNav();
        return true;
      }
      if (mode === "edit") {
        requestCloseEdit();
        return true;
      }
      if (mode === "feynman") {
        requestCloseFeynman();
        return true;
      }
      if (mode === "import") {
        requestCloseImport();
        return true;
      }
      if (mode === "settings") {
        requestCloseSettings();
        return true;
      }
      if (mode === "detail" || mode === "section") {
        popNav();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [
    mode,
    pendingConfirm,
    practiceSessionActive,
    popNav,
    requestCloseEdit,
    requestCloseFeynman,
    requestCloseImport,
    requestCloseSettings,
  ]);

  const conceptBySlug = useMemo(() => {
    const map = new Map<string, ConceptWithProgress>();
    for (let i = 0; i < concepts.length; i++) {
      map.set(concepts[i].slug, concepts[i]);
    }
    return map;
  }, [concepts]);

  const activeConcept = useMemo(
    () => (selectedSlug ? (conceptBySlug.get(selectedSlug) ?? null) : null),
    [conceptBySlug, selectedSlug]
  );

  const sectionConcepts = useMemo(
    () =>
      activeSectionName
        ? concepts.filter((c) => c.category === activeSectionName)
        : [],
    [concepts, activeSectionName]
  );

  const openImportFlow = (defaultSection?: string, returnSection: string | null = null) => {
    const target = defaultSection ?? sectionNameList[0] ?? "General";
    setPendingConfirm(null);
    setImportDraft(createEmptyDraft(target));
    pushNav({
      mode: "import",
      activeSectionName: returnSection,
    });
  };

  const handleToggleDone = async (concept: ConceptWithProgress) => {
    const nextCompleted = concept.completedAt === null;
    await toggleConceptCompleted(concept.id, nextCompleted);
    const updated = await listConcepts();
    setConcepts(updated);
    if (nextCompleted) {
      setPendingConfirm(null);
      if (navStack.length > 1) {
        popNav();
      } else {
        setNavStack([
          createHomeEntry(),
          { ...createHomeEntry(), mode: "section", activeSectionName: concept.category },
        ]);
      }
    }
  };

  const handleDeleteConcept = async (concept: ConceptWithProgress) => {
    await softDeleteConcept(concept.id);
    const [updated, updatedLinks] = await Promise.all([
      listConcepts(),
      listConceptLinks(),
    ]);
    setConcepts(updated);
    setConceptLinks(updatedLinks);
    setPendingConfirm(null);
    setEditDirty(false);
    setNavStack((prev) => {
      const cleaned = stripDeletedLessonEntries(prev, [concept.slug]);
      return cleaned;
    });
  };

  const handleBulkDeleteConcepts = async (conceptIds: string[]) => {
    if (conceptIds.length === 0) return;
    const idSet = new Set(conceptIds);
    const deletedSlugs = concepts
      .filter((c) => idSet.has(c.id))
      .map((c) => c.slug);
    await softDeleteConceptsBatch(conceptIds);
    const [updated, updatedLinks] = await Promise.all([
      listConcepts(),
      listConceptLinks(),
    ]);
    setConcepts(updated);
    setConceptLinks(updatedLinks);
    if (deletedSlugs.length > 0) {
      setNavStack((prev) => stripDeletedLessonEntries(prev, deletedSlugs));
    }
  };

  const handleMoveConcepts = async (
    conceptIds: string[],
    targetCategory: string
  ) => {
    if (conceptIds.length === 0 || !targetCategory.trim()) return;
    const finalCategory = await moveConceptsToCategory(
      conceptIds,
      targetCategory
    );
    const [updatedConcepts, updatedSections] = await Promise.all([
      listConcepts(),
      listSections(),
    ]);
    setConcepts(updatedConcepts);
    setSections(updatedSections);
    if (mode === "detail" && finalCategory) {
      patchTopNav({ activeSectionName: finalCategory });
    }
  };

  const handleConnectLesson = async (
    currentConceptId: string,
    otherConceptId: string,
    connectMode: ConnectMode
  ) => {
    if (connectMode === "prereq") {
      await upsertConceptLink({
        sourceId: otherConceptId,
        targetId: currentConceptId,
        relation: "prerequisite",
      });
    } else if (connectMode === "next") {
      await upsertConceptLink({
        sourceId: currentConceptId,
        targetId: otherConceptId,
        relation: "prerequisite",
      });
    } else {
      await upsertConceptLink({
        sourceId: currentConceptId,
        targetId: otherConceptId,
        relation: "related",
      });
    }
    const updatedLinks = await listConceptLinks();
    setConceptLinks(updatedLinks);
  };

  const handleUnlinkLesson = async (linkId: string) => {
    await removeConceptLink(linkId);
    const updatedLinks = await listConceptLinks();
    setConceptLinks(updatedLinks);
  };

  const handleReorderSectionConcepts = async (orderedIds: string[]) => {
    await updateConceptsOrder(orderedIds);
    const updated = await listConcepts();
    setConcepts(updated);
  };

  const handleCreateSection = async (name: string, description: string) => {
    await ensureSection(name, description);
    const updatedSections = await listSections();
    setSections(updatedSections);
  };

  const handleRenameSection = async (
    sectionId: string | null,
    oldName: string,
    newName: string,
    description: string
  ) => {
    await renameSection(sectionId, oldName, newName, description);
    const [updatedConcepts, updatedSections] = await Promise.all([
      listConcepts(),
      listSections(),
    ]);
    setConcepts(updatedConcepts);
    setSections(updatedSections);
    if (activeSectionName === oldName) {
      patchTopNav({ activeSectionName: newName });
    }
  };

  const handleDeleteSection = async (
    sectionId: string | null,
    sectionName: string
  ) => {
    await deleteSectionAndLessons(sectionId, sectionName);
    const [updatedConcepts, updatedSections] = await Promise.all([
      listConcepts(),
      listSections(),
    ]);
    setConcepts(updatedConcepts);
    setSections(updatedSections);
    if (activeSectionName === sectionName) {
      goHome();
    }
  };

  const handleStartReviewForDate = (
    dateKey: string,
    sourceView: "dial" | "list" = "dial"
  ) => {
    const todayStr = toDateKey(new Date());
    const matching = concepts.filter((c) => {
      if (!c.nextReviewAt) return false;
      const k = toDateKey(new Date(c.nextReviewAt));
      const effective = k < todayStr ? todayStr : k;
      return effective === dateKey;
    });
    const dueSlugs = sortDueConceptsOldestFirst(matching).map((c) => c.slug);

    if (dueSlugs.length === 0) return;
    patchTopNav({ dateDialView: sourceView });
    setReviewQueueSlugs(dueSlugs);
    setReviewQueueIndex(0);
    pushNav({ mode: "feynman", selectedSlug: dueSlugs[0], activeSectionName });
  };

  const handleClozeRated = async (conceptId: string, gotIt: boolean) => {
    const target = concepts.find((c) => c.id === conceptId);
    if (!target) return;
    const scheduled = calculateNextReview(
      {
        intervalDays: target.intervalDays,
        easeFactor: target.easeFactor,
        repetitions: target.repetitions,
        nextReviewAt: target.nextReviewAt,
      },
      gotIt ? "nailed" : "forgot"
    );
    await saveFeynmanReview({
      conceptId: target.id,
      nextReviewAt: scheduled.nextReviewAt,
      intervalDays: scheduled.intervalDays,
      easeFactor: scheduled.easeFactor,
      repetitions: scheduled.repetitions,
      feynmanNote: target.feynmanNote ?? "",
      markCompleted: true,
    });
    const updated = await listConcepts();
    setConcepts(updated);
  };

  const handleStartDueTodayQueue = useCallback(() => {
    const dueSlugs = sortDueConceptsOldestFirst(
      concepts.filter((c) => isReviewDue(c.nextReviewAt))
    ).map((c) => c.slug);
    if (dueSlugs.length === 0) return;
    setPendingConfirm(null);
    setFeynmanDirty(false);
    setReviewQueueSlugs(dueSlugs);
    setReviewQueueIndex(0);
    pushNav({ mode: "feynman", selectedSlug: dueSlugs[0], activeSectionName });
  }, [concepts, pushNav, activeSectionName]);

  useEffect(() => {
    if (!pendingNotifReview || loading || mode === "tutorial") return;
    setPendingNotifReview(false);
    void Notifications.clearLastNotificationResponseAsync?.();
    handleStartDueTodayQueue();
  }, [pendingNotifReview, loading, mode, handleStartDueTodayQueue]);

  const handleGridTap = useCallback((x: number, y: number) => {
    setGridPulse({ x, y, key: Date.now() });
  }, []);

  const showUpdateTakeover =
    Boolean(otaUpdate?.available) && !dismissedUpdate;

  const showFloatingNav =
    !showUpdateTakeover &&
    !keyboardOpen &&
    (mode === "home" ||
      mode === "journey" ||
      mode === "dateDial" ||
      (mode === "practice" && !practiceSessionActive));

  const activeNavTab: NavTabId =
    mode === "practice" || mode === "journey" || mode === "dateDial"
      ? mode
      : "home";

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }}>
      <GridBackground pulsePoint={mode === "home" || mode === "dateDial" ? gridPulse : null} />
      <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}>
      {/* Inline White Confirmation Banner (Zero Native Alert / Zero Modal) */}
      {pendingConfirm ? (
        <View className="px-5 pt-3 pb-2 bg-background">
          <InlineConfirmCard
            title={pendingConfirm.title}
            message={pendingConfirm.message}
            confirmLabel={pendingConfirm.confirmLabel}
            cancelLabel={pendingConfirm.cancelLabel}
            onCancel={() => setPendingConfirm(null)}
            onConfirm={() => {
              if (pendingConfirm.kind === "discardImport") {
                performCloseImport();
              } else if (pendingConfirm.kind === "discardSettings") {
                performCloseSettings();
              } else if (pendingConfirm.kind === "discardEdit") {
                performCloseEdit();
              } else {
                performCloseFeynman();
              }
            }}
          />
        </View>
      ) : null}

      {/* Keep FeynmanScreen & EditLessonScreen mounted when jumping to Settings to add an AI key so drafts are 100% preserved */}
      {activeConcept &&
      (mode === "feynman" ||
        (mode === "settings" && previousNav?.mode === "feynman")) ? (
        <View
          style={{
            flex: 1,
            display: mode === "feynman" ? "flex" : "none",
          }}
        >
          <FeynmanScreen
            key={activeConcept.id}
            concept={activeConcept}
            hasAiKey={hasAiKey}
            queuePosition={
              reviewQueueSlugs.length > 1
                ? {
                    current: reviewQueueIndex + 1,
                    total: reviewQueueSlugs.length,
                  }
                : null
            }
            onDirtyChange={setFeynmanDirty}
            onOpenSettings={() => {
              setPendingConfirm(null);
              pushNav({ mode: "settings", selectedSlug, activeSectionName });
            }}
            onRequestClose={requestCloseFeynman}
            onSaveDraftAndExit={performCloseFeynman}
            onViewNotes={() => {
              setPendingConfirm(null);
              setFeynmanDirty(false);
              setReviewQueueSlugs([]);
              setReviewQueueIndex(0);
              pushNav({
                mode: "detail",
                selectedSlug: activeConcept.slug,
                activeSectionName: activeConcept.category,
              });
            }}
            onCompleteReview={async (payload) => {
              await saveFeynmanReview(payload);
              const updated = await listConcepts();
              setConcepts(updated);
              if (
                reviewQueueSlugs.length > 0 &&
                reviewQueueIndex + 1 < reviewQueueSlugs.length
              ) {
                const nextIdx = reviewQueueIndex + 1;
                setReviewQueueIndex(nextIdx);
                patchTopNav({ selectedSlug: reviewQueueSlugs[nextIdx] });
              } else {
                setPendingConfirm(null);
                setReviewQueueSlugs([]);
                setReviewQueueIndex(0);
                setFeynmanDirty(false);
                popNav();
              }
            }}
          />
        </View>
      ) : null}

      {activeConcept &&
      (mode === "edit" ||
        (mode === "settings" && previousNav?.mode === "edit")) ? (
        <View
          style={{
            flex: 1,
            display: mode === "edit" ? "flex" : "none",
          }}
        >
          <EditLessonScreen
            key={`edit-${activeConcept.id}`}
            concept={activeConcept}
            sections={sectionNameList}
            hasAiKey={hasAiKey}
            onDirtyChange={setEditDirty}
            onDelete={(concept) => void handleDeleteConcept(concept)}
            onOpenSettings={() => {
              setPendingConfirm(null);
              pushNav({ mode: "settings", selectedSlug, activeSectionName });
            }}
            onRequestClose={requestCloseEdit}
            onSaved={async (updatedConcept) => {
              const [refreshedConcepts, refreshedSections] = await Promise.all([
                listConcepts(),
                listSections(),
              ]);
              setConcepts(refreshedConcepts);
              setSections(refreshedSections);
              setEditDirty(false);
              setNavStack((prev) => {
                const popped = popNavEntry(prev).stack;
                const top = popped[popped.length - 1];
                if (top?.mode === "detail") {
                  return patchTopNavEntry(popped, {
                    selectedSlug: updatedConcept.slug,
                    activeSectionName: top.activeSectionName
                      ? updatedConcept.category
                      : null,
                  });
                }
                return pushNavEntry(popped, {
                  mode: "detail",
                  selectedSlug: updatedConcept.slug,
                  activeSectionName: updatedConcept.category,
                  dateDialView: "dial",
                  clockTab: "timer",
                });
              });
            }}
          />
        </View>
      ) : null}

      {/* Live Floating Mini-Timer Bar across screens when active */}
      {activeClock &&
      !showUpdateTakeover &&
      mode !== "clock" &&
      mode !== "tutorial" ? (
        <MiniTimerBar
          activeClock={activeClock}
          onOpenClock={() => {
            setClockPrefillTarget(null);
            pushNav({
              mode: "clock",
              selectedSlug,
              activeSectionName,
            });
          }}
          onTogglePause={() => {
            if (activeClock.status === "running") {
              void handlePauseClock();
            } else {
              void handleResumeClock();
            }
          }}
        />
      ) : null}

      {showUpdateTakeover && otaUpdate ? (
        <UpdateAvailableScreen
          releaseLabel={otaUpdate.releaseLabel}
          releaseNotes={otaUpdate.releaseNotes}
          onApplyUpdate={fetchAndReloadOtaUpdate}
          onSkipOffline={() => setDismissedUpdate(true)}
        />
      ) : mode === "feynman" || mode === "edit" ? null : mode === "clock" ? (
        <ClockScreen
          activeClock={activeClock}
          sessions={clockSessions}
          concepts={concepts}
          folderNames={sectionNameList}
          pomodoroConfig={pomodoroConfig}
          initialTab={currentNav.clockTab}
          onTabChange={(nextTab) => patchTopNav({ clockTab: nextTab })}
          prefillTarget={clockPrefillTarget}
          clockNotice={clockNotice}
          onDismissNotice={() => setClockNotice(null)}
          onStartTimer={handleStartClock}
          onContinueStopwatch={handleContinueStopwatch}
          onPauseTimer={handlePauseClock}
          onResumeTimer={handleResumeClock}
          onFinishTimer={() => handleCompleteOrFinishClock()}
          onDiscardTimer={handleDiscardClock}
          onSkipPomodoroPhase={() =>
            handleCompleteOrFinishClock({ advancePomodoro: true })
          }
          onUpdatePomodoroConfig={async (cfg) => {
            await savePomodoroConfig(cfg);
            setPomodoroConfig(cfg);
          }}
          onLogManualSession={async (input) => {
            await saveClockSession({ ...input, mode: "manual" });
            const refreshed = await listClockSessions();
            setClockSessions(refreshed);
            setClockNotice(
              `Logged ${formatStudyDuration(input.durationSeconds)} for "${input.title}".`
            );
          }}
          onUpdateSession={async (params) => {
            await updateClockSession(params);
            const refreshed = await listClockSessions();
            setClockSessions(refreshed);
          }}
          onDeleteSession={async (id) => {
            await softDeleteClockSession(id);
            const refreshed = await listClockSessions();
            setClockSessions(refreshed);
          }}
          onBack={() => {
            setClockPrefillTarget(null);
            popNav();
          }}
        />
      ) : mode === "tutorial" ? (
        <OnboardingTutorialScreen
          onFinish={() => {
            void setAppMeta("onboarding_completed", "1");
            popNav();
          }}
        />
      ) : mode === "dateDial" ? (
        <DateDialModal
          concepts={concepts}
          selectedDate={selectedDate}
          completionsByDate={completionsByDate}
          dueByDate={dueByDate}
          studySecondsByDate={clockAnalytics.byDateKey}
          initialViewMode={currentNav.dateDialView}
          onViewModeChange={(view) => patchTopNav({ dateDialView: view })}
          onSelectDate={setSelectedDate}
          onStartReviewForDate={handleStartReviewForDate}
          onOpenConcept={(slug) => {
            pushNav({ mode: "detail", selectedSlug: slug, activeSectionName: null });
          }}
          onStartFeynmanConcept={(slug, sourceView = "list") => {
            patchTopNav({ dateDialView: sourceView });
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            pushNav({ mode: "feynman", selectedSlug: slug, activeSectionName: null });
          }}
          onClose={() => {
            popNav();
          }}
          onGridTap={handleGridTap}
        />
      ) : mode === "practice" ? (
        <PracticeScreen
          concepts={concepts}
          folderNames={sectionNameList}
          hasAiKey={hasAiKey}
          onStartFeynmanConcept={(slug) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            pushNav({ mode: "feynman", selectedSlug: slug, activeSectionName: null });
          }}
          onOpenLessonForAiReview={(slug, attemptId) => {
            setFocusAttemptId(attemptId);
            pushNav({ mode: "detail", selectedSlug: slug, activeSectionName: null });
          }}
          onStartDueReviewQueue={handleStartDueTodayQueue}
          onClozeRated={handleClozeRated}
          onSessionActiveChange={setPracticeSessionActive}
        />
      ) : mode === "journey" ? (
        <JourneyScreen
          concepts={concepts}
          conceptLinks={conceptLinks}
          folderNames={sectionNameList}
          hasAiKey={hasAiKey}
          onOpenLesson={(slug) => {
            pushNav({ mode: "detail", selectedSlug: slug, activeSectionName: null });
          }}
          onStartFeynman={(slug) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            pushNav({ mode: "feynman", selectedSlug: slug, activeSectionName: null });
          }}
        />
      ) : mode === "settings" ? (
        <SettingsScreen
          onAiKeyChanged={setHasAiKey}
          onLibrarySynced={async () => {
            const [
              refreshedConcepts,
              refreshedSections,
              refreshedLinks,
              refreshedClock,
              updateStatus,
            ] = await Promise.all([
              listConcepts(),
              listSections(),
              listConceptLinks(),
              listClockSessions(),
              checkForOtaUpdate(),
            ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            setClockSessions(refreshedClock);
            if (updateStatus.available) {
              setDismissedUpdate(false);
              setOtaUpdate(updateStatus);
            }
          }}
          onReminderSettingsChanged={() =>
            syncSpacedReviewNotifications(concepts)
          }
          onUpdateFound={(status) => {
            setDismissedUpdate(false);
            setOtaUpdate(status);
          }}
          onDirtyChange={setSettingsDirty}
          onRequestClose={requestCloseSettings}
        />
      ) : mode === "import" ? (
        <ImportLessonSheet
          sections={sectionNameList}
          hasAiKey={hasAiKey}
          draft={importDraft}
          onChangeDraft={setImportDraft}
          onOpenSettings={() => {
            setPendingConfirm(null);
            pushNav({ mode: "settings", activeSectionName });
          }}
          onRequestClose={requestCloseImport}
          onImported={async (concept) => {
            const [refreshedConcepts, refreshedSections] = await Promise.all([
              listConcepts(),
              listSections(),
            ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setImportDraft(createEmptyDraft(concept.category));
            replaceTopNav({
              mode: "detail",
              selectedSlug: concept.slug,
              activeSectionName: concept.category,
            });
          }}
          onImportedSeries={async (savedParts) => {
            const [refreshedConcepts, refreshedSections, refreshedLinks] =
              await Promise.all([
                listConcepts(),
                listSections(),
                listConceptLinks(),
              ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            const first = savedParts[0];
            if (first) {
              setImportDraft(createEmptyDraft(first.category));
              replaceTopNav({
                mode: "detail",
                selectedSlug: first.slug,
                activeSectionName: first.category,
              });
            }
          }}
        />
      ) : mode === "detail" && activeConcept ? (
        <LessonDetailScreen
          concept={activeConcept}
          allConcepts={concepts}
          conceptLinks={conceptLinks}
          existingSections={sectionNameList}
          hasAiKey={hasAiKey}
          studiedSeconds={clockAnalytics.secondsByConceptId.get(activeConcept.id) ?? 0}
          initialAttemptId={focusAttemptId}
          onOpenSettings={() => {
            setPendingConfirm(null);
            pushNav({ mode: "settings", selectedSlug: activeConcept.slug, activeSectionName });
          }}
          onBack={() => {
            setFocusAttemptId(null);
            popNav();
          }}
          onEdit={(concept) => {
            setPendingConfirm(null);
            setEditDirty(false);
            pushNav({
              mode: "edit",
              selectedSlug: concept.slug,
              activeSectionName,
            });
          }}
          onMoveConcept={(conceptId, targetCategory) =>
            handleMoveConcepts([conceptId], targetCategory)
          }
          onStartFocusTimer={() => {
            setClockPrefillTarget({
              sectionName: activeConcept.category,
              conceptId: activeConcept.id,
              title: activeConcept.title,
            });
            pushNav({
              mode: "clock",
              selectedSlug: activeConcept.slug,
              activeSectionName,
            });
          }}
          onLessonUpdated={async (updatedConcept) => {
            const [refreshedConcepts, refreshedSections, refreshedLinks] =
              await Promise.all([
                listConcepts(),
                listSections(),
                listConceptLinks(),
              ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            patchTopNav({ selectedSlug: updatedConcept.slug });
          }}
          onSeriesSaved={async (savedParts, replacedOriginal) => {
            const [refreshedConcepts, refreshedSections, refreshedLinks] =
              await Promise.all([
                listConcepts(),
                listSections(),
                listConceptLinks(),
              ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            const first = savedParts[0];
            setFocusAttemptId(null);
            if (replacedOriginal && activeConcept) {
              setNavStack((prev) =>
                stripDeletedLessonEntries(prev, [activeConcept.slug])
              );
              if (first) {
                pushNav({
                  mode: "detail",
                  selectedSlug: first.slug,
                  activeSectionName: first.category,
                });
              }
            } else if (first) {
              pushNav({
                mode: "detail",
                selectedSlug: first.slug,
                activeSectionName: first.category,
              });
            }
          }}
          onOpenLesson={(slug) => {
            pushNav({
              mode: "detail",
              selectedSlug: slug,
              activeSectionName,
            });
          }}
          onStartFeynman={(concept) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            pushNav({
              mode: "feynman",
              selectedSlug: concept.slug,
              activeSectionName,
            });
          }}
          onConnectLesson={(otherId, connectMode) =>
            handleConnectLesson(activeConcept.id, otherId, connectMode)
          }
          onUnlinkLesson={handleUnlinkLesson}
          onToggleDone={(concept) => void handleToggleDone(concept)}
          onDelete={(concept) => void handleDeleteConcept(concept)}
        />
      ) : mode === "section" && activeSectionName ? (
        <SectionDetailScreen
          sectionName={activeSectionName}
          concepts={sectionConcepts}
          allConcepts={concepts}
          allSections={sections}
          existingSections={sectionNameList}
          studiedSeconds={clockAnalytics.secondsBySection.get(activeSectionName) ?? 0}
          onBack={() => {
            popNav();
          }}
          onOpenSubfolder={(subfolderName) => {
            pushNav({ mode: "section", activeSectionName: subfolderName });
          }}
          onCreateSubfolder={async (fullFolderName, description) => {
            await handleCreateSection(fullFolderName, description);
          }}
          onRenameSubfolder={handleRenameSection}
          onDeleteSubfolder={handleDeleteSection}
          onMoveConcepts={handleMoveConcepts}
          folderViewMode={folderViewMode}
          onChangeFolderViewMode={handleChangeFolderViewMode}
          onStartFocusTimer={() => {
            setClockPrefillTarget({
              sectionName: activeSectionName,
              conceptId: null,
              title: `${activeSectionName} Study`,
            });
            pushNav({
              mode: "clock",
              activeSectionName,
            });
          }}
          onOpenConcept={(slug) => {
            const target = conceptBySlug.get(slug);
            if (target && isReviewDue(target.nextReviewAt)) {
              setPendingConfirm(null);
              setFeynmanDirty(false);
              setReviewQueueSlugs([]);
              setReviewQueueIndex(0);
              pushNav({
                mode: "feynman",
                selectedSlug: slug,
                activeSectionName,
              });
              return;
            }
            pushNav({
              mode: "detail",
              selectedSlug: slug,
              activeSectionName,
            });
          }}
          onReorderConcepts={handleReorderSectionConcepts}
          onBulkDeleteConcepts={handleBulkDeleteConcepts}
          onAddLessonHere={() => openImportFlow(activeSectionName, activeSectionName)}
        />
      ) : (
        <HomeScreen
          concepts={concepts}
          sections={sections}
          selectedDate={selectedDate}
          loading={loading}
          error={error}
          hasAiKey={hasAiKey}
          clockRunning={activeClock?.status === "running"}
          onOpenClock={() => {
            setClockPrefillTarget(null);
            pushNav({ mode: "clock" });
          }}
          onOpenDateDial={() => pushNav({ mode: "dateDial", dateDialView: "dial" })}
          onCreateSection={handleCreateSection}
          onRenameSection={handleRenameSection}
          onDeleteSection={handleDeleteSection}
          onRetry={() => void loadLibrary()}
          onOpenSection={(sectionName) => {
            pushNav({ mode: "section", activeSectionName: sectionName });
          }}
          onOpenConcept={(slug) => {
            pushNav({ mode: "detail", selectedSlug: slug, activeSectionName: null });
          }}
          onOpenImport={(defaultSection) => openImportFlow(defaultSection, null)}
          onOpenSettings={() => {
            setPendingConfirm(null);
            pushNav({ mode: "settings" });
          }}
          onOpenTutorial={() => {
            setPendingConfirm(null);
            pushNav({ mode: "tutorial" });
          }}
          onGridTap={handleGridTap}
          createFolderRequestId={createFolderRequestId}
          folderViewMode={folderViewMode}
          onChangeFolderViewMode={handleChangeFolderViewMode}
        />
      )}
      </SafeAreaView>
      {showFloatingNav ? (
        <FloatingNavBar
          activeTab={activeNavTab}
          dueCount={dueTodayCount}
          onSelectTab={(tab) => {
            setPendingConfirm(null);
            resetToTab(tab);
          }}
          onPressNewLesson={() => openImportFlow(undefined, null)}
          onPressNewFolder={() => {
            setPendingConfirm(null);
            resetToTab("home");
            setCreateFolderRequestId((n) => n + 1);
          }}
        />
      ) : null}
      {showIntro ? (
        <IntroGridOverlay
          fontsReady={fontsLoaded}
          onFinish={() => setShowIntro(false)}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider defaultTheme="dark">
        <StatusBar style="light" />
        <AfaiuApp />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
