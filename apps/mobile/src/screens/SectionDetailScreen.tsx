import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { ArrowDown, ArrowUp, Check, Clock, Plus, Search, Trash2, X } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { formatStudyDuration } from "@/services/clockEngine";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import {
  getAppMeta,
  setAppMeta,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  formatMissedRolloverLabel,
  isReviewDue,
} from "@/services/feynmanEngine";

export type FolderSortMode =
  | "custom"
  | "newest"
  | "oldest"
  | "az"
  | "due_soonest";

export type FolderStatusFilter = "all" | "unread" | "completed" | "due";

interface SectionDetailScreenProps {
  sectionName: string;
  concepts: ConceptWithProgress[];
  studiedSeconds?: number;
  onBack: () => void;
  onOpenConcept: (slug: string) => void;
  onReorderConcepts: (orderedIds: string[]) => Promise<void>;
  onBulkDeleteConcepts?: (conceptIds: string[]) => Promise<void>;
  onAddLessonHere: () => void;
  onStartFocusTimer?: () => void;
}

// In-memory cache prevents a 1-frame flash back to "custom" when returning to a folder
const folderSortCache = new Map<string, FolderSortMode>();

const SORT_OPTIONS: Array<{ id: FolderSortMode; label: string }> = [
  { id: "custom", label: "Custom" },
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "az", label: "A–Z" },
  { id: "due_soonest", label: "Due Soonest" },
];

function isValidSortMode(val: string | null): val is FolderSortMode {
  return (
    val === "custom" ||
    val === "newest" ||
    val === "oldest" ||
    val === "az" ||
    val === "due_soonest"
  );
}

