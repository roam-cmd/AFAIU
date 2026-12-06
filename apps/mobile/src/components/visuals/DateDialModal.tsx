import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  PanResponder,
  Pressable,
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
import { X } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

interface DateDialModalProps {
  selectedDate: Date;
  completionsByDate: Map<string, number>;
  dueByDate: Map<string, number>;
  onSelectDate: (date: Date) => void;
  onStartReviewForDate?: (dateKey: string) => void;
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
  selectedDate,
  completionsByDate,
  dueByDate,
  onSelectDate,
  onStartReviewForDate,
  onClose,
  onGridTap,
}: DateDialModalProps) {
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

  const arcStartRad = (-64 * Math.PI) / 180;
  const arcEndRad = (64 * Math.PI) / 180;
  const arcPath = `M ${ARC_CENTER_X + ARC_RADIUS * Math.cos(arcStartRad)} ${centerY + ARC_RADIUS * Math.sin(arcStartRad)} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${ARC_CENTER_X + ARC_RADIUS * Math.cos(arcEndRad)} ${centerY + ARC_RADIUS * Math.sin(arcEndRad)}`;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      collapsable={false}
      onTouchStart={(e) =>
        onGridTap?.(e.nativeEvent.pageX, e.nativeEvent.pageY)
      }
      entering={FadeIn.duration(180)}
      style={{ flex: 1, backgroundColor: "transparent" }}
      className="flex-1 bg-transparent justify-between pt-4 pb-28"
    >
        <View className="flex-row items-center justify-between px-6">
          <View>
            <Text className="text-sm font-bold tracking-[4px] text-foreground uppercase">
              AFAIU
            </Text>
            <Text className="text-xs text-muted-foreground mt-0.5">
              {`${MONTHS_LONG[focusedDate.getMonth()]} ${focusedDate.getFullYear()}`}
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
              top: centerY - 38,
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
              variant={focusedDue > 0 ? "outline" : "default"}
              className="flex-1"
              onPress={() => {
                onSelectDate(focusedDate);
                onClose();
              }}
            >
              {`Select ${MONTHS_SHORT[focusedDate.getMonth()]} ${focusedDate.getDate()}`}
            </Button>
          </View>
        </View>
      </Animated.View>
  );
}
