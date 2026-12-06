import React, { useEffect, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  CalendarClock,
  FolderKanban,
  GitBranch,
  Plus,
  Zap,
} from "lucide-react-native";

export type NavTabId = "home" | "practice" | "journey" | "dateDial";

interface FloatingNavBarProps {
  activeTab: NavTabId;
  dueCount: number;
  onSelectTab: (tab: NavTabId) => void;
  onPressCenterAdd: () => void;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

const BUMP_HEIGHT = 20;
const BAR_BODY_HEIGHT = 56;
const BUMP_HALF_W = 42;
const TAB_COUNT = 5;

function tabToSlotIndex(tab: NavTabId): number {
  if (tab === "home") return 0;
  if (tab === "practice") return 1;
  if (tab === "journey") return 3;
  return 4;
}

function LiquidTabItem({
  label,
  active,
  badgeDot,
  icon,
  onPress,
}: {
  label: string;
  active: boolean;
  badgeDot?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  const lift = useSharedValue(active ? -8 : 0);
  const scale = useSharedValue(active ? 1.12 : 1);

  useEffect(() => {
    lift.value = withSpring(active ? -8 : 0, { damping: 16, stiffness: 220 });
    scale.value = withSpring(active ? 1.12 : 1, { damping: 16, stiffness: 220 });
  }, [active, lift, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }, { scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        flex: 1,
        height: BAR_BODY_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View style={animStyle} className="items-center justify-center">
        <View className="relative">
          {icon}
          {badgeDot ? (
            <View
              style={{
                position: "absolute",
                top: -2,
                right: -5,
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: "#000000",
                borderWidth: 1.5,
                borderColor: "#FFFFFF",
              }}
            />
          ) : null}
        </View>
        <View
          style={{
            width: 4,
            height: 4,
            borderRadius: 2,
            backgroundColor: active ? "#000000" : "transparent",
            marginTop: 5,
          }}
        />
      </Animated.View>
    </Pressable>
  );
}

export function FloatingNavBar({
  activeTab,
  dueCount,
  onSelectTab,
  onPressCenterAdd,
}: FloatingNavBarProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(8, insets.bottom);
  const totalHeight = BUMP_HEIGHT + BAR_BODY_HEIGHT + bottomPad;

  const [barWidth, setBarWidth] = useState(360);
  const activeSlot = tabToSlotIndex(activeTab);
  const slotWidth = barWidth / TAB_COUNT;
  const targetX = slotWidth * activeSlot + slotWidth / 2;

  const bumpX = useSharedValue(targetX);

  useEffect(() => {
    bumpX.value = withSpring(targetX, {
      damping: 18,
      stiffness: 200,
      mass: 0.85,
    });
  }, [targetX, bumpX]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.round(e.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - barWidth) > 2) {
      setBarWidth(nextW);
      const sw = nextW / TAB_COUNT;
      bumpX.value = sw * activeSlot + sw / 2;
    }
  };

  // 60fps UI-thread liquid hill path gliding smoothly to the active tab
  const animatedPathProps = useAnimatedProps(() => {
    const cx = bumpX.value;
    const y0 = BUMP_HEIGHT;
    const peakY = 2;
    const nL = cx - BUMP_HALF_W;
    const nR = cx + BUMP_HALF_W;

    const d = [
      `M 0 ${y0}`,
      `L ${nL} ${y0}`,
      `C ${nL + 16} ${y0} ${cx - 22} ${peakY} ${cx} ${peakY}`,
      `C ${cx + 22} ${peakY} ${nR - 16} ${y0} ${nR} ${y0}`,
      `L ${barWidth} ${y0}`,
      `L ${barWidth} ${totalHeight}`,
      `L 0 ${totalHeight}`,
      "Z",
    ].join(" ");

    return { d };
  }, [barWidth, totalHeight]);

  return (
    <View
      pointerEvents="box-none"
      onLayout={handleLayout}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: totalHeight,
        zIndex: 40,
      }}
    >
      {/* Liquid White Dock with Gliding Curved Bump */}
      <Svg
        width={barWidth}
        height={totalHeight}
        style={{ position: "absolute", top: 0, left: 0 }}
      >
        <AnimatedPath animatedProps={animatedPathProps} fill="#FFFFFF" />
      </Svg>

      {/* 5 Evenly Aligned Minimal Icons (Exact Match to Video Reference) */}
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: BUMP_HEIGHT + 7,
          height: BAR_BODY_HEIGHT,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <LiquidTabItem
          label="Library"
          active={activeTab === "home"}
          icon={
            <FolderKanban
              size={22}
              strokeWidth={activeTab === "home" ? 2.2 : 1.75}
              color={activeTab === "home" ? "#000000" : "#A1A1AA"}
            />
          }
          onPress={() => onSelectTab("home")}
        />
        <LiquidTabItem
          label="Practice"
          active={activeTab === "practice"}
          icon={
            <Zap
              size={22}
              strokeWidth={activeTab === "practice" ? 2.2 : 1.75}
              color={activeTab === "practice" ? "#000000" : "#A1A1AA"}
            />
          }
          onPress={() => onSelectTab("practice")}
        />
        <LiquidTabItem
          label="Add Lesson"
          active={false}
          icon={
            <Plus size={24} strokeWidth={2.2} color="#18181B" />
          }
          onPress={onPressCenterAdd}
        />
        <LiquidTabItem
          label="Journey"
          active={activeTab === "journey"}
          icon={
            <GitBranch
              size={22}
              strokeWidth={activeTab === "journey" ? 2.2 : 1.75}
              color={activeTab === "journey" ? "#000000" : "#A1A1AA"}
            />
          }
          onPress={() => onSelectTab("journey")}
        />
        <LiquidTabItem
          label="Review"
          active={activeTab === "dateDial"}
          badgeDot={dueCount > 0}
          icon={
            <CalendarClock
              size={22}
              strokeWidth={activeTab === "dateDial" ? 2.2 : 1.75}
              color={activeTab === "dateDial" ? "#000000" : "#A1A1AA"}
            />
          }
          onPress={() => onSelectTab("dateDial")}
        />
      </View>
    </View>
  );
}
