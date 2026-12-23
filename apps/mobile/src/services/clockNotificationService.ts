import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { ActiveClockState } from "@/schemas/clock";
import {
  computeElapsedMs,
  computeRemainingMs,
  computeTargetEndMs,
  formatClockMs,
  formatStudyDuration,
  formatTimeOfDay,
} from "@/services/clockEngine";

export const CLOCK_ACTION_PAUSE = "clock_pause";
export const CLOCK_ACTION_RESUME = "clock_resume";
export const CLOCK_ACTION_FINISH = "clock_finish";

const ACTIVE_NOTIF_ID = "afaiu_active_clock";
const ALARM_NOTIF_ID = "afaiu_clock_alarm";
const ACTIVE_CHANNEL_ID = "clock-active-silent";
const ALARM_CHANNEL_ID = "clock-alarm";
const CATEGORY_RUNNING = "clock_running";
const CATEGORY_PAUSED = "clock_paused";

let categoriesInitialized = false;

async function ensureClockChannelsAndCategories(): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ACTIVE_CHANNEL_ID, {
      name: "Active Study Timer",
      importance: Notifications.AndroidImportance.LOW,
      enableVibrate: false,
      sound: null,
      showBadge: false,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
      name: "Timer Completion Alarms",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 150, 300, 150, 400],
      lightColor: "#FFFFFF",
    });
  }

  if (!categoriesInitialized) {
    categoriesInitialized = true;
    await Notifications.setNotificationCategoryAsync(CATEGORY_RUNNING, [
      {
        identifier: CLOCK_ACTION_PAUSE,
        buttonTitle: "Pause",
        options: { opensAppToForeground: true },
      },
      {
        identifier: CLOCK_ACTION_FINISH,
        buttonTitle: "Finish & Save",
        options: { opensAppToForeground: true },
      },
    ]);
    await Notifications.setNotificationCategoryAsync(CATEGORY_PAUSED, [
      {
        identifier: CLOCK_ACTION_RESUME,
        buttonTitle: "Resume",
        options: { opensAppToForeground: true },
      },
      {
        identifier: CLOCK_ACTION_FINISH,
        buttonTitle: "Finish & Save",
        options: { opensAppToForeground: true },
      },
    ]);
  }
}

export async function ensureClockNotificationPermission(): Promise<boolean> {
  try {
    await ensureClockChannelsAndCategories();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(requested.granted);
  } catch {
    return false;
  }
}

export async function showActiveClockNotification(
  state: ActiveClockState,
  linkedLabel?: string | null
): Promise<void> {
  try {
    const granted = await ensureClockNotificationPermission();
    if (!granted) return;

    const now = Date.now();
    const isRunning = state.status === "running";
    const modeLabel =
      state.mode === "pomodoro"
        ? state.phase === "focus"
          ? `Pomodoro Focus #${state.pomodoroRound}`
          : state.phase === "short_break"
            ? "Short Break"
            : "Long Break"
        : state.mode === "countdown"
          ? "Countdown"
          : "Stopwatch";

    const statusPrefix = isRunning ? "Active" : "Paused";
    const title = `${statusPrefix} · ${state.title}`;

    const targetEndMs = computeTargetEndMs(state, now);
    const elapsedSec = Math.floor(computeElapsedMs(state, now) / 1000);
    const remainingMs = computeRemainingMs(state, now);
    const timeDetail =
      isRunning && targetEndMs !== null && remainingMs !== null
        ? `${formatStudyDuration(Math.ceil(remainingMs / 1000))} left · Ends ${formatTimeOfDay(targetEndMs)}`
        : isRunning
          ? `${formatStudyDuration(elapsedSec)} elapsed · Started ${formatTimeOfDay(state.sessionStartedAtMs)}`
          : `Paused at ${formatClockMs(computeElapsedMs(state, now))}`;

    const parts = [modeLabel];
    if (linkedLabel) parts.push(linkedLabel);
    parts.push(timeDetail);

    await Notifications.dismissNotificationAsync(ACTIVE_NOTIF_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: ACTIVE_NOTIF_ID,
      content: {
        title,
        body: parts.join(" · "),
        sticky: true,
        autoDismiss: false,
        sound: false,
        categoryIdentifier: isRunning ? CATEGORY_RUNNING : CATEGORY_PAUSED,
        data: { action: "open_clock" },
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: ACTIVE_CHANNEL_ID }
          : null,
    });
  } catch {
    // Non-fatal if OS suppresses notifications
  }
}

export async function dismissActiveClockNotification(): Promise<void> {
  await Notifications.dismissNotificationAsync(ACTIVE_NOTIF_ID).catch(() => {});
  await Notifications.cancelScheduledNotificationAsync(ACTIVE_NOTIF_ID).catch(
    () => {}
  );
}

export async function scheduleClockCompletionAlarm(
  state: ActiveClockState
): Promise<void> {
  await cancelClockCompletionAlarm();
  if (state.status !== "running" || state.targetDurationMs === null) return;

  try {
    const granted = await ensureClockNotificationPermission();
    if (!granted) return;

    const targetEndMs = computeTargetEndMs(state, Date.now());
    if (targetEndMs === null || targetEndMs <= Date.now() + 2000) return;

    const isBreak = state.phase !== "focus";
    await Notifications.scheduleNotificationAsync({
      identifier: ALARM_NOTIF_ID,
      content: {
        title: isBreak ? "Break Complete!" : "Focus Session Complete!",
        body: isBreak
          ? `Ready to resume "${state.title}".`
          : `"${state.title}" reached 00:00 and was saved to your study record.`,
        sound: true,
        data: { action: "open_clock" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(targetEndMs),
        channelId: ALARM_CHANNEL_ID,
        ...(Platform.OS === "android" ? { delivery: "alarmClock" as const } : {}),
      },
    });
  } catch {
    // Ignore scheduling failure if permissions denied
  }
}

export async function cancelClockCompletionAlarm(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ALARM_NOTIF_ID).catch(
    () => {}
  );
}

/**
 * Fires an immediate audible + vibrating alarm notification when a Pomodoro
 * focus/break interval or Countdown finishes while the app is open.
 */
export async function fireClockCompletionChime(
  state: ActiveClockState
): Promise<void> {
  try {
    const granted = await ensureClockNotificationPermission();
    if (!granted) return;

    const isBreak = state.phase !== "focus";
    await Notifications.scheduleNotificationAsync({
      identifier: `${ALARM_NOTIF_ID}_done`,
      content: {
        title: isBreak ? "Break Complete!" : "Time's Up!",
        body: isBreak
          ? `Break ended — ready to focus on "${state.title}".`
          : `"${state.title}" finished and was saved to your study record.`,
        sound: true,
        vibrate: [0, 350, 150, 350, 150, 500],
        data: { action: "open_clock" },
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: ALARM_CHANNEL_ID }
          : null,
    });
  } catch {
    // Non-fatal if OS blocks notifications
  }
}
