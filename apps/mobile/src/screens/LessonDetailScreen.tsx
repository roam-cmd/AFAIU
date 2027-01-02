import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Clock,
  Copy,
  FolderInput,
  GitFork,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Unlink,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import { LessonRenderer } from "@/components/lessons/LessonRenderer";
import { MoveToFolderCard } from "@/components/lessons/MoveToFolderCard";
import { SeriesChecklistPreview } from "@/components/lessons/SeriesChecklistPreview";
import { FeynmanHistoryFlow } from "@/components/visuals/FeynmanHistoryFlow";
import { StyleWireframePreview } from "@/components/visuals/StyleWireframePreview";
import {
  listFeynmanAttempts,
  saveCustomConcept,
  saveLessonSeries,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  LESSON_STYLE_PRESETS,
  buildLessonSeriesPromptTemplate,
  extractJsonObject,
  extractJsonPayload,
  normalizeFlexibleLessonJson,
  normalizeFlexibleSeriesJson,
  type AiConversionMode,
  type ConceptLink,
  type FeynmanAttempt,
  type SeriesPartCount,
  type UserImportConcept,
  type UserImportSeries,
} from "@/schemas/lesson";
import {
  buildRedoLessonPrompt,
  refineLessonWithAi,
  splitExistingLessonWithAi,
} from "@/services/aiLessonService";
import { splitExistingConceptOffline } from "@/services/markdownParser";
import { formatStudyDuration } from "@/services/clockEngine";

export type ConnectMode = "prereq" | "next" | "related";

interface LessonDetailScreenProps {
  concept: ConceptWithProgress;
  allConcepts: ConceptWithProgress[];
  conceptLinks: ConceptLink[];
  existingSections: string[];
  hasAiKey: boolean;
  studiedSeconds?: number;
  initialAttemptId?: string | null;
  onOpenSettings?: () => void;
  onBack: () => void;
  onEdit: (concept: ConceptWithProgress) => void;
  onMoveConcept?: (conceptId: string, targetCategory: string) => Promise<void>;
  onStartFocusTimer?: () => void;
  onLessonUpdated: (updated: ConceptWithProgress) => Promise<void>;
  onSeriesSaved?: (
    savedParts: ConceptWithProgress[],
    replacedOriginal: boolean
  ) => Promise<void>;
  onOpenLesson: (slug: string) => void;
  onStartFeynman: (concept: ConceptWithProgress) => void;
  onConnectLesson: (targetConceptId: string, mode: ConnectMode) => Promise<void>;
  onUnlinkLesson: (linkId: string) => Promise<void>;
  onToggleDone: (concept: ConceptWithProgress) => void;
  onDelete: (concept: ConceptWithProgress) => void;
}

