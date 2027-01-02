import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  G,
  Path,
  Pattern,
  Polygon,
  Rect,
} from "react-native-svg";
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import {
  ArrowRight,
  Brain,
  Check,
  Cloud,
  Compass,
  GitFork,
  KeyRound,
  Layers,
  Search,
  Shield,
  Sparkles,
  Terminal,
  X,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  buildFolderScopeOptions,
  getScopeDisplayLabel,
  matchesFolderScope,
} from "@/services/folderPaths";
import { Text } from "@/components/ui/text";
import {
  buildSmartLayers,
  computeCanvasLayout,
  filterLayoutViewport,
  type CanvasNode,
  type ComputedLayout,
} from "@/components/visuals/flowLayout";
import {
  getCachedJourneyGraph,
  saveCachedJourneyGraph,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import type { ConceptLink } from "@/schemas/lesson";
import { generateJourneyGraphWithAi } from "@/services/aiLessonService";
import {
  formatMissedRolloverLabel,
  isReviewDue,
} from "@/services/feynmanEngine";
import {
  buildOfflineJourneyEdges,
  computeJourneyGraphSignature,
  mergePinnedAndAutoJourneyEdges,
  pickDefaultJourneyFolder,
  type JourneyEdge,
} from "@/services/journeyGraph";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const SCROLL_BUCKET_PX = 180;
const VIEWPORT_OVERSCAN_PX = 420;
const GRID_STEP_PX = 18;
const LAYOUT_CACHE_LIMIT = 12;

const layoutLruCache = new Map<string, ComputedLayout>();

function getOrBuildLayout(
  cacheKey: string,
  concepts: ConceptWithProgress[],
  edges: JourneyEdge[],
  canvasWidth: number
): ComputedLayout {
  const existing = layoutLruCache.get(cacheKey);
  if (existing) {
    // Refresh LRU order
    layoutLruCache.delete(cacheKey);
    layoutLruCache.set(cacheKey, existing);
    return existing;
  }
  const nodes: CanvasNode[] = concepts.map((c) => ({
    id: c.id,
    title: c.title,
    subtitle: c.category,
  }));
  const layers = buildSmartLayers(nodes, edges);
  const computed = computeCanvasLayout(layers, edges, canvasWidth);
  layoutLruCache.set(cacheKey, computed);
  if (layoutLruCache.size > LAYOUT_CACHE_LIMIT) {
    const oldestKey = layoutLruCache.keys().next().value;
    if (oldestKey !== undefined) {
      layoutLruCache.delete(oldestKey);
    }
  }
  return computed;
}

interface JourneyScreenProps {
  concepts: ConceptWithProgress[];
  conceptLinks: ConceptLink[];
  folderNames: string[];
  hasAiKey: boolean;
  onOpenLesson: (slug: string) => void;
  onStartFeynman: (slug: string) => void;
}

type NodeState = "mastered" | "due" | "new";
type NodeRole = "root" | "hub" | "cli" | "standard";
type TopicIconKind = "root" | "hub" | "key" | "shield" | "cloud" | "cli" | "layers";

function getNodeState(concept: ConceptWithProgress): NodeState {
  if (isReviewDue(concept.nextReviewAt)) return "due";
  if (concept.completedAt !== null) return "mastered";
  return "new";
}

function resolveTopicIconKind(
  concept: ConceptWithProgress,
  role: NodeRole
): TopicIconKind {
  if (role === "root") return "root";
  if (role === "hub") return "hub";
  const text = `${concept.title} ${concept.category}`.toLowerCase();
  if (text.includes("ssh") || text.includes("key")) return "key";
  if (
    text.includes("firewall") ||
    text.includes("ufw") ||
    text.includes("permission") ||
    text.includes("chmod")
  ) {
    return "shield";
  }
  if (text.includes("cloud") || text.includes("docker") || text.includes("deploy")) {
    return "cloud";
  }
  if (role === "cli") return "cli";
  return "layers";
}

function renderTopicIconByKind(kind: TopicIconKind, color: string) {
  switch (kind) {
    case "root":
      return <Compass size={12} color={color} />;
    case "hub":
      return <GitFork size={12} color={color} />;
    case "key":
      return <KeyRound size={12} color={color} />;
    case "shield":
      return <Shield size={12} color={color} />;
    case "cloud":
      return <Cloud size={12} color={color} />;
    case "cli":
      return <Terminal size={12} color={color} />;
    case "layers":
    default:
      return <Layers size={12} color={color} />;
  }
}

/** Static SVG edge component with zero Reanimated subscriptions for smooth idle/scroll performance. */
const StaticJourneyEdge = React.memo(function StaticJourneyEdge({
  d,
  arrowX,
  arrowY,
  highlighted,
  dimmed,
}: {
  d: string;
  arrowX: number;
  arrowY: number;
  highlighted: boolean;
  dimmed: boolean;
}) {
  if (highlighted) {
    return (
      <>
        <Path
          d={d}
          stroke="#FFFFFF"
          strokeWidth={1.8}
          strokeOpacity={0.72}
          strokeLinecap="round"
          fill="none"
        />
        <Polygon
          points={`${arrowX - 3.5},${arrowY - 6} ${arrowX + 3.5},${arrowY - 6} ${arrowX},${arrowY - 1}`}
          fill="#FFFFFF"
          fillOpacity={0.82}
        />
      </>
    );
  }

  return (
    <>
      <Path
        d={d}
        stroke="#71717A"
        strokeWidth={1.2}
        strokeOpacity={dimmed ? 0.14 : 0.35}
        fill="none"
      />
      <Polygon
        points={`${arrowX - 3.5},${arrowY - 6} ${arrowX + 3.5},${arrowY - 6} ${arrowX},${arrowY - 1}`}
        fill="#71717A"
        fillOpacity={dimmed ? 0.16 : 0.38}
      />
    </>
  );
});

/** Animated flowing dashed wire mounted ONLY for the currently selected node's direct connections. */
const AnimatedJourneyEdge = React.memo(function AnimatedJourneyEdge({
  d,
  arrowX,
  arrowY,
  dashOffset,
}: {
  d: string;
  arrowX: number;
  arrowY: number;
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
        strokeWidth={2.2}
        strokeOpacity={0.32}
        strokeLinecap="round"
        fill="none"
      />
      <AnimatedPath
        d={d}
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeOpacity={0.96}
        strokeDasharray="7 7"
        strokeLinecap="round"
        fill="none"
        animatedProps={animatedProps}
      />
      <Polygon
        points={`${arrowX - 4},${arrowY - 7} ${arrowX + 4},${arrowY - 7} ${arrowX},${arrowY - 1}`}
        fill="#FFFFFF"
        fillOpacity={0.96}
      />
    </>
  );
});

const JourneyNodeCard = React.memo(function JourneyNodeCard({
  slug,
  title,
  x,
  y,
  width,
  height,
  role,
  iconKind,
  state,
  inDegree,
  outDegree,
  isSelected,
  isConnectedNeighbor,
  isDimmed,
  onSelect,
}: {
  slug: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  role: NodeRole;
  iconKind: TopicIconKind;
  state: NodeState;
  inDegree: number;
  outDegree: number;
  isSelected: boolean;
  isConnectedNeighbor: boolean;
  isDimmed: boolean;
  onSelect: (slug: string) => void;
}) {
  const isMastered = state === "mastered";
  const isDue = state === "due";
  const iconColor = isMastered ? "#000000" : "#A1A1AA";

  return (
    <View
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        height,
      }}
    >
      {inDegree > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -4,
            left: width / 2 - 4,
            width: 8,
            height: 8,
            borderRadius: 4,
            zIndex: 5,
          }}
          className={
            isMastered || isSelected || isConnectedNeighbor
              ? "bg-foreground border border-background"
              : "bg-background border border-foreground/60"
          }
        />
      ) : null}

      <Pressable
        onPress={() => onSelect(slug)}
        style={{
          width,
          height,
          borderRadius: role === "root" ? 999 : role === "hub" ? 14 : 10,
          opacity: isDimmed ? 0.42 : 1,
          borderWidth: isSelected ? 2 : 1,
        }}
        className={`px-2.5 py-1.5 items-center justify-center active:opacity-85 ${
          isMastered
            ? "bg-foreground border-foreground"
            : isSelected
              ? "bg-secondary border-foreground"
              : isDue || isConnectedNeighbor
                ? "bg-card border-foreground"
                : "bg-card border-border"
        }`}
      >
        {role === "hub" ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 3,
              left: 3,
              right: 3,
              bottom: 3,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: isMastered
                ? "rgba(0,0,0,0.18)"
                : "rgba(255,255,255,0.12)",
            }}
          />
        ) : null}

        <View className="flex-row items-center justify-center gap-1.5 max-w-full px-1">
          {isMastered ? (
            <Check size={12} color="#000000" strokeWidth={3} />
          ) : role === "cli" ? (
            <Text
              style={{ fontFamily: "monospace" }}
              className="text-[10px] font-bold text-muted-foreground"
            >
              {">_"}
            </Text>
          ) : (
            renderTopicIconByKind(iconKind, iconColor)
          )}
          <Text
            numberOfLines={2}
            className={`text-[11px] font-semibold text-center leading-4 shrink ${
              isMastered ? "text-background" : "text-foreground"
            }`}
          >
            {title}
          </Text>
        </View>
      </Pressable>

      {outDegree > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: -4,
            left: width / 2 - 4,
            width: 8,
            height: 8,
            borderRadius: 4,
            zIndex: 5,
          }}
          className={
            isMastered || isSelected || isConnectedNeighbor
              ? "bg-foreground border border-background"
              : "bg-background border border-foreground/60"
          }
        />
      ) : null}
    </View>
  );
});

