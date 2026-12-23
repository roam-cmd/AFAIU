import React, { useMemo, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, { Line, Rect } from "react-native-svg";
import { Text } from "@/components/ui/text";
import {
  formatStudyDuration,
  type DailyBarPoint,
} from "@/services/clockEngine";

interface StudyBarChartProps {
  data: DailyBarPoint[];
  rangeLabel: "7D" | "30D";
}

export function StudyBarChart({ data, rangeLabel }: StudyBarChartProps) {
  const [chartWidth, setChartWidth] = useState(300);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const height = 108;
  const maxSeconds = useMemo(
    () => Math.max(1800, ...data.map((d) => d.seconds)),
    [data]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 40) setChartWidth(w);
  };

  const selected =
    selectedIndex !== null && data[selectedIndex] ? data[selectedIndex] : null;
  const barCount = Math.max(1, data.length);
  const gap = rangeLabel === "30D" ? 2 : 8;
  const barW = Math.max(4, (chartWidth - gap * (barCount - 1)) / barCount);

  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {selected
            ? `${selected.dateKey} · ${formatStudyDuration(selected.seconds)}`
            : `Daily Focus (${rangeLabel})`}
        </Text>
        <Text
          style={{ fontFamily: "monospace" }}
          className="text-[11px] text-muted-foreground"
        >
          {`Peak ${formatStudyDuration(
            Math.max(0, ...data.map((d) => d.seconds))
          )}`}
        </Text>
      </View>

      <View onLayout={handleLayout} style={{ height }}>
        <Svg width={chartWidth} height={height}>
          {/* Baseline & 50% grid guide */}
          <Line
            x1={0}
            y1={height - 1}
            x2={chartWidth}
            y2={height - 1}
            stroke="#27272A"
            strokeWidth={1}
          />
          <Line
            x1={0}
            y1={Math.round(height / 2)}
            x2={chartWidth}
            y2={Math.round(height / 2)}
            stroke="#27272A"
            strokeDasharray="3 4"
            strokeWidth={1}
          />

          {data.map((point, idx) => {
            const x = idx * (barW + gap);
            const ratio = Math.min(1, point.seconds / maxSeconds);
            const barH = point.seconds > 0 ? Math.max(4, Math.round(ratio * (height - 10))) : 2;
            const y = height - barH - 1;
            const isSelected = selectedIndex === idx;
            const isToday = idx === data.length - 1;
            const fill =
              point.seconds === 0
                ? "#27272A"
                : isSelected || isToday
                  ? "#FFFFFF"
                  : "#A1A1AA";

            return (
              <Rect
                key={point.dateKey}
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={rangeLabel === "30D" ? 2 : 4}
                fill={fill}
              />
            );
          })}
        </Svg>

        {/* Invisible tap hit targets over bars */}
        <View
          style={{
            position: "absolute",
            inset: 0,
            flexDirection: "row",
            gap,
          }}
        >
          {data.map((point, idx) => (
            <Pressable
              key={`hit-${point.dateKey}`}
              style={{ flex: 1, height }}
              onPress={() =>
                setSelectedIndex((prev) => (prev === idx ? null : idx))
              }
              accessibilityLabel={`${point.dateKey}: ${formatStudyDuration(point.seconds)}`}
            />
          ))}
        </View>
      </View>

      <View className="flex-row justify-between">
        {data.map((point, idx) => {
          if (rangeLabel === "30D" && !point.label) {
            return <View key={`lbl-${point.dateKey}`} style={{ flex: 1 }} />;
          }
          const isToday = idx === data.length - 1;
          return (
            <Text
              key={`lbl-${point.dateKey}`}
              style={{
                flex: 1,
                textAlign: "center",
                fontFamily: "monospace",
              }}
              className={`text-[10px] ${
                isToday ? "font-bold text-foreground" : "text-muted-foreground"
              }`}
            >
              {point.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}
