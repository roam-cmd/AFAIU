import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  PanResponder,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import Animated, {
  Extrapolation,
  FadeIn,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { Brain, ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import type { ConceptWithProgress } from "@/db/conceptRepository";
import { formatStudyDuration } from "@/services/clockEngine";
import {
  formatMissedRolloverLabel,
  sortDueConceptsOldestFirst,
  summarizeMissedRollover,
} from "@/services/feynmanEngine";

interface DateDialModalProps {
  concepts: ConceptWithProgress[];
  selectedDate: Date;
  completionsByDate: Map<string, number>;
  dueByDate: Map<string, number>;
  studySecondsByDate?: Map<string, number>;
  initialViewMode?: "dial" | "list";
  onViewModeChange?: (view: "dial" | "list") => void;
  onSelectDate: (date: Date) => void;
  onStartReviewForDate?: (dateKey: string, sourceView?: "dial" | "list") => void;
  onOpenConcept?: (slug: string) => void;
  onStartFeynmanConcept?: (slug: string, sourceView?: "dial" | "list") => void;
  onClose: () => void;
  onGridTap?: (x: number, y: number) => void;
}

const ARC_RADIUS = 225;
const ARC_CENTER_X = -115;
const LABEL_RADIUS = ARC_RADIUS + 42;
const STEP_ANGLE_DEG = 25;
const PIXELS_PER_DAY = 92;
const MIN_OFFSET = -30;
const MAX_OFFSET = 60;
const VISIBLE_SLOTS = [-3, -2, -1, 0, 1, 2, 3];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + delta);
  return next;
}

