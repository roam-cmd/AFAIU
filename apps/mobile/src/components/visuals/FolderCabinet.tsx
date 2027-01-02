import React, { useEffect, useRef, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { ArrowRight, Layers, List, MoreVertical } from "lucide-react-native";
import { Text } from "@/components/ui/text";

export type FolderViewMode = "cabinet" | "list";

export interface FolderItem {
  id: string | null;
  name: string;
  description: string;
  total: number;
  completed: number;
  percent: number;
  status: string;
}

interface FolderCabinetProps {
  folders: FolderItem[];
  selectedFolderName: string | null;
  displayName?: (folder: FolderItem) => string;
  labelSingular?: string;
  labelPlural?: string;
  onSelectFolder: (name: string) => void;
  onOpenFolder: (name: string) => void;
  onOpenFolderMenu: (folder: FolderItem) => void;
}

type TabAlign = "left" | "center" | "right";

const TAB_CYCLE: TabAlign[] = ["left", "right", "center"];
const STRIP_HEIGHT = 64;
const TAB_HEIGHT = 24;
const CORNER_R = 10;

function getTabWidth(w: number): number {
  return Math.min(210, Math.max(150, Math.round(w * 0.56)));
}

function buildCabinetFolderPath(w: number, h: number, align: TabAlign): string {
  const th = TAB_HEIGHT;
  const r = CORNER_R;
  const tw = getTabWidth(w);
  const slope = 14;

  if (align === "left") {
    const tabEnd = tw;
    return [
      `M 0 ${h}`,
      `L 0 ${r}`,
      `Q 0 0 ${r} 0`,
      `L ${tabEnd - 10} 0`,
      `C ${tabEnd + 2} 0 ${tabEnd + 4} ${th} ${Math.min(w - r, tabEnd + slope)} ${th}`,
      `L ${w - r} ${th}`,
      `Q ${w} ${th} ${w} ${th + r}`,
      `L ${w} ${h}`,
      "Z",
    ].join(" ");
  }

  if (align === "right") {
    const tabStart = w - tw;
    return [
      `M 0 ${h}`,
      `L 0 ${th + r}`,
      `Q 0 ${th} ${r} ${th}`,
      `L ${Math.max(r, tabStart - slope)} ${th}`,
      `C ${tabStart - 4} ${th} ${tabStart - 2} 0 ${tabStart + 10} 0`,
      `L ${w - r} 0`,
      `Q ${w} 0 ${w} ${r}`,
      `L ${w} ${h}`,
      "Z",
    ].join(" ");
  }

  const tabStart = (w - tw) / 2;
  const tabEnd = tabStart + tw;
  return [
    `M 0 ${h}`,
    `L 0 ${th + r}`,
    `Q 0 ${th} ${r} ${th}`,
    `L ${Math.max(r, tabStart - slope)} ${th}`,
    `C ${tabStart - 4} ${th} ${tabStart - 2} 0 ${tabStart + 10} 0`,
    `L ${tabEnd - 10} 0`,
    `C ${tabEnd + 2} 0 ${tabEnd + 4} ${th} ${Math.min(w - r, tabEnd + slope)} ${th}`,
    `L ${w - r} ${th}`,
    `Q ${w} ${th} ${w} ${th + r}`,
    `L ${w} ${h}`,
    "Z",
  ].join(" ");
}

function FolderTabStrip({
  folder,
  label,
  index,
  isSelected,
  containerWidth,
  onPress,
}: {
  folder: FolderItem;
  label: string;
  index: number;
  isSelected: boolean;
  containerWidth: number;
  onPress: () => void;
}) {
  const align = TAB_CYCLE[index % TAB_CYCLE.length];
  // Equal full width for every folder in the stack
  const stripWidth = Math.max(240, containerWidth);
  const tw = getTabWidth(stripWidth);

  let tabLeft = 0;
  if (align === "center") {
    tabLeft = (stripWidth - tw) / 2;
  } else if (align === "right") {
    tabLeft = stripWidth - tw;
  }

  const d = buildCabinetFolderPath(stripWidth, STRIP_HEIGHT, align);
  const fill = isSelected ? "#FFFFFF" : "#111113";
  const stroke = isSelected ? "#FFFFFF" : "#27272A";

  return (
    <View
      style={{
        alignItems: "center",
        marginTop: index === 0 ? 0 : -32,
        zIndex: index + 1,
      }}
    >
      <Pressable
        onPress={onPress}
        style={{
          width: stripWidth,
          height: STRIP_HEIGHT,
          position: "relative",
        }}
      >
        <Svg
          width={stripWidth}
          height={STRIP_HEIGHT}
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          <Path d={d} fill={fill} stroke={stroke} strokeWidth={1.2} />
        </Svg>

        {/* Tab Label + Count (always unobstructed inside the tab) */}
        <View
          style={{
            position: "absolute",
            top: 1,
            left: tabLeft + 10,
            width: tw - 20,
            height: TAB_HEIGHT - 1,
          }}
          className="flex-row items-center justify-between gap-1.5"
        >
          <Text
            numberOfLines={1}
            style={{ fontFamily: "monospace" }}
            className={`text-[10px] font-bold uppercase tracking-wider flex-1 ${
              isSelected ? "text-background" : "text-foreground"
            }`}
          >
            {label}
          </Text>
          <Text
            style={{ fontFamily: "monospace" }}
            className={`text-[10px] font-semibold ${
              isSelected ? "text-background/70" : "text-muted-foreground"
            }`}
          >
            {`${folder.completed}/${folder.total}`}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

export function FolderCabinet({
  folders,
  selectedFolderName,
  displayName,
  labelSingular = "FOLDER",
  labelPlural = "FOLDERS",
  onSelectFolder,
  onOpenFolder,
  onOpenFolderMenu,
}: FolderCabinetProps) {
  const [cabinetWidth, setCabinetWidth] = useState(340);
  const lastTapRef = useRef<{ name: string; ts: number } | null>(null);

  const handleTabPress = (name: string) => {
    const now = Date.now();
    const prev = lastTapRef.current;
    if (prev && prev.name === name && now - prev.ts <= 340) {
      lastTapRef.current = null;
      onOpenFolder(name);
      return;
    }
    lastTapRef.current = { name, ts: now };
    onSelectFolder(name);
  };

  const selectedIndex = Math.max(
    0,
    folders.findIndex((f) => f.name === selectedFolderName)
  );
  const activeFolder = folders[selectedIndex] ?? folders[0] ?? null;

  // Smooth spring pull-up animation whenever a different folder is selected
  const pullY = useSharedValue(26);
  const pullOpacity = useSharedValue(0);
  const pullScale = useSharedValue(0.96);

  useEffect(() => {
    if (!activeFolder) return;
    pullY.value = 28;
    pullOpacity.value = 0.25;
    pullScale.value = 0.96;

    pullY.value = withSpring(0, { damping: 18, stiffness: 210 });
    pullScale.value = withSpring(1, { damping: 18, stiffness: 210 });
    pullOpacity.value = withTiming(1, { duration: 190 });
  }, [activeFolder?.name, pullY, pullOpacity, pullScale]);

  const stageAnimatedStyle = useAnimatedStyle(() => ({
    opacity: pullOpacity.value,
    transform: [{ translateY: pullY.value }, { scale: pullScale.value }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = Math.round(event.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - cabinetWidth) > 2) {
      setCabinetWidth(nextW);
    }
  };

  if (!activeFolder) return null;

  const resolveLabel = (folder: FolderItem) =>
    displayName ? displayName(folder) : folder.name;

  const indexLabel = `${labelSingular} ${String(selectedIndex + 1).padStart(2, "0")} / ${String(
    folders.length
  ).padStart(2, "0")}`;

  return (
    <View onLayout={handleLayout} className="w-full">
      {/* Top Pull-Up Stage Card (high-contrast monochrome card rising out of the stack) */}
      <Animated.View style={stageAnimatedStyle} className="mb-3 px-2">
        <View className="rounded-xl bg-foreground p-4 border border-foreground">
          <View className="flex-row items-center justify-between pb-2.5 border-b border-background/15">
            <Text
              style={{ fontFamily: "monospace" }}
              className="text-[11px] font-semibold tracking-widest text-background/65"
            >
              {indexLabel}
            </Text>
            <View className="flex-row items-center gap-2">
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[11px] font-semibold text-background/75"
              >
                {`${activeFolder.completed}/${activeFolder.total} DONE · ${activeFolder.percent}%`}
              </Text>
              <Pressable
                onPress={() => onOpenFolderMenu(activeFolder)}
                hitSlop={10}
                className="w-7 h-7 rounded-full items-center justify-center"
              >
                <MoreVertical size={16} color="#000000" />
              </Pressable>
            </View>
          </View>

          <View className="pt-3.5 pb-4">
            <Text className="text-xl font-extrabold text-background tracking-tight">
              {resolveLabel(activeFolder)}
            </Text>
            <Text className="text-sm text-background/75 mt-1.5 leading-5">
              {activeFolder.description.trim()
                ? activeFolder.description
                : "No description yet — tap ⋮ to add a short note or rename."}
            </Text>
          </View>

          {/* Subtle monochrome progress rail */}
          <View className="h-1.5 w-full rounded-full bg-background/15 overflow-hidden mb-4">
            <View
              className="h-full bg-background rounded-full"
              style={{ width: `${activeFolder.percent}%` }}
            />
          </View>

          <Pressable
            onPress={() => onOpenFolder(activeFolder.name)}
            className="rounded-lg bg-background px-4 py-3 flex-row items-center justify-between active:opacity-85"
          >
            <Text className="text-sm font-semibold text-foreground">
              {`Open ${labelSingular === "SUBFOLDER" ? "Subfolder" : "Folder"}`}
            </Text>
            <ArrowRight size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </Animated.View>

      {/* Stacked Filing Cabinet Folders */}
      <View className="pt-1">
        {folders.map((folder, idx) => (
          <FolderTabStrip
            key={folder.name}
            folder={folder}
            label={resolveLabel(folder)}
            index={idx}
            isSelected={folder.name === activeFolder.name}
            containerWidth={cabinetWidth}
            onPress={() => handleTabPress(folder.name)}
          />
        ))}
      </View>

      {/* Drawer Front Plate (grounds the cabinet stack seamlessly) */}
      <View
        style={{ marginTop: -24, zIndex: folders.length + 2 }}
        className="rounded-xl border border-border bg-card px-5 py-6 items-center justify-center"
      >
        <View className="w-12 h-1 rounded-full bg-border mb-3" />
        <Text
          style={{ fontFamily: "monospace" }}
          className="text-xs tracking-[3px] text-muted-foreground uppercase"
        >
          {`LIBRARY / ${String(folders.length).padStart(2, "0")} ${
            folders.length === 1 ? labelSingular : labelPlural
          }`}
        </Text>
      </View>
    </View>
  );
}

/** Shared monochrome toggle between Stacked Cabinet look and Normal List look. */
export function FolderViewToggle({
  mode,
  onChange,
}: {
  mode: FolderViewMode;
  onChange: (next: FolderViewMode) => void;
}) {
  return (
    <View className="flex-row rounded-full border border-border bg-card p-0.5 gap-0.5">
      <Pressable
        onPress={() => onChange("cabinet")}
        accessibilityLabel="Cabinet folder view"
        className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${
          mode === "cabinet" ? "bg-foreground" : "bg-transparent"
        }`}
      >
        <Layers size={11} color={mode === "cabinet" ? "#000000" : "#A1A1AA"} />
        <Text
          className={`text-[10px] font-bold uppercase tracking-wider ${
            mode === "cabinet" ? "text-background" : "text-muted-foreground"
          }`}
        >
          Cabinet
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onChange("list")}
        accessibilityLabel="List folder view"
        className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${
          mode === "list" ? "bg-foreground" : "bg-transparent"
        }`}
      >
        <List size={11} color={mode === "list" ? "#000000" : "#A1A1AA"} />
        <Text
          className={`text-[10px] font-bold uppercase tracking-wider ${
            mode === "list" ? "text-background" : "text-muted-foreground"
          }`}
        >
          List
        </Text>
      </Pressable>
    </View>
  );
}

/** Floating quick-open popup bar pinned near the thumb when browsing Cabinet stacks. */
export function FolderQuickOpenBar({
  label,
  subtitle,
  bottomOffset,
  onOpen,
  onOpenMenu,
}: {
  label: string;
  subtitle: string;
  bottomOffset: number;
  onOpen: () => void;
  onOpenMenu?: () => void;
}) {
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: bottomOffset,
        zIndex: 30,
      }}
    >
      <View className="rounded-xl border border-foreground bg-foreground px-3.5 py-2.5 flex-row items-center justify-between gap-2">
        <Pressable
          onPress={onOpen}
          className="flex-1 min-w-0 active:opacity-80"
        >
          <Text
            numberOfLines={1}
            className="text-sm font-extrabold text-background"
          >
            {label}
          </Text>
          <Text
            style={{ fontFamily: "monospace" }}
            numberOfLines={1}
            className="text-[10px] text-background/70 uppercase tracking-wider"
          >
            {subtitle}
          </Text>
        </Pressable>
        <View className="flex-row items-center gap-1.5 shrink-0">
          {onOpenMenu ? (
            <Pressable
              onPress={onOpenMenu}
              hitSlop={8}
              className="w-8 h-8 rounded-lg border border-background/20 items-center justify-center active:opacity-75"
            >
              <MoreVertical size={15} color="#000000" />
            </Pressable>
          ) : null}
          <Pressable
            onPress={onOpen}
            className="rounded-lg bg-background px-3 py-2 flex-row items-center gap-1.5 active:opacity-85"
          >
            <Text className="text-xs font-bold text-foreground">Open</Text>
            <ArrowRight size={13} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
