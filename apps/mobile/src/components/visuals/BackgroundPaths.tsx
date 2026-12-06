import React, { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

interface BackgroundPathsProps {
  height?: number;
  lineCount?: number;
}

export function BackgroundPaths({
  height = 260,
  lineCount = 18,
}: BackgroundPathsProps) {
  const drift = useSharedValue(0);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(1, {
        duration: 9000,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, [drift]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (drift.value - 0.5) * 10 }],
    opacity: 0.72 + drift.value * 0.22,
  }));

  const paths = useMemo(() => {
    const items: Array<{ d: string; strokeWidth: number; opacity: number }> = [];
    for (let i = 0; i < lineCount; i += 1) {
      const offset = i * 9;
      const d = `M ${-180 + offset} ${220 - offset * 0.6} C ${80 + offset * 0.4} ${-40 + offset * 1.1}, ${260 - offset * 0.5} ${280 - offset * 0.8}, ${520 + offset * 0.3} ${40 + offset * 0.7}`;
      items.push({
        d,
        strokeWidth: 0.6 + (i % 4) * 0.25,
        opacity: 0.06 + (i / lineCount) * 0.16,
      });
    }
    return items;
  }, [lineCount]);

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { height, overflow: "hidden" }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, animatedStyle]}>
        <Svg width="100%" height={height} viewBox="0 0 420 260" preserveAspectRatio="none">
          {paths.map((item, idx) => (
            <Path
              key={`bg-path-${idx}`}
              d={item.d}
              stroke="#FFFFFF"
              strokeWidth={item.strokeWidth}
              strokeOpacity={item.opacity}
              fill="none"
            />
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