function PolarDateSlot({
  slotDelta,
  centerOffset,
  wheelPos,
  centerY,
  date,
  hasDue,
  onPress,
}: {
  slotDelta: number;
  centerOffset: number;
  wheelPos: SharedValue<number>;
  centerY: number;
  date: Date;
  hasDue: boolean;
  onPress: () => void;
}) {
  const targetOffset = centerOffset + slotDelta;
  const dayNum = String(date.getDate()).padStart(2, "0");

  const animatedStyle = useAnimatedStyle(() => {
    const rel = targetOffset - wheelPos.value;
    const clampedRel = Math.max(-3.2, Math.min(3.2, rel));
    const angleDeg = clampedRel * STEP_ANGLE_DEG;
    const angleRad = (angleDeg * Math.PI) / 180;

    const x = ARC_CENTER_X + LABEL_RADIUS * Math.cos(angleRad) - 10;
    const y = centerY + LABEL_RADIUS * Math.sin(angleRad) - 26;
    const absRel = Math.abs(rel);

    const scale = interpolate(
      absRel,
      [0, 1, 2, 3],
      [1.0, 0.68, 0.58, 0.48],
      Extrapolation.CLAMP
    );
    const opacity = interpolate(
      absRel,
      [0, 1, 2, 2.7],
      [1, 0.4, 0.16, 0],
      Extrapolation.CLAMP
    );

    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${angleDeg}deg` },
        { scale },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: 0,
          left: 0,
          height: 52,
          justifyContent: "center",
        },
        animatedStyle,
      ]}
    >
      <Pressable onPress={onPress} className="flex-row items-center gap-2 py-1 pr-3">
        <Text
          style={{ fontFamily: "monospace", fontSize: 46, lineHeight: 52 }}
          className="font-extrabold text-foreground tracking-tight"
        >
          {dayNum}
        </Text>
        {hasDue ? <View className="w-2 h-2 rounded-full bg-foreground mb-5" /> : null}
      </Pressable>
    </Animated.View>
  );
}

export function DateDialModal({
  concepts,
  selectedDate,
  completionsByDate,
  dueByDate,
  studySecondsByDate,
  initialViewMode = "dial",
  onViewModeChange,
  onSelectDate,
  onStartReviewForDate,
  onOpenConcept,
  onStartFeynmanConcept,
  onClose,
  onGridTap,
}: DateDialModalProps) {
  const [viewMode, setViewMode] = useState<"dial" | "list">(initialViewMode);
  const [calMonth, setCalMonth] = useState<Date>(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [selectedCalKey, setSelectedCalKey] = useState<string>(() =>
    toDateKey(selectedDate)
  );
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = Dimensions.get("window");
  const navClearance = Math.max(8, insets.bottom) + 84;
  const [measuredDialHeight, setMeasuredDialHeight] = useState<number | null>(null);
  const dialHeight =
    measuredDialHeight !== null
      ? Math.max(260, Math.min(500, measuredDialHeight))
      : Math.min(440, Math.max(300, Math.round(screenHeight * 0.48)));
  const centerY = dialHeight / 2;

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const initialOffset = useMemo(() => {
    const diffMs =
      new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate()
      ).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, Math.round(diffMs / 86400000)));
  }, [selectedDate, today]);

  const [centerOffset, setCenterOffset] = useState(initialOffset);
  const wheelPos = useSharedValue(initialOffset);
  const dragStartPos = useRef(initialOffset);

  useEffect(() => {
    cancelAnimation(wheelPos);
    wheelPos.value = initialOffset;
    setCenterOffset(initialOffset);
  }, [initialOffset, wheelPos]);

  useAnimatedReaction(
    () => Math.round(wheelPos.value),
    (rounded, prev) => {
      if (rounded !== prev) {
        const clamped = Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, rounded));
        runOnJS(setCenterOffset)(clamped);
      }
    }
  );

  const animateToOffset = (target: number) => {
    const clamped = Math.max(MIN_OFFSET, Math.min(MAX_OFFSET, target));
    cancelAnimation(wheelPos);
    wheelPos.value = withSpring(clamped, { damping: 20, stiffness: 200 });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        cancelAnimation(wheelPos);
        dragStartPos.current = wheelPos.value;
      },
      onPanResponderMove: (_, gesture) => {
        const next = dragStartPos.current - gesture.dy / PIXELS_PER_DAY;
        wheelPos.value = Math.max(MIN_OFFSET - 0.35, Math.min(MAX_OFFSET + 0.35, next));
      },
      onPanResponderRelease: (_, gesture) => {
        const velocityDaysPerSec = (-gesture.vy * 1000) / PIXELS_PER_DAY;
        if (Math.abs(velocityDaysPerSec) > 1.2) {
          wheelPos.value = withDecay(
            {
              velocity: Math.max(-28, Math.min(28, velocityDaysPerSec)),
              deceleration: 0.992,
              clamp: [MIN_OFFSET, MAX_OFFSET],
            },
            (finished) => {
              if (finished) {
                const snapped = Math.max(
                  MIN_OFFSET,
                  Math.min(MAX_OFFSET, Math.round(wheelPos.value))
                );
                wheelPos.value = withSpring(snapped, { damping: 20, stiffness: 220 });
              }
            }
          );
        } else {
          const snapped = Math.max(
            MIN_OFFSET,
            Math.min(MAX_OFFSET, Math.round(wheelPos.value))
          );
          wheelPos.value = withSpring(snapped, { damping: 20, stiffness: 220 });
        }
      },
      onPanResponderTerminate: () => {
        const snapped = Math.max(
          MIN_OFFSET,
          Math.min(MAX_OFFSET, Math.round(wheelPos.value))
        );
        wheelPos.value = withSpring(snapped, { damping: 20, stiffness: 220 });
      },
    })
  ).current;

  const focusedDate = useMemo(
    () => addDays(today, centerOffset),
    [today, centerOffset]
  );
  const focusedKey = useMemo(() => toDateKey(focusedDate), [focusedDate]);
  const focusedCompletions = completionsByDate.get(focusedKey) ?? 0;
  const focusedDue = dueByDate.get(focusedKey) ?? 0;

  const { scheduleGroups, missedByOriginalDate } = useMemo(() => {
    const map = new Map<string, ConceptWithProgress[]>();
    const missedOrigMap = new Map<string, ConceptWithProgress[]>();
    for (const c of concepts) {
      if (!c.nextReviewAt) continue;
      const d = new Date(c.nextReviewAt);
      if (Number.isNaN(d.getTime())) continue;
      const rawKey = toDateKey(d);
      if (rawKey < todayKey) {
        const origArr = missedOrigMap.get(rawKey) ?? [];
        origArr.push(c);
        missedOrigMap.set(rawKey, origArr);
      }
      const effectiveKey = rawKey < todayKey ? todayKey : rawKey;
      const arr = map.get(effectiveKey) ?? [];
      arr.push(c);
      map.set(effectiveKey, arr);
    }
    const tomorrowKey = toDateKey(addDays(today, 1));
    const sortedKeys = Array.from(map.keys()).sort();
    const groups = sortedKeys.map((dateKey) => {
      const [y, m, day] = dateKey.split("-").map(Number);
      const dateObj = new Date(y, m - 1, day);
      const heading =
        dateKey === todayKey
          ? "Due Today"
          : dateKey === tomorrowKey
            ? `Tomorrow · ${MONTHS_SHORT[dateObj.getMonth()]} ${dateObj.getDate()}`
            : `${WEEKDAYS_LONG[dateObj.getDay()]} · ${MONTHS_SHORT[dateObj.getMonth()]} ${dateObj.getDate()}, ${dateObj.getFullYear()}`;
      const rawItems = map.get(dateKey) ?? [];
      return {
        dateKey,
        dateObj,
        isToday: dateKey === todayKey,
        heading,
        items:
          dateKey === todayKey
            ? sortDueConceptsOldestFirst(rawItems)
            : rawItems,
      };
    });
    return { scheduleGroups: groups, missedByOriginalDate: missedOrigMap };
  }, [concepts, today, todayKey]);

  const todayRolloverSummary = useMemo(
    () => summarizeMissedRollover(concepts, today),
    [concepts, today]
  );

  const totalScheduledCount = useMemo(
    () => scheduleGroups.reduce((acc, g) => acc + g.items.length, 0),
    [scheduleGroups]
  );

  const scheduleMap = useMemo(() => {
    const map = new Map<string, typeof scheduleGroups[number]>();
    for (const g of scheduleGroups) {
      map.set(g.dateKey, g);
    }
    return map;
  }, [scheduleGroups]);

  const focusedDueConcepts = useMemo(
    () => scheduleMap.get(focusedKey)?.items ?? [],
    [scheduleMap, focusedKey]
  );

  // Default calendar selection to Today (if it has due items) or nearest due day
  useEffect(() => {
    if (viewMode !== "list") return;
    if (scheduleMap.has(selectedCalKey)) return;
    if (scheduleMap.has(todayKey)) {
      setSelectedCalKey(todayKey);
      setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
      return;
    }
    if (scheduleGroups.length > 0) {
      const first = scheduleGroups[0];
      setSelectedCalKey(first.dateKey);
      setCalMonth(
        new Date(first.dateObj.getFullYear(), first.dateObj.getMonth(), 1)
      );
    }
  }, [viewMode, scheduleMap, scheduleGroups, selectedCalKey, today, todayKey]);

  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{
      key: string;
      day: number | null;
      dateKey: string | null;
      count: number;
    }> = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ key: `pad-start-${i}`, day: null, dateKey: null, count: 0 });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, month, d);
      const dk = toDateKey(dateObj);
      const count = scheduleMap.get(dk)?.items.length ?? 0;
      cells.push({ key: dk, day: d, dateKey: dk, count });
    }
    while (cells.length % 7 !== 0) {
      cells.push({
        key: `pad-end-${cells.length}`,
        day: null,
        dateKey: null,
        count: 0,
      });
    }
    return cells;
  }, [calMonth, scheduleMap]);

  const calendarWeeks = useMemo(() => {
    const rows: Array<typeof calendarCells> = [];
    for (let i = 0; i < calendarCells.length; i += 7) {
      rows.push(calendarCells.slice(i, i + 7));
    }
    return rows;
  }, [calendarCells]);

  const selectedDayGroup = useMemo(() => {
    const existing = scheduleMap.get(selectedCalKey);
    if (existing) return existing;
    const [y, m, d] = selectedCalKey.split("-").map(Number);
    const dateObj = new Date(y, m - 1, d);
    return {
      dateKey: selectedCalKey,
      dateObj,
      isToday: selectedCalKey === todayKey,
      heading:
        selectedCalKey === todayKey
          ? "Today"
          : `${WEEKDAYS_LONG[dateObj.getDay()]} · ${MONTHS_SHORT[dateObj.getMonth()]} ${dateObj.getDate()}, ${dateObj.getFullYear()}`,
      items: [] as ConceptWithProgress[],
    };
  }, [scheduleMap, selectedCalKey, todayKey]);

  const arcStartRad = (-64 * Math.PI) / 180;
  const arcEndRad = (64 * Math.PI) / 180;
  const arcPath = `M ${ARC_CENTER_X + ARC_RADIUS * Math.cos(arcStartRad)} ${centerY + ARC_RADIUS * Math.sin(arcStartRad)} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${ARC_CENTER_X + ARC_RADIUS * Math.cos(arcEndRad)} ${centerY + ARC_RADIUS * Math.sin(arcEndRad)}`;

  return (
    <Animated.View
      {...(viewMode === "dial" ? panResponder.panHandlers : {})}
      collapsable={false}
      onTouchStart={(e) =>
        onGridTap?.(e.nativeEvent.pageX, e.nativeEvent.pageY)
      }
      entering={FadeIn.duration(180)}
      style={{ flex: 1, backgroundColor: "transparent" }}
      className="flex-1 bg-transparent pt-4"
    >
      <View className="px-6 gap-3">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-sm font-bold tracking-[4px] text-foreground uppercase">
              SPACED SCHEDULE
            </Text>
            <Text className="text-xs text-muted-foreground mt-0.5">
              {viewMode === "dial"
                ? `${MONTHS_LONG[focusedDate.getMonth()]} ${focusedDate.getFullYear()}`
                : `${totalScheduledCount} scheduled lesson${totalScheduledCount === 1 ? "" : "s"}`}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close date dial"
            className="w-11 h-11 rounded-full items-center justify-center active:opacity-70"
          >
            <X size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* View Toggle: Date Dial vs All Spaced Repetition Schedules */}
        <View className="flex-row rounded-xl border border-border bg-card p-1 gap-1">
          <Pressable
            onPress={() => {
              setViewMode("dial");
              onViewModeChange?.("dial");
            }}
            className={`flex-1 rounded-lg py-2 items-center ${
              viewMode === "dial" ? "bg-foreground" : "bg-transparent"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                viewMode === "dial" ? "text-background" : "text-muted-foreground"
              }`}
            >
              Date Dial
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setViewMode("list");
              onViewModeChange?.("list");
            }}
            className={`flex-1 rounded-lg py-2 items-center ${
              viewMode === "list" ? "bg-foreground" : "bg-transparent"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                viewMode === "list" ? "text-background" : "text-muted-foreground"
              }`}
            >
              {`All Schedules (${totalScheduledCount})`}
            </Text>
          </Pressable>
        </View>
      </View>

      {viewMode === "list" ? (
        <ScrollView
          className="flex-1 mt-3"
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingBottom: navClearance + 24,
            gap: 14,
          }}
        >
          {/* Full Month Monochrome Calendar Grid */}
          <Card className="p-3.5 border-border bg-card gap-3">
            {/* Month Header with Prev / Next */}
            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() =>
                  setCalMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
                hitSlop={8}
                className="w-9 h-9 rounded-lg border border-border bg-background items-center justify-center active:opacity-75"
              >
                <ChevronLeft size={16} color="#FFFFFF" />
              </Pressable>

              <Pressable
                onPress={() => {
                  setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                  setSelectedCalKey(todayKey);
                }}
              >
                <Text className="text-sm font-bold tracking-wider text-foreground uppercase">
                  {`${MONTHS_LONG[calMonth.getMonth()]} ${calMonth.getFullYear()}`}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setCalMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
                hitSlop={8}
                className="w-9 h-9 rounded-lg border border-border bg-background items-center justify-center active:opacity-75"
              >
                <ChevronRight size={16} color="#FFFFFF" />
              </Pressable>
            </View>

            {/* Weekday Header Row */}
            <View className="flex-row">
              {WEEKDAYS_SHORT.map((wd) => (
                <View key={wd} className="flex-1 items-center py-1">
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-[10px] font-semibold uppercase text-muted-foreground"
                  >
                    {wd}
                  </Text>
                </View>
              ))}
            </View>

            {/* Calendar Grid Rows */}
            <View className="gap-1.5">
              {calendarWeeks.map((week, wIdx) => (
                <View key={`wk-${wIdx}`} className="flex-row gap-1.5">
                  {week.map((cell) => {
                    if (!cell.day || !cell.dateKey) {
                      return <View key={cell.key} className="flex-1 h-11" />;
                    }
                    const isSelected = selectedCalKey === cell.dateKey;
                    const isTodayCell = todayKey === cell.dateKey;

                    // 4-level monochrome intensity scale by scheduled lesson count
                    let bgColor = "#09090B";
                    let textColor = "#A1A1AA";
                    let borderColor = "#27272A";
                    if (cell.count === 1) {
                      bgColor = "#27272A";
                      textColor = "#FFFFFF";
                      borderColor = "#3F3F46";
                    } else if (cell.count >= 2 && cell.count <= 3) {
                      bgColor = "#A1A1AA";
                      textColor = "#000000";
                      borderColor = "#D4D4D8";
                    } else if (cell.count >= 4) {
                      bgColor = "#FFFFFF";
                      textColor = "#000000";
                      borderColor = "#FFFFFF";
                    }

                    if (isSelected) {
                      borderColor = "#FFFFFF";
                    }

                    return (
                      <Pressable
                        key={cell.key}
                        onPress={() => setSelectedCalKey(cell.dateKey!)}
                        style={{
                          backgroundColor: bgColor,
                          borderColor,
                          borderWidth: isSelected ? 2 : 1,
                        }}
                        className="flex-1 h-11 rounded-lg items-center justify-center active:opacity-80"
                      >
                        <Text
                          style={{ fontFamily: "monospace", color: textColor }}
                          className="text-xs font-bold"
                        >
                          {cell.day}
                        </Text>
                        {cell.count > 0 ? (
                          <Text
                            style={{
                              fontFamily: "monospace",
                              color: textColor,
                              opacity: 0.85,
                            }}
                            className="text-[9px] font-semibold -mt-0.5"
                          >
                            {`${cell.count}`}
                          </Text>
                        ) : isTodayCell ? (
                          <View className="w-1 h-1 rounded-full bg-foreground mt-0.5" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            {/* Monochrome Intensity Legend */}
            <View className="flex-row items-center justify-between pt-1.5 border-t border-border">
              <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Lessons Scheduled
              </Text>
              <View className="flex-row items-center gap-2">
                {[
                  { label: "0", bg: "#09090B", border: "#27272A" },
                  { label: "1", bg: "#27272A", border: "#3F3F46" },
                  { label: "2-3", bg: "#A1A1AA", border: "#D4D4D8" },
                  { label: "4+", bg: "#FFFFFF", border: "#FFFFFF" },
                ].map((lv) => (
                  <View key={lv.label} className="flex-row items-center gap-1">
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        backgroundColor: lv.bg,
                        borderWidth: 1,
                        borderColor: lv.border,
                      }}
                    />
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[10px] text-muted-foreground"
                    >
                      {lv.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </Card>

          {/* Selected Day Scheduled Lessons Below */}
          <View className="gap-2.5">
            {(studySecondsByDate?.get(selectedDayGroup.dateKey) ?? 0) > 0 ? (
              <Card className="p-3 border-border bg-card flex-row items-center justify-between">
                <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Recorded Study Time
                </Text>
                <Badge variant="default">
                  {formatStudyDuration(
                    studySecondsByDate?.get(selectedDayGroup.dateKey) ?? 0
                  )}
                </Badge>
              </Card>
            ) : null}

            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-xs font-bold uppercase tracking-widest text-foreground flex-1">
                {selectedDayGroup.heading}
              </Text>
              <Badge
                variant={
                  selectedDayGroup.items.length > 0 && selectedDayGroup.isToday
                    ? "default"
                    : "outline"
                }
              >
                {selectedDayGroup.items.length === 0
                  ? "NONE"
                  : `${selectedDayGroup.items.length} ${selectedDayGroup.isToday ? "DUE" : "SCHEDULED"}`}
              </Badge>
            </View>

            {selectedDayGroup.isToday && todayRolloverSummary.summaryText ? (
              <Card className="p-3 border-foreground bg-card gap-1">
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-[10px] font-bold uppercase tracking-wider text-foreground"
                >
                  ROLLED OVER TO TODAY
                </Text>
                <Text className="text-xs text-muted-foreground leading-5">
                  {todayRolloverSummary.summaryText}
                </Text>
              </Card>
            ) : null}

            {selectedDayGroup.isToday &&
            onStartReviewForDate &&
            selectedDayGroup.items.length > 1 ? (
              <Button
                variant="default"
                size="sm"
                onPress={() => onStartReviewForDate(selectedDayGroup.dateKey, "list")}
              >
                {`Review All ${selectedDayGroup.items.length} Due Today (Oldest First)`}
              </Button>
            ) : null}

            {selectedDayGroup.items.length === 0 ? (() => {
              const movedFromThisDay =
                selectedDayGroup.dateKey < todayKey
                  ? (missedByOriginalDate.get(selectedDayGroup.dateKey) ?? [])
                  : [];
              if (movedFromThisDay.length > 0) {
                return (
                  <Card className="p-4 border-foreground bg-card gap-2.5">
                    <View className="gap-0.5">
                      <Text className="text-sm font-semibold text-foreground">
                        {`${movedFromThisDay.length} missed lesson${movedFromThisDay.length === 1 ? "" : "s"} moved to Today`}
                      </Text>
                      <Text className="text-xs text-muted-foreground leading-5">
                        {`Originally scheduled on ${MONTHS_SHORT[selectedDayGroup.dateObj.getMonth()]} ${selectedDayGroup.dateObj.getDate()} — automatically carried over to Today so nothing is lost.`}
                      </Text>
                    </View>
                    <View className="gap-1">
                      {movedFromThisDay.slice(0, 4).map((m) => (
                        <Text
                          key={`mv-${m.id}`}
                          numberOfLines={1}
                          className="text-xs text-foreground"
                        >
                          {`• ${m.title}`}
                        </Text>
                      ))}
                      {movedFromThisDay.length > 4 ? (
                        <Text className="text-[11px] text-muted-foreground">
                          {`+${movedFromThisDay.length - 4} more`}
                        </Text>
                      ) : null}
                    </View>
                    <Button
                      variant="default"
                      size="sm"
                      onPress={() => {
                        setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                        setSelectedCalKey(todayKey);
                      }}
                    >
                      Jump to Today
                    </Button>
                  </Card>
                );
              }
              return (
                <Card className="p-4 border-border bg-card items-center gap-1.5">
                  <Text className="text-sm font-semibold text-foreground">
                    No lessons scheduled for this day
                  </Text>
                  <Text className="text-xs text-muted-foreground text-center">
                    Tap any shaded day above to inspect its scheduled reviews.
                  </Text>
                </Card>
              );
            })() : (
              selectedDayGroup.items.map((item) => {
                const missedLabel = selectedDayGroup.isToday
                  ? formatMissedRolloverLabel(item.nextReviewAt, today)
                  : null;
                return (
                  <Card
                    key={`sched-${item.id}`}
                    className={`p-3.5 bg-card gap-2.5 ${
                      missedLabel ? "border-foreground" : "border-border"
                    }`}
                  >
                    <View className="flex-row flex-wrap items-center justify-between gap-1.5">
                      <Badge variant="outline">{item.category}</Badge>
                      <Text
                        style={{ fontFamily: "monospace" }}
                        className="text-[11px] text-muted-foreground"
                      >
                        {`Interval ${item.intervalDays || 1}d · Rep #${item.repetitions}`}
                      </Text>
                    </View>
                    <View className="gap-0.5">
                      <Text className="text-sm font-semibold text-foreground">
                        {item.title}
                      </Text>
                      {missedLabel ? (
                        <Text className="text-xs font-medium text-muted-foreground">
                          {missedLabel}
                        </Text>
                      ) : null}
                    </View>
                    <View className="flex-row gap-2">
                      {onStartFeynmanConcept ? (
                        <Button
                          variant={selectedDayGroup.isToday ? "default" : "secondary"}
                          size="sm"
                          className="flex-1"
                          icon={
                            <Brain
                              size={13}
                              color={selectedDayGroup.isToday ? "#000000" : "#FFFFFF"}
                            />
                          }
                          onPress={() => onStartFeynmanConcept(item.slug, "list")}
                        >
                          Review
                        </Button>
                      ) : null}
                      {onOpenConcept ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onPress={() => onOpenConcept(item.slug)}
                        >
                          Open Lesson
                        </Button>
                      ) : null}
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        </ScrollView>
      ) : (
        <>
          {/* True Polar Roulette Wheel (Zero FlatList Recycling Glitches) */}
          <View
            onLayout={(e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              if (h > 100 && (measuredDialHeight === null || Math.abs(h - measuredDialHeight) > 4)) {
                setMeasuredDialHeight(h);
              }
            }}
            className="flex-1 min-h-0 relative justify-center overflow-hidden"
          >
            <Svg
              width="100%"
              height={dialHeight}
              pointerEvents="none"
              style={{ position: "absolute", top: 0, left: 0 }}
            >
              <Path
                d={arcPath}
                stroke="#FFFFFF"
                strokeOpacity={0.18}
                strokeWidth={1.2}
                fill="none"
              />
              {[-50, -25, 0, 25, 50].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <Circle
                    key={`tick-${deg}`}
                    cx={ARC_CENTER_X + ARC_RADIUS * Math.cos(rad)}
                    cy={centerY + ARC_RADIUS * Math.sin(rad)}
                    r={deg === 0 ? 4 : 2.5}
                    fill="#FFFFFF"
                    fillOpacity={deg === 0 ? 1 : 0.35}
                  />
                );
              })}
            </Svg>

            {VISIBLE_SLOTS.map((slotDelta) => {
              const offset = centerOffset + slotDelta;
              if (offset < MIN_OFFSET || offset > MAX_OFFSET) return null;
              const slotDate = addDays(today, offset);
              const slotKey = toDateKey(slotDate);
              return (
                <PolarDateSlot
                  key={slotKey}
                  slotDelta={slotDelta}
                  centerOffset={centerOffset}
                  wheelPos={wheelPos}
                  centerY={centerY}
                  date={slotDate}
                  hasDue={(dueByDate.get(slotKey) ?? 0) > 0}
                  onPress={() => {
                    if (slotDelta === 0) {
                      onSelectDate(slotDate);
                      onClose();
                    } else {
                      animateToOffset(offset);
                    }
                  }}
                />
              );
            })}

            <View
              pointerEvents="box-none"
              style={{
                position: "absolute",
                left: 222,
                right: 20,
                top: centerY - 50,
              }}
            >
              <Text className="text-base font-bold text-foreground">
                {focusedKey === todayKey
                  ? "Today"
                  : WEEKDAYS_LONG[focusedDate.getDay()]}
              </Text>
              <Text className="text-xs text-muted-foreground mt-0.5 leading-5">
                {`${MONTHS_SHORT[focusedDate.getMonth()]} ${focusedDate.getDate()}, ${focusedDate.getFullYear()}`}
              </Text>
              <Text className="text-xs text-foreground mt-1">
                {focusedDue > 0
                  ? focusedKey === todayKey && todayRolloverSummary.missedCount > 0
                    ? `${focusedDue} due (${todayRolloverSummary.missedCount} missed earlier)`
                    : `${focusedDue} due for review`
                  : `${focusedCompletions} completed`}
              </Text>
              {focusedDueConcepts.length > 0 ? (
                <View className="mt-1.5 gap-0.5">
                  {focusedDueConcepts.slice(0, 2).map((c) => (
                    <Text
                      key={`fd-${c.id}`}
                      numberOfLines={1}
                      className="text-[11px] text-muted-foreground"
                    >
                      {`• ${c.title}`}
                    </Text>
                  ))}
                  {focusedDueConcepts.length > 2 ? (
                    <Pressable onPress={() => setViewMode("list")}>
                      <Text className="text-[11px] font-semibold text-foreground">
                        {`+${focusedDueConcepts.length - 2} more → View list`}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>

          <View
            className="px-6 gap-2.5 pt-2"
            style={{ paddingBottom: navClearance }}
          >
            {focusedDue > 0 && onStartReviewForDate ? (
              <Button
                variant="default"
                onPress={() => {
                  onSelectDate(focusedDate);
                  onClose();
                  onStartReviewForDate(focusedKey, "dial");
                }}
              >
                {`Start Feynman Review (${focusedDue} due)`}
              </Button>
            ) : null}

            <View className="flex-row gap-2.5">
              {focusedKey !== todayKey ? (
                <Button
                  variant="outline"
                  className="flex-1"
                  onPress={() => animateToOffset(0)}
                >
                  Today
                </Button>
              ) : null}
              <Button
                variant="outline"
                className="flex-1"
                onPress={() => setViewMode("list")}
              >
                {`All Schedules (${totalScheduledCount})`}
              </Button>
            </View>
          </View>
        </>
      )}
    </Animated.View>
  );
}
