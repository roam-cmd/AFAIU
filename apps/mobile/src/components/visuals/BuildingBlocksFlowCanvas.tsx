import React, { useEffect, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, {
  Circle,
  Defs,
  Path,
  Pattern,
  Polygon,
  Rect,
} from "react-native-svg";
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { Text } from "@/components/ui/text";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface FlowWarmUpItem {
  id: string;
  label: string;
}

interface BuildingBlocksFlowCanvasProps {
  expectedItems: FlowWarmUpItem[];
  pickedIds: string[];
  checked: boolean;
  onRemovePicked: (id: string) => void;
}

const NODE_HEIGHT = 54;
const EDGE_GAP = 34;
const PAD_Y = 18;

function MarchingConnector({
  x,
  y1,
  y2,
  active,
  dashOffset,
}: {
  x: number;
  y1: number;
  y2: number;
  active: boolean;
  dashOffset: SharedValue<number>;
}) {
  const midY = (y1 + y2) / 2;
  const d = `M ${x} ${y1} C ${x} ${midY} ${x} ${midY} ${x} ${y2 - 5}`;

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  return (
    <>
      <Path
        d={d}
        stroke="#FFFFFF"
        strokeWidth={active ? 2 : 1.2}
        strokeOpacity={active ? 0.3 : 0.16}
        fill="none"
      />
      {active ? (
        <AnimatedPath
          d={d}
          stroke="#FFFFFF"
          strokeWidth={2}
          strokeOpacity={0.95}
          strokeDasharray="5 5"
          fill="none"
          animatedProps={animatedProps}
        />
      ) : null}
      <Polygon
        points={`${x},${y2} ${x - 4.5},${y2 - 7} ${x + 4.5},${y2 - 7}`}
        fill="#FFFFFF"
        fillOpacity={active ? 0.95 : 0.25}
      />
    </>
  );
}

export function BuildingBlocksFlowCanvas({
  expectedItems,
  pickedIds,
  checked,
  onRemovePicked,
}: BuildingBlocksFlowCanvasProps) {
  const [canvasWidth, setCanvasWidth] = useState(280);
  const dashOffset = useSharedValue(20);

  const hasActiveEdges = pickedIds.length > 1;
  useEffect(() => {
    if (!hasActiveEdges) {
      cancelAnimation(dashOffset);
      dashOffset.value = 20;
      return;
    }
    dashOffset.value = withRepeat(
      withTiming(0, { duration: 1100, easing: Easing.linear }),
      -1,
      false
    );
    return () => {
      cancelAnimation(dashOffset);
    };
  }, [hasActiveEdges, dashOffset]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - canvasWidth) > 2) {
      setCanvasWidth(nextW);
    }
  };

  const count = expectedItems.length;
  const totalHeight =
    PAD_Y * 2 + count * NODE_HEIGHT + Math.max(0, count - 1) * EDGE_GAP;
  const centerX = canvasWidth / 2;
  const nodeWidth = Math.min(256, Math.max(190, canvasWidth - 36));
  const nodeLeft = (canvasWidth - nodeWidth) / 2;

  return (
    <View
      onLayout={handleLayout}
      style={{ height: totalHeight }}
      className="relative rounded-xl border border-border bg-background overflow-hidden"
    >
      {/* React Flow Dot-Grid + Marching Bezier Wires */}
      <Svg
        width={canvasWidth}
        height={totalHeight}
        pointerEvents="none"
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <Defs>
          <Pattern
            id="warmup-dot-grid"
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <Circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity={0.14} />
          </Pattern>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={canvasWidth}
          height={totalHeight}
          fill="url(#warmup-dot-grid)"
        />

        {Array.from({ length: Math.max(0, count - 1) }).map((_, idx) => {
          const y1 = PAD_Y + idx * (NODE_HEIGHT + EDGE_GAP) + NODE_HEIGHT;
          const y2 = y1 + EDGE_GAP;
          const bothFilled = Boolean(pickedIds[idx] && pickedIds[idx + 1]);
          return (
            <MarchingConnector
              key={`conn-${idx}`}
              x={centerX}
              y1={y1}
              y2={y2}
              active={bothFilled}
              dashOffset={dashOffset}
            />
          );
        })}
      </Svg>

      {/* Interactive Node Slots */}
      {expectedItems.map((expected, idx) => {
        const pickedId = pickedIds[idx];
        const pickedItem = pickedId
          ? expectedItems.find((b) => b.id === pickedId) ?? null
          : null;
        const isNextTarget = idx === pickedIds.length;
        const top = PAD_Y + idx * (NODE_HEIGHT + EDGE_GAP);
        const isSlotCorrect = checked && pickedId === expected.id;
        const isSlotWrong = checked && Boolean(pickedId) && pickedId !== expected.id;

        return (
          <View
            key={`slot-${idx}`}
            style={{
              position: "absolute",
              top,
              left: nodeLeft,
              width: nodeWidth,
              height: NODE_HEIGHT,
            }}
          >
            {/* Top Target Handle Port */}
            {idx > 0 ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: -4,
                  left: nodeWidth / 2 - 4,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  zIndex: 4,
                }}
                className={
                  pickedItem
                    ? "bg-background border border-foreground"
                    : "bg-card border border-border"
                }
              />
            ) : null}

            {pickedItem ? (
              <Animated.View entering={FadeIn.duration(150)} className="flex-1">
                <Pressable
                  onPress={() => onRemovePicked(pickedItem.id)}
                  style={{ height: NODE_HEIGHT }}
                  className={`rounded-lg px-3.5 flex-row items-center gap-2.5 border ${
                    isSlotWrong
                      ? "bg-card border-foreground"
                      : "bg-foreground border-foreground"
                  }`}
                >
                  <View
                    className={`w-6 h-6 rounded-md items-center justify-center ${
                      isSlotWrong ? "bg-foreground/15" : "bg-background"
                    }`}
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className={`text-[11px] font-bold ${
                        isSlotWrong ? "text-foreground" : "text-foreground"
                      }`}
                    >
                      {isSlotCorrect ? "✓" : isSlotWrong ? "✕" : `${idx + 1}`}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={2}
                    className={`flex-1 text-xs font-semibold leading-4 ${
                      isSlotWrong ? "text-foreground" : "text-background"
                    }`}
                  >
                    {pickedItem.label}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : (
              <View
                style={{
                  height: NODE_HEIGHT,
                  borderStyle: "dashed",
                }}
                className={`rounded-lg border px-3.5 flex-row items-center justify-center gap-2 ${
                  isNextTarget
                    ? "border-foreground/60 bg-card/90"
                    : "border-border bg-card/45"
                }`}
              >
                <Text
                  style={{ fontFamily: "monospace" }}
                  className={`text-[11px] tracking-wider uppercase ${
                    isNextTarget ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {isNextTarget
                    ? `Step ${idx + 1} · Tap node below`
                    : `Step ${idx + 1}`}
                </Text>
              </View>
            )}

            {/* Bottom Source Handle Port */}
            {idx < count - 1 ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  bottom: -4,
                  left: nodeWidth / 2 - 4,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  zIndex: 4,
                }}
                className={
                  pickedItem
                    ? "bg-background border border-foreground"
                    : "bg-card border border-border"
                }
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