export function LessonDetailScreen({
  concept,
  allConcepts,
  conceptLinks,
  existingSections,
  hasAiKey,
  studiedSeconds = 0,
  initialAttemptId = null,
  onOpenSettings,
  onBack,
  onEdit,
  onMoveConcept,
  onStartFocusTimer,
  onLessonUpdated,
  onSeriesSaved,
  onOpenLesson,
  onStartFeynman,
  onConnectLesson,
  onUnlinkLesson,
  onToggleDone,
  onDelete,
}: LessonDetailScreenProps) {
  const isDone = concept.completedAt !== null;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [showMoveCard, setShowMoveCard] = useState(false);
  const [movingLesson, setMovingLesson] = useState(false);
  const [attempts, setAttempts] = useState<FeynmanAttempt[]>([]);

  // Redo Explanation with AI state
  const [showRedoCard, setShowRedoCard] = useState(false);
  const [redoMode, setRedoMode] = useState<AiConversionMode>("enhance");
  const [redoNote, setRedoNote] = useState("");
  const [redoJsonDraft, setRedoJsonDraft] = useState("");
  const [redoBusy, setRedoBusy] = useState(false);
  const [redoCopiedMode, setRedoCopiedMode] = useState<AiConversionMode | null>(null);
  const [redoError, setRedoError] = useState<string | null>(null);
  const [redoNotice, setRedoNotice] = useState<string | null>(null);
  const [pendingRedoConcept, setPendingRedoConcept] = useState<{
    concept: UserImportConcept;
    sourceLabel: string;
  } | null>(null);

  // Split into Smaller Lessons state
  const [showSplitCard, setShowSplitCard] = useState(false);
  const [splitMode, setSplitMode] = useState<AiConversionMode>("enhance");
  const [splitPartCount, setSplitPartCount] = useState<SeriesPartCount>("auto");
  const [splitNote, setSplitNote] = useState("");
  const [splitJsonDraft, setSplitJsonDraft] = useState("");
  const [splitBusy, setSplitBusy] = useState(false);
  const [splitCopied, setSplitCopied] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [splitPreview, setSplitPreview] = useState<{
    series: UserImportSeries;
    sourceLabel: string;
  } | null>(null);

  // Connected Lessons UI state
  const [showConnector, setShowConnector] = useState(false);
  const [connectMode, setConnectMode] = useState<ConnectMode>("next");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedLinkId, setExpandedLinkId] = useState<string | null>(null);
  const [busyLink, setBusyLink] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setShowConnector(false);
    setExpandedLinkId(null);
    setConfirmingDelete(false);
    setShowMoveCard(false);
    setShowRedoCard(false);
    setPendingRedoConcept(null);
    setRedoError(null);
    setRedoNotice(null);
    setShowSplitCard(false);
    setSplitPreview(null);
    setSplitError(null);
    setSplitJsonDraft("");
    void listFeynmanAttempts(concept.id).then((rows) => {
      if (!cancelled) setAttempts(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [concept.id, concept.updatedAt, concept.repetitions]);

  const conceptMap = useMemo(() => {
    const map = new Map<string, ConceptWithProgress>();
    for (const c of allConcepts) map.set(c.id, c);
    return map;
  }, [allConcepts]);

  const connectedItems = useMemo(() => {
    const list: Array<{
      link: ConceptLink;
      other: ConceptWithProgress;
      roleLabel: "PREREQUISITE" | "NEXT LESSON" | "RELATED";
    }> = [];

    for (const lnk of conceptLinks) {
      if (lnk.sourceId === concept.id) {
        const other = conceptMap.get(lnk.targetId);
        if (!other) continue;
        list.push({
          link: lnk,
          other,
          roleLabel: lnk.relation === "related" ? "RELATED" : "NEXT LESSON",
        });
      } else if (lnk.targetId === concept.id) {
        const other = conceptMap.get(lnk.sourceId);
        if (!other) continue;
        list.push({
          link: lnk,
          other,
          roleLabel: lnk.relation === "related" ? "RELATED" : "PREREQUISITE",
        });
      }
    }
    return list;
  }, [conceptLinks, concept.id, conceptMap]);

  const connectedIds = useMemo(
    () => new Set(connectedItems.map((item) => item.other.id)),
    [connectedItems]
  );

  // Identify chained Previous / Next Part neighbors (prefers "Part X/N" series siblings)
  const { prevPartLesson, nextPartLesson } = useMemo(() => {
    const partRe = /^part\s+\d+\s*\/\s*\d+/i;
    const prereqs = connectedItems.filter((i) => i.roleLabel === "PREREQUISITE");
    const nexts = connectedItems.filter((i) => i.roleLabel === "NEXT LESSON");
    const prev =
      prereqs.find((i) => partRe.test(i.other.title))?.other ??
      prereqs[0]?.other ??
      null;
    const next =
      nexts.find((i) => partRe.test(i.other.title))?.other ??
      nexts[0]?.other ??
      null;
    return { prevPartLesson: prev, nextPartLesson: next };
  }, [connectedItems]);

  const handleSplitWithAi = async () => {
    setSplitBusy(true);
    setSplitError(null);
    try {
      const result = await splitExistingLessonWithAi({
        currentLesson: {
          title: concept.title,
          category: concept.category,
          tagline: concept.tagline,
          blocks: concept.blocks,
        },
        existingSections,
        mode: splitMode,
        partCount: splitPartCount,
        instruction: splitNote,
      });
      setSplitPreview({
        series: result.series,
        sourceLabel: result.usedFallback
          ? `${result.providerLabel} (fallback)`
          : result.providerLabel,
      });
    } catch (err) {
      setSplitError(
        err instanceof Error ? err.message : "Could not split lesson with AI."
      );
    } finally {
      setSplitBusy(false);
    }
  };

  const handleCopySplitPrompt = async () => {
    const base = buildLessonSeriesPromptTemplate(
      existingSections,
      splitMode,
      splitPartCount
    );
    const full = `${base}

SPLITTING AN EXISTING LESSON:
Preserve 100% of the concepts, commands, and examples below across the parts.
USER INSTRUCTIONS: ${splitNote.trim() || "Break into logical Feynman-sized parts."}

CURRENT LESSON JSON:
${JSON.stringify({
  title: concept.title,
  category: concept.category,
  tagline: concept.tagline,
  blocks: concept.blocks,
})}`;
    await Clipboard.setStringAsync(full);
    setSplitCopied(true);
    setTimeout(() => setSplitCopied(false), 2000);
  };

  const handleStagePastedSplitJson = async (rawOverride?: string) => {
    setSplitError(null);
    try {
      const raw = rawOverride ?? (await Clipboard.getStringAsync());
      if (!raw.trim()) {
        setSplitError("Clipboard is empty. Copy the Series JSON block first.");
        return;
      }
      const extracted = extractJsonPayload(raw);
      const decoded: unknown = JSON.parse(extracted);
      const parsed = normalizeFlexibleSeriesJson(decoded);
      setSplitPreview({
        series: parsed,
        sourceLabel: "SERIES JSON",
      });
    } catch (err) {
      setSplitError(
        err instanceof Error
          ? err.message
          : "Could not parse pasted Series JSON."
      );
    }
  };

  const handleSplitOffline = () => {
    setSplitError(null);
    try {
      const series = splitExistingConceptOffline(concept, splitPartCount);
      setSplitPreview({
        series,
        sourceLabel: "OFFLINE SPLIT",
      });
    } catch (err) {
      setSplitError(
        err instanceof Error ? err.message : "Could not split lesson offline."
      );
    }
  };

  const handleConfirmSaveSplit = async (payload: {
    category: string;
    lessons: UserImportConcept[];
    replaceOriginal: boolean;
  }) => {
    setSplitBusy(true);
    setSplitError(null);
    try {
      const savedParts = await saveLessonSeries({
        category: payload.category,
        lessons: payload.lessons,
        prefixPartNumbers: true,
        replaceConceptId: payload.replaceOriginal ? concept.id : null,
      });
      setSplitPreview(null);
      setShowSplitCard(false);
      if (onSeriesSaved) {
        await onSeriesSaved(savedParts, payload.replaceOriginal);
      } else if (savedParts[0]) {
        onOpenLesson(savedParts[0].slug);
      }
    } catch (err) {
      setSplitError(
        err instanceof Error ? err.message : "Could not save split lesson parts."
      );
    } finally {
      setSplitBusy(false);
    }
  };

  const candidateLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allConcepts
      .filter((c) => c.id !== concept.id && !connectedIds.has(c.id))
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.tagline.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [allConcepts, concept.id, connectedIds, searchQuery]);

  const handlePickConnection = async (targetId: string) => {
    setBusyLink(true);
    try {
      await onConnectLesson(targetId, connectMode);
      setSearchQuery("");
    } finally {
      setBusyLink(false);
    }
  };

  const handleCopyRedoPrompt = async (modeOverride?: AiConversionMode) => {
    const modeToUse = modeOverride ?? redoMode;
    setRedoMode(modeToUse);
    setRedoError(null);
    const prompt = buildRedoLessonPrompt({
      currentLesson: {
        title: concept.title,
        category: concept.category,
        tagline: concept.tagline,
        blocks: concept.blocks,
      },
      instruction: redoNote.trim(),
      existingSections,
      mode: modeToUse,
    });
    await Clipboard.setStringAsync(prompt);
    setRedoCopiedMode(modeToUse);
    setRedoNotice("Redo prompt copied. Paste it into ChatGPT, Gemini, or Claude.");
    setTimeout(() => {
      setRedoCopiedMode((prev) => (prev === modeToUse ? null : prev));
    }, 2200);
  };

  const handleRedoWithApi = async () => {
    setRedoError(null);
    setRedoNotice(null);
    setRedoBusy(true);
    try {
      const result = await refineLessonWithAi({
        currentLesson: {
          title: concept.title,
          category: concept.category,
          tagline: concept.tagline,
          blocks: concept.blocks,
        },
        instruction: redoNote.trim(),
        existingSections,
        mode: redoMode,
      });
      setPendingRedoConcept({
        concept: result.concept,
        sourceLabel: `Generated via ${result.providerLabel}`,
      });
    } catch (err) {
      setRedoError(
        err instanceof Error
          ? err.message
          : "Could not redo explanation with AI."
      );
    } finally {
      setRedoBusy(false);
    }
  };

  const handleStagePastedRedoJson = async (rawSource?: string) => {
    setRedoError(null);
    setRedoNotice(null);
    try {
      const text = rawSource ?? (redoJsonDraft.trim() || (await Clipboard.getStringAsync()));
      if (!text.trim()) {
        setRedoError("Clipboard is empty. Copy the updated JSON from your AI chat first.");
        return;
      }
      setRedoJsonDraft(text);
      const decoded: unknown = JSON.parse(extractJsonObject(text));
      const parsed = normalizeFlexibleLessonJson(decoded);
      setPendingRedoConcept({
        concept: parsed,
        sourceLabel: `Parsed "${parsed.title}" (${parsed.blocks.length} block${parsed.blocks.length === 1 ? "" : "s"})`,
      });
    } catch (err) {
      setRedoError(
        err instanceof Error
          ? err.message
          : "Could not parse updated lesson JSON."
      );
    }
  };

  const handleConfirmApplyRedo = async () => {
    if (!pendingRedoConcept) return;
    setRedoBusy(true);
    setRedoError(null);
    try {
      const next = pendingRedoConcept.concept;
      const saved = await saveCustomConcept({
        slug: concept.slug,
        title: next.title,
        category: concept.category,
        tagline: next.tagline,
        blocks: next.blocks,
      });
      setPendingRedoConcept(null);
      setShowRedoCard(false);
      setRedoJsonDraft("");
      setRedoNotice("Explanation updated.");
      await onLessonUpdated(saved);
    } catch (err) {
      setRedoError(
        err instanceof Error ? err.message : "Failed to save updated explanation."
      );
    } finally {
      setRedoBusy(false);
    }
  };

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={64}
      >
        <View className="relative px-5 pt-4 pb-6 border-b border-border overflow-hidden">
          <View className="flex-row flex-wrap items-center justify-between mb-3 gap-2">
            <Button variant="outline" size="sm" onPress={onBack}>
              Back
            </Button>
            <View className="flex-row items-center gap-1.5">
              {onMoveConcept ? (
                <Button
                  variant={showMoveCard ? "default" : "outline"}
                  size="sm"
                  icon={
                    <FolderInput
                      size={13}
                      color={showMoveCard ? "#000000" : "#FFFFFF"}
                    />
                  }
                  onPress={() => setShowMoveCard((prev) => !prev)}
                >
                  Move
                </Button>
              ) : null}
              {onStartFocusTimer ? (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Clock size={13} color="#FFFFFF" />}
                  onPress={onStartFocusTimer}
                >
                  Focus
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                icon={<Pencil size={13} color="#FFFFFF" />}
                onPress={() => onEdit(concept)}
              >
                Edit
              </Button>
            </View>
          </View>
          {showMoveCard && onMoveConcept ? (
            <View className="mb-3">
              <MoveToFolderCard
                title="Move Lesson To Folder"
                currentCategory={concept.category}
                existingSections={existingSections}
                busy={movingLesson}
                onCancel={() => setShowMoveCard(false)}
                onSelectTarget={async (targetCategory) => {
                  setMovingLesson(true);
                  try {
                    await onMoveConcept(concept.id, targetCategory);
                    setShowMoveCard(false);
                  } finally {
                    setMovingLesson(false);
                  }
                }}
              />
            </View>
          ) : null}
          <View className="flex-row flex-wrap items-center gap-2 mb-3">
            <Badge variant="outline">{concept.category}</Badge>
            {studiedSeconds > 0 ? (
              <Badge variant="outline">
                {`Studied ${formatStudyDuration(studiedSeconds)}`}
              </Badge>
            ) : null}
          </View>
          <Text variant="h2" className="text-foreground">
            {concept.title}
          </Text>
          <Text variant="muted" className="mt-2 leading-6">
            {concept.tagline}
          </Text>
        </View>

        <View className="px-5 pt-5 gap-5">
          <LessonRenderer blocks={concept.blocks} />

          {/* Chained Series Stepper (Previous / Next Part) */}
          {prevPartLesson || nextPartLesson ? (
            <View className="flex-row gap-2.5">
              {prevPartLesson ? (
                <Pressable
                  onPress={() => onOpenLesson(prevPartLesson.slug)}
                  className="flex-1 rounded-xl border border-border bg-card p-3 flex-row items-center gap-2 active:opacity-80"
                >
                  <ArrowLeft size={14} color="#A1A1AA" />
                  <View className="flex-1 min-w-0">
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      Previous Part
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs font-semibold text-foreground"
                    >
                      {prevPartLesson.title}
                    </Text>
                  </View>
                </Pressable>
              ) : (
                <View className="flex-1" />
              )}
              {nextPartLesson ? (
                <Pressable
                  onPress={() => onOpenLesson(nextPartLesson.slug)}
                  className="flex-1 rounded-xl border border-foreground bg-card p-3 flex-row items-center justify-end gap-2 active:opacity-80"
                >
                  <View className="flex-1 min-w-0 items-end">
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      Next Part
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs font-semibold text-foreground"
                    >
                      {nextPartLesson.title}
                    </Text>
                  </View>
                  <ArrowRight size={14} color="#FFFFFF" />
                </Pressable>
              ) : (
                <View className="flex-1" />
              )}
            </View>
          ) : null}

          {/* CONNECTED LESSONS SECTION (syncs with Journey React Flow DAG) */}
          <Card className="p-4 border-border bg-card gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1">
                <GitFork size={14} color="#FFFFFF" />
                <View className="flex-1">
                  <Text className="text-xs font-semibold uppercase tracking-widest text-foreground">
                    {`Connected Lessons (${connectedItems.length})`}
                  </Text>
                  <Text className="text-[11px] text-muted-foreground mt-0.5">
                    Tap a linked lesson for options · syncs onto Journey graph
                  </Text>
                </View>
              </View>
              <Button
                variant={showConnector ? "default" : "outline"}
                size="sm"
                icon={
                  <Plus
                    size={13}
                    color={showConnector ? "#000000" : "#FFFFFF"}
                  />
                }
                onPress={() => setShowConnector((prev) => !prev)}
              >
                {showConnector ? "Done" : "Connect"}
              </Button>
            </View>

            {connectedItems.length === 0 && !showConnector ? (
              <Text className="text-xs text-muted-foreground leading-5">
                No manual connections yet. Tap Connect to wire prerequisites, next lessons, or related topics across folders.
              </Text>
            ) : null}

            {connectedItems.length > 0 ? (
              <View className="gap-2">
                {connectedItems.map(({ link, other, roleLabel }) => {
                  const isExpanded = expandedLinkId === link.id;
                  return (
                    <View
                      key={link.id}
                      className="rounded-xl border border-border bg-background p-3 gap-2.5"
                    >
                      <Pressable
                        onPress={() =>
                          setExpandedLinkId((prev) =>
                            prev === link.id ? null : link.id
                          )
                        }
                        className="flex-row items-center justify-between gap-2"
                      >
                        <View className="flex-1 gap-1">
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <Badge variant="default">{roleLabel}</Badge>
                            <Badge variant="outline">{other.category}</Badge>
                          </View>
                          <Text className="text-sm font-semibold text-foreground mt-0.5">
                            {other.title}
                          </Text>
                        </View>
                        <ArrowRight size={15} color="#A1A1AA" />
                      </Pressable>

                      {isExpanded ? (
                        <Animated.View
                          entering={FadeInDown.duration(140)}
                          className="flex-row flex-wrap gap-2 pt-2 border-t border-border"
                        >
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            onPress={() => onOpenLesson(other.slug)}
                          >
                            Open Lesson
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Brain size={13} color="#FFFFFF" />}
                            onPress={() => onStartFeynman(other)}
                          >
                            Feynman
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyLink}
                            icon={<Unlink size={13} color="#A1A1AA" />}
                            onPress={() => {
                              setBusyLink(true);
                              void onUnlinkLesson(link.id).finally(() =>
                                setBusyLink(false)
                              );
                            }}
                          >
                            Unlink
                          </Button>
                        </Animated.View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}

            {showConnector ? (
              <Animated.View
                entering={FadeInDown.duration(160)}
                className="gap-3 pt-2 border-t border-border"
              >
                <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Connection Type
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {(
                    [
                      ["prereq", "Prerequisite → This"],
                      ["next", "This → Next"],
                      ["related", "Related"],
                    ] as const
                  ).map(([modeKey, label]) => {
                    const active = connectMode === modeKey;
                    return (
                      <Pressable
                        key={modeKey}
                        onPress={() => setConnectMode(modeKey)}
                        className={`rounded-full border px-3 py-1.5 ${
                          active
                            ? "border-foreground bg-foreground"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? "text-background" : "text-foreground"
                          }`}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Input
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search lessons by title or folder..."
                />

                {candidateLessons.length === 0 ? (
                  <Text className="text-xs text-muted-foreground py-1">
                    {allConcepts.length <= 1
                      ? "Add another lesson first to connect them."
                      : "No matching unlinked lessons found."}
                  </Text>
                ) : (
                  <View className="gap-2">
                    {candidateLessons.map((cand) => (
                      <Pressable
                        key={cand.id}
                        disabled={busyLink}
                        onPress={() => void handlePickConnection(cand.id)}
                        className="rounded-lg border border-border bg-background px-3 py-2.5 flex-row items-center justify-between gap-2 active:opacity-80"
                      >
                        <View className="flex-1">
                          <Text className="text-xs font-semibold text-foreground">
                            {cand.title}
                          </Text>
                          <Text className="text-[11px] text-muted-foreground">
                            {cand.category}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1 rounded-md border border-foreground px-2 py-1">
                          <Link2 size={11} color="#FFFFFF" />
                          <Text className="text-[11px] font-semibold text-foreground">
                            Link
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )}
              </Animated.View>
            ) : null}
          </Card>

          {/* FEYNMAN EXPLANATION HISTORY + REACT FLOW PROGRESSION */}
          <Card className="p-4 border-border bg-card gap-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text className="text-xs font-semibold uppercase tracking-widest text-foreground">
                  {`Feynman Explanation History (${attempts.length})`}
                </Text>
                <Text className="text-[11px] text-muted-foreground mt-0.5">
                  Tap any node on the React Flow chain to inspect past dates & AI ratings
                </Text>
              </View>
              {attempts.length > 0 ? (
                <Badge variant="outline">{`${attempts.length} SAVED`}</Badge>
              ) : null}
            </View>

            {attempts.length === 0 ? (
              <Text className="text-xs text-muted-foreground leading-5">
                No Feynman explanations recorded yet. Tap Practice with Feynman below to log your first explanation and AI clarity score.
              </Text>
            ) : (
              <FeynmanHistoryFlow
                attempts={attempts}
                concept={concept}
                hasAiKey={hasAiKey}
                initialSelectedId={initialAttemptId}
                onOpenSettings={onOpenSettings}
                onAttemptUpdated={(updated) => {
                  setAttempts((prev) =>
                    prev.map((a) => (a.id === updated.id ? updated : a))
                  );
                }}
              />
            )}
          </Card>

          {/* PRIMARY LESSON ACTIONS */}
          <View className="mt-1 gap-2.5">
            <Button
              variant="default"
              onPress={() => onStartFeynman(concept)}
            >
              Practice with Feynman
            </Button>
            <Button
              variant="outline"
              onPress={() => onToggleDone(concept)}
            >
              {isDone ? "Completed — Mark Unread" : "Mark Lesson Complete"}
            </Button>
            <Button
              variant="outline"
              icon={<RefreshCw size={14} color="#FFFFFF" />}
              onPress={() => {
                setRedoError(null);
                setRedoNotice(null);
                setPendingRedoConcept(null);
                setShowRedoCard((prev) => !prev);
              }}
            >
              {showRedoCard ? "Close Redo Explanation" : "Redo explanation with AI"}
            </Button>

            {showRedoCard ? (
              <Animated.View entering={FadeInDown.duration(160)}>
                <Card className="p-4 border-border bg-card gap-3">
                  <View className="gap-1">
                    <Text className="text-xs font-semibold uppercase tracking-widest text-foreground">
                      Redo Explanation with AI
                    </Text>
                    <Text className="text-xs text-muted-foreground leading-5">
                      Pick what should change. Your folder, Journey links, and Feynman history stay intact.
                    </Text>
                  </View>

                  <View className="gap-2">
                    <View className="flex-row items-center justify-between">
                      <Text
                        variant="small"
                        className="uppercase tracking-widest text-muted-foreground"
                      >
                        Lesson Style Blueprints
                      </Text>
                      <Text className="text-[11px] text-muted-foreground">
                        Swipe to preview
                      </Text>
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 10, paddingRight: 8 }}
                    >
                      {LESSON_STYLE_PRESETS.map((preset) => {
                        const isSelected = redoMode === preset.id;
                        const isCopied = redoCopiedMode === preset.id;
                        return (
                          <Pressable
                            key={preset.id}
                            onPress={() => setRedoMode(preset.id)}
                            style={{ width: 220 }}
                            className={`rounded-xl border p-3 gap-2.5 ${
                              isSelected
                                ? "border-foreground bg-elevated"
                                : "border-border bg-background"
                            }`}
                          >
                            <View className="flex-row items-center justify-between gap-1.5">
                              <Badge variant={isSelected ? "default" : "outline"}>
                                {preset.badge}
                              </Badge>
                              {isSelected ? (
                                <View className="w-5 h-5 rounded-full bg-foreground items-center justify-center">
                                  <Check size={12} color="#000000" strokeWidth={2.8} />
                                </View>
                              ) : (
                                <View className="w-5 h-5 rounded-full border border-border" />
                              )}
                            </View>

                            <StyleWireframePreview
                              mode={preset.id}
                              active={isSelected}
                            />

                            <View className="gap-0.5">
                              <Text className="text-sm font-bold text-foreground">
                                {preset.title}
                              </Text>
                              <Text
                                numberOfLines={2}
                                className="text-[11px] text-muted-foreground leading-4 min-h-8"
                              >
                                {preset.description}
                              </Text>
                            </View>

                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleCopyRedoPrompt(preset.id);
                              }}
                              className={`flex-row items-center justify-center gap-1.5 rounded-lg border py-2 min-h-9 active:opacity-80 ${
                                isCopied
                                  ? "border-foreground bg-foreground"
                                  : "border-border bg-card"
                              }`}
                            >
                              {isCopied ? (
                                <Check size={12} color="#000000" strokeWidth={2.5} />
                              ) : (
                                <Copy size={12} color="#FFFFFF" />
                              )}
                              <Text
                                className={`text-xs font-semibold ${
                                  isCopied ? "text-background" : "text-foreground"
                                }`}
                              >
                                {isCopied ? "Prompt Copied!" : "Copy Prompt"}
                              </Text>
                            </Pressable>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>

                  <Input
                    value={redoNote}
                    onChangeText={setRedoNote}
                    placeholder="Optional: how would you like this explained?"
                    multiline
                  />

                  {pendingRedoConcept ? (
                    <InlineConfirmCard
                      title="Replace Current Explanation?"
                      message={`${pendingRedoConcept.sourceLabel}. Replace "${concept.title}"? Your folder, connections, and Feynman history will be preserved.`}
                      confirmLabel={redoBusy ? "Saving..." : "Replace Explanation"}
                      cancelLabel="Keep Original"
                      onCancel={() => setPendingRedoConcept(null)}
                      onConfirm={() => void handleConfirmApplyRedo()}
                    />
                  ) : (
                    <View className="gap-2">
                      {hasAiKey ? (
                        <Button
                          variant="default"
                          icon={<Sparkles size={14} color="#000000" />}
                          loading={redoBusy}
                          onPress={() => void handleRedoWithApi()}
                        >
                          Redo with AI
                        </Button>
                      ) : null}

                      <View className="flex-row gap-2">
                        <Button
                          variant={hasAiKey ? "outline" : "default"}
                          size="sm"
                          className="flex-1"
                          icon={
                            <Copy
                              size={13}
                              color={hasAiKey ? "#FFFFFF" : "#000000"}
                            />
                          }
                          onPress={() => void handleCopyRedoPrompt()}
                        >
                          {redoCopiedMode === redoMode
                            ? "Copied Prompt!"
                            : "Copy Redo Prompt"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          disabled={redoBusy}
                          onPress={() => void handleStagePastedRedoJson()}
                        >
                          Paste Updated JSON
                        </Button>
                      </View>

                      <Input
                        value={redoJsonDraft}
                        onChangeText={setRedoJsonDraft}
                        placeholder="Or paste updated lesson JSON here..."
                        multiline
                      />

                      {redoJsonDraft.trim() ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onPress={() =>
                            void handleStagePastedRedoJson(redoJsonDraft)
                          }
                        >
                          Preview & Replace from Box
                        </Button>
                      ) : null}
                    </View>
                  )}

                  {redoNotice ? (
                    <View className="rounded-lg border border-border bg-secondary px-3 py-2">
                      <Text className="text-xs text-foreground leading-5">
                        {redoNotice}
                      </Text>
                    </View>
                  ) : null}

                  {redoError ? (
                    <View className="rounded-lg border border-foreground bg-foreground px-3 py-2">
                      <Text className="text-xs font-medium text-background leading-5">
                        {redoError}
                      </Text>
                    </View>
                  ) : null}
                </Card>
              </Animated.View>
            ) : null}

            <Button
              variant="outline"
              icon={<Scissors size={14} color="#FFFFFF" />}
              onPress={() => {
                setSplitError(null);
                setSplitPreview(null);
                setShowSplitCard((prev) => !prev);
              }}
            >
              {showSplitCard
                ? "Close Split into Series"
                : "Split into Smaller Lessons"}
            </Button>

            {showSplitCard ? (
              <Animated.View entering={FadeInDown.duration(160)}>
                <Card className="p-4 border-border bg-card gap-3">
                  <View className="gap-1">
                    <Text className="text-xs font-semibold uppercase tracking-widest text-foreground">
                      Split into Smaller Lessons
                    </Text>
                    <Text className="text-xs text-muted-foreground leading-5">
                      Break this giant lesson into Feynman-sized parts linked in order (Part 1 → Part 2 → ...).
                    </Text>
                  </View>

                  {splitPreview ? (
                    <SeriesChecklistPreview
                      series={splitPreview.series}
                      sourceLabel={splitPreview.sourceLabel}
                      existingSections={existingSections}
                      defaultSection={concept.category}
                      allowReplaceToggle
                      saving={splitBusy}
                      onCancel={() => setSplitPreview(null)}
                      onConfirmSave={handleConfirmSaveSplit}
                    />
                  ) : (
                    <>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6, alignItems: "center" }}
                      >
                        <Text className="text-[11px] text-muted-foreground mr-1">
                          Parts:
                        </Text>
                        {(["auto", 3, 4, 5, 6, 7, 8] as const).map((cnt) => {
                          const active = splitPartCount === cnt;
                          return (
                            <Pressable
                              key={`dpc-${String(cnt)}`}
                              onPress={() => setSplitPartCount(cnt)}
                              className={`rounded-full border px-3 py-1 ${
                                active
                                  ? "border-foreground bg-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              <Text
                                className={`text-[11px] font-semibold ${
                                  active ? "text-background" : "text-foreground"
                                }`}
                              >
                                {cnt === "auto" ? "Auto (2–10)" : `${cnt} Parts`}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>

                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8, paddingRight: 4 }}
                      >
                        {LESSON_STYLE_PRESETS.map((preset) => {
                          const active = splitMode === preset.id;
                          return (
                            <Pressable
                              key={`sm-${preset.id}`}
                              onPress={() => setSplitMode(preset.id)}
                              className={`rounded-full border px-3 py-1.5 ${
                                active
                                  ? "border-foreground bg-foreground"
                                  : "border-border bg-background"
                              }`}
                            >
                              <Text
                                className={`text-xs font-semibold ${
                                  active ? "text-background" : "text-foreground"
                                }`}
                              >
                                {preset.title}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>

                      <Input
                        value={splitNote}
                        onChangeText={setSplitNote}
                        placeholder="Optional: how should this be divided?"
                        multiline
                      />

                      <View className="gap-2">
                        {hasAiKey ? (
                          <Button
                            variant="default"
                            icon={<Sparkles size={14} color="#000000" />}
                            loading={splitBusy}
                            onPress={() => void handleSplitWithAi()}
                          >
                            Split with AI
                          </Button>
                        ) : null}

                        <View className="flex-row gap-2">
                          <Button
                            variant={hasAiKey ? "outline" : "default"}
                            size="sm"
                            className="flex-1"
                            icon={
                              <Copy
                                size={13}
                                color={hasAiKey ? "#FFFFFF" : "#000000"}
                              />
                            }
                            onPress={() => void handleCopySplitPrompt()}
                          >
                            {splitCopied ? "Copied!" : "Copy Split Prompt"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            disabled={splitBusy}
                            onPress={handleSplitOffline}
                          >
                            Split Offline
                          </Button>
                        </View>

                        <Button
                          variant="outline"
                          size="sm"
                          disabled={splitBusy}
                          onPress={() => void handleStagePastedSplitJson()}
                        >
                          Paste Series JSON from Clipboard
                        </Button>

                        <Input
                          value={splitJsonDraft}
                          onChangeText={setSplitJsonDraft}
                          placeholder="Or paste Series JSON here..."
                          multiline
                        />

                        {splitJsonDraft.trim() ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onPress={() =>
                              void handleStagePastedSplitJson(splitJsonDraft)
                            }
                          >
                            Preview Series from Box
                          </Button>
                        ) : null}
                      </View>
                    </>
                  )}

                  {splitError ? (
                    <View className="rounded-lg border border-foreground bg-foreground px-3 py-2">
                      <Text className="text-xs font-medium text-background leading-5">
                        {splitError}
                      </Text>
                    </View>
                  ) : null}
                </Card>
              </Animated.View>
            ) : null}

            <Button
              variant="outline"
              onPress={() => onEdit(concept)}
            >
              Edit Lesson Content
            </Button>
            {confirmingDelete ? (
              <InlineConfirmCard
                title="Delete Lesson?"
                message={`Remove "${concept.title}" from your local library?`}
                confirmLabel="Delete"
                onCancel={() => setConfirmingDelete(false)}
                onConfirm={() => {
                  setConfirmingDelete(false);
                  onDelete(concept);
                }}
              />
            ) : (
              <Button variant="ghost" onPress={() => setConfirmingDelete(true)}>
                Delete Lesson
              </Button>
            )}
          </View>
        </View>
      </KeyboardScrollView>
    </Animated.View>
  );
}
