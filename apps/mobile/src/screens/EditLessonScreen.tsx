import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import {
  updateExistingConcept,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  UserImportConceptSchema,
  extractJsonObject,
  normalizeFlexibleLessonJson,
  type LessonBlock,
} from "@/schemas/lesson";
import { refineLessonWithAi } from "@/services/aiLessonService";

interface EditLessonScreenProps {
  concept: ConceptWithProgress;
  sections: string[];
  hasAiKey: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onDelete?: (concept: ConceptWithProgress) => void;
  onOpenSettings: () => void;
  onSaved: (updated: ConceptWithProgress) => Promise<void>;
  onRequestClose: () => void;
}

function blockTypeLabel(type: LessonBlock["type"]): string {
  switch (type) {
    case "micro_cards":
      return "MICRO CARDS";
    case "flashcards":
      return "FLASHCARDS";
    case "step_timeline":
      return "STEP TIMELINE";
    case "quiz_card":
      return "QUIZ";
    case "terminal_sim":
      return "TERMINAL SIM";
    case "flow_diagram":
      return "FLOW DIAGRAM";
    case "architecture_card":
      return "ARCHITECTURE";
    case "comparison_table":
      return "COMPARISON TABLE";
    case "command_builder":
      return "COMMAND BUILDER";
    case "predict_output":
      return "PREDICT OUTPUT";
    case "callout_card":
      return "CALLOUT";
    case "visual_compare":
      return "VISUAL COMPARE";
    case "slot_lanes":
      return "SLOT LANES";
    case "card_grid":
      return "CARD GRID";
    case "cell_matrix":
      return "CELL MATRIX";
    case "unsupported_block":
      return "UPDATE REQUIRED";
  }
}

function createStarterBlock(
  kind: "micro_cards" | "flashcards" | "step_timeline" | "quiz_card" | "terminal_sim"
): LessonBlock {
  switch (kind) {
    case "micro_cards":
      return {
        type: "micro_cards",
        heading: "Key Takeaways",
        cards: [{ title: "Core Idea", summary: "Short 1-2 sentence takeaway." }],
      };
    case "flashcards":
      return {
        type: "flashcards",
        heading: "Quick Recall Flashcards",
        cards: [{ front: "Question or prompt?", back: "Short clear answer." }],
      };
    case "step_timeline":
      return {
        type: "step_timeline",
        heading: "Step-by-Step Flow",
        steps: [
          { title: "Step 1", detail: "What happens first." },
          { title: "Step 2", detail: "What happens next." },
        ],
      };
    case "quiz_card":
      return {
        type: "quiz_card",
        heading: "Quick Check",
        questions: [
          {
            question: "Which statement is true?",
            options: ["Correct answer", "Distractor option"],
            correctIndex: 0,
            explanation: "Why this answer is right.",
          },
        ],
      };
    case "terminal_sim":
      return {
        type: "terminal_sim",
        heading: "Terminal Walkthrough",
        steps: [
          {
            command: "echo 'hello'",
            output: "hello",
            note: "Prints hello to standard output.",
          },
        ],
      };
  }
}