export function JourneyScreen({
  concepts,
  conceptLinks,
  folderNames,
  hasAiKey,
  onOpenLesson,
  onStartFeynman,
}: JourneyScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: screenHeight } = useWindowDimensions();

  const defaultFolder = useMemo(
    () => pickDefaultJourneyFolder(concepts, folderNames, 30),
    [concepts, folderNames]
  );

  const hasUserPickedFolderRef = useRef(false);
  const [selectedFolder, setSelectedFolder] = useState<string>(defaultFolder);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [canvasWidth, setCanvasWidth] = useState(() =>
    Math.max(260, Math.round(windowWidth) - 40)
  );

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const canvasTopYRef = useRef(260);
  const [viewportHeight, setViewportHeight] = useState(() =>
    Math.max(360, Math.round(screenHeight * 0.72))
  );
  const [scrollBucketY, setScrollBucketY] = useState(0);

  const [aiEdges, setAiEdges] = useState<JourneyEdge[] | null>(null);
  const [aiSourceLabel, setAiSourceLabel] = useState<string | null>(null);
  const [organizingAi, setOrganizingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Sync default folder until the user manually taps a folder chip (or if selected folder is deleted)
  useEffect(() => {
    if (!hasUserPickedFolderRef.current) {
      setSelectedFolder(defaultFolder);
      setScrollBucketY(0);
    } else if (
      selectedFolder !== "ALL" &&
      !scopeOptions.some((opt) => opt.value === selectedFolder)
    ) {
      setSelectedFolder(defaultFolder);
      setScrollBucketY(0);
    }
  }, [defaultFolder, folderNames, selectedFolder]);

  const scopeOptions = useMemo(
    () => buildFolderScopeOptions(folderNames),
    [folderNames]
  );

  const visibleConcepts = useMemo(() => {
    if (selectedFolder === "ALL") return concepts;
    return concepts.filter((c) => matchesFolderScope(c.category, selectedFolder));
  }, [concepts, selectedFolder]);

  const signature = useMemo(
    () => computeJourneyGraphSignature(visibleConcepts),
    [visibleConcepts]
  );

  // Load cached AI graph for this folder/scope if present
  useEffect(() => {
    let cancelled = false;
    setAiEdges(null);
    setAiSourceLabel(null);
    setAiError(null);
    void getCachedJourneyGraph(selectedFolder, signature).then((cached) => {
      if (cancelled || !cached) return;
      setAiEdges(cached.edges);
      setAiSourceLabel(cached.providerLabel);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedFolder, signature]);

  // Skip offline tokenization/index build whenever SQLite AI cache is already loaded
  const offlineEdges = useMemo(() => {
    if (aiEdges !== null) return [];
    return buildOfflineJourneyEdges(visibleConcepts, selectedFolder);
  }, [aiEdges, visibleConcepts, selectedFolder]);

  const visibleIdSet = useMemo(
    () => new Set(visibleConcepts.map((c) => c.id)),
    [visibleConcepts]
  );

  const manualScopedLinks = useMemo(
    () =>
      conceptLinks.filter(
        (lnk) =>
          visibleIdSet.has(lnk.sourceId) && visibleIdSet.has(lnk.targetId)
      ),
    [conceptLinks, visibleIdSet]
  );

  const manualLinkKey = useMemo(
    () =>
      manualScopedLinks
        .map((l) => `${l.sourceId}->${l.targetId}:${l.relation}`)
        .join("|"),
    [manualScopedLinks]
  );

  const activeEdges = useMemo(
    () =>
      mergePinnedAndAutoJourneyEdges(
        manualScopedLinks,
        aiEdges ?? offlineEdges,
        visibleIdSet
      ),
    [manualScopedLinks, aiEdges, offlineEdges, visibleIdSet]
  );

  const layout = useMemo(() => {
    const modeTag = aiEdges !== null ? `ai:${aiSourceLabel ?? "1"}` : "offline";
    const key = `${selectedFolder}|${signature}|${manualLinkKey}|${modeTag}|${canvasWidth}`;
    return getOrBuildLayout(key, visibleConcepts, activeEdges, canvasWidth);
  }, [
    selectedFolder,
    signature,
    manualLinkKey,
    aiEdges,
    aiSourceLabel,
    canvasWidth,
    visibleConcepts,
    activeEdges,
  ]);

  const positionedNodeById = useMemo(() => {
    const map = new Map<string, (typeof layout.nodes)[number]>();
    for (let i = 0; i < layout.nodes.length; i++) {
      map.set(layout.nodes[i].id, layout.nodes[i]);
    }
    return map;
  }, [layout.nodes]);

  const { conceptById, nodeMetaById } = useMemo(() => {
    const cMap = new Map<string, ConceptWithProgress>();
    const metaMap = new Map<
      string,
      { state: NodeState; hasCliBlock: boolean }
    >();
    for (let i = 0; i < visibleConcepts.length; i++) {
      const c = visibleConcepts[i];
      cMap.set(c.id, c);
      let hasCliBlock = false;
      for (let b = 0; b < c.blocks.length; b++) {
        const t = c.blocks[b].type;
        if (t === "command_builder" || t === "terminal_sim") {
          hasCliBlock = true;
          break;
        }
      }
      metaMap.set(c.id, { state: getNodeState(c), hasCliBlock });
    }
    return { conceptById: cMap, nodeMetaById: metaMap };
  }, [visibleConcepts]);

  const { inDegreeMap, outDegreeMap } = useMemo(() => {
    const inMap = new Map<string, number>();
    const outMap = new Map<string, number>();
    for (let i = 0; i < activeEdges.length; i++) {
      const e = activeEdges[i];
      inMap.set(e.to, (inMap.get(e.to) ?? 0) + 1);
      outMap.set(e.from, (outMap.get(e.from) ?? 0) + 1);
    }
    return { inDegreeMap: inMap, outDegreeMap: outMap };
  }, [activeEdges]);

  const stats = useMemo(() => {
    let mastered = 0;
    let due = 0;
    for (const meta of nodeMetaById.values()) {
      if (meta.state === "mastered") mastered += 1;
      else if (meta.state === "due") due += 1;
    }
    const total = visibleConcepts.length;
    const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { mastered, due, total, percent };
  }, [nodeMetaById, visibleConcepts.length]);

  const activeConcept = useMemo(
    () => visibleConcepts.find((c) => c.slug === activeSlug) ?? null,
    [visibleConcepts, activeSlug]
  );

  // Only drive Reanimated dashOffset while a node is actively tapped
  const dashOffset = useSharedValue(16);
  const hasActiveSelection = activeConcept !== null;
  useEffect(() => {
    if (!hasActiveSelection) {
      cancelAnimation(dashOffset);
      dashOffset.value = 16;
      return;
    }
    dashOffset.value = 16;
    dashOffset.value = withRepeat(
      withTiming(0, { duration: 900, easing: Easing.linear }),
      -1,
      false
    );
    return () => {
      cancelAnimation(dashOffset);
    };
  }, [hasActiveSelection, dashOffset]);

  const connectedNeighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeConcept) return set;
    for (let i = 0; i < activeEdges.length; i++) {
      const e = activeEdges[i];
      if (e.from === activeConcept.id) set.add(e.to);
      else if (e.to === activeConcept.id) set.add(e.from);
    }
    return set;
  }, [activeConcept, activeEdges]);

  // Search/jump matches across visibleConcepts
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matches: ConceptWithProgress[] = [];
    for (let i = 0; i < visibleConcepts.length; i++) {
      const c = visibleConcepts[i];
      if (
        c.title.toLowerCase().includes(q) ||
        c.tagline.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      ) {
        matches.push(c);
        if (matches.length >= 6) break;
      }
    }
    return matches;
  }, [searchQuery, visibleConcepts]);

  // Windowed viewport slice: mount only nodes & wires intersecting the visible scroll bucket + overscan
  const totalCanvasHeight = Math.max(180, layout.totalHeight);
  const { svgWindowTop, svgWindowHeight, visibleSlice } = useMemo(() => {
    const canvasScrollY = Math.max(0, scrollBucketY - canvasTopYRef.current);
    const rawTop = Math.max(0, canvasScrollY - VIEWPORT_OVERSCAN_PX);
    const snappedTop =
      Math.floor(rawTop / GRID_STEP_PX) * GRID_STEP_PX;
    const rawBottom = Math.min(
      totalCanvasHeight,
      canvasScrollY + viewportHeight + VIEWPORT_OVERSCAN_PX
    );
    const pinnedIds =
      activeConcept !== null
        ? new Set<string>([activeConcept.id, ...connectedNeighborIds])
        : undefined;
    const slice = filterLayoutViewport(
      layout,
      snappedTop,
      rawBottom,
      pinnedIds
    );
    return {
      svgWindowTop: snappedTop,
      svgWindowHeight: Math.max(180, rawBottom - snappedTop),
      visibleSlice: slice,
    };
  }, [
    scrollBucketY,
    totalCanvasHeight,
    viewportHeight,
    layout,
    activeConcept,
    connectedNeighborIds,
  ]);

  const handleSelectFolder = useCallback((folder: string) => {
    hasUserPickedFolderRef.current = true;
    setSelectedFolder(folder);
    setActiveSlug(null);
    setScrollBucketY(0);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  const handleSelectNode = useCallback((slug: string) => {
    setActiveSlug((prev) => (prev === slug ? null : slug));
  }, []);

  const handleJumpToConcept = useCallback(
    (concept: ConceptWithProgress) => {
      Keyboard.dismiss();
      setActiveSlug(concept.slug);
      setSearchQuery("");
      const targetNode = positionedNodeById.get(concept.id);
      if (targetNode) {
        const destY = Math.max(
          0,
          Math.round(canvasTopYRef.current + targetNode.y - 110)
        );
        const bucket =
          Math.floor(destY / SCROLL_BUCKET_PX) * SCROLL_BUCKET_PX;
        setScrollBucketY(bucket);
        scrollViewRef.current?.scrollTo({ y: destY, animated: true });
      }
    },
    [positionedNodeById]
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, e.nativeEvent.contentOffset.y);
      const nextBucket = Math.floor(y / SCROLL_BUCKET_PX) * SCROLL_BUCKET_PX;
      setScrollBucketY((prev) =>
        Math.abs(nextBucket - prev) >= SCROLL_BUCKET_PX ? nextBucket : prev
      );
    },
    []
  );

  const handleScrollViewLayout = useCallback((e: LayoutChangeEvent) => {
    const nextH = Math.round(e.nativeEvent.layout.height);
    if (nextH > 100) {
      setViewportHeight((prev) =>
        Math.abs(nextH - prev) > 12 ? nextH : prev
      );
    }
  }, []);

  const handleCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const nextW = Math.round(e.nativeEvent.layout.width);
    const nextTop = Math.round(e.nativeEvent.layout.y);
    canvasTopYRef.current = nextTop;
    if (nextW > 0) {
      setCanvasWidth((prev) => (Math.abs(nextW - prev) > 2 ? nextW : prev));
    }
  }, []);

  const handleOrganizeWithAi = async () => {
    if (visibleConcepts.length < 2 || organizingAi) return;
    setOrganizingAi(true);
    setAiError(null);
    try {
      const result = await generateJourneyGraphWithAi({
        scopeLabel:
          selectedFolder === "ALL"
            ? "All Folders"
            : getScopeDisplayLabel(selectedFolder),
        existingEdges: aiEdges ?? undefined,
        concepts: visibleConcepts.map((c) => ({
          id: c.id,
          title: c.title,
          category: c.category,
          tagline: c.tagline,
        })),
      });
      if (result.edges.length === 0) {
        setAiError("AI returned no connections — keeping offline layout.");
        return;
      }
      const label = result.usedFallback
        ? `${result.providerLabel} (fallback)`
        : result.providerLabel;
      await saveCachedJourneyGraph(
        selectedFolder,
        signature,
        result.edges,
        label
      );
      setAiEdges(result.edges);
      setAiSourceLabel(label);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Could not organize graph with AI."
      );
    } finally {
      setOrganizingAi(false);
    }
  };

  const dockBottomOffset = Math.max(insets.bottom, 12) + 74;

  return (
    <View className="flex-1 bg-transparent">
      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        onLayout={handleScrollViewLayout}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          paddingBottom: activeConcept ? 260 : 130,
        }}
      >
        <View className="flex-row flex-wrap items-center justify-between gap-2 mb-4">
          <View className="flex-1 min-w-0">
            <Text variant="h2" className="text-foreground">
              Journey
            </Text>
            <Text variant="muted" className="mt-0.5">
              {aiSourceLabel
                ? `Mapped by ${aiSourceLabel}${manualScopedLinks.length > 0 ? ` · ${manualScopedLinks.length} manual link${manualScopedLinks.length === 1 ? "" : "s"}` : ""}`
                : manualScopedLinks.length > 0
                  ? `${manualScopedLinks.length} manual link${manualScopedLinks.length === 1 ? "" : "s"} + offline auto-map`
                  : "Auto-mapped offline from your lessons"}
            </Text>
          </View>
          {hasAiKey && visibleConcepts.length >= 2 ? (
            <Button
              variant="outline"
              size="sm"
              loading={organizingAi}
              icon={<Sparkles size={13} color="#FFFFFF" />}
              onPress={() => void handleOrganizeWithAi()}
            >
              {aiSourceLabel ? "Re-map AI" : "Organize with AI"}
            </Button>
          ) : null}
        </View>

        {aiError ? (
          <View className="rounded-xl bg-foreground p-3 mb-4 border border-foreground">
            <Text className="text-xs font-medium text-background leading-5">
              {aiError}
            </Text>
          </View>
        ) : null}

        {/* Mastery Summary Strip */}
        <Card className="p-3.5 mb-4 border-border bg-card gap-2.5">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text
              style={{ fontFamily: "monospace" }}
              className="text-xs font-semibold uppercase tracking-wider text-foreground"
            >
              {`${stats.mastered}/${stats.total} MASTERED · ${stats.percent}%`}
            </Text>
            {stats.due > 0 ? (
              <Badge variant="default">{`${stats.due} DUE`}</Badge>
            ) : (
              <Badge variant="outline">ON TRACK</Badge>
            )}
          </View>
          <View className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
            <View
              className="h-full bg-foreground rounded-full"
              style={{ width: `${stats.percent}%` }}
            />
          </View>
        </Card>

        {/* Folder Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
        >
          <Pressable
            onPress={() => handleSelectFolder("ALL")}
            className={`rounded-full border px-3.5 py-2 ${
              selectedFolder === "ALL"
                ? "border-foreground bg-foreground"
                : "border-border bg-card"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                selectedFolder === "ALL"
                  ? "text-background"
                  : "text-foreground"
              }`}
            >
              {`All Folders (${concepts.length})`}
            </Text>
          </Pressable>
          {scopeOptions.map((opt) => {
            const active = selectedFolder === opt.value;
            return (
              <Pressable
                key={`jf-${opt.value}`}
                onPress={() => handleSelectFolder(opt.value)}
                className={`rounded-full border px-3.5 py-2 ${
                  active
                    ? "border-foreground bg-foreground"
                    : "border-border bg-card"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? "text-background" : "text-foreground"
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Quick Search / Jump-to-Lesson */}
        {visibleConcepts.length >= 2 ? (
          <View className="mb-3.5 gap-2">
            <Input
              size="sm"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                selectedFolder === "ALL"
                  ? `Jump to any of ${visibleConcepts.length} lessons...`
                  : `Jump to lesson in ${selectedFolder}...`
              }
              leadingIcon={<Search size={14} color="#71717A" />}
              trailingIcon={
                searchQuery.length > 0 ? (
                  <Pressable
                    onPress={() => setSearchQuery("")}
                    hitSlop={8}
                    accessibilityLabel="Clear search"
                  >
                    <X size={14} color="#A1A1AA" />
                  </Pressable>
                ) : undefined
              }
              className="border-border bg-card"
            />
            {searchQuery.trim().length > 0 ? (
              <Card className="p-2 border-border bg-card gap-1">
                {searchResults.length === 0 ? (
                  <Text className="text-xs text-muted-foreground px-2 py-1.5">
                    No matching lesson in this view.
                  </Text>
                ) : (
                  searchResults.map((match) => (
                    <Pressable
                      key={`jsr-${match.id}`}
                      onPress={() => handleJumpToConcept(match)}
                      className="flex-row items-center justify-between gap-2 rounded-lg px-2.5 py-2 active:bg-secondary"
                    >
                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          className="text-xs font-semibold text-foreground"
                        >
                          {match.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-[10px] text-muted-foreground"
                        >
                          {match.category}
                        </Text>
                      </View>
                      <Text
                        style={{ fontFamily: "monospace" }}
                        className="text-[10px] font-semibold uppercase text-foreground"
                      >
                        Jump
                      </Text>
                    </Pressable>
                  ))
                )}
              </Card>
            ) : null}
          </View>
        ) : null}

        {/* Virtualized React Flow Branching DAG Canvas */}
        {visibleConcepts.length === 0 ? (
          <Card className="p-6 border-border bg-card items-center gap-2">
            <Text className="text-base font-semibold text-foreground">
              No lessons here yet
            </Text>
            <Text variant="muted" className="text-center">
              Tap + below to add your first lesson.
            </Text>
          </Card>
        ) : (
          <View
            onLayout={handleCanvasLayout}
            style={{ height: totalCanvasHeight }}
            className="relative rounded-xl border border-border bg-background/90 overflow-hidden"
          >
            {/* Windowed Viewport SVG (avoids multi-thousand-pixel bitmap allocation) */}
            <Svg
              width={canvasWidth}
              height={svgWindowHeight}
              pointerEvents="none"
              style={{ position: "absolute", top: svgWindowTop, left: 0 }}
            >
              <Defs>
                <Pattern
                  id="journey-dot-grid"
                  width={GRID_STEP_PX}
                  height={GRID_STEP_PX}
                  patternUnits="userSpaceOnUse"
                >
                  <Circle
                    cx="2"
                    cy="2"
                    r="1"
                    fill="#FFFFFF"
                    fillOpacity={0.14}
                  />
                </Pattern>
              </Defs>
              <Rect
                x="0"
                y="0"
                width={canvasWidth}
                height={svgWindowHeight}
                fill="url(#journey-dot-grid)"
              />

              <G transform={`translate(0, ${-svgWindowTop})`}>
                {visibleSlice.edges.map((edge, idx) => {
                  const fromMeta = nodeMetaById.get(edge.from);
                  const toMeta = nodeMetaById.get(edge.to);
                  const fromMastered = fromMeta?.state === "mastered";
                  const toMastered = toMeta?.state === "mastered";

                  const isConnectedToSelection =
                    activeConcept !== null &&
                    (edge.from === activeConcept.id ||
                      edge.to === activeConcept.id);

                  const highlighted =
                    activeConcept !== null
                      ? isConnectedToSelection
                      : fromMastered || toMastered;
                  const dimmed =
                    activeConcept !== null && !isConnectedToSelection;

                  const x1 = edge.fromNode.x + edge.fromNode.width / 2;
                  const y1 = edge.fromNode.y + edge.fromNode.height;
                  const x2 = edge.toNode.x + edge.toNode.width / 2;
                  const y2 = edge.toNode.y;
                  const midY = (y1 + y2) / 2;
                  const d = `M ${x1} ${y1} C ${x1} ${midY} ${x2} ${midY} ${x2} ${y2 - 5}`;

                  if (isConnectedToSelection) {
                    return (
                      <AnimatedJourneyEdge
                        key={`je-a-${edge.from}-${edge.to}-${idx}`}
                        d={d}
                        arrowX={x2}
                        arrowY={y2}
                        dashOffset={dashOffset}
                      />
                    );
                  }

                  return (
                    <StaticJourneyEdge
                      key={`je-s-${edge.from}-${edge.to}-${idx}`}
                      d={d}
                      arrowX={x2}
                      arrowY={y2}
                      highlighted={highlighted}
                      dimmed={dimmed}
                    />
                  );
                })}
              </G>
            </Svg>

            {/* Windowed Memoized React Flow Nodes */}
            {visibleSlice.nodes.map((node) => {
              const concept = conceptById.get(node.id);
              const meta = nodeMetaById.get(node.id);
              if (!concept || !meta) return null;

              const isSelected = activeSlug === concept.slug;
              const isConnectedNeighbor = connectedNeighborIds.has(concept.id);
              const isDimmed =
                activeConcept !== null && !isSelected && !isConnectedNeighbor;

              const inDegree = inDegreeMap.get(node.id) ?? 0;
              const outDegree = outDegreeMap.get(node.id) ?? 0;
              const role: NodeRole =
                inDegree === 0
                  ? "root"
                  : inDegree >= 2 || outDegree >= 2
                    ? "hub"
                    : meta.hasCliBlock
                      ? "cli"
                      : "standard";

              const iconKind = resolveTopicIconKind(concept, role);

              return (
                <JourneyNodeCard
                  key={node.id}
                  slug={concept.slug}
                  title={concept.title}
                  x={node.x}
                  y={node.y}
                  width={node.width}
                  height={node.height}
                  role={role}
                  iconKind={iconKind}
                  state={meta.state}
                  inDegree={inDegree}
                  outDegree={outDegree}
                  isSelected={isSelected}
                  isConnectedNeighbor={isConnectedNeighbor}
                  isDimmed={isDimmed}
                  onSelect={handleSelectNode}
                />
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom Preview Dock (zero layout jump, accessible anywhere on tall graphs) */}
      {activeConcept ? (
        <Animated.View
          entering={FadeInDown.duration(150)}
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: dockBottomOffset,
            zIndex: 40,
            elevation: 8,
            shadowColor: "#000000",
            shadowOpacity: 0.45,
            shadowRadius: 14,
          }}
          className="rounded-2xl bg-foreground p-4 border border-foreground gap-3"
        >
          <View className="flex-row items-center justify-between gap-2">
            <Text
              numberOfLines={1}
              style={{ fontFamily: "monospace" }}
              className="text-[10px] font-bold uppercase tracking-widest text-background/65 flex-1"
            >
              {`${activeConcept.category} · ${getNodeState(activeConcept).toUpperCase()}`}
            </Text>
            <Pressable
              onPress={() => setActiveSlug(null)}
              hitSlop={10}
              accessibilityLabel="Close lesson preview"
            >
              <Text className="text-xs font-semibold text-background/75">
                Close
              </Text>
            </Pressable>
          </View>
          <View className="gap-1">
            <Text
              numberOfLines={2}
              className="text-base font-extrabold text-background"
            >
              {activeConcept.title}
            </Text>
            <Text
              numberOfLines={2}
              className="text-xs text-background/75 leading-4"
            >
              {activeConcept.tagline}
            </Text>
            {formatMissedRolloverLabel(activeConcept.nextReviewAt) ? (
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[10px] font-semibold uppercase tracking-wide text-background/85 mt-0.5"
              >
                {formatMissedRolloverLabel(activeConcept.nextReviewAt)}
              </Text>
            ) : null}
          </View>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => onOpenLesson(activeConcept.slug)}
              className="flex-1 rounded-lg bg-background py-2.5 px-3 flex-row items-center justify-center gap-1.5 active:opacity-80"
            >
              <Text className="text-xs font-semibold text-foreground">
                Open Lesson
              </Text>
              <ArrowRight size={13} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => onStartFeynman(activeConcept.slug)}
              className="flex-1 rounded-lg border border-background/25 py-2.5 px-3 flex-row items-center justify-center gap-1.5 active:opacity-75"
            >
              <Brain size={13} color="#000000" />
              <Text className="text-xs font-semibold text-background">
                Feynman
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
