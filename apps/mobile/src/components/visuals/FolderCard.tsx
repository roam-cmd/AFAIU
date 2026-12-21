import React, { useMemo, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { BookOpen, Check, MoreVertical } from "lucide-react-native";
import { Text } from "@/components/ui/text";

interface FolderCardProps {
  title: string;
  subtitle: string;
  status: string;
  percent: number;
  isAllDone: boolean;
  onPress: () => void;
  onOpenMenu: () => void;
}

const CARD_HEIGHT = 114;
const TAB_HEIGHT = 28;
const TAB_WIDTH = 102;
const RADIUS = 18;

function buildFolderPath(w: number, h: number): string {
  const r = RADIUS;
  const th = TAB_HEIGHT;
  const tw = Math.min(TAB_WIDTH, w * 0.42);
  // Smooth continuous folder silhouette with concave shoulder connecting tab to body
  return [
    `M 0 ${r}`,
    `Q 0 0 ${r} 0`,
    `L ${tw - 10} 0`,
    `C ${tw + 8} 0 ${tw + 6} ${th} ${tw + 26} ${th}`,
    `L ${w - r} ${th}`,
    `Q ${w} ${th} ${w} ${th + r}`,
    `L ${w} ${h - r}`,
    `Q ${w} ${h} ${w - r} ${h}`,
    `L ${r} ${h}`,
    `Q 0 ${h} 0 ${h - r}`,
    "Z",
  ].join(" ");
}

export const FolderCard = React.memo(function FolderCard({
  title,
  subtitle,
  status,
  percent,
  isAllDone,
  onPress,
  onOpenMenu,
}: FolderCardProps) {
  const [width, setWidth] = useState(280);
  const slideX = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - width) > 2) {
      setWidth(nextW);
    }
  };

  const folderPath = useMemo(() => buildFolderPath(width, CARD_HEIGHT), [width]);
  const fillColor = isAllDone ? "#FFFFFF" : "#111113";
  const strokeColor = isAllDone ? "#FFFFFF" : "#27272A";

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[{ height: CARD_HEIGHT, position: "relative" }, animatedStyle]}
    >
      {/* Unified Seamless SVG Folder Background (Zero Border Seam) */}
      <Svg
        width={width}
        height={CARD_HEIGHT}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <Path
          d={folderPath}
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth={1.2}
        />
      </Svg>

      {/* Top-Right Progress Bar sitting in the cutout notch */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 4,
          right: 6,
          height: TAB_HEIGHT - 4,
        }}
        className="flex-row items-center gap-2"
      >
        <View className="w-16 h-1.5 rounded-full bg-secondary overflow-hidden">
          <View
            className="h-full bg-foreground rounded-full"
            style={{ width: `${percent}%` }}
          />
        </View>
        <Text className="text-xs font-semibold text-muted-foreground">
          {`${percent}%`}
        </Text>
      </View>

      {/* Interactive Folder Content */}
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          slideX.value = withSpring(6, { damping: 16, stiffness: 260 });
        }}
        onPressOut={() => {
          slideX.value = withSpring(0, { damping: 16, stiffness: 260 });
        }}
        style={{ flex: 1 }}
      >
        {/* Status Label seamlessly inside the top-left tab */}
        <View
          style={{ height: TAB_HEIGHT, width: TAB_WIDTH, paddingLeft: 14 }}
          className="justify-center"
        >
          <Text
            numberOfLines={1}
            className={`text-[11px] font-semibold ${
              isAllDone ? "text-background" : "text-foreground"
            }`}
          >
            {status}
          </Text>
        </View>

        {/* Main Body Row with Rotated Diamond Icon Badge */}
        <View className="flex-1 flex-row items-center px-4 pb-1 gap-3.5">
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 11,
              transform: [{ rotate: "45deg" }],
            }}
            className={`items-center justify-center border ${
              isAllDone
                ? "bg-background border-background"
                : "bg-background border-border"
            }`}
          >
            <View style={{ transform: [{ rotate: "-45deg" }] }}>
              {isAllDone ? (
                <Check size={16} color="#FFFFFF" />
              ) : (
                <BookOpen size={16} color="#FFFFFF" />
              )}
            </View>
          </View>

          <View className="flex-1 pl-1">
            <Text
              numberOfLines={1}
              className={`text-base font-bold ${
                isAllDone ? "text-background" : "text-foreground"
              }`}
            >
              {title}
            </Text>
            <Text
              numberOfLines={1}
              className={`text-xs mt-0.5 ${
                isAllDone ? "text-background/75" : "text-muted-foreground"
              }`}
            >
              {subtitle}
            </Text>
          </View>

          <Pressable
            onPress={onOpenMenu}
            hitSlop={10}
            className="w-9 h-9 rounded-full items-center justify-center"
          >
            <MoreVertical
              size={18}
              color={isAllDone ? "#000000" : "#A1A1AA"}
            />
          </Pressable>
        </View>
      </Pressable>
    </Animated.View>
  );
});