export function EditLessonScreen({
  concept,
  sections,
  hasAiKey,
  onDirtyChange,
  onDelete,
  onOpenSettings,
  onSaved,
  onRequestClose,
}: EditLessonScreenProps) {
  const [editorTab, setEditorTab] = useState<"visual" | "json">("visual");
  const [title, setTitle] = useState(concept.title);
  const [tagline, setTagline] = useState(concept.tagline);
  const [selectedFolder, setSelectedFolder] = useState(concept.category);
  const [creatingNewFolder, setCreatingNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [blocks, setBlocks] = useState<LessonBlock[]>(() =>
    JSON.parse(JSON.stringify(concept.blocks)) as LessonBlock[]
  );
  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);
  const [rawJson, setRawJson] = useState("");

  // AI Refine state
  const [showAiRefine, setShowAiRefine] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const effectiveFolder = useMemo(() => {
    if (creatingNewFolder && newFolderName.trim()) {
      return newFolderName.trim();
    }
    return selectedFolder.trim() || concept.category;
  }, [creatingNewFolder, newFolderName, selectedFolder, concept.category]);

  const markChanged = () => {
    setIsDirty(true);
    setError(null);
  };

  const switchToJsonTab = () => {
    setError(null);
    const serialized = JSON.stringify(
      {
        title: title.trim() || concept.title,
        category: effectiveFolder,
        tagline: tagline.trim() || concept.tagline,
        blocks,
      },
      null,
      2
    );
    setRawJson(serialized);
    setEditorTab("json");
  };

  const switchToVisualTab = () => {
    if (editorTab === "visual") return;
    setError(null);
    try {
      const parsed = normalizeFlexibleLessonJson(
        JSON.parse(extractJsonObject(rawJson))
      );
      setTitle(parsed.title);
      setTagline(parsed.tagline);
      if (sections.includes(parsed.category)) {
        setSelectedFolder(parsed.category);
        setCreatingNewFolder(false);
      } else {
        setCreatingNewFolder(true);
        setNewFolderName(parsed.category);
      }
      setBlocks(parsed.blocks);
      setEditorTab("visual");
    } catch (err) {
      setError(
        err instanceof Error
          ? `Fix JSON before switching back: ${err.message}`
          : "Invalid JSON format — fix syntax errors before switching to Visual Editor."
      );
    }
  };

  const updateBlock = (idx: number, updater: (prev: LessonBlock) => LessonBlock) => {
    markChanged();
    setBlocks((prev) => prev.map((b, i) => (i === idx ? updater(b) : b)));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    markChanged();
    setBlocks((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = tmp;
      return copy;
    });
    setExpandedIdx(target);
  };

  const removeBlock = (idx: number) => {
    if (blocks.length <= 1) {
      setError("A lesson needs at least 1 content block.");
      return;
    }
    markChanged();
    setBlocks((prev) => prev.filter((_, i) => i !== idx));
    setExpandedIdx(null);
  };

  const addBlock = (
    kind: "micro_cards" | "flashcards" | "step_timeline" | "quiz_card" | "terminal_sim"
  ) => {
    markChanged();
    const nextIdx = blocks.length;
    setBlocks((prev) => [...prev, createStarterBlock(kind)]);
    setExpandedIdx(nextIdx);
  };

  const handleRefineWithAi = async () => {
    if (!aiInstruction.trim()) return;
    setAiBusy(true);
    setError(null);
    setAiNotice(null);
    try {
      const currentPayload =
        editorTab === "json"
          ? normalizeFlexibleLessonJson(JSON.parse(extractJsonObject(rawJson)))
          : {
              title: title.trim() || concept.title,
              category: effectiveFolder,
              tagline: tagline.trim() || concept.tagline,
              blocks,
            };

      const result = await refineLessonWithAi({
        currentLesson: currentPayload,
        instruction: aiInstruction.trim(),
        existingSections: sections,
      });

      setTitle(result.concept.title);
      setTagline(result.concept.tagline);
      setBlocks(result.concept.blocks);
      if (editorTab === "json") {
        setRawJson(
          JSON.stringify(
            {
              title: result.concept.title,
              category: effectiveFolder,
              tagline: result.concept.tagline,
              blocks: result.concept.blocks,
            },
            null,
            2
          )
        );
      }
      setAiInstruction("");
      setIsDirty(true);
      setAiNotice(
        `Updated draft with ${result.providerLabel}${result.usedFallback ? " (fallback)" : ""}. Review below & tap Save Changes.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "AI could not apply that edit."
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      let nextTitle = title.trim();
      let nextTagline = tagline.trim();
      let nextCategory = effectiveFolder;
      let nextBlocks = blocks;

      if (editorTab === "json") {
        const parsed = normalizeFlexibleLessonJson(
          JSON.parse(extractJsonObject(rawJson))
        );
        nextTitle = parsed.title.trim();
        nextTagline = parsed.tagline.trim();
        nextCategory = parsed.category.trim() || effectiveFolder;
        nextBlocks = parsed.blocks;
      }

      const validated = UserImportConceptSchema.parse({
        title: nextTitle,
        category: nextCategory,
        tagline: nextTagline,
        blocks: nextBlocks,
      });

      const updated = await updateExistingConcept(concept.id, {
        title: validated.title,
        category: validated.category,
        tagline: validated.tagline,
        blocks: validated.blocks,
      });

      setIsDirty(false);
      onDirtyChange(false);
      await onSaved(updated);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Please fill out all required block fields before saving."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      {/* Pinned Sticky Top Bar — Save & Delete stay visible while scrolling */}
      <View className="px-5 pt-3 pb-3 border-b border-border bg-background/95 gap-2.5 z-20">
        <View className="flex-row items-center justify-between gap-2">
          <Button variant="outline" size="sm" onPress={onRequestClose}>
            Cancel
          </Button>
          <View className="flex-row items-center gap-2">
            {onDelete ? (
              <Button
                variant="outline"
                size="sm"
                icon={<Trash2 size={13} color="#FFFFFF" />}
                disabled={saving || aiBusy}
                onPress={() => setConfirmingDelete(true)}
              >
                Delete
              </Button>
            ) : null}
            <Button
              variant="default"
              size="sm"
              loading={saving}
              disabled={aiBusy}
              onPress={() => void handleSave()}
            >
              Save
            </Button>
          </View>
        </View>
        {confirmingDelete && onDelete ? (
          <InlineConfirmCard
            title="Delete this lesson?"
            message={`"${concept.title}" will be removed from "${concept.category}".`}
            confirmLabel="Delete"
            cancelLabel="Keep"
            onCancel={() => setConfirmingDelete(false)}
            onConfirm={() => {
              setConfirmingDelete(false);
              onDelete(concept);
            }}
          />
        ) : null}
      </View>

      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={96}
        contentContainerStyle={{ padding: 20 }}
      >
          {/* Title Subtitle */}
          <View className="mb-4">
            <Text variant="h3" className="text-foreground">
              Edit Lesson
            </Text>
            <Text variant="muted" className="mt-0.5">
              Edit cards visually, refine with AI, or tweak JSON.
            </Text>
          </View>

          {error ? (
            <View className="rounded-xl bg-foreground p-3.5 mb-4 border border-foreground">
              <Text className="text-xs font-medium text-background leading-5">
                {error}
              </Text>
            </View>
          ) : null}

          {aiNotice ? (
            <Card className="p-3 mb-4 border-foreground bg-card">
              <Text className="text-xs font-medium text-foreground leading-5">
                {aiNotice}
              </Text>
            </Card>
          ) : null}

          {/* Mode Toggle: Visual Editor vs Raw JSON */}
          <View className="flex-row gap-2 mb-4">
            <Pressable
              onPress={switchToVisualTab}
              className={`flex-1 rounded-lg border py-2.5 px-3 items-center ${
                editorTab === "visual"
                  ? "border-foreground bg-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  editorTab === "visual" ? "text-background" : "text-foreground"
                }`}
              >
                Visual Editor
              </Text>
            </Pressable>
            <Pressable
              onPress={switchToJsonTab}
              className={`flex-1 rounded-lg border py-2.5 px-3 items-center ${
                editorTab === "json"
                  ? "border-foreground bg-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  editorTab === "json" ? "text-background" : "text-foreground"
                }`}
              >
                Raw JSON
              </Text>
            </Pressable>
          </View>

          {/* Collapsible Refine with AI Card */}
          <Card className="p-3.5 mb-4 border-border bg-card gap-3">
            <Pressable
              onPress={() => setShowAiRefine((prev) => !prev)}
              className="flex-row items-center justify-between"
            >
              <View className="flex-row items-center gap-2 flex-1 pr-2">
                <Sparkles size={14} color="#FFFFFF" />
                <View className="flex-1">
                  <Text className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    Refine Lesson with AI
                  </Text>
                  <Text className="text-[11px] text-muted-foreground mt-0.5">
                    Ask AI to add diagrams, quizzes, or rewrite sections
                  </Text>
                </View>
              </View>
              {showAiRefine ? (
                <ChevronUp size={16} color="#FFFFFF" />
              ) : (
                <ChevronDown size={16} color="#A1A1AA" />
              )}
            </Pressable>

            {showAiRefine ? (
              hasAiKey ? (
                <View className="gap-2.5 pt-1">
                  <Input
                    multiline
                    numberOfLines={3}
                    value={aiInstruction}
                    onChangeText={setAiInstruction}
                    placeholder="e.g. Add a 4-question quiz and make the cards shorter..."
                    textAlignVertical="top"
                    className="min-h-20 py-2.5"
                  />
                  <Button
                    variant="default"
                    size="sm"
                    loading={aiBusy}
                    disabled={!aiInstruction.trim() || saving}
                    onPress={() => void handleRefineWithAi()}
                  >
                    Apply AI Edit to Draft
                  </Button>
                </View>
              ) : (
                <View className="gap-2 pt-1">
                  <Text className="text-xs text-muted-foreground leading-5">
                    Connect a Gemini, OpenAI, Claude, or OpenRouter (:free) key to edit lessons with natural language.
                  </Text>
                  <Button variant="outline" size="sm" onPress={onOpenSettings}>
                    Add AI Key
                  </Button>
                </View>
              )
            ) : null}
          </Card>

          {editorTab === "json" ? (
            <Card className="p-4 border-border bg-card gap-3 mb-5">
              <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                Lesson JSON Payload
              </Text>
              <Input
                multiline
                numberOfLines={16}
                value={rawJson}
                onChangeText={(val) => {
                  markChanged();
                  setRawJson(val);
                }}
                textAlignVertical="top"
                className="min-h-80 py-3"
                style={{ fontFamily: "monospace", fontSize: 12 }}
              />
            </Card>
          ) : (
            <View className="gap-4 mb-5">
              {/* Metadata Card */}
              <Card className="p-4 border-border bg-card gap-3">
                <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                  Lesson Details
                </Text>

                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-foreground">
                    Title
                  </Text>
                  <Input
                    value={title}
                    onChangeText={(val) => {
                      markChanged();
                      setTitle(val);
                    }}
                    placeholder="Lesson title"
                  />
                </View>

                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-foreground">
                    Tagline (1–2 lines)
                  </Text>
                  <Input
                    multiline
                    numberOfLines={2}
                    value={tagline}
                    onChangeText={(val) => {
                      markChanged();
                      setTagline(val);
                    }}
                    placeholder="Short summary shown on folder cards"
                    textAlignVertical="top"
                    className="min-h-16 py-2.5"
                  />
                </View>

                <View className="gap-2">
                  <Text className="text-xs font-semibold text-foreground">
                    Folder
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {sections.map((sec) => {
                      const active = !creatingNewFolder && selectedFolder === sec;
                      return (
                        <Pressable
                          key={`ed-sec-${sec}`}
                          onPress={() => {
                            markChanged();
                            setCreatingNewFolder(false);
                            setSelectedFolder(sec);
                          }}
                          className={`rounded-full border px-3.5 py-2 ${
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
                            {sec}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => {
                        markChanged();
                        setCreatingNewFolder(true);
                      }}
                      className={`rounded-full border px-3.5 py-2 ${
                        creatingNewFolder
                          ? "border-foreground bg-foreground"
                          : "border-border bg-background"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          creatingNewFolder ? "text-background" : "text-foreground"
                        }`}
                      >
                        + New Folder
                      </Text>
                    </Pressable>
                  </ScrollView>

                  {creatingNewFolder ? (
                    <Input
                      autoFocus
                      value={newFolderName}
                      onChangeText={(val) => {
                        markChanged();
                        setNewFolderName(val);
                      }}
                      placeholder="New folder name..."
                    />
                  ) : null}
                </View>
              </Card>

              {/* Blocks Section */}
              <View className="gap-3">
                <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                  {`Content Blocks (${blocks.length})`}
                </Text>

                {blocks.map((block, idx) => {
                  const isExpanded = expandedIdx === idx;
                  return (
                    <Animated.View
                      key={`blk-${idx}-${block.type}`}
                      entering={FadeInDown.duration(160)}
                    >
                      <Card className="p-3.5 border-border bg-card gap-3">
                        {/* Block Header Row */}
                        <View className="flex-row items-center justify-between gap-2">
                          <Pressable
                            onPress={() =>
                              setExpandedIdx((prev) => (prev === idx ? null : idx))
                            }
                            className="flex-1 flex-row items-center gap-2"
                          >
                            <Badge variant="outline">
                              {blockTypeLabel(block.type)}
                            </Badge>
                            <Text
                              numberOfLines={1}
                              className="text-xs font-semibold text-foreground flex-1"
                            >
                              {block.heading}
                            </Text>
                          </Pressable>

                          <View className="flex-row items-center gap-1">
                            <Pressable
                              disabled={idx === 0}
                              onPress={() => moveBlock(idx, -1)}
                              className={`p-1.5 rounded border border-border ${
                                idx === 0 ? "opacity-30" : "active:opacity-75"
                              }`}
                            >
                              <ArrowUp size={13} color="#FFFFFF" />
                            </Pressable>
                            <Pressable
                              disabled={idx === blocks.length - 1}
                              onPress={() => moveBlock(idx, 1)}
                              className={`p-1.5 rounded border border-border ${
                                idx === blocks.length - 1
                                  ? "opacity-30"
                                  : "active:opacity-75"
                              }`}
                            >
                              <ArrowDown size={13} color="#FFFFFF" />
                            </Pressable>
                            <Pressable
                              disabled={blocks.length <= 1}
                              onPress={() => removeBlock(idx)}
                              className={`p-1.5 rounded border border-border ${
                                blocks.length <= 1
                                  ? "opacity-30"
                                  : "active:opacity-75"
                              }`}
                            >
                              <Trash2 size={13} color="#A1A1AA" />
                            </Pressable>
                            <Pressable
                              onPress={() =>
                                setExpandedIdx((prev) => (prev === idx ? null : idx))
                              }
                              className="p-1.5"
                            >
                              {isExpanded ? (
                                <ChevronUp size={15} color="#FFFFFF" />
                              ) : (
                                <ChevronDown size={15} color="#A1A1AA" />
                              )}
                            </Pressable>
                          </View>
                        </View>

                        {isExpanded ? (
                          <View className="gap-3 pt-1 border-t border-border">
                            <View className="gap-1">
                              <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                Block Heading
                              </Text>
                              <Input
                                value={block.heading}
                                onChangeText={(val) =>
                                  updateBlock(idx, (b) => ({ ...b, heading: val }))
                                }
                                placeholder="Section heading"
                              />
                            </View>

                            {/* MICRO CARDS EDITOR */}
                            {block.type === "micro_cards" ? (
                              <View className="gap-2.5">
                                {block.cards.map((card, cIdx) => (
                                  <View
                                    key={`mc-${cIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <View className="flex-row items-center justify-between">
                                      <Text className="text-[11px] font-semibold text-muted-foreground">
                                        {`Card #${cIdx + 1}`}
                                      </Text>
                                      {block.cards.length > 1 ? (
                                        <Pressable
                                          onPress={() =>
                                            updateBlock(idx, (b) =>
                                              b.type === "micro_cards"
                                                ? {
                                                    ...b,
                                                    cards: b.cards.filter(
                                                      (_, i) => i !== cIdx
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                        >
                                          <Text className="text-[11px] text-muted-foreground">
                                            Remove
                                          </Text>
                                        </Pressable>
                                      ) : null}
                                    </View>
                                    <Input
                                      value={card.title}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "micro_cards"
                                            ? {
                                                ...b,
                                                cards: b.cards.map((c, i) =>
                                                  i === cIdx ? { ...c, title: val } : c
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Card title"
                                    />
                                    <Input
                                      multiline
                                      value={card.summary}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "micro_cards"
                                            ? {
                                                ...b,
                                                cards: b.cards.map((c, i) =>
                                                  i === cIdx
                                                    ? { ...c, summary: val }
                                                    : c
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="1-2 sentence summary"
                                      className="min-h-14 py-2"
                                    />
                                    <Input
                                      multiline
                                      value={(card.bullets ?? []).join("\n")}
                                      onChangeText={(val) => {
                                        const lines = val
                                          .split("\n")
                                          .map((l) => l.trim())
                                          .filter(Boolean);
                                        updateBlock(idx, (b) =>
                                          b.type === "micro_cards"
                                            ? {
                                                ...b,
                                                cards: b.cards.map((c, i) =>
                                                  i === cIdx
                                                    ? {
                                                        ...c,
                                                        bullets:
                                                          lines.length > 0
                                                            ? lines
                                                            : undefined,
                                                      }
                                                    : c
                                                ),
                                              }
                                            : b
                                        );
                                      }}
                                      placeholder="Bullets (optional, 1 per line)"
                                      className="min-h-14 py-2"
                                    />
                                    <View className="flex-row gap-2">
                                      <Input
                                        className="flex-1"
                                        value={card.command ?? ""}
                                        onChangeText={(val) =>
                                          updateBlock(idx, (b) =>
                                            b.type === "micro_cards"
                                              ? {
                                                  ...b,
                                                  cards: b.cards.map((c, i) =>
                                                    i === cIdx
                                                      ? {
                                                          ...c,
                                                          command:
                                                            val || undefined,
                                                        }
                                                      : c
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        placeholder="Command (opt)"
                                      />
                                      <Input
                                        className="flex-1"
                                        value={card.effect ?? ""}
                                        onChangeText={(val) =>
                                          updateBlock(idx, (b) =>
                                            b.type === "micro_cards"
                                              ? {
                                                  ...b,
                                                  cards: b.cards.map((c, i) =>
                                                    i === cIdx
                                                      ? {
                                                          ...c,
                                                          effect:
                                                            val || undefined,
                                                        }
                                                      : c
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        placeholder="Effect (opt)"
                                      />
                                    </View>
                                  </View>
                                ))}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onPress={() =>
                                    updateBlock(idx, (b) =>
                                      b.type === "micro_cards"
                                        ? {
                                            ...b,
                                            cards: [
                                              ...b.cards,
                                              {
                                                title: "New Card",
                                                summary: "Short explanation.",
                                              },
                                            ],
                                          }
                                        : b
                                    )
                                  }
                                >
                                  + Add Micro Card
                                </Button>
                              </View>
                            ) : null}

                            {/* FLASHCARDS EDITOR */}
                            {block.type === "flashcards" ? (
                              <View className="gap-2.5">
                                {block.cards.map((fc, fIdx) => (
                                  <View
                                    key={`fc-${fIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <View className="flex-row items-center justify-between">
                                      <Text className="text-[11px] font-semibold text-muted-foreground">
                                        {`Flashcard #${fIdx + 1}`}
                                      </Text>
                                      {block.cards.length > 1 ? (
                                        <Pressable
                                          onPress={() =>
                                            updateBlock(idx, (b) =>
                                              b.type === "flashcards"
                                                ? {
                                                    ...b,
                                                    cards: b.cards.filter(
                                                      (_, i) => i !== fIdx
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                        >
                                          <Text className="text-[11px] text-muted-foreground">
                                            Remove
                                          </Text>
                                        </Pressable>
                                      ) : null}
                                    </View>
                                    <Input
                                      value={fc.front}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "flashcards"
                                            ? {
                                                ...b,
                                                cards: b.cards.map((c, i) =>
                                                  i === fIdx ? { ...c, front: val } : c
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Front (Question)"
                                    />
                                    <Input
                                      multiline
                                      value={fc.back}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "flashcards"
                                            ? {
                                                ...b,
                                                cards: b.cards.map((c, i) =>
                                                  i === fIdx ? { ...c, back: val } : c
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Back (Answer)"
                                      className="min-h-14 py-2"
                                    />
                                  </View>
                                ))}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onPress={() =>
                                    updateBlock(idx, (b) =>
                                      b.type === "flashcards"
                                        ? {
                                            ...b,
                                            cards: [
                                              ...b.cards,
                                              {
                                                front: "New question?",
                                                back: "Short answer.",
                                              },
                                            ],
                                          }
                                        : b
                                    )
                                  }
                                >
                                  + Add Flashcard
                                </Button>
                              </View>
                            ) : null}

                            {/* STEP TIMELINE EDITOR */}
                            {block.type === "step_timeline" ? (
                              <View className="gap-2.5">
                                {block.steps.map((st, sIdx) => (
                                  <View
                                    key={`st-${sIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <View className="flex-row items-center justify-between">
                                      <Text className="text-[11px] font-semibold text-muted-foreground">
                                        {`Step #${sIdx + 1}`}
                                      </Text>
                                      {block.steps.length > 2 ? (
                                        <Pressable
                                          onPress={() =>
                                            updateBlock(idx, (b) =>
                                              b.type === "step_timeline"
                                                ? {
                                                    ...b,
                                                    steps: b.steps.filter(
                                                      (_, i) => i !== sIdx
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                        >
                                          <Text className="text-[11px] text-muted-foreground">
                                            Remove
                                          </Text>
                                        </Pressable>
                                      ) : null}
                                    </View>
                                    <Input
                                      value={st.title}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "step_timeline"
                                            ? {
                                                ...b,
                                                steps: b.steps.map((s, i) =>
                                                  i === sIdx ? { ...s, title: val } : s
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Step title"
                                    />
                                    <Input
                                      multiline
                                      value={st.detail}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "step_timeline"
                                            ? {
                                                ...b,
                                                steps: b.steps.map((s, i) =>
                                                  i === sIdx ? { ...s, detail: val } : s
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Step detail"
                                      className="min-h-14 py-2"
                                    />
                                  </View>
                                ))}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onPress={() =>
                                    updateBlock(idx, (b) =>
                                      b.type === "step_timeline"
                                        ? {
                                            ...b,
                                            steps: [
                                              ...b.steps,
                                              {
                                                title: `Step ${b.steps.length + 1}`,
                                                detail: "What happens next.",
                                              },
                                            ],
                                          }
                                        : b
                                    )
                                  }
                                >
                                  + Add Timeline Step
                                </Button>
                              </View>
                            ) : null}

                            {/* QUIZ CARD EDITOR */}
                            {block.type === "quiz_card" ? (
                              <View className="gap-2.5">
                                {block.questions.map((q, qIdx) => (
                                  <View
                                    key={`qz-${qIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <View className="flex-row items-center justify-between">
                                      <Text className="text-[11px] font-semibold text-muted-foreground">
                                        {`Question #${qIdx + 1}`}
                                      </Text>
                                      {block.questions.length > 1 ? (
                                        <Pressable
                                          onPress={() =>
                                            updateBlock(idx, (b) =>
                                              b.type === "quiz_card"
                                                ? {
                                                    ...b,
                                                    questions: b.questions.filter(
                                                      (_, i) => i !== qIdx
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                        >
                                          <Text className="text-[11px] text-muted-foreground">
                                            Remove
                                          </Text>
                                        </Pressable>
                                      ) : null}
                                    </View>
                                    <Input
                                      multiline
                                      value={q.question}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "quiz_card"
                                            ? {
                                                ...b,
                                                questions: b.questions.map(
                                                  (item, i) =>
                                                    i === qIdx
                                                      ? { ...item, question: val }
                                                      : item
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Question prompt"
                                    />
                                    {q.options.map((opt, oIdx) => {
                                      const isCorrect = q.correctIndex === oIdx;
                                      return (
                                        <View
                                          key={`opt-${oIdx}`}
                                          className="flex-row items-center gap-2"
                                        >
                                          <Pressable
                                            onPress={() =>
                                              updateBlock(idx, (b) =>
                                                b.type === "quiz_card"
                                                  ? {
                                                      ...b,
                                                      questions: b.questions.map(
                                                        (item, i) =>
                                                          i === qIdx
                                                            ? {
                                                                ...item,
                                                                correctIndex: oIdx,
                                                              }
                                                            : item
                                                      ),
                                                    }
                                                  : b
                                              )
                                            }
                                            className={`px-2 py-2 rounded border ${
                                              isCorrect
                                                ? "border-foreground bg-foreground"
                                                : "border-border bg-card"
                                            }`}
                                          >
                                            <Text
                                              className={`text-[10px] font-bold ${
                                                isCorrect
                                                  ? "text-background"
                                                  : "text-muted-foreground"
                                              }`}
                                            >
                                              {isCorrect ? "✓" : String.fromCharCode(65 + oIdx)}
                                            </Text>
                                          </Pressable>
                                          <Input
                                            className="flex-1"
                                            value={opt}
                                            onChangeText={(val) =>
                                              updateBlock(idx, (b) =>
                                                b.type === "quiz_card"
                                                  ? {
                                                      ...b,
                                                      questions: b.questions.map(
                                                        (item, i) =>
                                                          i === qIdx
                                                            ? {
                                                                ...item,
                                                                options: item.options.map(
                                                                  (o, oi) =>
                                                                    oi === oIdx ? val : o
                                                                ),
                                                              }
                                                            : item
                                                      ),
                                                    }
                                                  : b
                                              )
                                            }
                                            placeholder={`Option ${oIdx + 1}`}
                                          />
                                        </View>
                                      );
                                    })}
                                    <Input
                                      value={q.explanation ?? ""}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "quiz_card"
                                            ? {
                                                ...b,
                                                questions: b.questions.map(
                                                  (item, i) =>
                                                    i === qIdx
                                                      ? {
                                                          ...item,
                                                          explanation:
                                                            val || undefined,
                                                        }
                                                      : item
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Explanation (why the ✓ option is correct)"
                                    />
                                  </View>
                                ))}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onPress={() =>
                                    updateBlock(idx, (b) =>
                                      b.type === "quiz_card"
                                        ? {
                                            ...b,
                                            questions: [
                                              ...b.questions,
                                              {
                                                question: "New question?",
                                                options: [
                                                  "Correct answer",
                                                  "Second option",
                                                  "Third option",
                                                ],
                                                correctIndex: 0,
                                                explanation: "Short explanation.",
                                              },
                                            ],
                                          }
                                        : b
                                    )
                                  }
                                >
                                  + Add Quiz Question
                                </Button>
                              </View>
                            ) : null}

                            {/* TERMINAL SIM EDITOR */}
                            {block.type === "terminal_sim" ? (
                              <View className="gap-2.5">
                                {block.steps.map((ts, tIdx) => (
                                  <View
                                    key={`ts-${tIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <Text className="text-[11px] font-semibold text-muted-foreground">
                                      {`Terminal Step #${tIdx + 1}`}
                                    </Text>
                                    <Input
                                      value={ts.command}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "terminal_sim"
                                            ? {
                                                ...b,
                                                steps: b.steps.map((s, i) =>
                                                  i === tIdx ? { ...s, command: val } : s
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Command"
                                    />
                                    <Input
                                      multiline
                                      value={ts.output}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "terminal_sim"
                                            ? {
                                                ...b,
                                                steps: b.steps.map((s, i) =>
                                                  i === tIdx ? { ...s, output: val } : s
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Terminal output"
                                    />
                                    <Input
                                      value={ts.note}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "terminal_sim"
                                            ? {
                                                ...b,
                                                steps: b.steps.map((s, i) =>
                                                  i === tIdx ? { ...s, note: val } : s
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Explanation note"
                                    />
                                  </View>
                                ))}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onPress={() =>
                                    updateBlock(idx, (b) =>
                                      b.type === "terminal_sim"
                                        ? {
                                            ...b,
                                            steps: [
                                              ...b.steps,
                                              {
                                                command: "ls -la",
                                                output: "total 8",
                                                note: "Lists files.",
                                              },
                                            ],
                                          }
                                        : b
                                    )
                                  }
                                >
                                  + Add Terminal Step
                                </Button>
                              </View>
                            ) : null}

                            {/* FLOW DIAGRAM NODE LABELS EDITOR */}
                            {block.type === "flow_diagram" ? (
                              <View className="gap-2">
                                {block.nodes.map((node, nIdx) => (
                                  <View
                                    key={`fn-${node.id}-${nIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <Text className="text-[11px] font-semibold text-muted-foreground">
                                      {`Node #${nIdx + 1} (${node.id})`}
                                    </Text>
                                    <Input
                                      value={node.label}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "flow_diagram"
                                            ? {
                                                ...b,
                                                nodes: b.nodes.map((n, i) =>
                                                  i === nIdx ? { ...n, label: val } : n
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Node label"
                                    />
                                    <Input
                                      value={node.sublabel ?? ""}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "flow_diagram"
                                            ? {
                                                ...b,
                                                nodes: b.nodes.map((n, i) =>
                                                  i === nIdx
                                                    ? {
                                                        ...n,
                                                        sublabel: val || undefined,
                                                      }
                                                    : n
                                                ),
                                              }
                                            : b
                                        )
                                      }
                                      placeholder="Sublabel (optional)"
                                    />
                                  </View>
                                ))}
                                <Text className="text-[11px] text-muted-foreground">
                                  Tip: Use Raw JSON or Refine with AI above to rewire graph edges.
                                </Text>
                              </View>
                            ) : null}

                            {/* ARCHITECTURE CARD EDITOR */}
                            {block.type === "architecture_card" ? (
                              <View className="gap-2">
                                <Input
                                  value={block.caption ?? ""}
                                  onChangeText={(val) =>
                                    updateBlock(idx, (b) =>
                                      b.type === "architecture_card"
                                        ? { ...b, caption: val || undefined }
                                        : b
                                    )
                                  }
                                  placeholder="Caption (optional)"
                                />
                                {block.layers.map((layer, lIdx) => (
                                  <View
                                    key={`al-${lIdx}`}
                                    className="rounded-lg border border-border bg-background p-3 gap-2"
                                  >
                                    <Text className="text-[11px] font-semibold text-muted-foreground">
                                      {`Layer #${lIdx + 1}`}
                                    </Text>
                                    {layer.nodes.map((ln, lnIdx) => (
                                      <View key={`aln-${lnIdx}`} className="gap-1.5">
                                        <Input
                                          value={ln.title}
                                          onChangeText={(val) =>
                                            updateBlock(idx, (b) =>
                                              b.type === "architecture_card"
                                                ? {
                                                    ...b,
                                                    layers: b.layers.map((ly, li) =>
                                                      li === lIdx
                                                        ? {
                                                            ...ly,
                                                            nodes: ly.nodes.map(
                                                              (nd, ni) =>
                                                                ni === lnIdx
                                                                  ? {
                                                                      ...nd,
                                                                      title: val,
                                                                    }
                                                                  : nd
                                                            ),
                                                          }
                                                        : ly
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                          placeholder="Component title"
                                        />
                                        <Input
                                          value={ln.subtitle ?? ""}
                                          onChangeText={(val) =>
                                            updateBlock(idx, (b) =>
                                              b.type === "architecture_card"
                                                ? {
                                                    ...b,
                                                    layers: b.layers.map((ly, li) =>
                                                      li === lIdx
                                                        ? {
                                                            ...ly,
                                                            nodes: ly.nodes.map(
                                                              (nd, ni) =>
                                                                ni === lnIdx
                                                                  ? {
                                                                      ...nd,
                                                                      subtitle:
                                                                        val ||
                                                                        undefined,
                                                                    }
                                                                  : nd
                                                            ),
                                                          }
                                                        : ly
                                                    ),
                                                  }
                                                : b
                                            )
                                          }
                                          placeholder="Subtitle (optional)"
                                        />
                                      </View>
                                    ))}
                                  </View>
                                ))}
                              </View>
                            ) : null}

                            {/* COMPARISON TABLE / COMMAND BUILDER / PREDICT OUTPUT / CALLOUT / VISUAL COMPARE */}
                            {block.type === "callout_card" ? (
                              <View className="gap-2">
                                <Input
                                  multiline
                                  value={block.body}
                                  onChangeText={(val) =>
                                    updateBlock(idx, (b) =>
                                      b.type === "callout_card"
                                        ? { ...b, body: val }
                                        : b
                                    )
                                  }
                                  placeholder="Callout message"
                                  className="min-h-16 py-2"
                                />
                                <Input
                                  value={block.collapsibleLabel ?? ""}
                                  onChangeText={(val) =>
                                    updateBlock(idx, (b) =>
                                      b.type === "callout_card"
                                        ? {
                                            ...b,
                                            collapsibleLabel: val || undefined,
                                          }
                                        : b
                                    )
                                  }
                                  placeholder="Collapsible label (optional)"
                                />
                                <Input
                                  multiline
                                  value={block.collapsibleBody ?? ""}
                                  onChangeText={(val) =>
                                    updateBlock(idx, (b) =>
                                      b.type === "callout_card"
                                        ? {
                                            ...b,
                                            collapsibleBody: val || undefined,
                                          }
                                        : b
                                    )
                                  }
                                  placeholder="Collapsible hidden details (optional)"
                                  className="min-h-14 py-2"
                                />
                              </View>
                            ) : block.type === "visual_compare" ||
                              block.type === "slot_lanes" ||
                              block.type === "card_grid" ||
                              block.type === "cell_matrix" ? (
                              <Text className="text-xs text-muted-foreground leading-5">
                                Switch to Raw JSON or Refine with AI above to edit visual panels, grids, matrices, lanes, or slots cleanly.
                              </Text>
                            ) : block.type === "comparison_table" ||
                            block.type === "command_builder" ||
                            block.type === "predict_output" ? (
                              <View className="gap-2">
                                {block.type === "command_builder" ? (
                                  <>
                                    <Input
                                      value={block.prompt}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "command_builder"
                                            ? { ...b, prompt: val }
                                            : b
                                        )
                                      }
                                      placeholder="Prompt"
                                    />
                                    <Input
                                      value={block.expectedOrder.join(" ")}
                                      onChangeText={(val) => {
                                        const parts = val
                                          .trim()
                                          .split(/\s+/)
                                          .filter(Boolean);
                                        if (parts.length >= 2) {
                                          updateBlock(idx, (b) =>
                                            b.type === "command_builder"
                                              ? {
                                                  ...b,
                                                  expectedOrder: parts,
                                                  tokens: [...parts].reverse(),
                                                }
                                              : b
                                          );
                                        }
                                      }}
                                      placeholder="Expected command tokens (space-separated)"
                                    />
                                    <Input
                                      value={block.explanation}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "command_builder"
                                            ? { ...b, explanation: val }
                                            : b
                                        )
                                      }
                                      placeholder="Explanation"
                                    />
                                  </>
                                ) : block.type === "predict_output" ? (
                                  <>
                                    <Input
                                      value={block.command}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "predict_output"
                                            ? { ...b, command: val }
                                            : b
                                        )
                                      }
                                      placeholder="Command"
                                    />
                                    <Input
                                      value={block.question}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "predict_output"
                                            ? { ...b, question: val }
                                            : b
                                        )
                                      }
                                      placeholder="Question"
                                    />
                                    <Input
                                      value={block.explanation}
                                      onChangeText={(val) =>
                                        updateBlock(idx, (b) =>
                                          b.type === "predict_output"
                                            ? { ...b, explanation: val }
                                            : b
                                        )
                                      }
                                      placeholder="Explanation"
                                    />
                                  </>
                                ) : (
                                  <Text className="text-xs text-muted-foreground leading-5">
                                    Switch to the Raw JSON tab or Refine with AI above to add or edit table columns and rows cleanly.
                                  </Text>
                                )}
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </Card>
                    </Animated.View>
                  );
                })}

                {/* Add New Block Strip */}
                <Card className="p-3.5 border-border bg-card gap-2.5">
                  <View className="flex-row items-center gap-1.5">
                    <Plus size={13} color="#FFFFFF" />
                    <Text className="text-xs font-semibold uppercase tracking-wider text-foreground">
                      Add New Block
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap gap-2">
                    {(
                      [
                        ["micro_cards", "+ Micro Cards"],
                        ["flashcards", "+ Flashcards"],
                        ["step_timeline", "+ Timeline"],
                        ["quiz_card", "+ Quiz"],
                        ["terminal_sim", "+ Terminal"],
                      ] as const
                    ).map(([kind, label]) => (
                      <Pressable
                        key={kind}
                        onPress={() => addBlock(kind)}
                        className="rounded-full border border-border bg-background px-3 py-2 active:opacity-80"
                      >
                        <Text className="text-xs font-semibold text-foreground">
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </Card>
              </View>
            </View>
          )}

          <Button
            variant="default"
            loading={saving}
            disabled={aiBusy}
            onPress={() => void handleSave()}
          >
            Save Lesson Changes
          </Button>
      </KeyboardScrollView>
    </Animated.View>
  );
}
