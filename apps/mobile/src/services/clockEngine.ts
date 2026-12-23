import type {
  ActiveClockPhase,
  ActiveClockState,
  ClockSession,
  PomodoroConfig,
} from "../schemas/clock.ts";

export const MIN_SAVE_DURATION_SECONDS = 10;

export function toLocalDateKey(input: Date | string | number): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function computeElapsedMs(
  state: ActiveClockState,
  nowMs: number
): number {
  const runningDelta =
    state.status === "running" && state.segmentStartedAtMs !== null
      ? Math.max(0, nowMs - state.segmentStartedAtMs)
      : 0;
  return Math.max(0, state.accumulatedMs + runningDelta);
}

export function computeRemainingMs(
  state: ActiveClockState,
  nowMs: number
): number | null {
  if (state.targetDurationMs === null) return null;
  const elapsed = computeElapsedMs(state, nowMs);
  return Math.max(0, state.targetDurationMs - elapsed);
}

export function isCountdownComplete(
  state: ActiveClockState,
  nowMs: number
): boolean {
  if (state.targetDurationMs === null) return false;
  return computeElapsedMs(state, nowMs) >= state.targetDurationMs;
}

export function computeTargetEndMs(
  state: ActiveClockState,
  nowMs: number
): number | null {
  const remaining = computeRemainingMs(state, nowMs);
  if (remaining === null) return null;
  return nowMs + remaining;
}

