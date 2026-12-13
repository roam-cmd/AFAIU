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
import { Brain, X } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import type { ConceptWithProgress } from "@/db/conceptRepository";

interface DateDialModalProps {
  concepts: ConceptWithProgress[];
  selectedDate: Date;
  completionsByDate: Map<string, number>;
  dueByDate: Map<string, number>;
  onSelectDate: (date: Date) => void;
  onStartReviewForDate?: (dateKey: string) => void;
  onOpenConcept?: (slug: string) => void;
  onStartFeynmanConcept?: (slug: string) => void;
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
  onSelectDate,
  onStartReviewForDate,
  onOpenConcept,
  onStartFeynmanConcept,
  onClose,
  onGridTap,
}: DateDialModalProps) {
  const [viewMode, setViewMode] = useState<"dial" | "list">("dial");
  const { height: screenHeight } = Dimensions.get("window");
  const dialHeight = Math.min(540, Math.max(430, screenHeight * 0.62));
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

  const scheduleGroups = useMemo(() => {
    const map = new Map<string, ConceptWithProgress[]>();
    for (const c of concepts) {
      if (!c.nextReviewAt) continue;
      const d = new Date(c.nextReviewAt);
      if (Number.isNaN(d.getTime())) continue;
      const rawKey = toDateKey(d);
      const effectiveKey = rawKey < todayKey ? todayKey : rawKey;
      const arr = map.get(effectiveKey) ?? [];
      arr.push(c);
      map.set(effectiveKey, arr);
    }
    const sortedKeys = Array.from(map.keys()).sort();
    return sortedKeys.map((dateKey) => {
      const [y, m, day] = dateKey.split("-").map(Number);
      const dateObj = new Date(y, m - 1, day);
      const tomorrowKey = toDateKey(addDays(today, 1));
      const heading =
        dateKey === todayKey
          ? "Due Today"
          : dateKey === tomorrowKey
            ? `Tomorrow · ${MONTHS_SHORT[dateObj.getMonth()]} ${dateObj.getDate()}`
            : `${WEEKDAYS_LONG[dateObj.getDay()]} · ${MONTHS_SHORT[dateObj.getMonth()]} ${dateObj.getDate()}, ${dateObj.getFullYear()}`;
      return {
        dateKey,
        dateObj,
        isToday: dateKey === todayKey,
        heading,
        items: map.get(dateKey) ?? [],
      };
    });
  }, [concepts, today, todayKey]);

  const totalScheduledCount = useMemo(
    () => scheduleGroups.reduce((acc, g) => acc + g.items.length, 0),
    [scheduleGroups]
  );

  const focusedDueConcepts = useMemo(() => {
    const match = scheduleGroups.find((g) => g.dateKey === focusedKey);
    return match?.items ?? [];
  }, [scheduleGroups, focusedKey]);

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
      className="flex-1 bg-transparent justify-between pt-4 pb-28"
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
            onPress={() => setViewMode("dial")}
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
            onPress={() => setViewMode("list")}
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
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24, gap: 14 }}
        >
          {scheduleGroups.length === 0 ? (
            <Card className="p-6 border-border bg-card items-center gap-2 mt-4">
              <Text className="text-base font-semibold text-foreground">
                No spaced reviews scheduled yet
              </Text>
              <Text variant="muted" className="text-center">
                Complete a Feynman or Cloze session on any lesson to schedule automatic spaced reviews here.
              </Text>
            </Card>
          ) : (
            scheduleGroups.map((group) => (
              <View key={group.dateKey} className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-widest text-foreground">
                    {group.heading}
                  </Text>
                  <Badge variant={group.isToday ? "default" : "outline"}>
                    {`${group.items.length} ${group.isToday ? "DUE" : "SCHEDULED"}`}
                  </Badge>
                </View>

                {group.isToday && onStartReviewForDate && group.items.length > 1 ? (
                  <Button
                    variant="default"
                    size="sm"
                    onPress={() => onStartReviewForDate(group.dateKey)}
                  >
                    {`Review All ${group.items.length} Due Today`}
                  </Button>
                ) : null}

                {group.items.map((item) => (
                  <Card
                    key={`sched-${item.id}`}
                    className="p-3.5 border-border bg-card gap-2.5"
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
                    <Text className="text-sm font-semibold text-foreground">
                      {item.title}
                    </Text>
                    <View className="flex-row gap-2">
                      {onStartFeynmanConcept ? (
                        <Button
                          variant={group.isToday ? "default" : "secondary"}
                          size="sm"
                          className="flex-1"
                          icon={
                            <Brain
                              size={13}
                              color={group.isToday ? "#000000" : "#FFFFFF"}
                            />
                          }
                          onPress={() => onStartFeynmanConcept(item.slug)}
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
                ))}
              </View>
            ))
          )}
        </ScrollView>
      ) : (
        <>
          {/* True Polar Roulette Wheel (Zero FlatList Recycling Glitches) */}
          <View
            style={{ height: dialHeight }}
            className="relative justify-center overflow-hidden"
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
                  ? `${focusedDue} due for review`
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

          <View className="px-6 gap-3">
            {focusedDue > 0 && onStartReviewForDate ? (
              <Button
                variant="default"
                onPress={() => {
                  onSelectDate(focusedDate);
                  onClose();
                  onStartReviewForDate(focusedKey);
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
