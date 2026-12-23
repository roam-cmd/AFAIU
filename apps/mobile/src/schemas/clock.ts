import { z } from "zod";

export const ClockModeSchema = z.enum([
  "stopwatch",
  "countdown",
  "pomodoro",
  "manual",
]);

export type ClockMode = z.infer<typeof ClockModeSchema>;

export const ClockSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(160),
  mode: ClockModeSchema,
  durationSeconds: z.number().int().min(0),
  startedAt: z.string().min(1),
  endedAt: z.string().min(1),
  sectionName: z.string().nullable().default(null),
  conceptId: z.string().nullable().default(null),
  isCustomOverride: z.boolean().default(true),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable().default(null),
});

export type ClockSession = z.infer<typeof ClockSessionSchema>;

export const PomodoroConfigSchema = z.object({
  focusMinutes: z.number().int().min(1).max(180).default(25),
  shortBreakMinutes: z.number().int().min(1).max(60).default(5),
  longBreakMinutes: z.number().int().min(1).max(90).default(15),
  roundsBeforeLongBreak: z.number().int().min(2).max(8).default(4),
});

export type PomodoroConfig = z.infer<typeof PomodoroConfigSchema>;

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
};

export const ActiveClockPhaseSchema = z.enum([
  "focus",
  "short_break",
  "long_break",
]);

export type ActiveClockPhase = z.infer<typeof ActiveClockPhaseSchema>;

export const ActiveClockStateSchema = z.object({
  status: z.enum(["running", "paused"]),
  mode: z.enum(["stopwatch", "countdown", "pomodoro"]),
  phase: ActiveClockPhaseSchema,
  title: z.string(),
  sectionName: z.string().nullable(),
  conceptId: z.string().nullable(),
  /** Epoch ms when the very first start occurred (for history & notification). */
  sessionStartedAtMs: z.number().int(),
  /** Epoch ms when the current running segment started (null when paused). */
  segmentStartedAtMs: z.number().int().nullable(),
  /** Elapsed ms accumulated from prior running segments before current segment. */
  accumulatedMs: z.number().int().min(0),
  /** Target duration in ms (null for open-ended stopwatch). */
  targetDurationMs: z.number().int().min(1000).nullable(),
  /** Current Pomodoro cycle number (1-indexed). */
  pomodoroRound: z.number().int().min(1),
  pomodoroConfig: PomodoroConfigSchema,
  /** When continuing a same-day stopwatch session, merge elapsed seconds into this row id. */
  continueSessionId: z.string().nullable().optional(),
  /** Prior saved duration (seconds) displayed as "Continuing from MM:SS..." above 00:00. */
  continueBaseSeconds: z.number().int().min(0).optional(),
});

export type ActiveClockState = z.infer<typeof ActiveClockStateSchema>;