export function SectionDetailScreen({
  sectionName,
  concepts,
  studiedSeconds = 0,
  onBack,
  onOpenConcept,
  onReorderConcepts,
  onBulkDeleteConcepts,
  onAddLessonHere,
  onStartFocusTimer,
}: SectionDetailScreenProps) {
  const metaKey = `folder_sort:${sectionName}`;
  const [sortMode, setSortMode] = useState<FolderSortMode>(
    () => folderSortCache.get(sectionName) ?? "custom"
  );
  const [statusFilter, setStatusFilter] = useState<FolderStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [reordering, setReordering] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const selectionMode = selectedIds.length > 0;

  useEffect(() => {
    let cancelled = false;
    const cached = folderSortCache.get(sectionName);
    if (cached) setSortMode(cached);
    setStatusFilter("all");
    setSearchQuery("");
    setSelectedIds([]);
    setConfirmingBulkDelete(false);
    void getAppMeta(metaKey).then((saved) => {
      if (!cancelled) {
        const next = isValidSortMode(saved) ? saved : "custom";
        folderSortCache.set(sectionName, next);
        setSortMode(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [metaKey, sectionName]);

  const handleSelectSort = (next: FolderSortMode) => {
    folderSortCache.set(sectionName, next);
    setSortMode(next);
    void setAppMeta(metaKey, next);
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const counts = useMemo(() => {
    let completed = 0;
    let unread = 0;
    let due = 0;
    for (const c of concepts) {
      if (c.completedAt !== null) completed += 1;
      else unread += 1;
      if (isReviewDue(c.nextReviewAt)) due += 1;
    }
    return {
      all: concepts.length,
      unread,
      completed,
      due,
    };
  }, [concepts]);

  const percent =
    concepts.length > 0
      ? Math.round((counts.completed / concepts.length) * 100)
      : 0;

  // Precompute parsed timestamps once per concept before sorting (Schwartzian transform)
  const sortedAllConcepts = useMemo(() => {
    const decorated = concepts.map((c) => {
      const updatedMs = Date.parse(c.updatedAt);
      const dueMs = c.nextReviewAt ? Date.parse(c.nextReviewAt) : Number.POSITIVE_INFINITY;
      return {
        concept: c,
        updatedMs: Number.isNaN(updatedMs) ? 0 : updatedMs,
        dueMs: Number.isNaN(dueMs) ? Number.POSITIVE_INFINITY : dueMs,
      };
    });
    decorated.sort((a, b) => {
      if (sortMode === "custom") {
        if (a.concept.sortOrder !== b.concept.sortOrder) {
          return a.concept.sortOrder - b.concept.sortOrder;
        }
        return a.updatedMs - b.updatedMs;
      }
      if (sortMode === "newest") {
        const diff = b.updatedMs - a.updatedMs;
        if (diff !== 0) return diff;
        const titleDiff = b.concept.title.localeCompare(a.concept.title);
        if (titleDiff !== 0) return titleDiff;
        return b.concept.id.localeCompare(a.concept.id);
      }
      if (sortMode === "oldest") {
        const diff = a.updatedMs - b.updatedMs;
        if (diff !== 0) return diff;
        const titleDiff = a.concept.title.localeCompare(b.concept.title);
        if (titleDiff !== 0) return titleDiff;
        return a.concept.id.localeCompare(b.concept.id);
      }
      if (sortMode === "az") {
        return a.concept.title.localeCompare(b.concept.title);
      }
      if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
      return a.concept.title.localeCompare(b.concept.title);
    });
    return decorated.map((item) => item.concept);
  }, [concepts, sortMode]);

  const displayedConcepts = useMemo(() => {
    let list = sortedAllConcepts;
    if (statusFilter === "unread") {
      list = list.filter((c) => c.completedAt === null);
    } else if (statusFilter === "completed") {
      list = list.filter((c) => c.completedAt !== null);
    } else if (statusFilter === "due") {
      list = list.filter((c) => isReviewDue(c.nextReviewAt));
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.tagline.toLowerCase().includes(q)
    );
  }, [sortedAllConcepts, statusFilter, searchQuery]);

  const canManualMove =
    !selectionMode &&
    sortMode === "custom" &&
    statusFilter === "all" &&
    !searchQuery.trim() &&
    concepts.length > 1;

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (
      reordering ||
      targetIdx < 0 ||
      targetIdx >= sortedAllConcepts.length
    ) {
      return;
    }
    setReordering(true);
    try {
      const next = [...sortedAllConcepts];
      const tmp = next[idx];
      next[idx] = next[targetIdx];
      next[targetIdx] = tmp;
      await onReorderConcepts(next.map((c) => c.id));
    } finally {
      setReordering(false);
    }
  };

  return (
    <Animated.View entering={FadeInRight.duration(220)} className="flex-1 bg-transparent">
      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={64}
      >
        <View className="relative px-5 pt-4 pb-6 border-b border-border overflow-hidden">
          <View className="flex-row items-center justify-between mb-4 gap-2">
            <Button variant="outline" size="sm" onPress={onBack}>
              Back
            </Button>
            <View className="flex-row items-center gap-2">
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
                variant="default"
                size="sm"
                icon={<Plus size={14} color="#000000" />}
                onPress={onAddLessonHere}
              >
                Add Lesson
              </Button>
            </View>
          </View>

          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text variant="h2" className="text-foreground flex-1">
              {sectionName}
            </Text>
            {studiedSeconds > 0 ? (
              <Badge variant="outline">
                {`Studied ${formatStudyDuration(studiedSeconds)}`}
              </Badge>
            ) : null}
          </View>
          <View className="flex-row items-center gap-3 mt-3">
            <View className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
              <View
                className="h-full bg-foreground rounded-full"
                style={{ width: `${percent}%` }}
              />
            </View>
            <Text className="text-xs font-semibold text-muted-foreground">
              {`${counts.completed}/${concepts.length} (${percent}%)`}
            </Text>
          </View>
        </View>

        <View className="px-5 pt-4 gap-3.5">
          {/* Multi-Select Bulk Action Bar */}
          {selectionMode ? (
            <Card className="p-3.5 border-foreground bg-foreground gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-xs font-bold uppercase tracking-wider text-background">
                  {`${selectedIds.length} Selected`}
                </Text>
                <View className="flex-row items-center gap-2">
                  <Pressable
                    onPress={() => {
                      const allVisibleIds = displayedConcepts.map((c) => c.id);
                      const allSelected = allVisibleIds.every((id) =>
                        selectedIds.includes(id)
                      );
                      setSelectedIds(allSelected ? [] : allVisibleIds);
                    }}
                    className="rounded-md border border-background/30 px-2.5 py-1.5"
                  >
                    <Text className="text-[11px] font-semibold text-background">
                      {displayedConcepts.every((c) => selectedIds.includes(c.id))
                        ? "Clear"
                        : "Select All"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setSelectedIds([]);
                      setConfirmingBulkDelete(false);
                    }}
                    className="rounded-md border border-background/30 px-2.5 py-1.5"
                  >
                    <Text className="text-[11px] font-semibold text-background">
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              </View>
              {onBulkDeleteConcepts ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-background border-background"
                  textClassName="text-foreground"
                  icon={<Trash2 size={14} color="#FFFFFF" />}
                  disabled={bulkDeleting}
                  onPress={() => setConfirmingBulkDelete(true)}
                >
                  {`Delete ${selectedIds.length} Lesson${selectedIds.length === 1 ? "" : "s"}`}
                </Button>
              ) : null}
            </Card>
          ) : null}

          {confirmingBulkDelete && onBulkDeleteConcepts ? (
            <InlineConfirmCard
              title={`Delete ${selectedIds.length} lesson${selectedIds.length === 1 ? "" : "s"}?`}
              message={`Remove the selected lesson${selectedIds.length === 1 ? "" : "s"} from "${sectionName}"?`}
              confirmLabel="Delete"
              cancelLabel="Cancel"
              loading={bulkDeleting}
              onCancel={() => setConfirmingBulkDelete(false)}
              onConfirm={async () => {
                setBulkDeleting(true);
                try {
                  await onBulkDeleteConcepts(selectedIds);
                  setSelectedIds([]);
                  setConfirmingBulkDelete(false);
                } finally {
                  setBulkDeleting(false);
                }
              }}
            />
          ) : null}

          {concepts.length > 0 ? (
            <View className="gap-2.5">
              {/* Folder Lesson Search Bar */}
              <Input
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={`Search in ${sectionName}...`}
                leadingIcon={<Search size={15} color="#A1A1AA" />}
                trailingIcon={
                  searchQuery.length > 0 ? (
                    <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                      <X size={15} color="#A1A1AA" />
                    </Pressable>
                  ) : undefined
                }
              />

              {/* Status Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {(
                  [
                    ["all", `All (${counts.all})`],
                    ["unread", `Unread (${counts.unread})`],
                    ["completed", `Completed (${counts.completed})`],
                    ["due", `Due (${counts.due})`],
                  ] as const
                ).map(([id, label]) => {
                  const active = statusFilter === id;
                  return (
                    <Pressable
                      key={`flt-${id}`}
                      onPress={() => setStatusFilter(id)}
                      className={`rounded-full border px-3 py-1.5 ${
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
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Sort Order Pills */}
              <View className="flex-row items-center gap-2">
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-[10px] uppercase tracking-widest text-muted-foreground"
                >
                  Order
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortMode === opt.id;
                    return (
                      <Pressable
                        key={`srt-${opt.id}`}
                        onPress={() => handleSelectSort(opt.id)}
                        className={`rounded-md border px-2.5 py-1.5 ${
                          active
                            ? "border-foreground bg-secondary"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-semibold ${
                            active ? "text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          ) : null}

          {concepts.length === 0 ? (
            <Card className="p-6 border-border bg-card items-center gap-3">
              <Text className="text-base font-semibold text-foreground">
                This folder is empty
              </Text>
              <Text variant="muted" className="text-center">
                Paste notes or a ChatGPT lesson to start learning here.
              </Text>
              <Button variant="default" size="sm" onPress={onAddLessonHere}>
                Add First Lesson
              </Button>
            </Card>
          ) : displayedConcepts.length === 0 ? (
            <Card className="p-5 border-border bg-card items-center gap-2">
              <Text className="text-sm font-semibold text-foreground">
                No lessons match this filter
              </Text>
              <Button
                variant="outline"
                size="sm"
                onPress={() => {
                  setStatusFilter("all");
                  setSearchQuery("");
                }}
              >
                Show All Lessons
              </Button>
            </Card>
          ) : (
            <View className="gap-3">
              {displayedConcepts.map((concept, idx) => {
                const isDone = concept.completedAt !== null;
                const dueNow = isReviewDue(concept.nextReviewAt);
                const missedLabel = dueNow
                  ? formatMissedRolloverLabel(concept.nextReviewAt)
                  : null;
                const isSelected = selectedIds.includes(concept.id);
                const nextDueLabel = concept.nextReviewAt
                  ? new Date(concept.nextReviewAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })
                  : null;

                return (
                  <View key={concept.id}>
                    <Pressable
                      onPress={() => {
                        if (selectionMode) {
                          toggleSelectId(concept.id);
                        } else {
                          onOpenConcept(concept.slug);
                        }
                      }}
                      onLongPress={() => {
                        setConfirmingBulkDelete(false);
                        toggleSelectId(concept.id);
                      }}
                      delayLongPress={280}
                    >
                      <Card
                        className={`p-4 active:opacity-80 ${
                          isSelected
                            ? "border-foreground bg-foreground/10"
                            : "border-border bg-card"
                        }`}
                      >
                        <View className="flex-row items-center justify-between mb-1.5 gap-2">
                          <View className="flex-row flex-wrap items-center gap-1.5 flex-1">
                            {selectionMode ? (
                              <View
                                className={`w-5 h-5 rounded-md border items-center justify-center mr-1 ${
                                  isSelected
                                    ? "border-foreground bg-foreground"
                                    : "border-muted-foreground bg-background"
                                }`}
                              >
                                {isSelected ? (
                                  <Check size={12} color="#000000" strokeWidth={2.5} />
                                ) : null}
                              </View>
                            ) : null}
                            {sortMode === "custom" && statusFilter === "all" ? (
                              <Text
                                style={{ fontFamily: "monospace" }}
                                className="text-[11px] font-bold text-muted-foreground mr-0.5"
                              >
                                {`#${idx + 1}`}
                              </Text>
                            ) : null}
                            <Text className="text-xs uppercase tracking-wider text-muted-foreground">
                              {missedLabel
                                ? missedLabel
                                : dueNow
                                  ? "Due for review"
                                  : isDone
                                    ? "Completed"
                                    : "Ready to study"}
                            </Text>
                            {dueNow ? (
                              <Badge variant="default">DUE</Badge>
                            ) : nextDueLabel ? (
                              <Badge variant="outline">{`Review ${nextDueLabel}`}</Badge>
                            ) : null}
                          </View>

                          <View className="flex-row items-center gap-1.5">
                            {canManualMove ? (
                              <>
                                <Pressable
                                  disabled={idx === 0 || reordering}
                                  onPress={() => void handleMove(idx, -1)}
                                  hitSlop={6}
                                  className={`p-1.5 rounded border border-border bg-background ${
                                    idx === 0 ? "opacity-25" : "active:opacity-75"
                                  }`}
                                >
                                  <ArrowUp size={12} color="#FFFFFF" />
                                </Pressable>
                                <Pressable
                                  disabled={
                                    idx === displayedConcepts.length - 1 ||
                                    reordering
                                  }
                                  onPress={() => void handleMove(idx, 1)}
                                  hitSlop={6}
                                  className={`p-1.5 rounded border border-border bg-background ${
                                    idx === displayedConcepts.length - 1
                                      ? "opacity-25"
                                      : "active:opacity-75"
                                  }`}
                                >
                                  <ArrowDown size={12} color="#FFFFFF" />
                                </Pressable>
                              </>
                            ) : null}
                            {isDone ? (
                              <View className="w-5 h-5 rounded-full bg-foreground items-center justify-center">
                                <Check size={12} color="#000000" />
                              </View>
                            ) : null}
                          </View>
                        </View>
                        <Text className="text-base font-semibold text-foreground">
                          {concept.title}
                        </Text>
                        <Text variant="muted" className="mt-1 leading-5">
                          {concept.tagline}
                        </Text>
                      </Card>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </KeyboardScrollView>
    </Animated.View>
  );
}
