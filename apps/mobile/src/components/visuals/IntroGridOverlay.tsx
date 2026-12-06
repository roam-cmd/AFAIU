import React, { useEffect, useMemo, useRef } from "react";
import { Dimensions, Pressable, StyleSheet, View } from "react-native";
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
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Text } from "@/components/ui/text";

interface IntroGridOverlayProps {
  fontsReady: boolean;
  onFinish: () => void;
}

const CELL = 28;
const RING_COUNT = 8;
const BRAND_LETTERS = ["A", "F", "A", "I", "U"];

function AnimatedRingLayer({
  ringIndex,
  cells,
  width,
  height,
  active,
}: {
  ringIndex: number;
  cells: Array<{ x: number; y: number }>;
  width: number;
  height: number;
  active: boolean;
}) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!active) return;
    const startDelay = 50 + ringIndex * 75;
    opacity.value = withDelay(
      startDelay,
      withSequence(
        withTiming(1, { duration: 190, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 480, easing: Easing.inOut(Easing.cubic) })
      )
    );
  }, [active, opacity, ringIndex]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const strokeAlpha = Math.max(0.18, 0.78 - ringIndex * 0.08);
  const fillAlpha = Math.max(0.015, 0.1 - ringIndex * 0.011);

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    >
      <Svg width={width} height={height}>
        {cells.map((cell, idx) => (
          <Rect
            key={`r${ringIndex}-${idx}`}
            x={cell.x + 0.5}
            y={cell.y + 0.5}
            width={CELL - 1}
            height={CELL - 1}
            fill={`rgba(255,255,255,${fillAlpha})`}
            stroke={`rgba(255,255,255,${strokeAlpha})`}
            strokeWidth={1}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

export function IntroGridOverlay({
  fontsReady,
  onFinish,
}: IntroGridOverlayProps) {
  const { width, height } = Dimensions.get("window");
  const finishedRef = useRef(false);
  const startedRef = useRef(false);

  const overlayOpacity = useSharedValue(1);

  const leftOpacity = useSharedValue(0);
  const leftTranslateX = useSharedValue(-12);

  const rightOpacity = useSharedValue(0);
  const rightTranslateX = useSharedValue(12);

  // Final AFAIU reveal shared values (exact screen center)
  const brandOpacity = useSharedValue(0);
  const brandScale = useSharedValue(0.84);

  const triggerFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  const handleSkip = () => {
    if (finishedRef.current) return;
    overlayOpacity.value = withTiming(
      0,
      { duration: 220, easing: Easing.out(Easing.quad) },
      (done) => {
        if (done) runOnJS(triggerFinish)();
      }
    );
  };

  useEffect(() => {
    if (!fontsReady || startedRef.current) return;
    startedRef.current = true;

    // 1. Fade in full phrase dead-center: "As Far As" | "I Understand"
    leftOpacity.value = withDelay(
      260,
      withSequence(
        withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }),
        withDelay(
          920,
          withTiming(0, { duration: 420, easing: Easing.in(Easing.cubic) })
        )
      )
    );
    leftTranslateX.value = withDelay(
      260,
      withSequence(
        withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) }),
        withDelay(
          920,
          withTiming(56, { duration: 460, easing: Easing.in(Easing.cubic) })
        )
      )
    );

    rightOpacity.value = withDelay(
      260,
      withSequence(
        withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }),
        withDelay(
          920,
          withTiming(0, { duration: 420, easing: Easing.in(Easing.cubic) })
        )
      )
    );
    rightTranslateX.value = withDelay(
      260,
      withSequence(
        withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) }),
        withDelay(
          920,
          withTiming(-56, { duration: 460, easing: Easing.in(Easing.cubic) })
        )
      )
    );

    // 2. The moment left & right meet at dead center (~1960ms), reveal AFAIU
    brandOpacity.value = withDelay(
      1940,
      withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) })
    );
    brandScale.value = withDelay(
      1940,
      withSpring(1, { damping: 16, stiffness: 170 })
    );

    // 3. Hold AFAIU clearly (~1s), then smoothly dissolve into Home
    overlayOpacity.value = withDelay(
      2980,
      withTiming(
        0,
        { duration: 420, easing: Easing.out(Easing.cubic) },
        (done) => {
          if (done) runOnJS(triggerFinish)();
        }
      )
    );
  }, [
    fontsReady,
    brandOpacity,
    brandScale,
    leftOpacity,
    leftTranslateX,
    overlayOpacity,
    rightOpacity,
    rightTranslateX,
  ]);

  // Group cells into concentric stepped-circle rings centered on screen
  const rings = useMemo(() => {
    const cols = Math.ceil(width / CELL) + 1;
    const rows = Math.ceil(height / CELL) + 1;
    const offsetX = (width - cols * CELL) / 2;
    const offsetY = (height - rows * CELL) / 2;
    const centerCol = (cols - 1) / 2;
    const centerRow = (rows - 1) / 2;

    const grouped: Array<Array<{ x: number; y: number }>> = Array.from(
      { length: RING_COUNT },
      () => []
    );

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dist = Math.hypot(c - centerCol, r - centerRow);
        const ringIdx = Math.floor(dist);
        if (ringIdx >= 0 && ringIdx < RING_COUNT) {
          grouped[ringIdx].push({
            x: offsetX + c * CELL,
            y: offsetY + r * CELL,
          });
        }
      }
    }
    return grouped;
  }, [width, height]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const leftStyle = useAnimatedStyle(() => ({
    opacity: leftOpacity.value,
    transform: [{ translateX: leftTranslateX.value }],
  }));

  const rightStyle = useAnimatedStyle(() => ({
    opacity: rightOpacity.value,
    transform: [{ translateX: rightTranslateX.value }],
  }));

  const brandStyle = useAnimatedStyle(() => ({
    opacity: brandOpacity.value,
    transform: [{ scale: brandScale.value }],
  }));

  const juraRegular = fontsReady ? "Jura_500Medium" : undefined;
  const juraBold = fontsReady ? "Jura_700Bold" : undefined;

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: "#000000", zIndex: 999 },
        overlayStyle,
      ]}
    >
      <Pressable
        onPress={handleSkip}
        style={[
          StyleSheet.absoluteFill,
          { alignItems: "center", justifyContent: "center" },
        ]}
      >
        {/* Base Radial-Faded Grid */}
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern
              id="intro-grid-pattern"
              width={CELL}
              height={CELL}
              patternUnits="userSpaceOnUse"
            >
              <Path
                d={`M ${CELL} 0 L 0 0 0 ${CELL}`}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.15}
                strokeWidth={1}
              />
            </Pattern>
            <RadialGradient id="intro-grid-fade" cx="50%" cy="50%" r="62%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="65%" stopColor="#FFFFFF" stopOpacity={0.5} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
            <Mask id="intro-grid-mask">
              <Rect
                x="0"
                y="0"
                width={width}
                height={height}
                fill="url(#intro-grid-fade)"
              />
            </Mask>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={width}
            height={height}
            fill="url(#intro-grid-pattern)"
            mask="url(#intro-grid-mask)"
          />
        </Svg>

        {/* Center-Outward Rippling Grid Rings */}
        {rings.map((cells, idx) => (
          <AnimatedRingLayer
            key={`ring-${idx}`}
            ringIndex={idx}
            cells={cells}
            width={width}
            height={height}
            active={fontsReady}
          />
        ))}

        {/* Dead-Center Typography Stage (full-width so center === width / 2) */}
        <View
          style={{
            width: "100%",
            height: 80,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Phase 1: Whole phrase dead-centered, left & right halves collapse inward to center */}
          <View
            style={{
              width: "100%",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <Animated.View style={leftStyle}>
              <Text
                style={{
                  fontFamily: juraRegular,
                  fontSize: 22,
                  lineHeight: 28,
                  color: "#FFFFFF",
                }}
              >
                As Far As
              </Text>
            </Animated.View>

            <Animated.View style={rightStyle}>
              <Text
                style={{
                  fontFamily: juraRegular,
                  fontSize: 22,
                  lineHeight: 28,
                  color: "#FFFFFF",
                }}
              >
                I Understand
              </Text>
            </Animated.View>
          </View>

          {/* Phase 2: "A F A I U" centered with true symmetric gap (zero trailing letterSpacing bias) */}
          <Animated.View
            style={[
              {
                position: "absolute",
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              },
              brandStyle,
            ]}
          >
            {BRAND_LETTERS.map((letter, idx) => (
              <Text
                key={`brand-${idx}`}
                style={{
                  fontFamily: juraBold,
                  fontSize: 42,
                  lineHeight: 48,
                  color: "#FFFFFF",
                }}
              >
                {letter}
              </Text>
            ))}
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
}
