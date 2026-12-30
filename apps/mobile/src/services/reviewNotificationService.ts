import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import {
  getAppMeta,
  setAppMeta,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import { buildReviewNotificationCopy } from "@/services/feynmanEngine";

const META_ENABLED = "spaced_notif_enabled";
const META_HOUR = "spaced_notif_hour";
const META_MINUTE = "spaced_notif_minute";
const ANDROID_CHANNEL_ID = "spaced-reviews";
const SPACED_NOTIF_PREFIX = "spaced_review_";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface ReviewNotificationSettings {
  enabled: boolean;
  hour: number;
  minute: number;
  permissionGranted: boolean;
}

export function formatReminderTime12h(hour: number, minute: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const displayMin = String(minute).padStart(2, "0");
  return `${displayHour}:${displayMin} ${period}`;
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: "Spaced Repetition Reviews",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#FFFFFF",
  });
}

export async function getReviewNotificationSettings(): Promise<ReviewNotificationSettings> {
  const [rawEnabled, rawHour, rawMinute, perm] = await Promise.all([
    getAppMeta(META_ENABLED),
    getAppMeta(META_HOUR),
    getAppMeta(META_MINUTE),
    Notifications.getPermissionsAsync().catch(() => ({ granted: false })),
  ]);

  const hourNum = Number(rawHour);
  const minNum = Number(rawMinute);

  return {
    enabled: rawEnabled === "1",
    hour: Number.isFinite(hourNum) && hourNum >= 0 && hourNum <= 23 ? hourNum : 9,
    minute:
      Number.isFinite(minNum) && minNum >= 0 && minNum <= 59 ? minNum : 0,
    permissionGranted: Boolean(perm.granted),
  };
}

export async function requestReviewNotificationPermission(): Promise<boolean> {
  try {
    await ensureAndroidChannel();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(requested.granted);
  } catch {
    return false;
  }
}

export async function saveReviewNotificationSettings(params: {
  enabled: boolean;
  hour: number;
  minute: number;
}): Promise<ReviewNotificationSettings> {
  let granted = false;
  if (params.enabled) {
    granted = await requestReviewNotificationPermission();
  } else {
    const perm = await Notifications.getPermissionsAsync().catch(() => ({
      granted: false,
    }));
    granted = Boolean(perm.granted);
  }

  const finalEnabled = params.enabled && granted;
  await Promise.all([
    setAppMeta(META_ENABLED, finalEnabled ? "1" : "0"),
    setAppMeta(META_HOUR, String(params.hour)),
    setAppMeta(META_MINUTE, String(params.minute)),
  ]);

  return {
    enabled: finalEnabled,
    hour: params.hour,
    minute: params.minute,
    permissionGranted: granted,
  };
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Schedules Android local notifications strictly on calendar days that actually
 * have due spaced-repetition reviews (up to the next 20 due dates).
 */
export async function syncSpacedReviewNotifications(
  concepts: ConceptWithProgress[]
): Promise<number> {
  try {
    const settings = await getReviewNotificationSettings();
    // Cancel ONLY spaced-repetition notifications so active study clock alarms are never wiped out
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const req of scheduled) {
      if (
        req.identifier.startsWith(SPACED_NOTIF_PREFIX) ||
        req.content.data?.action === "start_due_review"
      ) {
        await Notifications.cancelScheduledNotificationAsync(req.identifier).catch(
          () => {}
        );
      }
    }

    if (!settings.enabled || !settings.permissionGranted) {
      return 0;
    }

    await ensureAndroidChannel();

    const now = new Date();
    const todayKey = toLocalDateKey(now);

    // Group due concepts by effective local date (overdue items roll into today, or tomorrow if today's reminder time already passed)
    const todayReminderTime = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      settings.hour,
      settings.minute,
      0,
      0
    );
    const todaySlotStillAhead = todayReminderTime.getTime() > now.getTime() + 15_000;

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowKey = toLocalDateKey(tomorrow);

    const byDate = new Map<string, Array<{ title: string; nextReviewAt: string }>>();

    for (const c of concepts) {
      // Only lessons that have entered spaced repetition (via a Feynman/Cloze review) are scheduled
      if (!c.nextReviewAt) continue;
      const dueDate = new Date(c.nextReviewAt);
      if (Number.isNaN(dueDate.getTime())) continue;
      let key = toLocalDateKey(dueDate);
      if (key <= todayKey) {
        key = todaySlotStillAhead ? todayKey : tomorrowKey;
      }
      const list = byDate.get(key) ?? [];
      list.push({ title: c.title, nextReviewAt: c.nextReviewAt });
      byDate.set(key, list);
    }

    // Pre-schedule +1d and +2d overdue follow-up nudges merged with any reviews due those days,
    // so users still get a missed-lesson reminder even if they don't open the app on the due day.
    const baseSortedKeys = Array.from(byDate.keys()).sort();
    if (baseSortedKeys.length > 0) {
      const earliestKey = baseSortedKeys[0];
      const [ey, em, ed] = earliestKey.split("-").map(Number);
      const earliestItems = byDate.get(earliestKey) ?? [];
      for (const offset of [1, 2]) {
        const followDate = new Date(ey, em - 1, ed + offset, 12, 0, 0, 0);
        const followKey = toLocalDateKey(followDate);
        const merged = new Map<string, { title: string; nextReviewAt: string }>();
        for (const item of earliestItems) {
          merged.set(`${item.title}|${item.nextReviewAt}`, item);
        }
        for (const item of byDate.get(followKey) ?? []) {
          merged.set(`${item.title}|${item.nextReviewAt}`, item);
        }
        byDate.set(followKey, Array.from(merged.values()));
      }
    }

    const sortedDateKeys = Array.from(byDate.keys()).sort().slice(0, 20);
    let scheduledCount = 0;

    for (const dateKey of sortedDateKeys) {
      const items = byDate.get(dateKey) ?? [];
      if (items.length === 0) continue;
      const [yStr, mStr, dStr] = dateKey.split("-");
      const fireDate = new Date(
        Number(yStr),
        Number(mStr) - 1,
        Number(dStr),
        settings.hour,
        settings.minute,
        0,
        0
      );
      if (fireDate.getTime() <= Date.now() + 5_000) continue;

      const copy = buildReviewNotificationCopy(items, fireDate);

      await Notifications.scheduleNotificationAsync({
        identifier: `${SPACED_NOTIF_PREFIX}${dateKey}`,
        content: {
          title: copy.title,
          body: copy.body,
          sound: true,
          data: { action: "start_due_review" },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fireDate,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
      scheduledCount += 1;
    }

    return scheduledCount;
  } catch {
    return 0;
  }
}

export async function sendTestReviewNotification(): Promise<boolean> {
  const granted = await requestReviewNotificationPermission();
  if (!granted) return false;
  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "AFAIU Spaced Repetition Active",
      body: "Reminders will fire on days when your lessons are due for review.",
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      channelId: ANDROID_CHANNEL_ID,
    },
  });
  return true;
}
