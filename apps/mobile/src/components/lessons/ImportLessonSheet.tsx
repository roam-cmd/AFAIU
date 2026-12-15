import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import * as Clipboard from "expo-clipboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import {
  importConceptJson,
  saveCustomConcept,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  buildLessonPromptTemplate,
  extractJsonObject,
  looksLikeLessonJsonPayload,
  type AiConversionMode,
} from "@/schemas/lesson";
import {
  generateLessonWithAi,
  type AiGeneratedLessonResult,
} from "@/services/aiLessonService";
import { parseQuickMarkdownToConcept } from "@/services/markdownParser";

export interface ImportDraftState {
  content: string;
  title: string;
  selectedSection: string;
  newSectionName: string;
  creatingNewSection: boolean;
  aiMode: AiConversionMode;
  aiDraft: AiGeneratedLessonResult | null;
}

interface ImportLessonSheetProps {
  sections: string[];
  hasAiKey: boolean;
  draft: ImportDraftState;
  onChangeDraft: (updater: (prev: ImportDraftState) => ImportDraftState) => void;
  onOpenSettings: () => void;
  onImported: (concept: ConceptWithProgress) => void;
  onRequestClose: () => void;
}

export function ImportLessonSheet({
  sections,
  hasAiKey,
  draft,
  onChangeDraft,
  onOpenSettings,
  onImported,
  onRequestClose,
}: ImportLessonSheetProps) {
  const [copied, setCopied] = useState(false);
  const [activeAction, setActiveAction] = useState<
    "ai" | "offline" | "json" | "saveDraft" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [showFreeHelper, setShowFreeHelper] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [forceNotesMode, setForceNotesMode] = useState(false);
  const [useAutoFolder, setUseAutoFolder] = useState(true);

  const isBusy = activeAction !== null;

  const detectedJson = useMemo(
    () => looksLikeLessonJsonPayload(draft.content),
    [draft.content]
  );
  const isJson = detectedJson && !forceNotesMode;

  const jsonSuggestedFolder = useMemo(() => {
    if (!isJson) return null;
    try {
      const extracted = extractJsonObject(draft.content);
      const decoded = JSON.parse(extracted) as Record<string, unknown>;
      const raw =
        typeof decoded.category === "string"
          ? decoded.category
          : typeof decoded.section === "string"
            ? decoded.section
            : null;
      return raw?.trim() || null;
    } catch {
      return null;
    }
  }, [draft.content, isJson]);

  const effectiveSection = useMemo(() => {
    if (draft.creatingNewSection && draft.newSectionName.trim()) {
      return draft.newSectionName.trim();
    }
    return draft.selectedSection || sections[0] || "General";
  }, [draft.creatingNewSection, draft.newSectionName, draft.selectedSection, sections]);

  const jsonTargetSection = useMemo(() => {
    if (useAutoFolder && jsonSuggestedFolder) {
      return jsonSuggestedFolder;
    }
    return effectiveSection;
  }, [useAutoFolder, jsonSuggestedFolder, effectiveSection]);

  const handlePasteClipboard = async () => {
    setError(null);
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setError("Your clipboard is empty.");
      return;
    }
    setForceNotesMode(false);
    setConfirmClear(false);
    onChangeDraft((prev) => ({ ...prev, content: text, aiDraft: null }));
  };

  const handleClearContent = () => {
    if (!draft.content.trim()) return;
    setConfirmClear(true);
  };

  const handleCopyPrompt = async () => {
    const inlineNotes = !isJson && draft.content.trim() ? draft.content.trim() : undefined;
    const template = buildLessonPromptTemplate(sections, draft.aiMode, inlineNotes);
    await Clipboard.setStringAsync(template);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveJson = async () => {
    setError(null);
    setActiveAction("json");
    try {
      const saved = await importConceptJson(
        draft.content.trim(),
        jsonTargetSection
      );
      onImported(saved);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read that JSON. Try copying the full JSON block again."
      );
    } finally {
      setActiveAction(null);
    }
  };

  const handleSaveOffline = async () => {
    if (!draft.content.trim()) {
      setError("Paste your notes first.");
      return;
    }
    setError(null);
    setActiveAction("offline");
    try {
      const parsed = parseQuickMarkdownToConcept(
        draft.title,
        effectiveSection,
        draft.content
      );
      const saved = await saveCustomConcept(parsed);
      onImported(saved);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save your notes."
      );
    } finally {
      setActiveAction(null);
    }
  };

  const handleCreateWithAi = async () => {
    if (!draft.content.trim()) {
      setError("Paste your notes or a topic first.");
      return;
    }
    setError(null);
    setActiveAction("ai");
    try {
      const result = await generateLessonWithAi(
        draft.content,
        sections,
        draft.aiMode
      );
      onChangeDraft((prev) => ({
        ...prev,
        aiDraft: result,
        creatingNewSection: useAutoFolder
          ? result.isNewSection
          : prev.creatingNewSection,
        newSectionName: useAutoFolder
          ? result.isNewSection
            ? result.suggestedSection
            : prev.newSectionName
          : prev.newSectionName,
        selectedSection: useAutoFolder
          ? result.isNewSection
            ? prev.selectedSection
            : result.suggestedSection
          : prev.selectedSection,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI could not format this note.");
    } finally {
      setActiveAction(null);
    }
  };

  const handleSaveAiDraft = async () => {
    if (!draft.aiDraft) return;
    setError(null);
    setActiveAction("saveDraft");
    try {
      const saved = await saveCustomConcept({
        ...draft.aiDraft.concept,
        category: effectiveSection,
      });
      onImported(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save lesson.");
    } finally {
      setActiveAction(null);
    }
  };

  const renderSectionPicker = (
    label: string,
    autoOption?: { label: string; active: boolean; onSelect: () => void }
  ) => (
    <View className="gap-2">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground"
      >
        {label}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {autoOption ? (
          <Pressable
            onPress={autoOption.onSelect}
            className={`rounded-full border px-3.5 py-2 min-h-10 justify-center ${
              autoOption.active
                ? "border-foreground bg-foreground"
                : "border-border bg-background"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                autoOption.active ? "text-background" : "text-foreground"
              }`}
            >
              {autoOption.label}
            </Text>
          </Pressable>
        ) : null}
        {sections.map((sec) => {
          const active =
            !(autoOption?.active ?? false) &&
            !draft.creatingNewSection &&
            draft.selectedSection === sec;
          return (
            <Pressable
              key={sec}
              onPress={() => {
                setUseAutoFolder(false);
                onChangeDraft((prev) => ({
                  ...prev,
                  creatingNewSection: false,
                  selectedSection: sec,
                }));
              }}
              className={`rounded-full border px-3.5 py-2 min-h-10 justify-center ${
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
            setUseAutoFolder(false);
            onChangeDraft((prev) => ({ ...prev, creatingNewSection: true }));
          }}
          className={`rounded-full border px-3.5 py-2 min-h-10 justify-center ${
            !(autoOption?.active ?? false) && draft.creatingNewSection
              ? "border-foreground bg-foreground"
              : "border-border bg-background"
          }`}
        >
          <Text
            className={`text-xs font-semibold ${
              !(autoOption?.active ?? false) && draft.creatingNewSection
                ? "text-background"
                : "text-foreground"
            }`}
          >
            + New Folder
          </Text>
        </Pressable>
      </ScrollView>

      {!(autoOption?.active ?? false) && draft.creatingNewSection ? (
        <Input
          autoFocus
          value={draft.newSectionName}
          onChangeText={(val) =>
            onChangeDraft((prev) => ({ ...prev, newSectionName: val }))
          }
          placeholder="Name your new folder (e.g. Interview Prep)"
        />
      ) : null}
    </View>
  );

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={56}
        contentContainerStyle={{ padding: 20 }}
      >
        <View className="flex-row items-center justify-between mb-5">
          <View className="flex-1 pr-3">
            <Text variant="h3" className="text-foreground">
              Add Lesson
            </Text>
            <Text variant="muted" className="mt-0.5">
              Paste notes, ChatGPT text, or a lesson JSON.
            </Text>
          </View>
          <Button variant="outline" size="sm" onPress={onRequestClose}>
            Close
          </Button>
        </View>

        {error ? (
          <View className="rounded-xl bg-foreground p-3.5 mb-4 border border-foreground">
            <Text className="text-xs font-medium text-background leading-5">
              {error}
            </Text>
          </View>
        ) : null}

        {confirmClear ? (
          <View className="mb-4">
            <InlineConfirmCard
              title="Clear pasted text?"
              message="This will empty the box so you can paste something new."
              confirmLabel="Clear"
              onCancel={() => setConfirmClear(false)}
              onConfirm={() => {
                setConfirmClear(false);
                setError(null);
                setForceNotesMode(false);
                onChangeDraft((prev) => ({ ...prev, content: "", aiDraft: null }));
              }}
            />
          </View>
        ) : null}

        <Card className="p-4 border-border bg-card gap-3.5">
          {/* Paste / Clear Action Strip (wraps cleanly inside card) */}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge variant={isJson ? "default" : "outline"}>
                {isJson ? "JSON DETECTED" : "NOTES / TEXT"}
              </Badge>
              {detectedJson ? (
                <Pressable
                  onPress={() => setForceNotesMode((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded border border-border active:opacity-75"
                >
                  <Text className="text-[11px] font-semibold text-muted-foreground">
                    {isJson ? "Use as Notes" : "Use as JSON"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View className="flex-row items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-9 px-3 py-1"
                textClassName="text-xs"
                onPress={() => void handlePasteClipboard()}
              >
                Paste
              </Button>
              {draft.content.trim().length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-9 px-3 py-1"
                  textClassName="text-xs"
                  onPress={handleClearContent}
                >
                  Clear
                </Button>
              ) : null}
            </View>
          </View>

          <Input
            multiline
            numberOfLines={7}
            value={draft.content}
            onChangeText={(text) =>
              onChangeDraft((prev) => ({ ...prev, content: text, aiDraft: null }))
            }
            placeholder="Paste anything here — study notes, ChatGPT replies, or JSON..."
            textAlignVertical="top"
            className="min-h-40 py-3"
            style={{ fontFamily: "monospace", fontSize: 12 }}
          />

          {isJson ? (
            <View className="gap-3">
              {renderSectionPicker(
                "Save To Folder",
                jsonSuggestedFolder
                  ? {
                      label: `Auto: ${jsonSuggestedFolder}`,
                      active: useAutoFolder,
                      onSelect: () => {
                        setUseAutoFolder(true);
                        onChangeDraft((prev) => ({
                          ...prev,
                          creatingNewSection: false,
                        }));
                      },
                    }
                  : undefined
              )}
              <Button
                variant="default"
                loading={activeAction === "json"}
                disabled={isBusy}
                onPress={() => void handleSaveJson()}
              >
                {`Save to "${jsonTargetSection}"`}
              </Button>
            </View>
          ) : (
            <>
              {/* Unified Style Toggle (drives both In-App AI and Free Copy Prompt) */}
              <View className="gap-2">
                <Text
                  variant="small"
                  className="uppercase tracking-widest text-muted-foreground"
                >
                  Lesson Style
                </Text>
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        aiMode: "enhance",
                        aiDraft: null,
                      }))
                    }
                    className={`flex-1 rounded-md border px-3 py-2.5 min-h-11 justify-center ${
                      draft.aiMode === "enhance"
                        ? "border-foreground bg-foreground"
                        : "border-border bg-background"
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold text-center ${
                        draft.aiMode === "enhance"
                          ? "text-background"
                          : "text-foreground"
                      }`}
                    >
                      Simplify & Visualize
                    </Text>
                    <Text
                      className={`text-[11px] text-center mt-0.5 ${
                        draft.aiMode === "enhance"
                          ? "text-background/70"
                          : "text-muted-foreground"
                      }`}
                    >
                      Short cards & diagrams
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        aiMode: "exact",
                        aiDraft: null,
                      }))
                    }
                    className={`flex-1 rounded-md border px-3 py-2.5 min-h-11 justify-center ${
                      draft.aiMode === "exact"
                        ? "border-foreground bg-foreground"
                        : "border-border bg-background"
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold text-center ${
                        draft.aiMode === "exact"
                          ? "text-background"
                          : "text-foreground"
                      }`}
                    >
                      Keep Exact Words
                    </Text>
                    <Text
                      className={`text-[11px] text-center mt-0.5 ${
                        draft.aiMode === "exact"
                          ? "text-background/70"
                          : "text-muted-foreground"
                      }`}
                    >
                      No rewriting
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* AI Draft Preview (shows section suggestion only AFTER AI generates — zero duplicate picker!) */}
              {draft.aiDraft ? (
                <Animated.View entering={FadeInDown.duration(220)}>
                  <Card className="p-3.5 border-foreground bg-background gap-3">
                    <View className="flex-row items-center justify-between">
                      <Badge variant="default">
                        {draft.aiDraft.isNewSection
                          ? "NEW SECTION SUGGESTED"
                          : "EXISTING SECTION"}
                      </Badge>
                      <Text className="text-xs text-muted-foreground">
                        {draft.aiDraft.usedFallback
                          ? `${draft.aiDraft.providerLabel} (fallback)`
                          : draft.aiDraft.providerLabel}
                      </Text>
                    </View>
                    <Text className="text-base font-semibold text-foreground">
                      {draft.aiDraft.concept.title}
                    </Text>
                    <Text className="text-xs text-muted-foreground leading-5">
                      {draft.aiDraft.reason}
                    </Text>

                    {renderSectionPicker("Confirm or Change Folder")}

                    <Button
                      variant="default"
                      loading={activeAction === "saveDraft"}
                      disabled={isBusy}
                      onPress={() => void handleSaveAiDraft()}
                    >
                      {`Save to "${effectiveSection}"`}
                    </Button>
                  </Card>
                </Animated.View>
              ) : null}

              {hasAiKey ? (
                <View className="gap-3">
                  {!draft.aiDraft
                    ? renderSectionPicker("Destination Folder", {
                        label: "AI Auto",
                        active: useAutoFolder,
                        onSelect: () => {
                          setUseAutoFolder(true);
                          onChangeDraft((prev) => ({
                            ...prev,
                            creatingNewSection: false,
                          }));
                        },
                      })
                    : null}
                  <View className="gap-2.5">
                    <Button
                      variant="default"
                      loading={activeAction === "ai"}
                      disabled={isBusy || !draft.content.trim()}
                      onPress={() => void handleCreateWithAi()}
                    >
                      {draft.aiDraft
                        ? "Regenerate with AI"
                        : "Create Visual Lesson"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={activeAction === "offline"}
                      disabled={isBusy || !draft.content.trim()}
                      onPress={() => void handleSaveOffline()}
                    >
                      {`Save Offline to "${effectiveSection}"`}
                    </Button>
                  </View>
                </View>
              ) : (
                <View className="gap-3">
                  <Input
                    value={draft.title}
                    onChangeText={(val) =>
                      onChangeDraft((prev) => ({ ...prev, title: val }))
                    }
                    placeholder="Title (optional)"
                  />
                  {renderSectionPicker("Save To Folder")}
                  <Button
                    variant="default"
                    loading={activeAction === "offline"}
                    disabled={isBusy || !draft.content.trim()}
                    onPress={() => void handleSaveOffline()}
                  >
                    {`Save to "${effectiveSection}"`}
                  </Button>
                </View>
              )}
            </>
          )}
        </Card>

        {/* Clean Collapsible Helper for Free ChatGPT / Gemini Prompt Flow */}
        <Card className="p-4 mt-4 border-border bg-card gap-3">
          <Pressable
            onPress={() => setShowFreeHelper((prev) => !prev)}
            className="flex-row items-center justify-between"
          >
            <View className="flex-1 pr-2">
              <Text className="text-sm font-semibold text-foreground">
                Use ChatGPT or Gemini for free
              </Text>
              <Text className="text-xs text-muted-foreground mt-0.5">
                Get diagrams & quizzes without an API key
              </Text>
            </View>
            <Text className="text-xs font-semibold text-foreground">
              {showFreeHelper ? "Hide" : "Show"}
            </Text>
          </Pressable>

          {showFreeHelper ? (
            <View className="gap-2.5 pt-1">
              <Text className="text-xs text-muted-foreground leading-5">
                1. Tap Copy Prompt below and paste it into ChatGPT or Gemini along with your notes.{"\n"}
                2. Copy its reply, come back here, and tap Paste above.
              </Text>
              <View className="flex-row gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onPress={() => void handleCopyPrompt()}
                >
                  {copied ? "Prompt Copied!" : "Copy Prompt"}
                </Button>
                {!hasAiKey ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onPress={onOpenSettings}
                  >
                    Add AI Key
                  </Button>
                ) : null}
              </View>
            </View>
          ) : null}
        </Card>
      </KeyboardScrollView>
    </Animated.View>
  );
}
