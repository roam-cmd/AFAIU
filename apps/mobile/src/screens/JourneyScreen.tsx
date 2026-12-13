import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, Polygon, Rect } from "react-native-svg";
import Animated, {
  Easing,
  FadeInDown,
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
  Shield,
  Sparkles,
  Terminal,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import {
  buildSmartLayers,
  computeCanvasLayout,
  type CanvasNode,
} from "@/components/visuals/flowLayout";
import {
  getCachedJourneyGraph,
  saveCachedJourneyGraph,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import type { ConceptLink } from "@/schemas/lesson";
import { generateJourneyGraphWithAi } from "@/services/aiLessonService";
import { isReviewDue } from "@/services/feynmanEngine";
import {
  buildOfflineJourneyEdges,
  computeJourneyGraphSignature,
  mergePinnedAndAutoJourneyEdges,
  type JourneyEdge,
} from "@/services/journeyGraph";

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface JourneyScreenProps {
  concepts: ConceptWithProgress[];
  conceptLinks: ConceptLink[];
  folderNames: string[];
  hasAiKey: boolean;
  onOpenLesson: (slug: string) => void;
  onStartFeynman: (slug: string) => void;
}

type NodeState = "mastered" | "due" | "new";

function getNodeState(concept: ConceptWithProgress): NodeState {
  if (isReviewDue(concept.nextReviewAt)) return "due";
  if (concept.completedAt !== null) return "mastered";
  return "new";
}

const JourneyEdgePath = React.memo(function JourneyEdgePath({
  d,
  arrowX,
  arrowY,
  lit,
  dimmed,
  dashOffset,
}: {
  d: string;
  arrowX: number;
  arrowY: number;
  lit: boolean;
  dimmed: boolean;
  dashOffset: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  if (!lit) {
    return (
      <>
        <Path
          d={d}
          stroke="#71717A"
          strokeWidth={1.2}
          strokeOpacity={dimmed ? 0.16 : 0.35}
          fill="none"
        />
        <Polygon
          points={`${arrowX - 3.5},${arrowY - 6} ${arrowX + 3.5},${arrowY - 6} ${arrowX},${arrowY - 1}`}
          fill="#71717A"
          fillOpacity={dimmed ? 0.18 : 0.38}
        />
      </>
    );
  }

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

function renderTopicIcon(
  concept: ConceptWithProgress,
  role: "root" | "hub" | "cli" | "standard",
  color: string
) {
  const text = `${concept.title} ${concept.category}`.toLowerCase();
  if (role === "root") return <Compass size={12} color={color} />;
  if (role === "hub") return <GitFork size={12} color={color} />;
  if (text.includes("ssh") || text.includes("key")) {
    return <KeyRound size={12} color={color} />;
  }
  if (text.includes("firewall") || text.includes("ufw") || text.includes("permission") || text.includes("chmod")) {
    return <Shield size={12} color={color} />;
  }
  if (text.includes("cloud") || text.includes("docker") || text.includes("deploy")) {
    return <Cloud size={12} color={color} />;
  }
  if (role === "cli") return <Terminal size={12} color={color} />;
  return <Layers size={12} color={color} />;
}

export function JourneyScreen({
  concepts,
  conceptLinks,
  folderNames,
  hasAiKey,
  onOpenLesson,
  onStartFeynman,
}: JourneyScreenProps) {
  const [selectedFolder, setSelectedFolder] = useState<string>("ALL");
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(320);

  const [aiEdges, setAiEdges] = useState<JourneyEdge[] | null>(null);
  const [aiSourceLabel, setAiSourceLabel] = useState<string | null>(null);
  const [organizingAi, setOrganizingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const dashOffset = useSharedValue(16);
  useEffect(() => {
    dashOffset.value = withRepeat(
      withTiming(0, { duration: 900, easing: Easing.linear }),
      -1,
      false
    );
  }, [dashOffset]);

  const visibleConcepts = useMemo(() => {
    if (selectedFolder === "ALL") return concepts;
    return concepts.filter((c) => c.category === selectedFolder);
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

  const offlineEdges = useMemo(
    () => buildOfflineJourneyEdges(visibleConcepts, selectedFolder),
    [visibleConcepts, selectedFolder]
  );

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

  const activeEdges = useMemo(
    () =>
      mergePinnedAndAutoJourneyEdges(
        manualScopedLinks,
        aiEdges ?? offlineEdges,
        visibleIdSet
      ),
    [manualScopedLinks, aiEdges, offlineEdges, visibleIdSet]
  );

  const conceptById = useMemo(() => {
    const map = new Map<string, ConceptWithProgress>();
    for (const c of visibleConcepts) map.set(c.id, c);
    return map;
  }, [visibleConcepts]);

  const { inDegreeMap, outDegreeMap } = useMemo(() => {
    const inMap = new Map<string, number>();
    const outMap = new Map<string, number>();
    for (const e of activeEdges) {
      inMap.set(e.to, (inMap.get(e.to) ?? 0) + 1);
      outMap.set(e.from, (outMap.get(e.from) ?? 0) + 1);
    }
    return { inDegreeMap: inMap, outDegreeMap: outMap };
  }, [activeEdges]);

  const layout = useMemo(() => {
    const nodes: CanvasNode[] = visibleConcepts.map((c) => ({
      id: c.id,
      title: c.title,
      subtitle: c.category,
    }));
    const layers = buildSmartLayers(nodes, activeEdges);
    return computeCanvasLayout(layers, activeEdges, canvasWidth);
  }, [visibleConcepts, activeEdges, canvasWidth]);

  const stats = useMemo(() => {
    let mastered = 0;
    let due = 0;
    for (const c of visibleConcepts) {
      const s = getNodeState(c);
      if (s === "mastered") mastered += 1;
      else if (s === "due") due += 1;
    }
    const total = visibleConcepts.length;
    const percent = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { mastered, due, total, percent };
  }, [visibleConcepts]);

  const activeConcept = useMemo(
    () => visibleConcepts.find((c) => c.slug === activeSlug) ?? null,
    [visibleConcepts, activeSlug]
  );

  const connectedNeighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeConcept) return set;
    for (const e of activeEdges) {
      if (e.from === activeConcept.id) set.add(e.to);
      else if (e.to === activeConcept.id) set.add(e.from);
    }
    return set;
  }, [activeConcept, activeEdges]);

  const handleOrganizeWithAi = async () => {
    if (visibleConcepts.length < 2 || organizingAi) return;
    setOrganizingAi(true);
    setAiError(null);
    try {
      const result = await generateJourneyGraphWithAi({
        scopeLabel:
          selectedFolder === "ALL" ? "All Folders" : selectedFolder,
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

  const handleCanvasLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.round(e.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - canvasWidth) > 2) {
      setCanvasWidth(nextW);
    }
  };

  return (
    <View className="flex-1 bg-transparent">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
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
          contentContainerStyle={{ gap: 8, paddingBottom: 14 }}
        >
          <Pressable
            onPress={() => {
              setSelectedFolder("ALL");
              setActiveSlug(null);
            }}
            className={`rounded-full border px-3.5 py-2 ${selectedFolder === "ALL"
                ? "border-foreground bg-foreground"
                : "border-border bg-card"
              }`}
          >
            <Text
              className={`text-xs font-semibold ${selectedFolder === "ALL" ? "text-background" : "text-foreground"
                }`}
            >
              All Folders
            </Text>
          </Pressable>
          {folderNames.map((name) => {
            const active = selectedFolder === name;
            return (
              <Pressable
                key={`jf-${name}`}
                onPress={() => {
                  setSelectedFolder(name);
                  setActiveSlug(null);
                }}
                className={`rounded-full border px-3.5 py-2 ${active
                    ? "border-foreground bg-foreground"
                    : "border-border bg-card"
                  }`}
              >
                <Text
                  className={`text-xs font-semibold ${active ? "text-background" : "text-foreground"
                    }`}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Inline White Preview Card when a Node is Tapped (Zero Modal) */}
        {activeConcept ? (
          <Animated.View
            entering={FadeInDown.duration(160)}
            className="rounded-xl bg-foreground p-4 mb-4 border border-foreground gap-3"
          >
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[10px] font-bold uppercase tracking-widest text-background/65"
              >
                {`${activeConcept.category} · ${getNodeState(activeConcept).toUpperCase()}`}
              </Text>
              <Pressable onPress={() => setActiveSlug(null)}>
                <Text className="text-xs font-semibold text-background/70">
                  Close
                </Text>
              </Pressable>
            </View>
            <View className="gap-1">
              <Text className="text-base font-extrabold text-background">
                {activeConcept.title}
              </Text>
              <Text className="text-xs text-background/75 leading-5">
                {activeConcept.tagline}
              </Text>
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

        {/* React Flow Branching DAG Canvas */}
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
            style={{ height: Math.max(180, layout.totalHeight) }}
            className="relative rounded-xl border border-border bg-background/90 overflow-hidden"
          >
            {/* Dot Grid + Smooth Cubic Bezier Wires */}
            <Svg
              width={canvasWidth}
              height={Math.max(180, layout.totalHeight)}
              pointerEvents="none"
              style={{ position: "absolute", top: 0, left: 0 }}
            >
              <Defs>
                <Pattern
                  id="journey-dot-grid"
                  width="18"
                  height="18"
                  patternUnits="userSpaceOnUse"
                >
                  <Circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity={0.14} />
                </Pattern>
              </Defs>
              <Rect
                x="0"
                y="0"
                width={canvasWidth}
                height={Math.max(180, layout.totalHeight)}
                fill="url(#journey-dot-grid)"
              />

              {layout.edges.map((edge, idx) => {
                const fromConcept = conceptById.get(edge.from);
                const toConcept = conceptById.get(edge.to);
                const fromMastered =
                  fromConcept !== undefined && getNodeState(fromConcept) === "mastered";
                const toMastered =
                  toConcept !== undefined && getNodeState(toConcept) === "mastered";

                const isConnectedToSelection =
                  activeConcept !== null &&
                  (edge.from === activeConcept.id || edge.to === activeConcept.id);

                const lit =
                  activeConcept !== null
                    ? isConnectedToSelection
                    : fromMastered || toMastered;
                const dimmed = activeConcept !== null && !isConnectedToSelection;

                const x1 = edge.fromNode.x + edge.fromNode.width / 2;
                const y1 = edge.fromNode.y + edge.fromNode.height;
                const x2 = edge.toNode.x + edge.toNode.width / 2;
                const y2 = edge.toNode.y;
                const midY = (y1 + y2) / 2;
                const d = `M ${x1} ${y1} C ${x1} ${midY} ${x2} ${midY} ${x2} ${y2 - 5}`;
                return (
                  <JourneyEdgePath
                    key={`je-${idx}`}
                    d={d}
                    arrowX={x2}
                    arrowY={y2}
                    lit={lit}
                    dimmed={dimmed}
                    dashOffset={dashOffset}
                  />
                );
              })}
            </Svg>

            {/* Interactive React Flow Nodes with Role-Based Shapes & Topic Icons */}
            {layout.nodes.map((node) => {
              const concept = conceptById.get(node.id);
              if (!concept) return null;
              const state = getNodeState(concept);
              const isSelected = activeSlug === concept.slug;
              const isConnectedNeighbor = connectedNeighborIds.has(concept.id);
              const isDimmedBySelection =
                activeConcept !== null && !isSelected && !isConnectedNeighbor;
              const isMastered = state === "mastered";
              const isDue = state === "due";

              const inDegree = inDegreeMap.get(node.id) ?? 0;
              const outDegree = outDegreeMap.get(node.id) ?? 0;
              const hasCliBlock = concept.blocks.some(
                (b) => b.type === "command_builder" || b.type === "terminal_sim"
              );
              const role: "root" | "hub" | "cli" | "standard" =
                inDegree === 0
                  ? "root"
                  : inDegree >= 2 || outDegree >= 2
                    ? "hub"
                    : hasCliBlock
                      ? "cli"
                      : "standard";

              const iconColor = isMastered ? "#000000" : "#A1A1AA";

              return (
                <View
                  key={node.id}
                  style={{
                    position: "absolute",
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                  }}
                >
                  {/* Top Handle Port */}
                  {inDegree > 0 ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: "absolute",
                        top: -4,
                        left: node.width / 2 - 4,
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
                    onPress={() =>
                      setActiveSlug((prev) =>
                        prev === concept.slug ? null : concept.slug
                      )
                    }
                    style={[
                      {
                        width: node.width,
                        height: node.height,
                        borderRadius: role === "root" ? 999 : role === "hub" ? 14 : 10,
                        opacity: isDimmedBySelection ? 0.45 : 1,
                      },
                      isMastered || isSelected
                        ? {
                          shadowColor: "#FFFFFF",
                          shadowOpacity: isSelected ? 0.55 : 0.45,
                          shadowRadius: 12,
                          elevation: 6,
                        }
                        : undefined,
                    ]}
                    className={`border px-2.5 py-1.5 items-center justify-center active:opacity-85 ${isMastered
                        ? "bg-foreground border-foreground"
                        : isSelected
                          ? "bg-secondary border-foreground"
                          : isDue || isConnectedNeighbor
                            ? "bg-card border-foreground"
                            : "bg-card border-border"
                      }`}
                  >
                    {/* Subtle double-border inner ring for Hub/Branching nodes */}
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
                        renderTopicIcon(concept, role, iconColor)
                      )}
                      <Text
                        numberOfLines={2}
                        className={`text-[11px] font-semibold text-center leading-4 shrink ${isMastered ? "text-background" : "text-foreground"
                          }`}
                      >
                        {concept.title}
                      </Text>
                    </View>
                  </Pressable>

                  {/* Bottom Handle Port */}
                  {outDegree > 0 ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: "absolute",
                        bottom: -4,
                        left: node.width / 2 - 4,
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
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
