import React, { useEffect } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  Mask,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

export const GRID_CELL_SIZE = 38;

export interface GridPulsePoint {
  x: number;
  y: number;
  key: number;
}

interface GridBackgroundProps {
  pulsePoint?: GridPulsePoint | null;
}

export function GridBackground({ pulsePoint }: GridBackgroundProps) {
  const { width, height } = Dimensions.get("window");
  const pulseOpacity = useSharedValue(0);

  useEffect(() => {
    if (!pulsePoint) return;
    pulseOpacity.value = 0.9;
    pulseOpacity.value = withTiming(0, {
      duration: 520,
      easing: Easing.out(Easing.cubic),
    });
  }, [pulsePoint, pulseOpacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  const cellX = pulsePoint
    ? Math.floor(pulsePoint.x / GRID_CELL_SIZE) * GRID_CELL_SIZE
    : 0;
  const cellY = pulsePoint
    ? Math.floor(pulsePoint.y / GRID_CELL_SIZE) * GRID_CELL_SIZE
    : 0;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern
            id="afaiu-grid-pattern"
            width={GRID_CELL_SIZE}
            height={GRID_CELL_SIZE}
            patternUnits="userSpaceOnUse"
          >
            <Path
              d={`M ${GRID_CELL_SIZE} 0 L 0 0 0 ${GRID_CELL_SIZE}`}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={0.17}
              strokeWidth={1}
            />
          </Pattern>

          <RadialGradient id="afaiu-grid-fade" cx="50%" cy="42%" r="72%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="65%" stopColor="#FFFFFF" stopOpacity={0.78} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.18} />
          </RadialGradient>

          <Mask id="afaiu-grid-mask">
            <Rect
              x="0"
              y="0"
              width={width}
              height={height}
              fill="url(#afaiu-grid-fade)"
            />
          </Mask>
        </Defs>

        <Rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="url(#afaiu-grid-pattern)"
          mask="url(#afaiu-grid-mask)"
        />
      </Svg>

      {pulsePoint ? (
        <Animated.View
          style={[
            {
              position: "absolute",
              left: cellX,
              top: cellY,
              width: GRID_CELL_SIZE,
              height: GRID_CELL_SIZE,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.45)",
              backgroundColor: "rgba(255,255,255,0.08)",
            },
            pulseStyle,
          ]}
        />
      ) : null}
    </View>
  );
}