export function formatClockMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatStudyDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) {
    return `${safe}s`;
  }
  const totalMinutes = Math.floor(safe / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export interface DaySplitSegment {
  dateKey: string;
  startedAtIso: string;
  endedAtIso: string;
  durationSeconds: number;
}

/**
 * Splits a completed timer's duration across local calendar days if it crossed
 * midnight (e.g. 11:40 PM Dec 23 -> 12:20 AM Dec 24). Always sums cleanly to
 * `totalDurationSeconds`.
 */
export function splitElapsedByLocalDay(
  startedAtMs: number,
  endedAtMs: number,
  totalDurationSeconds: number
): DaySplitSegment[] {
  const safeTotal = Math.max(0, Math.floor(totalDurationSeconds));
  const safeEnd = Math.max(startedAtMs, endedAtMs);
  const startKey = toLocalDateKey(startedAtMs);
  const endKey = toLocalDateKey(safeEnd);

  if (startKey === endKey || safeEnd <= startedAtMs || safeTotal === 0) {
    return [
      {
        dateKey: startKey,
        startedAtIso: new Date(startedAtMs).toISOString(),
        endedAtIso: new Date(safeEnd).toISOString(),
        durationSeconds: safeTotal,
      },
    ];
  }

  // Build local-midnight boundaries strictly inside [startedAtMs, safeEnd]
  const rawSpans: Array<{ dateKey: string; startMs: number; endMs: number; spanMs: number }> = [];
  let cursorMs = startedAtMs;
  while (cursorMs < safeEnd) {
    const curDate = new Date(cursorMs);
    const nextMidnight = new Date(
      curDate.getFullYear(),
      curDate.getMonth(),
      curDate.getDate() + 1,
      0,
      0,
      0,
      0
    ).getTime();
    const segEnd = Math.min(safeEnd, nextMidnight);
    if (segEnd <= cursorMs) break;
    rawSpans.push({
      dateKey: toLocalDateKey(cursorMs),
      startMs: cursorMs,
      endMs: segEnd,
      spanMs: segEnd - cursorMs,
    });
    cursorMs = segEnd;
  }

  const totalSpanMs = rawSpans.reduce((sum, s) => sum + s.spanMs, 0);
  if (rawSpans.length === 0 || totalSpanMs <= 0) {
    return [
      {
        dateKey: startKey,
        startedAtIso: new Date(startedAtMs).toISOString(),
        endedAtIso: new Date(safeEnd).toISOString(),
        durationSeconds: safeTotal,
      },
    ];
  }

  let remaining = safeTotal;
  const out: DaySplitSegment[] = [];
  for (let i = 0; i < rawSpans.length; i += 1) {
    const span = rawSpans[i];
    const isLast = i === rawSpans.length - 1;
    const alloc = isLast
      ? remaining
      : Math.min(remaining, Math.round((span.spanMs / totalSpanMs) * safeTotal));
    remaining -= alloc;
    if (alloc > 0) {
      out.push({
        dateKey: span.dateKey,
        startedAtIso: new Date(span.startMs).toISOString(),
        endedAtIso: new Date(span.endMs).toISOString(),
        durationSeconds: alloc,
      });
    }
  }
  return out;
}

export function formatClockHoursShort(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hours = safe / 3600;
  if (hours < 0.1 && safe > 0) return `${Math.max(1, Math.round(safe / 60))}m`;
  if (hours >= 10) return `${hours.toFixed(0)}h`;
  return `${hours.toFixed(1)}h`;
}

export function formatTimeOfDay(epochMs: number): string {
  const d = new Date(epochMs);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${displayH}:${m} ${period}`;
}

export function getPomodoroPhaseDurationMs(
  phase: ActiveClockPhase,
  config: PomodoroConfig
): number {
  if (phase === "short_break") return config.shortBreakMinutes * 60 * 1000;
  if (phase === "long_break") return config.longBreakMinutes * 60 * 1000;
  return config.focusMinutes * 60 * 1000;
}

export function getNextPomodoroPhase(
  currentPhase: ActiveClockPhase,
  currentRound: number,
  config: PomodoroConfig
): { phase: ActiveClockPhase; round: number } {
  if (currentPhase === "focus") {
    const isLongBreak =
      currentRound % Math.max(2, config.roundsBeforeLongBreak) === 0;
    return {
      phase: isLongBreak ? "long_break" : "short_break",
      round: currentRound,
    };
  }
  return {
    phase: "focus",
    round: currentRound + 1,
  };
}

export function resolveDisplayTaskTitle(params: {
  customTitle: string;
  lessonTitle?: string | null;
  sectionName?: string | null;
  mode: "stopwatch" | "countdown" | "pomodoro" | "manual";
}): string {
  const trimmed = params.customTitle.trim();
  const raw =
    trimmed.length > 0
      ? trimmed
      : params.lessonTitle?.trim()
        ? params.lessonTitle.trim()
        : params.sectionName?.trim()
          ? `${params.sectionName.trim()} Study`
          : params.mode === "pomodoro"
            ? "Pomodoro Focus"
            : params.mode === "countdown"
              ? "Focus Session"
              : params.mode === "manual"
                ? "Study Session"
                : "Study Timer";
  return raw.slice(0, 160);
}

export interface DailyBarPoint {
  dateKey: string;
  label: string;
  seconds: number;
}

export interface StudyBreakdownItem {
  key: string;
  label: string;
  seconds: number;
  sessionCount: number;
  subtitle?: string;
}

export interface ClockAnalytics {
  todaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
  allTimeSeconds: number;
  streakDays: number;
  dailyBars7: DailyBarPoint[];
  dailyBars30: DailyBarPoint[];
  byFolder: StudyBreakdownItem[];
  byLesson: StudyBreakdownItem[];
  byDateKey: Map<string, number>;
  sessionsByDateKey: Map<string, ClockSession[]>;
  secondsBySection: Map<string, number>;
  secondsByConceptId: Map<string, number>;
}

const WEEKDAY_INITIAL = ["S", "M", "T", "W", "T", "F", "S"];

export function computeClockAnalytics(
  sessions: ClockSession[],
  concepts: Array<{ id: string; title: string; category: string }>,
  nowDate: Date = new Date()
): ClockAnalytics {
  const active = sessions.filter((s) => !s.deletedAt && s.durationSeconds > 0);
  const conceptMap = new Map(concepts.map((c) => [c.id, c]));

  const today = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  );
  const todayKey = toLocalDateKey(today);

  // Rolling 7-day and 30-day windows (inclusive of today)
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekStartKey = toLocalDateKey(weekStart);

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthStartKey = toLocalDateKey(monthStart);

  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let allTimeSeconds = 0;

  const byDateKey = new Map<string, number>();
  const sessionsByDateKey = new Map<string, ClockSession[]>();
  const secondsBySection = new Map<string, number>();
  const secondsByConceptId = new Map<string, number>();

  const folderAgg = new Map<string, { seconds: number; count: number }>();
  const lessonAgg = new Map<string, { seconds: number; count: number }>();

  for (const s of active) {
    const secs = s.durationSeconds;
    const dk = toLocalDateKey(s.startedAt);
    allTimeSeconds += secs;
    if (dk === todayKey) todaySeconds += secs;
    if (dk >= weekStartKey && dk <= todayKey) weekSeconds += secs;
    if (dk >= monthStartKey && dk <= todayKey) monthSeconds += secs;

    byDateKey.set(dk, (byDateKey.get(dk) ?? 0) + secs);
    const list = sessionsByDateKey.get(dk) ?? [];
    list.push(s);
    sessionsByDateKey.set(dk, list);

    if (s.sectionName) {
      secondsBySection.set(
        s.sectionName,
        (secondsBySection.get(s.sectionName) ?? 0) + secs
      );
      const prev = folderAgg.get(s.sectionName) ?? { seconds: 0, count: 0 };
      folderAgg.set(s.sectionName, {
        seconds: prev.seconds + secs,
        count: prev.count + 1,
      });
    }

    if (s.conceptId) {
      secondsByConceptId.set(
        s.conceptId,
        (secondsByConceptId.get(s.conceptId) ?? 0) + secs
      );
      const prev = lessonAgg.get(s.conceptId) ?? { seconds: 0, count: 0 };
      lessonAgg.set(s.conceptId, {
        seconds: prev.seconds + secs,
        count: prev.count + 1,
      });
    }
  }

  // Sort each date group newest first
  for (const list of sessionsByDateKey.values()) {
    list.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }

  // Compute study streak (consecutive days ending today, or yesterday if today is still 0)
  let streakDays = 0;
  const cursor = new Date(today);
  if ((byDateKey.get(todayKey) ?? 0) === 0) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 365; i += 1) {
    const k = toLocalDateKey(cursor);
    if ((byDateKey.get(k) ?? 0) > 0) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  const dailyBars7: DailyBarPoint[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dk = toLocalDateKey(d);
    dailyBars7.push({
      dateKey: dk,
      label: i === 0 ? "Now" : WEEKDAY_INITIAL[d.getDay()],
      seconds: byDateKey.get(dk) ?? 0,
    });
  }

  const dailyBars30: DailyBarPoint[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dk = toLocalDateKey(d);
    dailyBars30.push({
      dateKey: dk,
      label: i % 5 === 0 || i === 0 ? `${d.getDate()}` : "",
      seconds: byDateKey.get(dk) ?? 0,
    });
  }

  const byFolder: StudyBreakdownItem[] = Array.from(folderAgg.entries())
    .map(([name, stat]) => ({
      key: name,
      label: name,
      seconds: stat.seconds,
      sessionCount: stat.count,
    }))
    .sort((a, b) => b.seconds - a.seconds);

  const byLesson: StudyBreakdownItem[] = Array.from(lessonAgg.entries())
    .map(([id, stat]) => {
      const concept = conceptMap.get(id);
      return {
        key: id,
        label: concept?.title ?? "Deleted Lesson",
        subtitle: concept?.category ?? undefined,
        seconds: stat.seconds,
        sessionCount: stat.count,
      };
    })
    .sort((a, b) => b.seconds - a.seconds);

  return {
    todaySeconds,
    weekSeconds,
    monthSeconds,
    allTimeSeconds,
    streakDays,
    dailyBars7,
    dailyBars30,
    byFolder,
    byLesson,
    byDateKey,
    sessionsByDateKey,
    secondsBySection,
    secondsByConceptId,
  };
}
