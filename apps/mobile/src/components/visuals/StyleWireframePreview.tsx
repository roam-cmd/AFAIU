import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Line } from "react-native-svg";
import { Text } from "@/components/ui/text";
import type { AiConversionMode } from "@/schemas/lesson";

interface StyleWireframePreviewProps {
  mode: AiConversionMode;
  active: boolean;
}

function WireTag({ label, active }: { label: string; active: boolean }) {
  return (
    <View
      className={`self-start rounded px-1.5 py-0.5 border ${
        active
          ? "border-foreground/30 bg-foreground/10"
          : "border-border bg-secondary"
      }`}
    >
      <Text
        style={{ fontFamily: "monospace", fontSize: 8, letterSpacing: 0.6 }}
        className={active ? "text-foreground" : "text-muted-foreground"}
      >
        {label}
      </Text>
    </View>
  );
}

function Bar({
  width = "100%",
  height = 5,
  bright = false,
  active = false,
}: {
  width?: `${number}%` | number;
  height?: number;
  bright?: boolean;
  active?: boolean;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 3,
        backgroundColor: bright
          ? active
            ? "#FFFFFF"
            : "#D4D4D8"
          : active
            ? "#52525B"
            : "#27272A",
      }}
    />
  );
}

export function StyleWireframePreview({
  mode,
  active,
}: StyleWireframePreviewProps) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(
        withTiming(0.68, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 180 });
    }
    return () => {
      cancelAnimation(pulse);
    };
  }, [active, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const frameClass = `rounded-lg border p-2.5 h-28 justify-between overflow-hidden ${
    active ? "border-foreground/40 bg-background" : "border-border bg-background/80"
  }`;

  const renderInner = () => {
    switch (mode) {
      case "enhance":
        return (
          <View className="gap-2 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="CARDS" active={active} />
              <WireTag label="FLOW" active={active} />
            </View>
            <View className="flex-row gap-1.5 flex-1 items-center">
              <View className="flex-1 rounded border border-border bg-surface p-1.5 gap-1.5 h-full justify-center">
                <Bar width="70%" height={4} bright active={active} />
                <Bar width="100%" height={3} active={active} />
                <Bar width="85%" height={3} active={active} />
              </View>
              <View className="flex-1 rounded border border-border bg-surface p-1.5 items-center justify-center h-full">
                <Svg width={66} height={36} viewBox="0 0 66 36">
                  <Line x1={33} y1={8} x2={16} y2={26} stroke={active ? "#A1A1AA" : "#3F3F46"} strokeWidth={1.2} />
                  <Line x1={33} y1={8} x2={50} y2={26} stroke={active ? "#A1A1AA" : "#3F3F46"} strokeWidth={1.2} />
                  <Circle cx={33} cy={8} r={4.5} fill={active ? "#FFFFFF" : "#71717A"} />
                  <Circle cx={16} cy={26} r={4} fill={active ? "#52525B" : "#27272A"} stroke="#71717A" strokeWidth={1} />
                  <Circle cx={50} cy={26} r={4} fill={active ? "#52525B" : "#27272A"} stroke="#71717A" strokeWidth={1} />
                </Svg>
              </View>
            </View>
            <View className="flex-row items-center justify-between gap-1.5">
              <View className="flex-1 h-3 rounded border border-border bg-surface" />
              <WireTag label="QUIZ" active={active} />
            </View>
          </View>
        );

      case "concise":
        return (
          <View className="gap-2 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="TIGHT" active={active} />
              <WireTag label="TABLE" active={active} />
            </View>
            <View className="gap-1.5">
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-foreground" />
                <Bar width="78%" height={4} bright active={active} />
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                <Bar width="64%" height={4} active={active} />
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
                <Bar width="72%" height={4} active={active} />
              </View>
            </View>
            <View className="flex-row gap-1 pt-1 border-t border-border">
              <View className="flex-1 h-4 rounded border border-border bg-surface" />
              <View className="flex-1 h-4 rounded border border-border bg-surface" />
              <View className="flex-1 h-4 rounded border border-border bg-surface" />
            </View>
          </View>
        );

      case "short":
        return (
          <View className="gap-2 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="TL;DR" active={active} />
              <WireTag label="1 VISUAL" active={active} />
            </View>
            <View className="rounded border border-border bg-surface p-2 gap-1.5">
              <Bar width="55%" height={5} bright active={active} />
              <Bar width="90%" height={3} active={active} />
              <Bar width="70%" height={3} active={active} />
            </View>
            <View className="flex-row items-center justify-center gap-1.5">
              <View className="w-9 h-4 rounded border border-border bg-surface" />
              <Bar width={10} height={2} active={active} />
              <View className="w-9 h-4 rounded border border-foreground/40 bg-elevated" />
            </View>
          </View>
        );

      case "visuals":
        return (
          <View className="gap-1.5 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="MATRIX" active={active} />
              <WireTag label="COMPARE" active={active} />
            </View>
            <View className="flex-row gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <View
                  key={i}
                  className={`flex-1 h-5 rounded border ${
                    i === 2
                      ? active
                        ? "border-foreground bg-foreground"
                        : "border-zinc-400 bg-zinc-400"
                      : "border-border bg-surface"
                  }`}
                />
              ))}
            </View>
            <View className="flex-row gap-1.5">
              <View className="flex-1 h-8 rounded border border-border bg-surface p-1.5 justify-between">
                <Bar width="60%" height={3} active={active} />
                <Bar width="85%" height={3} active={active} />
              </View>
              <View className="flex-1 h-8 rounded border border-foreground/30 bg-elevated p-1.5 justify-between">
                <Bar width="65%" height={3} bright active={active} />
                <Bar width="80%" height={3} active={active} />
              </View>
            </View>
          </View>
        );

      case "practice":
        return (
          <View className="gap-1.5 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="FLASH" active={active} />
              <WireTag label="QUIZ" active={active} />
              <WireTag label="SIM" active={active} />
            </View>
            <View className="flex-row gap-1.5 items-center">
              <View className="flex-1 h-9 rounded border border-foreground/35 bg-elevated p-1.5 justify-between">
                <Bar width="45%" height={3} bright active={active} />
                <Bar width="85%" height={3} active={active} />
              </View>
              <View className="w-8 h-9 rounded border border-border bg-surface opacity-70" />
            </View>
            <View className="gap-1">
              <View className="flex-row items-center gap-1.5">
                <View className="w-2.5 h-2.5 rounded-full border border-border" />
                <Bar width="78%" height={3.5} active={active} />
              </View>
              <View className="flex-row items-center gap-1.5">
                <View
                  className={`w-2.5 h-2.5 rounded-full ${
                    active ? "bg-foreground" : "bg-muted-foreground"
                  }`}
                />
                <Bar width="62%" height={3.5} bright active={active} />
              </View>
            </View>
          </View>
        );

      case "code":
        return (
          <View className="gap-1.5 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="CODE" active={active} />
              <WireTag label="L1→LN" active={active} />
            </View>
            <View className="rounded border border-border bg-surface p-2 gap-1.5">
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ fontFamily: "monospace", fontSize: 7 }}
                  className="text-muted-foreground"
                >
                  1
                </Text>
                <Bar width="72%" height={3.5} bright active={active} />
              </View>
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ fontFamily: "monospace", fontSize: 7 }}
                  className="text-muted-foreground"
                >
                  2
                </Text>
                <Bar width="54%" height={3.5} active={active} />
              </View>
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ fontFamily: "monospace", fontSize: 7 }}
                  className="text-muted-foreground"
                >
                  3
                </Text>
                <Bar width="66%" height={3.5} bright active={active} />
              </View>
            </View>
            <View className="flex-row items-center justify-between">
              <Bar width="62%" height={3} active={active} />
              <WireTag label="TRACE" active={active} />
            </View>
          </View>
        );

      case "exact":
      default:
        return (
          <View className="gap-1.5 flex-1 justify-between">
            <View className="flex-row items-center justify-between">
              <WireTag label="EXACT" active={active} />
              <WireTag label="1:1" active={active} />
            </View>
            <View className="rounded border border-border bg-surface p-2 gap-1.5">
              <Bar width="100%" height={3.5} bright active={active} />
              <Bar width="96%" height={3.5} active={active} />
              <Bar width="92%" height={3.5} active={active} />
              <Bar width="60%" height={3.5} active={active} />
            </View>
            <View className="flex-row items-center gap-1.5">
              <View className="w-1 h-3 rounded bg-foreground/70" />
              <Bar width="75%" height={3} active={active} />
            </View>
          </View>
        );
    }
  };

  return (
    <View className={frameClass}>
      <Animated.View style={[{ flex: 1 }, pulseStyle]}>
        {renderInner()}
      </Animated.View>
    </View>
  );
}
