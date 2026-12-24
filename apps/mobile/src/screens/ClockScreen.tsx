import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import {
  BookOpen,
  Check,
  Clock,
  Flame,
  Folder,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Trash2,
  X,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import { StudyBarChart } from "@/components/visuals/StudyBarChart";
import type { ConceptWithProgress } from "@/db/conceptRepository";
import type {
  ActiveClockState,
  ClockMode,
  ClockSession,
  PomodoroConfig,
} from "@/schemas/clock";
import {
  MIN_SAVE_DURATION_SECONDS,
  computeClockAnalytics,
  computeElapsedMs,
  computeRemainingMs,
  formatClockHoursShort,
  formatClockMs,
  formatStudyDuration,
  formatTimeOfDay,
  getPomodoroPhaseDurationMs,
  resolveDisplayTaskTitle,
  toLocalDateKey,
} from "@/services/clockEngine";

export interface ClockPrefillTarget {
  sectionName: string | null;
  conceptId: string | null;
  title?: string;
}

interface ClockScreenProps {
  activeClock: ActiveClockState | null;
  sessions: ClockSession[];
  concepts: ConceptWithProgress[];
  folderNames: string[];
  pomodoroConfig: PomodoroConfig;
  initialTab?: "timer" | "record";
  onTabChange?: (tab: "timer" | "record") => void;
  prefillTarget?: ClockPrefillTarget | null;
  clockNotice?: string | null;
  onDismissNotice: () => void;
  onStartTimer: (params: {
    mode: "stopwatch" | "countdown" | "pomodoro";
    title: string;
    sectionName: string | null;
    conceptId: string | null;
    targetDurationMs: number | null;
    pomodoroConfig?: PomodoroConfig;
  }) => Promise<void>;
  onContinueStopwatch: (session: ClockSession) => Promise<void>;
  onPauseTimer: () => Promise<void>;
  onResumeTimer: () => Promise<void>;
  onFinishTimer: () => Promise<void>;
  onDiscardTimer: () => Promise<void>;
  onSkipPomodoroPhase: () => Promise<void>;
  onUpdatePomodoroConfig: (config: PomodoroConfig) => Promise<void>;
  onLogManualSession: (input: {
    title: string;
    durationSeconds: number;
    startedAt: string;
    endedAt: string;
    sectionName: string | null;
    conceptId: string | null;
  }) => Promise<void>;
  onUpdateSession: (params: {
    id: string;
    title: string;
    sectionName: string | null;
    conceptId: string | null;
  }) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onBack: () => void;
}

const COUNTDOWN_PRESETS_MIN = [15, 30, 45, 60, 120];

function modeBadgeLabel(mode: ClockMode): string {
  if (mode === "pomodoro") return "POMODORO";
  if (mode === "countdown") return "TIMER";
  if (mode === "manual") return "MANUAL";
  return "STOPWATCH";
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function onlyDigits(raw: string): string {
  return raw.replace(/[^0-9]/g, "");
}

export function ClockScreen({
  activeClock,
  sessions,
  concepts,
  folderNames,
  pomodoroConfig,
  initialTab = "timer",
  onTabChange,
  prefillTarget,
  clockNotice,
  onDismissNotice,
  onStartTimer,
  onContinueStopwatch,
  onPauseTimer,
  onResumeTimer,
  onFinishTimer,
  onDiscardTimer,
  onSkipPomodoroPhase,
  onUpdatePomodoroConfig,
  onLogManualSession,
  onUpdateSession,
  onDeleteSession,
  onBack,
}: ClockScreenProps) {
  const [tab, setTab] = useState<"timer" | "record">(initialTab);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Local 1s tick isolated to ClockScreen so root app state stays idle
  useEffect(() => {
    setNowMs(Date.now());
    if (!activeClock || activeClock.status !== "running") return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [activeClock]);
  const [selectedMode, setSelectedMode] = useState<
    "stopwatch" | "countdown" | "pomodoro"
  >(activeClock?.mode ?? "stopwatch");

  // Setup draft state (used when no active clock is running)
  const [taskTitle, setTaskTitle] = useState(prefillTarget?.title ?? "");
  const [linkedSection, setLinkedSection] = useState<string | null>(
    prefillTarget?.sectionName ?? null
  );
  const [linkedConceptId, setLinkedConceptId] = useState<string | null>(
    prefillTarget?.conceptId ?? null
  );
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [lessonSearch, setLessonSearch] = useState("");

  // Countdown custom H:M:S draft
  const [cdHours, setCdHours] = useState("0");
  const [cdMinutes, setCdMinutes] = useState("30");
  const [cdSeconds, setCdSeconds] = useState("0");

  // Pomodoro custom draft
  const [showPomoSettings, setShowPomoSettings] = useState(false);
  const [pomoFocusDraft, setPomoFocusDraft] = useState(
    String(pomodoroConfig.focusMinutes)
  );
  const [pomoShortDraft, setPomoShortDraft] = useState(
    String(pomodoroConfig.shortBreakMinutes)
  );
  const [pomoLongDraft, setPomoLongDraft] = useState(
    String(pomodoroConfig.longBreakMinutes)
  );

  // Confirm discard active timer
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Record tab state
  const [chartRange, setChartRange] = useState<"7D" | "30D">("7D");
  const [breakdownTab, setBreakdownTab] = useState<"folders" | "lessons">(
    "folders"
  );
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualHours, setManualHours] = useState("1");
  const [manualMinutes, setManualMinutes] = useState("0");
  const [manualDate, setManualDate] = useState(() => toLocalDateKey(new Date()));
  const [manualSection, setManualSection] = useState<string | null>(null);
  const [manualConceptId, setManualConceptId] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [savingManual, setSavingManual] = useState(false);

  // History edit / delete state
  const [editingSession, setEditingSession] = useState<ClockSession | null>(
    null
  );
  const [editTitleDraft, setEditTitleDraft] = useState("");
  const [editSectionDraft, setEditSectionDraft] = useState<string | null>(null);
  const [editConceptDraft, setEditConceptDraft] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (prefillTarget && !activeClock) {
      setLinkedSection(prefillTarget.sectionName);
      setLinkedConceptId(prefillTarget.conceptId);
      if (prefillTarget.title) setTaskTitle(prefillTarget.title);
      setTab("timer");
    }
  }, [prefillTarget, activeClock]);

  useEffect(() => {
    setPomoFocusDraft(String(pomodoroConfig.focusMinutes));
    setPomoShortDraft(String(pomodoroConfig.shortBreakMinutes));
    setPomoLongDraft(String(pomodoroConfig.longBreakMinutes));
  }, [pomodoroConfig]);

  const conceptMap = useMemo(
    () => new Map(concepts.map((c) => [c.id, c])),
    [concepts]
  );

  const todayKey = toLocalDateKey(nowMs);

  const analytics = useMemo(
    () => computeClockAnalytics(sessions, concepts, new Date(`${todayKey}T12:00:00`)),
    [sessions, concepts, todayKey]
  );

  const dateGroups = useMemo(() => {
    const base = new Date(`${todayKey}T12:00:00`);
    const yDate = new Date(base);
    yDate.setDate(yDate.getDate() - 1);
    const yesterdayKey = toLocalDateKey(yDate);

    return Array.from(analytics.sessionsByDateKey.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, items]) => ({
        dateKey,
        label:
          dateKey === todayKey
            ? "Today"
            : dateKey === yesterdayKey
              ? "Yesterday"
              : dateKey,
        totalSeconds: items.reduce((sum, s) => sum + s.durationSeconds, 0),
        items,
      }));
  }, [analytics.sessionsByDateKey, todayKey]);

  const filteredLessonsForPicker = useMemo(() => {
    const base = linkedSection
      ? concepts.filter((c) => c.category === linkedSection)
      : concepts;
    const q = lessonSearch.trim().toLowerCase();
    if (!q) return base.slice(0, 14);
    return base
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [concepts, linkedSection, lessonSearch]);

  const latestStopwatchSession = useMemo(
    () =>
      sessions.find((s) => !s.deletedAt && s.mode === "stopwatch") ?? null,
    [sessions]
  );

  const activeLinkedLesson = activeClock?.conceptId
    ? conceptMap.get(activeClock.conceptId) ?? null
    : null;
  const draftLinkedLesson = linkedConceptId
    ? conceptMap.get(linkedConceptId) ?? null
    : null;

  const elapsedMs = activeClock ? computeElapsedMs(activeClock, nowMs) : 0;
  const remainingMs = activeClock ? computeRemainingMs(activeClock, nowMs) : null;
  const displayTimerMs = activeClock
    ? remainingMs !== null
      ? remainingMs
      : elapsedMs
    : selectedMode === "countdown"
      ? (clampInt(cdHours, 0, 23, 0) * 3600 +
          clampInt(cdMinutes, 0, 59, 0) * 60 +
          clampInt(cdSeconds, 0, 59, 0)) *
        1000
      : selectedMode === "pomodoro"
        ? getPomodoroPhaseDurationMs("focus", pomodoroConfig)
        : 0;

  const progressRatio =
    activeClock && activeClock.targetDurationMs
      ? Math.min(1, Math.max(0, elapsedMs / activeClock.targetDurationMs))
      : 0;

  const handleStart = async () => {
    const resolvedTitle = resolveDisplayTaskTitle({
      customTitle: taskTitle,
      lessonTitle: draftLinkedLesson?.title ?? null,
      sectionName: linkedSection,
      mode: selectedMode,
    });

    let targetDurationMs: number | null = null;
    if (selectedMode === "countdown") {
      const totalSec =
        clampInt(cdHours, 0, 23, 0) * 3600 +
        clampInt(cdMinutes, 0, 59, 0) * 60 +
        clampInt(cdSeconds, 0, 59, 0);
      if (totalSec < MIN_SAVE_DURATION_SECONDS) {
        return;
      }
      targetDurationMs = totalSec * 1000;
    } else if (selectedMode === "pomodoro") {
      targetDurationMs = getPomodoroPhaseDurationMs("focus", pomodoroConfig);
    }

    await onStartTimer({
      mode: selectedMode,
      title: resolvedTitle,
      sectionName: linkedSection,
      conceptId: linkedConceptId,
      targetDurationMs,
      pomodoroConfig,
    });
  };

  const handleSavePomodoroConfig = async () => {
    const next: PomodoroConfig = {
      focusMinutes: clampInt(pomoFocusDraft, 1, 180, 25),
      shortBreakMinutes: clampInt(pomoShortDraft, 1, 60, 5),
      longBreakMinutes: clampInt(pomoLongDraft, 1, 90, 15),
      roundsBeforeLongBreak: pomodoroConfig.roundsBeforeLongBreak,
    };
    await onUpdatePomodoroConfig(next);
    setShowPomoSettings(false);
  };

  const handleSaveManual = async () => {
    setManualError(null);
    const hrs = clampInt(manualHours, 0, 23, 0);
    const mins = clampInt(manualMinutes, 0, 59, 0);
    const totalSeconds = hrs * 3600 + mins * 60;
    if (totalSeconds < MIN_SAVE_DURATION_SECONDS) {
      setManualError("Enter at least 1 minute of study time.");
      return;
    }
    const dateMatch = /^\d{4}-\d{2}-\d{2}$/.test(manualDate.trim());
    if (!dateMatch) {
      setManualError("Use date format YYYY-MM-DD.");
      return;
    }

    const [y, m, d] = manualDate.trim().split("-").map(Number);
    const checkDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    if (
      Number.isNaN(checkDate.getTime()) ||
      checkDate.getFullYear() !== y ||
      checkDate.getMonth() !== m - 1 ||
      checkDate.getDate() !== d
    ) {
      setManualError("Invalid calendar date.");
      return;
    }
    // Keep startedAt and endedAt strictly on the chosen calendar day even for 12h+ logs
    const dayStartMs = checkDate.getTime();
    const startOffsetSec = totalSeconds > 12 * 3600 ? 0 : 9 * 3600;
    const maxEndMs = dayStartMs + 86_399_000;
    const startDate = new Date(
      Math.min(dayStartMs + startOffsetSec * 1000, Math.max(dayStartMs, maxEndMs - totalSeconds * 1000))
    );
    const endDate = new Date(Math.min(maxEndMs, startDate.getTime() + totalSeconds * 1000));
    const lessonObj = manualConceptId ? conceptMap.get(manualConceptId) : null;
    const title = resolveDisplayTaskTitle({
      customTitle: manualTitle,
      lessonTitle: lessonObj?.title ?? null,
      sectionName: manualSection,
      mode: "manual",
    });

    setSavingManual(true);
    try {
      await onLogManualSession({
        title,
        durationSeconds: totalSeconds,
        startedAt: startDate.toISOString(),
        endedAt: endDate.toISOString(),
        sectionName: manualSection,
        conceptId: manualConceptId,
      });
      setManualTitle("");
      setManualHours("1");
      setManualMinutes("0");
      setManualSection(null);
      setManualConceptId(null);
      setShowManualForm(false);
    } finally {
      setSavingManual(false);
    }
  };

  const handleSaveEditSession = async () => {
    if (!editingSession) return;
    await onUpdateSession({
      id: editingSession.id,
      title: editTitleDraft.trim() || editingSession.title,
      sectionName: editSectionDraft,
      conceptId: editConceptDraft,
    });
    setEditingSession(null);
  };

  const countdownTotalSec =
    clampInt(cdHours, 0, 23, 0) * 3600 +
    clampInt(cdMinutes, 0, 59, 0) * 60 +
    clampInt(cdSeconds, 0, 59, 0);

  return (
    <Animated.View
      entering={FadeInRight.duration(220)}
      className="flex-1 bg-transparent"
    >
      <KeyboardScrollView className="flex-1" basePaddingBottom={80}>
        {/* Header */}
        <View className="px-5 pt-4 pb-5 border-b border-border gap-4">
          <View className="flex-row items-center justify-between">
            <Button variant="outline" size="sm" onPress={onBack}>
              Back
            </Button>
            <View className="flex-row items-center gap-2">
              {analytics.streakDays > 0 ? (
                <Badge variant="outline">
                  {`${analytics.streakDays}d Streak`}
                </Badge>
              ) : null}
              <Badge variant="default">
                {`Today ${formatStudyDuration(analytics.todaySeconds)}`}
              </Badge>
            </View>
          </View>

          <View className="flex-row items-center gap-2.5">
            <Clock size={22} color="#FFFFFF" strokeWidth={2} />
            <Text variant="h2" className="text-foreground">
              Study Clock
            </Text>
          </View>

          {/* Timer / Study Record Toggle */}
          <View className="flex-row rounded-lg border border-border bg-card p-1 gap-1">
            {(
              [
                ["timer", "Timer"],
                ["record", `Record (${formatClockHoursShort(analytics.allTimeSeconds)})`],
              ] as const
            ).map(([id, label]) => {
              const active = tab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    setTab(id);
                    onTabChange?.(id);
                  }}
                  className={`flex-1 rounded-md py-2 items-center ${
                    active ? "bg-foreground" : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold uppercase tracking-wider ${
                      active ? "text-background" : "text-muted-foreground"
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="px-5 pt-5 gap-4">
          {clockNotice ? (
            <Card className="p-3.5 border-foreground bg-foreground flex-row items-center justify-between gap-3">
              <Text className="text-xs font-semibold text-background flex-1">
                {clockNotice}
              </Text>
              <Pressable onPress={onDismissNotice} hitSlop={8}>
                <X size={16} color="#000000" />
              </Pressable>
            </Card>
          ) : null}

          {tab === "timer" ? (
            <Animated.View entering={FadeInDown.duration(180)} className="gap-4">
              {/* Mode Selector (disabled while a session is active) */}
              {!activeClock ? (
                <View className="flex-row gap-2">
                  {(
                    [
                      ["stopwatch", "Stopwatch"],
                      ["countdown", "Countdown"],
                      ["pomodoro", "Pomodoro"],
                    ] as const
                  ).map(([mId, label]) => {
                    const active = selectedMode === mId;
                    return (
                      <Pressable
                        key={mId}
                        onPress={() => setSelectedMode(mId)}
                        className={`flex-1 rounded-lg border py-2.5 items-center ${
                          active
                            ? "border-foreground bg-foreground"
                            : "border-border bg-card"
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? "text-background" : "text-foreground"
                          }`}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* Main Clock Face */}
              <Card className="p-6 border-border bg-card items-center gap-3">
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground"
                >
                  {activeClock
                    ? activeClock.mode === "pomodoro"
                      ? activeClock.phase === "focus"
                        ? `POMODORO FOCUS · ROUND ${activeClock.pomodoroRound}`
                        : activeClock.phase === "short_break"
                          ? "SHORT BREAK · NOT RECORDED"
                          : "LONG BREAK · NOT RECORDED"
                      : `${modeBadgeLabel(activeClock.mode)} · ${
                          activeClock.status === "running"
                            ? "RUNNING"
                            : "PAUSED"
                        }`
                    : selectedMode === "pomodoro"
                      ? `FOCUS ${pomodoroConfig.focusMinutes}M · BREAK ${pomodoroConfig.shortBreakMinutes}M`
                      : modeBadgeLabel(selectedMode)}
                </Text>

                {activeClock &&
                activeClock.continueBaseSeconds &&
                activeClock.continueBaseSeconds > 0 ? (
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    {`Continuing from ${formatClockMs(
                      activeClock.continueBaseSeconds * 1000
                    )}...`}
                  </Text>
                ) : null}

                <Text
                  style={{
                    fontFamily: "monospace",
                    fontSize: displayTimerMs >= 3600000 ? 48 : 60,
                    lineHeight: displayTimerMs >= 3600000 ? 56 : 68,
                    fontVariant: ["tabular-nums"],
                  }}
                  className="font-extrabold text-foreground tracking-tight"
                >
                  {formatClockMs(displayTimerMs)}
                </Text>

                {activeClock && activeClock.targetDurationMs ? (
                  <View className="w-full h-1.5 rounded-full bg-secondary overflow-hidden mt-1">
                    <View
                      className="h-full bg-foreground rounded-full"
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </View>
                ) : null}

                {activeClock ? (
                  <View className="items-center gap-1 mt-1">
                    <Text className="text-base font-bold text-foreground text-center">
                      {activeClock.title}
                    </Text>
                    {activeLinkedLesson || activeClock.sectionName ? (
                      <Text className="text-xs text-muted-foreground">
                        {[
                          activeClock.sectionName,
                          activeLinkedLesson?.title,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[11px] text-muted-foreground mt-0.5"
                    >
                      {`Started ${formatTimeOfDay(activeClock.sessionStartedAtMs)}`}
                    </Text>
                  </View>
                ) : null}
              </Card>

              {/* Quick Continue Last Stopwatch (when idle on Stopwatch mode) */}
              {!activeClock &&
              selectedMode === "stopwatch" &&
              latestStopwatchSession ? (
                <Card className="p-3.5 border-border bg-card flex-row items-center justify-between gap-3">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                      {toLocalDateKey(latestStopwatchSession.startedAt) ===
                      todayKey
                        ? "Continue Today's Stopwatch"
                        : "Last Stopwatch (New Day)"}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs font-semibold text-foreground"
                    >
                      {`${latestStopwatchSession.title} · ${formatStudyDuration(
                        latestStopwatchSession.durationSeconds
                      )}`}
                    </Text>
                  </View>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Play size={13} color="#FFFFFF" />}
                    onPress={() =>
                      void onContinueStopwatch(latestStopwatchSession)
                    }
                  >
                    Continue
                  </Button>
                </Card>
              ) : null}

              {/* Inline Discard Confirmation */}
              {confirmDiscard && activeClock ? (
                <InlineConfirmCard
                  title="Discard active timer?"
                  message={`This discards ${formatStudyDuration(
                    Math.floor(elapsedMs / 1000)
                  )} without saving it to your study record.`}
                  confirmLabel="Discard"
                  cancelLabel="Keep Timer"
                  onCancel={() => setConfirmDiscard(false)}
                  onConfirm={() => {
                    setConfirmDiscard(false);
                    void onDiscardTimer();
                  }}
                />
              ) : null}

              {/* Active Controls vs Setup Form */}
              {activeClock ? (
                <View className="gap-2.5">
                  <View className="flex-row gap-2.5">
                    {activeClock.status === "running" ? (
                      <Button
                        variant="outline"
                        className="flex-1"
                        icon={<Pause size={16} color="#FFFFFF" />}
                        onPress={() => void onPauseTimer()}
                      >
                        Pause
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        className="flex-1"
                        icon={<Play size={16} color="#000000" />}
                        onPress={() => void onResumeTimer()}
                      >
                        Resume
                      </Button>
                    )}

                    <Button
                      variant={
                        activeClock.status === "running" ? "default" : "outline"
                      }
                      className="flex-1"
                      icon={
                        <Square
                          size={14}
                          color={
                            activeClock.status === "running"
                              ? "#000000"
                              : "#FFFFFF"
                          }
                        />
                      }
                      onPress={() => void onFinishTimer()}
                    >
                      {activeClock.phase !== "focus"
                        ? "End Break"
                        : "Finish & Save"}
                    </Button>
                  </View>

                  {activeClock.mode === "pomodoro" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<SkipForward size={14} color="#A1A1AA" />}
                      onPress={() => void onSkipPomodoroPhase()}
                    >
                      {activeClock.phase === "focus"
                        ? "Finish Focus & Take Break"
                        : "Skip Break & Start Next Focus"}
                    </Button>
                  ) : null}

                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RotateCcw size={14} color="#A1A1AA" />}
                    onPress={() => setConfirmDiscard(true)}
                  >
                    Discard & Reset
                  </Button>

                  <Text className="text-[11px] text-center text-muted-foreground leading-4 px-2">
                    Runs accurately in the background. Active timer stays pinned in your phone&apos;s upper notification bar with Pause & Finish actions.
                  </Text>
                </View>
              ) : (
                <Card className="p-4 border-border bg-card gap-3.5">
                  {/* Countdown Presets & Custom H:M:S */}
                  {selectedMode === "countdown" ? (
                    <View className="gap-2.5">
                      <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Duration
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8 }}
                      >
                        {COUNTDOWN_PRESETS_MIN.map((m) => (
                          <Pressable
                            key={m}
                            onPress={() => {
                              setCdHours(String(Math.floor(m / 60)));
                              setCdMinutes(String(m % 60));
                              setCdSeconds("0");
                            }}
                            className="rounded-md border border-border bg-background px-3 py-2"
                          >
                            <Text className="text-xs font-semibold text-foreground">
                              {m >= 60 ? `${m / 60}h` : `${m}m`}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                      <View className="flex-row gap-2">
                        <View className="flex-1 gap-1">
                          <Text className="text-[10px] uppercase text-muted-foreground">
                            Hours
                          </Text>
                          <Input
                            keyboardType="number-pad"
                            value={cdHours}
                            onChangeText={(t) => setCdHours(onlyDigits(t))}
                            maxLength={2}
                          />
                        </View>
                        <View className="flex-1 gap-1">
                          <Text className="text-[10px] uppercase text-muted-foreground">
                            Min
                          </Text>
                          <Input
                            keyboardType="number-pad"
                            value={cdMinutes}
                            onChangeText={(t) => setCdMinutes(onlyDigits(t))}
                            maxLength={2}
                          />
                        </View>
                        <View className="flex-1 gap-1">
                          <Text className="text-[10px] uppercase text-muted-foreground">
                            Sec
                          </Text>
                          <Input
                            keyboardType="number-pad"
                            value={cdSeconds}
                            onChangeText={(t) => setCdSeconds(onlyDigits(t))}
                            maxLength={2}
                          />
                        </View>
                      </View>
                    </View>
                  ) : null}

                  {/* Pomodoro Customizer */}
                  {selectedMode === "pomodoro" ? (
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                          Pomodoro Intervals
                        </Text>
                        <Pressable
                          onPress={() => setShowPomoSettings((p) => !p)}
                          hitSlop={8}
                        >
                          <Text className="text-xs font-semibold text-foreground underline">
                            {showPomoSettings ? "Close" : "Customize"}
                          </Text>
                        </Pressable>
                      </View>
                      {showPomoSettings ? (
                        <View className="gap-2.5 pt-1">
                          <View className="flex-row gap-2">
                            <View className="flex-1 gap-1">
                              <Text className="text-[10px] uppercase text-muted-foreground">
                                Focus (m)
                              </Text>
                              <Input
                                keyboardType="number-pad"
                                value={pomoFocusDraft}
                                onChangeText={(t) => setPomoFocusDraft(onlyDigits(t))}
                              />
                            </View>
                            <View className="flex-1 gap-1">
                              <Text className="text-[10px] uppercase text-muted-foreground">
                                Short (m)
                              </Text>
                              <Input
                                keyboardType="number-pad"
                                value={pomoShortDraft}
                                onChangeText={(t) => setPomoShortDraft(onlyDigits(t))}
                              />
                            </View>
                            <View className="flex-1 gap-1">
                              <Text className="text-[10px] uppercase text-muted-foreground">
                                Long (m)
                              </Text>
                              <Input
                                keyboardType="number-pad"
                                value={pomoLongDraft}
                                onChangeText={(t) => setPomoLongDraft(onlyDigits(t))}
                              />
                            </View>
                          </View>
                          <Button
                            variant="outline"
                            size="sm"
                            onPress={() => void handleSavePomodoroConfig()}
                          >
                            Save Intervals
                          </Button>
                        </View>
                      ) : (
                        <Text className="text-xs text-muted-foreground">
                          {`${pomodoroConfig.focusMinutes}m focus · ${pomodoroConfig.shortBreakMinutes}m short break · ${pomodoroConfig.longBreakMinutes}m long break (every ${pomodoroConfig.roundsBeforeLongBreak} rounds). Only focus time counts toward your study record.`}
                        </Text>
                      )}
                    </View>
                  ) : null}

                  {/* Task Title */}
                  <View className="gap-1.5">
                    <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                      What are you focusing on?
                    </Text>
                    <Input
                      value={taskTitle}
                      onChangeText={setTaskTitle}
                      placeholder={
                        draftLinkedLesson
                          ? draftLinkedLesson.title
                          : linkedSection
                            ? `${linkedSection} Study`
                            : "e.g. Deep work on Networking notes..."
                      }
                    />
                  </View>

                  {/* Optional Link to Folder or Lesson */}
                  <View className="gap-2">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                        Link to Folder or Lesson (Optional)
                      </Text>
                      {linkedSection || linkedConceptId ? (
                        <Pressable
                          onPress={() => {
                            setLinkedSection(null);
                            setLinkedConceptId(null);
                          }}
                          hitSlop={8}
                        >
                          <Text className="text-xs text-muted-foreground underline">
                            Clear
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <Pressable
                      onPress={() => setShowLinkPicker((p) => !p)}
                      className="rounded-lg border border-border bg-background px-3.5 py-3 flex-row items-center justify-between gap-2"
                    >
                      <View className="flex-row items-center gap-2 flex-1">
                        {draftLinkedLesson ? (
                          <BookOpen size={14} color="#FFFFFF" />
                        ) : linkedSection ? (
                          <Folder size={14} color="#FFFFFF" />
                        ) : (
                          <Plus size={14} color="#A1A1AA" />
                        )}
                        <Text
                          numberOfLines={1}
                          className={`text-xs flex-1 ${
                            linkedSection || draftLinkedLesson
                              ? "font-semibold text-foreground"
                              : "text-muted-foreground"
                          }`}
                        >
                          {draftLinkedLesson
                            ? `${draftLinkedLesson.title} (${draftLinkedLesson.category})`
                            : linkedSection
                              ? `Folder: ${linkedSection}`
                              : "Tap to link a folder or lesson"}
                        </Text>
                      </View>
                      <Text className="text-xs text-muted-foreground">
                        {showLinkPicker ? "Done" : "Choose"}
                      </Text>
                    </Pressable>

                    {showLinkPicker ? (
                      <View className="rounded-lg border border-border bg-background p-3 gap-2.5">
                        <Text className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Folders
                        </Text>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 6 }}
                        >
                          {folderNames.map((name) => {
                            const active = linkedSection === name;
                            return (
                              <Pressable
                                key={`link-sec-${name}`}
                                onPress={() => {
                                  if (active) {
                                    setLinkedSection(null);
                                  } else {
                                    setLinkedSection(name);
                                    if (
                                      linkedConceptId &&
                                      conceptMap.get(linkedConceptId)?.category !==
                                        name
                                    ) {
                                      setLinkedConceptId(null);
                                    }
                                  }
                                }}
                                className={`rounded-md border px-2.5 py-1.5 ${
                                  active
                                    ? "border-foreground bg-foreground"
                                    : "border-border bg-card"
                                }`}
                              >
                                <Text
                                  className={`text-xs font-semibold ${
                                    active ? "text-background" : "text-foreground"
                                  }`}
                                >
                                  {name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>

                        <Text className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                          Lessons
                        </Text>
                        <Input
                          value={lessonSearch}
                          onChangeText={setLessonSearch}
                          placeholder="Filter lessons..."
                        />
                        <ScrollView
                          nestedScrollEnabled
                          style={{ maxHeight: 196 }}
                          contentContainerStyle={{ gap: 6 }}
                        >
                          {filteredLessonsForPicker.map((c) => {
                            const active = linkedConceptId === c.id;
                            return (
                              <Pressable
                                key={`link-con-${c.id}`}
                                onPress={() => {
                                  setLinkedConceptId(active ? null : c.id);
                                  setLinkedSection(active ? linkedSection : c.category);
                                }}
                                className={`rounded-md border px-3 py-2 flex-row items-center justify-between gap-2 ${
                                  active
                                    ? "border-foreground bg-foreground"
                                    : "border-border bg-card"
                                }`}
                              >
                                <View className="flex-1">
                                  <Text
                                    numberOfLines={1}
                                    className={`text-xs font-semibold ${
                                      active ? "text-background" : "text-foreground"
                                    }`}
                                  >
                                    {c.title}
                                  </Text>
                                  <Text
                                    numberOfLines={1}
                                    className={`text-[10px] ${
                                      active
                                        ? "text-background/70"
                                        : "text-muted-foreground"
                                    }`}
                                  >
                                    {c.category}
                                  </Text>
                                </View>
                                {active ? <Check size={14} color="#000000" /> : null}
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ) : null}
                  </View>

                  {selectedMode === "countdown" &&
                  countdownTotalSec < MIN_SAVE_DURATION_SECONDS ? (
                    <Text className="text-[11px] text-muted-foreground">
                      {`Set a duration of at least ${MIN_SAVE_DURATION_SECONDS} seconds to start.`}
                    </Text>
                  ) : null}

                  <Button
                    variant="default"
                    disabled={
                      selectedMode === "countdown" &&
                      countdownTotalSec < MIN_SAVE_DURATION_SECONDS
                    }
                    icon={<Play size={16} color="#000000" />}
                    onPress={() => void handleStart()}
                  >
                    {selectedMode === "stopwatch"
                      ? "Start Stopwatch"
                      : selectedMode === "countdown"
                        ? "Start Countdown"
                        : "Start Pomodoro"}
                  </Button>
                </Card>
              )}
            </Animated.View>
          ) : (
            /* STUDY RECORD DASHBOARD */
            <Animated.View entering={FadeInDown.duration(180)} className="gap-4">
              {/* 4 KPI Cards */}
              <View className="flex-row gap-2.5">
                <Card className="flex-1 p-3.5 border-border bg-card gap-1">
                  <Text className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    Today
                  </Text>
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xl font-extrabold text-foreground"
                  >
                    {formatStudyDuration(analytics.todaySeconds)}
                  </Text>
                </Card>
                <Card className="flex-1 p-3.5 border-border bg-card gap-1">
                  <Text className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    7 Days
                  </Text>
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xl font-extrabold text-foreground"
                  >
                    {formatStudyDuration(analytics.weekSeconds)}
                  </Text>
                </Card>
              </View>

              <View className="flex-row gap-2.5">
                <Card className="flex-1 p-3.5 border-border bg-card gap-1">
                  <Text className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    This Month
                  </Text>
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xl font-extrabold text-foreground"
                  >
                    {formatStudyDuration(analytics.monthSeconds)}
                  </Text>
                </Card>
                <Card className="flex-1 p-3.5 border-border bg-card gap-1">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[10px] uppercase tracking-widest text-muted-foreground">
                      All-Time
                    </Text>
                    <Flame size={12} color="#A1A1AA" />
                  </View>
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xl font-extrabold text-foreground"
                  >
                    {formatStudyDuration(analytics.allTimeSeconds)}
                  </Text>
                </Card>
              </View>

              {/* Daily Hours Bar Chart */}
              <Card className="p-4 border-border bg-card gap-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Study Hours
                  </Text>
                  <View className="flex-row gap-1">
                    {(["7D", "30D"] as const).map((r) => (
                      <Pressable
                        key={r}
                        onPress={() => setChartRange(r)}
                        className={`rounded-md border px-2.5 py-1 ${
                          chartRange === r
                            ? "border-foreground bg-foreground"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${
                            chartRange === r
                              ? "text-background"
                              : "text-muted-foreground"
                          }`}
                        >
                          {r}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <StudyBarChart
                  data={
                    chartRange === "7D"
                      ? analytics.dailyBars7
                      : analytics.dailyBars30
                  }
                  rangeLabel={chartRange}
                />
              </Card>

              {/* Manual Past Study Time Form */}
              {showManualForm ? (
                <Card className="p-4 border-foreground bg-card gap-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Log Past Study Time
                    </Text>
                    <Pressable
                      onPress={() => {
                        setShowManualForm(false);
                        setManualError(null);
                      }}
                    >
                      <X size={16} color="#A1A1AA" />
                    </Pressable>
                  </View>

                  <Input
                    value={manualTitle}
                    onChangeText={setManualTitle}
                    placeholder="What did you study?"
                  />

                  <View className="flex-row gap-2">
                    <View className="flex-1 gap-1">
                      <Text className="text-[10px] uppercase text-muted-foreground">
                        Hours
                      </Text>
                      <Input
                        keyboardType="number-pad"
                        value={manualHours}
                        onChangeText={(t) => setManualHours(onlyDigits(t))}
                        maxLength={2}
                      />
                    </View>
                    <View className="flex-1 gap-1">
                      <Text className="text-[10px] uppercase text-muted-foreground">
                        Minutes
                      </Text>
                      <Input
                        keyboardType="number-pad"
                        value={manualMinutes}
                        onChangeText={(t) => setManualMinutes(onlyDigits(t))}
                        maxLength={2}
                      />
                    </View>
                    <View className="flex-[1.5] gap-1">
                      <Text className="text-[10px] uppercase text-muted-foreground">
                        Date (YYYY-MM-DD)
                      </Text>
                      <Input
                        value={manualDate}
                        onChangeText={setManualDate}
                        placeholder="2026-12-23"
                      />
                    </View>
                  </View>

                  <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Link Folder (Optional)
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {folderNames.map((name) => {
                      const active = manualSection === name;
                      return (
                        <Pressable
                          key={`man-sec-${name}`}
                          onPress={() => {
                            setManualSection(active ? null : name);
                            if (active) setManualConceptId(null);
                          }}
                          className={`rounded-md border px-2.5 py-1.5 ${
                            active
                              ? "border-foreground bg-foreground"
                              : "border-border bg-background"
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              active ? "text-background" : "text-foreground"
                            }`}
                          >
                            {name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  {manualSection ? (
                    <>
                      <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Link Lesson (Optional)
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {concepts
                          .filter((c) => c.category === manualSection)
                          .slice(0, 20)
                          .map((c) => {
                            const active = manualConceptId === c.id;
                            return (
                              <Pressable
                                key={`man-con-${c.id}`}
                                onPress={() =>
                                  setManualConceptId(active ? null : c.id)
                                }
                                className={`rounded-md border px-2.5 py-1.5 ${
                                  active
                                    ? "border-foreground bg-foreground"
                                    : "border-border bg-background"
                                }`}
                              >
                                <Text
                                  numberOfLines={1}
                                  className={`text-xs font-semibold ${
                                    active ? "text-background" : "text-foreground"
                                  }`}
                                >
                                  {c.title}
                                </Text>
                              </Pressable>
                            );
                          })}
                      </ScrollView>
                    </>
                  ) : null}

                  {manualError ? (
                    <Text className="text-xs text-foreground underline">
                      {manualError}
                    </Text>
                  ) : null}

                  <Button
                    variant="default"
                    disabled={savingManual}
                    onPress={() => void handleSaveManual()}
                  >
                    {savingManual ? "Saving..." : "Save Study Record"}
                  </Button>
                </Card>
              ) : (
                <Button
                  variant="outline"
                  icon={<Plus size={15} color="#FFFFFF" />}
                  onPress={() => setShowManualForm(true)}
                >
                  Log Past Study Time
                </Button>
              )}

              {/* Folder / Lesson Breakdown */}
              <Card className="p-4 border-border bg-card gap-3">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Breakdown
                  </Text>
                  <View className="flex-row gap-1">
                    {(["folders", "lessons"] as const).map((b) => (
                      <Pressable
                        key={b}
                        onPress={() => setBreakdownTab(b)}
                        className={`rounded-md border px-2.5 py-1 ${
                          breakdownTab === b
                            ? "border-foreground bg-foreground"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold uppercase ${
                            breakdownTab === b
                              ? "text-background"
                              : "text-muted-foreground"
                          }`}
                        >
                          {b}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {(() => {
                  const list =
                    breakdownTab === "folders"
                      ? analytics.byFolder
                      : analytics.byLesson;
                  const topSeconds = list[0]?.seconds ?? 1;
                  if (list.length === 0) {
                    return (
                      <Text className="text-xs text-muted-foreground">
                        Link a timer or manual log to a folder or lesson to see your breakdown here.
                      </Text>
                    );
                  }
                  return (
                    <View className="gap-2.5">
                      {list.slice(0, 8).map((item) => (
                        <View key={item.key} className="gap-1">
                          <View className="flex-row items-center justify-between gap-2">
                            <View className="flex-1">
                              <Text
                                numberOfLines={1}
                                className="text-xs font-semibold text-foreground"
                              >
                                {item.label}
                              </Text>
                              {item.subtitle ? (
                                <Text
                                  numberOfLines={1}
                                  className="text-[10px] text-muted-foreground"
                                >
                                  {item.subtitle}
                                </Text>
                              ) : null}
                            </View>
                            <Text
                              style={{ fontFamily: "monospace" }}
                              className="text-xs font-bold text-foreground"
                            >
                              {formatStudyDuration(item.seconds)}
                            </Text>
                          </View>
                          <View className="h-1.5 rounded-full bg-secondary overflow-hidden">
                            <View
                              className="h-full bg-foreground rounded-full"
                              style={{
                                width: `${Math.max(
                                  4,
                                  Math.round((item.seconds / topSeconds) * 100)
                                )}%`,
                              }}
                            />
                          </View>
                        </View>
                      ))}
                    </View>
                  );
                })()}
              </Card>

              {/* Date-Grouped History */}
              <View className="gap-3">
                <Text className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Session History
                </Text>

                {dateGroups.length === 0 ? (
                  <Card className="p-5 border-border bg-card items-center gap-2">
                    <Clock size={22} color="#71717A" />
                    <Text className="text-sm font-semibold text-foreground">
                      No study sessions yet
                    </Text>
                    <Text className="text-xs text-muted-foreground text-center">
                      Start a timer or log past study hours to build your productivity record.
                    </Text>
                  </Card>
                ) : (
                  dateGroups.map((group) => (
                    <View key={group.dateKey} className="gap-2">
                      <View className="flex-row items-center justify-between px-1">
                        <Text className="text-xs font-bold text-foreground">
                          {group.label}
                        </Text>
                        <Text
                          style={{ fontFamily: "monospace" }}
                          className="text-xs text-muted-foreground"
                        >
                          {formatStudyDuration(group.totalSeconds)}
                        </Text>
                      </View>

                      {group.items.map((session) => {
                        const isEditing = editingSession?.id === session.id;
                        const isConfirmingDel = confirmDeleteId === session.id;
                        const linkedConcept = session.conceptId
                          ? conceptMap.get(session.conceptId)
                          : null;

                        if (isConfirmingDel) {
                          return (
                            <InlineConfirmCard
                              key={session.id}
                              title="Delete study session?"
                              message={`Remove "${session.title}" (${formatStudyDuration(
                                session.durationSeconds
                              )}) from your record?`}
                              confirmLabel="Delete"
                              cancelLabel="Cancel"
                              onCancel={() => setConfirmDeleteId(null)}
                              onConfirm={() => {
                                setConfirmDeleteId(null);
                                void onDeleteSession(session.id);
                              }}
                            />
                          );
                        }

                        if (isEditing) {
                          return (
                            <Card
                              key={session.id}
                              className="p-3.5 border-foreground bg-card gap-2.5"
                            >
                              <Input
                                value={editTitleDraft}
                                onChangeText={setEditTitleDraft}
                                placeholder="Session title"
                              />
                              <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={{ gap: 6 }}
                              >
                                <Pressable
                                  onPress={() => {
                                    setEditSectionDraft(null);
                                    setEditConceptDraft(null);
                                  }}
                                  className={`rounded-md border px-2.5 py-1 ${
                                    editSectionDraft === null
                                      ? "border-foreground bg-foreground"
                                      : "border-border bg-background"
                                  }`}
                                >
                                  <Text
                                    className={`text-[11px] font-semibold ${
                                      editSectionDraft === null
                                        ? "text-background"
                                        : "text-foreground"
                                    }`}
                                  >
                                    Unlinked
                                  </Text>
                                </Pressable>
                                {folderNames.map((name) => {
                                  const active = editSectionDraft === name;
                                  return (
                                    <Pressable
                                      key={`ed-sec-${name}`}
                                      onPress={() => {
                                        setEditSectionDraft(name);
                                        if (
                                          editConceptDraft &&
                                          conceptMap.get(editConceptDraft)
                                            ?.category !== name
                                        ) {
                                          setEditConceptDraft(null);
                                        }
                                      }}
                                      className={`rounded-md border px-2.5 py-1 ${
                                        active
                                          ? "border-foreground bg-foreground"
                                          : "border-border bg-background"
                                      }`}
                                    >
                                      <Text
                                        className={`text-[11px] font-semibold ${
                                          active
                                            ? "text-background"
                                            : "text-foreground"
                                        }`}
                                      >
                                        {name}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </ScrollView>
                              {editSectionDraft ? (
                                <ScrollView
                                  horizontal
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={{ gap: 6 }}
                                >
                                  <Pressable
                                    onPress={() => setEditConceptDraft(null)}
                                    className={`rounded-md border px-2.5 py-1 ${
                                      editConceptDraft === null
                                        ? "border-foreground bg-foreground"
                                        : "border-border bg-background"
                                    }`}
                                  >
                                    <Text
                                      className={`text-[10px] font-semibold ${
                                        editConceptDraft === null
                                          ? "text-background"
                                          : "text-foreground"
                                      }`}
                                    >
                                      Folder only
                                    </Text>
                                  </Pressable>
                                  {concepts
                                    .filter((c) => c.category === editSectionDraft)
                                    .slice(0, 20)
                                    .map((c) => {
                                      const active = editConceptDraft === c.id;
                                      return (
                                        <Pressable
                                          key={`ed-con-${c.id}`}
                                          onPress={() =>
                                            setEditConceptDraft(active ? null : c.id)
                                          }
                                          className={`rounded-md border px-2.5 py-1 ${
                                            active
                                              ? "border-foreground bg-foreground"
                                              : "border-border bg-background"
                                          }`}
                                        >
                                          <Text
                                            numberOfLines={1}
                                            className={`text-[10px] font-semibold ${
                                              active
                                                ? "text-background"
                                                : "text-foreground"
                                            }`}
                                          >
                                            {c.title}
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                </ScrollView>
                              ) : null}
                              <View className="flex-row gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                  onPress={() => setEditingSession(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  variant="default"
                                  size="sm"
                                  className="flex-1"
                                  onPress={() => void handleSaveEditSession()}
                                >
                                  Save
                                </Button>
                              </View>
                            </Card>
                          );
                        }

                        return (
                          <Card
                            key={session.id}
                            className="p-3.5 border-border bg-card gap-2"
                          >
                            <View className="flex-row items-start justify-between gap-2">
                              <View className="flex-1 gap-1">
                                <Text className="text-sm font-semibold text-foreground">
                                  {session.title}
                                </Text>
                                <View className="flex-row flex-wrap items-center gap-1.5">
                                  <Badge variant="outline">
                                    {modeBadgeLabel(session.mode)}
                                  </Badge>
                                  {session.sectionName ? (
                                    <Badge variant="outline">
                                      {session.sectionName}
                                    </Badge>
                                  ) : null}
                                  {linkedConcept ? (
                                    <Text
                                      numberOfLines={1}
                                      className="text-[11px] text-muted-foreground"
                                    >
                                      {linkedConcept.title}
                                    </Text>
                                  ) : null}
                                </View>
                              </View>
                              <Text
                                style={{ fontFamily: "monospace" }}
                                className="text-sm font-extrabold text-foreground"
                              >
                                {formatStudyDuration(session.durationSeconds)}
                              </Text>
                            </View>

                            <View className="flex-row items-center justify-between pt-1 border-t border-border/60">
                              <Text
                                style={{ fontFamily: "monospace" }}
                                className="text-[10px] text-muted-foreground"
                              >
                                {`${formatTimeOfDay(
                                  Date.parse(session.startedAt)
                                )} → ${formatTimeOfDay(
                                  Date.parse(session.endedAt)
                                )}`}
                              </Text>
                              <View className="flex-row items-center gap-3">
                                {session.mode === "stopwatch" && !activeClock ? (
                                  <Pressable
                                    hitSlop={8}
                                    onPress={() => {
                                      setTab("timer");
                                      onTabChange?.("timer");
                                      void onContinueStopwatch(session);
                                    }}
                                    className="flex-row items-center gap-1 rounded-md border border-border bg-background px-2 py-1 active:opacity-75"
                                  >
                                    <Play size={10} color="#FFFFFF" />
                                    <Text className="text-[10px] font-semibold text-foreground">
                                      Continue
                                    </Text>
                                  </Pressable>
                                ) : null}
                                <Pressable
                                  hitSlop={8}
                                  onPress={() => {
                                    setEditingSession(session);
                                    setEditTitleDraft(session.title);
                                    setEditSectionDraft(session.sectionName);
                                    setEditConceptDraft(session.conceptId);
                                  }}
                                >
                                  <Pencil size={13} color="#A1A1AA" />
                                </Pressable>
                                <Pressable
                                  hitSlop={8}
                                  onPress={() => setConfirmDeleteId(session.id)}
                                >
                                  <Trash2 size={13} color="#A1A1AA" />
                                </Pressable>
                              </View>
                            </View>
                          </Card>
                        );
                      })}
                    </View>
                  ))
                )}
              </View>
            </Animated.View>
          )}
        </View>
      </KeyboardScrollView>
    </Animated.View>
  );
}
