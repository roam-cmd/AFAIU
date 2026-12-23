import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Pause, Play, Timer } from "lucide-react-native";
import { Text } from "@/components/ui/text";
import type { ActiveClockState } from "@/schemas/clock";
import {
  computeElapsedMs,
  computeRemainingMs,
  formatClockMs,
} from "@/services/clockEngine";

interface MiniTimerBarProps {
  activeClock: ActiveClockState;
  onOpenClock: () => void;
  onTogglePause: () => void;
}

export function MiniTimerBar({
  activeClock,
  onOpenClock,
  onTogglePause,
}: MiniTimerBarProps) {
  const isRunning = activeClock.status === "running";
  // Local ticker keeps 1s updates isolated here so the rest of the app never re-renders
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    if (!isRunning) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning, activeClock.segmentStartedAtMs, activeClock.accumulatedMs]);

  const remaining = computeRemainingMs(activeClock, nowMs);
  const displayMs =
    remaining !== null ? remaining : computeElapsedMs(activeClock, nowMs);
  const timeText = formatClockMs(displayMs);

  const phaseTag =
    activeClock.mode === "pomodoro"
      ? activeClock.phase === "focus"
        ? `FOCUS #${activeClock.pomodoroRound}`
        : activeClock.phase === "short_break"
          ? "SHORT BREAK"
          : "LONG BREAK"
      : activeClock.mode === "countdown"
        ? "TIMER"
        : "STOPWATCH";

  return (
    <Animated.View
      entering={FadeInDown.duration(160)}
      className="mx-4 mt-2 mb-1 rounded-xl border border-foreground/30 bg-foreground px-3.5 py-2 flex-row items-center justify-between gap-3"
    >
      <Pressable
        onPress={onOpenClock}
        className="flex-1 flex-row items-center gap-2.5 active:opacity-75"
        accessibilityLabel="Open study clock"
      >
        <Timer size={15} color="#000000" strokeWidth={2.2} />
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-xs font-bold text-background"
          >
            {activeClock.title}
          </Text>
          <Text
            style={{ fontFamily: "monospace" }}
            className="text-[10px] font-semibold uppercase tracking-wider text-background/65"
          >
            {`${phaseTag} · ${isRunning ? "RUNNING" : "PAUSED"}`}
          </Text>
        </View>
      </Pressable>

      <Pressable
        onPress={onOpenClock}
        className="px-1.5 active:opacity-75"
      >
        <Text
          style={{ fontFamily: "monospace", fontVariant: ["tabular-nums"] }}
          className="text-sm font-extrabold text-background"
        >
          {timeText}
        </Text>
      </Pressable>

      <Pressable
        onPress={onTogglePause}
        accessibilityLabel={isRunning ? "Pause timer" : "Resume timer"}
        hitSlop={8}
        className="w-8 h-8 rounded-full bg-background items-center justify-center active:opacity-80"
      >
        {isRunning ? (
          <Pause size={14} color="#FFFFFF" strokeWidth={2.4} />
        ) : (
          <Play size={14} color="#FFFFFF" strokeWidth={2.4} />
        )}
      </Pressable>
    </Animated.View>
  );
}
