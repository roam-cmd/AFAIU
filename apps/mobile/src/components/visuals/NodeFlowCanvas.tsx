import React, { useEffect, useMemo, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, Polygon, Rect } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { TopicIcon } from "@/components/visuals/TopicIcon";
import {
  buildSmartLayers,
  computeCanvasLayout,
  type CanvasEdge,
  type CanvasNode,
} from "@/components/visuals/flowLayout";

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface NodeFlowCanvasProps {
  heading: string;
  caption?: string;
  nodes?: CanvasNode[];
  edges: CanvasEdge[];
  explicitLayers?: CanvasNode[][];
}

function AnimatedBezierEdge({
  d,
  isActive,
  dashOffset,
}: {
  d: string;
  isActive: boolean;
  dashOffset: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  return (
    <>
      <Path
        d={d}
        stroke="#FFFFFF"
        strokeWidth={isActive ? 2 : 1.2}
        strokeOpacity={isActive ? 0.35 : 0.16}
        fill="none"
      />
      <AnimatedPath
        d={d}
        stroke="#FFFFFF"
        strokeWidth={isActive ? 2.2 : 1.4}
        strokeOpacity={isActive ? 0.95 : 0.45}
        strokeDasharray="6 6"
        fill="none"
        animatedProps={animatedProps}
      />
    </>
  );
}

export function NodeFlowCanvas({
  heading,
  caption,
  nodes,
  edges,
  explicitLayers,
}: NodeFlowCanvasProps) {
  const [canvasWidth, setCanvasWidth] = useState(320);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [playing, setPlaying] = useState(false);

  const dashOffset = useSharedValue(24);

  useEffect(() => {
    dashOffset.value = withRepeat(
      withTiming(0, {
        duration: 1400,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [dashOffset]);

  const layers = useMemo(() => {
    if (explicitLayers && explicitLayers.length > 0) {
      return explicitLayers;
    }
    return buildSmartLayers(nodes ?? [], edges);
  }, [explicitLayers, nodes, edges]);

  const layout = useMemo(
    () => computeCanvasLayout(layers, edges, canvasWidth),
    [layers, edges, canvasWidth]
  );

  useEffect(() => {
    if (!playing || layout.nodes.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % layout.nodes.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [playing, layout.nodes.length]);

  const activeNode = layout.nodes[activeIndex] ?? layout.nodes[0] ?? null;

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && Math.abs(width - canvasWidth) > 2) {
      setCanvasWidth(width);
    }
  };

  return (
    <Card className="p-4 border-border bg-card">
      <View className="flex-row items-center justify-between mb-3 gap-2">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground flex-1"
        >
          {heading}
        </Text>
        {layout.nodes.length > 1 ? (
          <View className="flex-row items-center gap-1.5">
            <Button
              variant={playing ? "default" : "outline"}
              size="sm"
              className="min-h-8 px-2.5 py-1"
              textClassName="text-xs"
              onPress={() => setPlaying((prev) => !prev)}
            >
              {playing ? "Pause" : "Play Flow"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-8 px-2.5 py-1"
              textClassName="text-xs"
              onPress={() => {
                setPlaying(false);
                setActiveIndex((prev) => (prev + 1) % layout.nodes.length);
              }}
            >
              Step
            </Button>
          </View>
        ) : null}
      </View>

      <View
        onLayout={handleLayout}
        className="rounded-lg border border-border bg-background overflow-hidden relative"
        style={{ height: layout.totalHeight }}
      >
        <Svg
          width={canvasWidth}
          height={layout.totalHeight}
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          <Defs>
            <Pattern
              id="rf-dot-grid"
              width={18}
              height={18}
              patternUnits="userSpaceOnUse"
            >
              <Circle cx={2} cy={2} r={1} fill="#FFFFFF" fillOpacity={0.11} />
            </Pattern>
          </Defs>
          <Rect
            x={0}
            y={0}
            width={canvasWidth}
            height={layout.totalHeight}
            fill="url(#rf-dot-grid)"
          />

          {layout.edges.map((edge, idx) => {
            const x1 = edge.fromNode.x + edge.fromNode.width / 2;
            const y1 = edge.fromNode.y + edge.fromNode.height;
            const x2 = edge.toNode.x + edge.toNode.width / 2;
            const y2 = edge.toNode.y;
            const midY = (y1 + y2) / 2;
            const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2 - 5}`;

            const isEdgeActive =
              activeNode !== null &&
              (edge.fromNode.id === activeNode.id ||
                edge.toNode.id === activeNode.id);

            return (
              <React.Fragment key={`edge-${idx}-${edge.from}-${edge.to}`}>
                <AnimatedBezierEdge
                  d={d}
                  isActive={isEdgeActive}
                  dashOffset={dashOffset}
                />
                <Polygon
                  points={`${x2 - 4},${y2 - 7} ${x2 + 4},${y2 - 7} ${x2},${y2 - 1}`}
                  fill="#FFFFFF"
                  fillOpacity={isEdgeActive ? 0.95 : 0.45}
                />
              </React.Fragment>
            );
          })}
        </Svg>

        {/* Edge Labels (rendered once per unique label per row transition) */}
        {(() => {
          const shownRowLabels = new Set<string>();
          return layout.edges.map((edge, idx) => {
            if (!edge.label) return null;
            const labelKey = `${edge.fromNode.row}-${edge.toNode.row}-${edge.label}`;
            if (shownRowLabels.has(labelKey)) return null;
            shownRowLabels.add(labelKey);

            const midY = (edge.fromNode.y + edge.fromNode.height + edge.toNode.y) / 2;
            return (
              <View
                key={`edge-lbl-${idx}`}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: midY - 10,
                  left: 16,
                  right: 16,
                  alignItems: "center",
                }}
              >
                <View className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-[10px] text-muted-foreground"
                  >
                    {edge.label}
                  </Text>
                </View>
              </View>
            );
          });
        })()}

        {/* Interactive Nodes with Top/Bottom Handle Ports */}
        {layout.nodes.map((node, idx) => {
          const isSelected = activeNode?.id === node.id;
          return (
            <Pressable
              key={node.id}
              onPress={() => {
                setPlaying(false);
                setActiveIndex(idx);
              }}
              style={{
                position: "absolute",
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
              }}
              className={`rounded-md border px-2.5 py-2 items-center justify-center ${
                isSelected
                  ? "border-foreground bg-secondary"
                  : "border-border bg-card"
              }`}
            >
              {node.hasIncoming ? (
                <View
                  style={{ position: "absolute", top: -4 }}
                  className={`w-2 h-2 rounded-full border ${
                    isSelected
                      ? "bg-foreground border-foreground"
                      : "bg-background border-muted-foreground"
                  }`}
                />
              ) : null}

              <View className="flex-row items-center justify-center gap-1.5 max-w-full">
                <TopicIcon
                  icon={node.icon}
                  text={`${node.title} ${node.subtitle ?? ""}`}
                  size={13}
                  color={isSelected ? "#FFFFFF" : "#A1A1AA"}
                />
                <Text
                  numberOfLines={1}
                  className="text-xs font-semibold text-foreground text-center shrink"
                >
                  {node.title}
                </Text>
              </View>
              {node.subtitle ? (
                <Text
                  numberOfLines={1}
                  className="text-[10px] text-muted-foreground mt-0.5 text-center"
                >
                  {node.subtitle}
                </Text>
              ) : null}
              {node.meta ? (
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: "monospace" }}
                  className="text-[9px] text-muted-foreground mt-0.5 text-center"
                >
                  {node.meta}
                </Text>
              ) : null}

              {node.hasOutgoing ? (
                <View
                  style={{ position: "absolute", bottom: -4 }}
                  className={`w-2 h-2 rounded-full border ${
                    isSelected
                      ? "bg-foreground border-foreground"
                      : "bg-background border-muted-foreground"
                  }`}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {/* Active Node Inspector Strip (keeps multi-column nodes readable) */}
      {activeNode ? (
        <View className="mt-3 rounded-md border border-border bg-background px-3 py-2.5 flex-row items-start gap-2.5">
          <View className="mt-0.5">
            <TopicIcon
              icon={activeNode.icon}
              text={`${activeNode.title} ${activeNode.subtitle ?? ""}`}
              size={14}
              color="#FFFFFF"
            />
          </View>
          <View className="flex-1">
            <Text className="text-xs font-semibold text-foreground">
              {`${activeIndex + 1}/${layout.nodes.length} · ${activeNode.title}`}
            </Text>
            {activeNode.subtitle || activeNode.meta ? (
              <Text className="text-xs text-muted-foreground mt-0.5 leading-5">
                {[activeNode.subtitle, activeNode.meta].filter(Boolean).join(" — ")}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {caption ? (
        <Text variant="muted" className="mt-2.5 text-xs leading-5">
          {caption}
        </Text>
      ) : null}
    </Card>
  );
}
