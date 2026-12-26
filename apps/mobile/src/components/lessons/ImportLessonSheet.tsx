import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import * as Clipboard from "expo-clipboard";
import { Check, Copy } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import { StyleWireframePreview } from "@/components/visuals/StyleWireframePreview";
import {
  importConceptJson,
  saveCustomConcept,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  LESSON_STYLE_PRESETS,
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
  const [copiedMode, setCopiedMode] = useState<AiConversionMode | null>(null);
  const [activeAction, setActiveAction] = useState<
    "ai" | "offline" | "json" | "saveDraft" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const formatFriendlyImportError = (err: unknown): string => {
    if (err && typeof err === "object" && "issues" in err && Array.isArray((err as { issues: unknown[] }).issues)) {
      const first = (err as { issues: Array<{ path?: (string | number)[]; message?: string }> }).issues[0];
      const field = first?.path?.length ? first.path.join(".") : "lesson";
      if (field === "blocks") {
        return 'This lesson JSON needs at least 1 valid content block in "blocks". Re-copy the JSON or tap "Use as Notes".';
      }
      return `Invalid "${field}": ${first?.message ?? "Please check the JSON format."}`;
    }
    const rawMsg = err instanceof Error ? err.message : "";
    if (rawMsg.trim().startsWith("[") && rawMsg.includes('"code"')) {
      try {
        const arr = JSON.parse(rawMsg) as Array<{ path?: (string | number)[]; message?: string }>;
        if (arr[0]) {
          const field = arr[0].path?.length ? arr[0].path.join(".") : "lesson";
          if (field === "blocks") {
            return 'This lesson JSON needs at least 1 valid content block in "blocks". Re-copy the JSON or tap "Use as Notes".';
          }
          return `Invalid "${field}": ${arr[0].message ?? "Please check the JSON format."}`;
        }
      } catch {}
    }
    return rawMsg || "Could not read that JSON. Try copying the full JSON block again.";
  };
  const [forceNotesMode, setForceNotesMode] = useState(false);
  const [forceJsonMode, setForceJsonMode] = useState(false);
  const [useAutoFolder, setUseAutoFolder] = useState(true);
  const [clipboardJsonHint, setClipboardJsonHint] = useState<string | null>(null);
  const [pasteCheckState, setPasteCheckState] = useState<
    "idle" | "checking" | "json" | "notes"
  >("idle");
  const [detectedJson, setDetectedJson] = useState<boolean>(() =>
    looksLikeLessonJsonPayload(draft.content)
  );
  const [jsonSuggestedFolder, setJsonSuggestedFolder] = useState<string | null>(
    null
  );
  const prevContentLenRef = useRef(draft.content.length);
  const detectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (detectTimerRef.current) clearTimeout(detectTimerRef.current);
    };
  }, []);

  const triggerPasteCheck = useCallback((text: string) => {
    if (detectTimerRef.current) clearTimeout(detectTimerRef.current);
    const trimmed = text.trim();
    if (!trimmed) {
      setDetectedJson(false);
      setJsonSuggestedFolder(null);
      setPasteCheckState("idle");
      return;
    }
    // Paint spinner FIRST before running JSON parsing off the render path
    setPasteCheckState("checking");
    detectTimerRef.current = setTimeout(() => {
      const matched = looksLikeLessonJsonPayload(trimmed);
      setDetectedJson(matched);
      if (matched) {
        try {
          const extracted = extractJsonObject(trimmed);
          const decoded = JSON.parse(extracted) as Record<string, unknown>;
          const raw =
            typeof decoded.category === "string"
              ? decoded.category
              : typeof decoded.section === "string"
                ? decoded.section
                : null;
          setJsonSuggestedFolder(raw?.trim() || null);
        } catch {
          setJsonSuggestedFolder(null);
        }
        setPasteCheckState("json");
      } else {
        setJsonSuggestedFolder(null);
        setPasteCheckState("notes");
      }
    }, 240);
  }, []);

  useEffect(() => {
    const prevLen = prevContentLenRef.current;
    const nextLen = draft.content.length;
    prevContentLenRef.current = nextLen;
    // Clear stale validation errors whenever the user replaces or edits pasted content
    if (nextLen !== prevLen) {
      setError(null);
    }
    if (nextLen === 0) {
      if (detectTimerRef.current) clearTimeout(detectTimerRef.current);
      setDetectedJson(false);
      setJsonSuggestedFolder(null);
      setPasteCheckState("idle");
      return;
    }
    // Always re-check asynchronously when content is pasted or changed
    if (nextLen - prevLen >= 15 || nextLen < prevLen) {
      triggerPasteCheck(draft.content);
    }
  }, [draft.content, triggerPasteCheck]);

  const checkClipboardForJson = useCallback(async () => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip && looksLikeLessonJsonPayload(clip)) {
        setClipboardJsonHint(clip);
      } else {
        setClipboardJsonHint(null);
      }
    } catch {
      setClipboardJsonHint(null);
    }
  }, []);

  useEffect(() => {
    if (draft.content.trim().length > 0) {
      setClipboardJsonHint(null);
      return;
    }
    void checkClipboardForJson();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void checkClipboardForJson();
      }
    });
    return () => sub.remove();
  }, [draft.content, checkClipboardForJson]);

  const isBusy = activeAction !== null;

  const hasBracePair =
    draft.content.includes("{") && draft.content.includes("}");
  const isJson = (detectedJson || forceJsonMode) && !forceNotesMode;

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
    setForceJsonMode(false);
    setConfirmClear(false);
    onChangeDraft((prev) => ({ ...prev, content: text, aiDraft: null }));
  };

  const handleClearContent = () => {
    if (!draft.content.trim()) return;
    setConfirmClear(true);
  };

  const handleCopyPrompt = async (modeOverride?: AiConversionMode) => {
    const modeToCopy = modeOverride ?? draft.aiMode;
    const inlineNotes = !isJson && draft.content.trim() ? draft.content.trim() : undefined;
    const template = buildLessonPromptTemplate(sections, modeToCopy, inlineNotes);
    await Clipboard.setStringAsync(template);
    onChangeDraft((prev) => ({
      ...prev,
      aiMode: modeToCopy,
      aiDraft: prev.aiMode === modeToCopy ? prev.aiDraft : null,
    }));
    setCopiedMode(modeToCopy);
    setTimeout(() => {
      setCopiedMode((prev) => (prev === modeToCopy ? null : prev));
    }, 2000);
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
      setError(formatFriendlyImportError(err));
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
      const saved = await saveCustomConcept({
        ...parsed,
        allowOverwrite: false,
      });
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
        allowOverwrite: false,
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
                setForceJsonMode(false);
                setPasteCheckState("idle");
                onChangeDraft((prev) => ({ ...prev, content: "", aiDraft: null }));
              }}
            />
          </View>
        ) : null}

        <Card className="p-4 border-border bg-card gap-3.5">
          {/* 1-tap Clipboard JSON Auto-Detect Banner (bypasses Samsung/Gboard TextInput paste quirk) */}
          {clipboardJsonHint && draft.content.trim().length === 0 ? (
            <Pressable
              onPress={() => {
                const payload = clipboardJsonHint;
                setClipboardJsonHint(null);
                setForceNotesMode(false);
                setForceJsonMode(false);
                setError(null);
                onChangeDraft((prev) => ({
                  ...prev,
                  content: payload,
                  aiDraft: null,
                }));
              }}
              className="rounded-lg bg-foreground px-3.5 py-3 flex-row items-center justify-between gap-2 active:opacity-85"
            >
              <View className="flex-1">
                <Text className="text-xs font-bold text-background">
                  Lesson JSON found in clipboard
                </Text>
                <Text className="text-[11px] text-background/70">
                  Tap here to paste &amp; detect instantly
                </Text>
              </View>
              <View className="rounded-md bg-background px-2.5 py-1.5">
                <Text className="text-[11px] font-bold text-foreground">
                  Paste JSON
                </Text>
              </View>
            </Pressable>
          ) : null}

          {/* Paste / Clear Action Strip (wraps cleanly inside card) */}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              {draft.content.trim().length === 0 ? (
            <Text className="text-[11px] text-muted-foreground leading-4">
              Tip: On Samsung Keyboard, tap the Paste button above (or the clipboard banner) for instant JSON detection.
            </Text>
          ) : null}

          {pasteCheckState === "checking" ? (
                <View className="flex-row items-center gap-1.5 rounded-full border border-foreground bg-secondary px-2.5 py-1">
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-foreground">
                    Checking...
                  </Text>
                </View>
              ) : (
                <Badge variant={isJson ? "default" : "outline"}>
                  {isJson ? "JSON DETECTED" : "NOTES / TEXT"}
                </Badge>
              )}
              {pasteCheckState !== "checking" && (detectedJson || hasBracePair) ? (
                <Pressable
                  onPress={() => {
                    setError(null);
                    if (isJson) {
                      setForceNotesMode(true);
                      setForceJsonMode(false);
                    } else {
                      setForceNotesMode(false);
                      setForceJsonMode(true);
                    }
                  }}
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
            autoCorrect={false}
            spellCheck={false}
            autoCapitalize="none"
            onChangeText={(text) => {
              if (text !== draft.content) {
                setError(null);
                onChangeDraft((prev) => ({ ...prev, content: text, aiDraft: null }));
              }
            }}
            onChange={(e) => {
              const nextText = e.nativeEvent.text;
              if (typeof nextText === "string" && nextText !== draft.content) {
                setError(null);
                onChangeDraft((prev) => ({ ...prev, content: nextText, aiDraft: null }));
              }
            }}
            onContentSizeChange={(e) => {
              // Android keyboard clipboard taps can expand the native EditText height
              // without firing onChangeText or onSelectionChange.
              if (
                draft.content.trim().length === 0 &&
                e.nativeEvent.contentSize.height > 120
              ) {
                void Clipboard.getStringAsync().then((clip) => {
                  if (clip && clip.trim().length > 0) {
                    setError(null);
                    setForceNotesMode(false);
                    setForceJsonMode(false);
                    onChangeDraft((prev) =>
                      prev.content.trim().length === 0
                        ? { ...prev, content: clip, aiDraft: null }
                        : prev
                    );
                  }
                });
              }
            }}
            onSelectionChange={(e) => {
              // Android keyboard clipboard pastes sometimes advance the cursor
              // before flushing onChangeText; if selection.end exceeds React state,
              // pull the clipboard immediately so JSON detection fires without long-press.
              const cursorEnd = e.nativeEvent.selection.end;
              if (cursorEnd > draft.content.length + 1) {
                void Clipboard.getStringAsync().then((clip) => {
                  if (clip && clip.length >= cursorEnd && clip !== draft.content) {
                    setError(null);
                    setForceNotesMode(false);
                    setForceJsonMode(false);
                    onChangeDraft((prev) =>
                      prev.content.length < clip.length
                        ? { ...prev, content: clip, aiDraft: null }
                        : prev
                    );
                  }
                });
              }
            }}
            onEndEditing={(e) => {
              const latest = e.nativeEvent.text;
              if (typeof latest === "string" && latest !== draft.content) {
                setError(null);
                onChangeDraft((prev) => ({ ...prev, content: latest, aiDraft: null }));
              }
            }}
            placeholder="Paste anything here — study notes, ChatGPT replies, or JSON..."
            textAlignVertical="top"
            className="min-h-40 py-3"
            style={{ fontFamily: "monospace", fontSize: 12 }}
          />

          {draft.content.trim().length === 0 ? (
            <Text className="text-[11px] text-muted-foreground leading-4">
              Tip: On Samsung Keyboard, tap the Paste button above (or the clipboard banner) for instant JSON detection.
            </Text>
          ) : null}

          {pasteCheckState === "checking" ? (
            <View className="flex-row items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text className="text-xs text-muted-foreground">
                Checking if pasted text is a lesson JSON...
              </Text>
            </View>
          ) : pasteCheckState === "notes" && !isJson ? (
            <View className="rounded-lg border border-border bg-background px-3 py-2">
              <Text className="text-xs text-muted-foreground leading-4">
                Not a lesson JSON — treated as plain notes. Pick a style below to copy an AI prompt, or tap Save Offline.
              </Text>
            </View>
          ) : null}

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
              {/* Unified 6-Style Blueprint Carousel (drives In-App AI & 1-tap Copy Prompt) */}
              <View className="gap-2.5">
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
                    const isSelected = draft.aiMode === preset.id;
                    const isCopied = copiedMode === preset.id;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() =>
                          onChangeDraft((prev) => ({
                            ...prev,
                            aiMode: preset.id,
                            aiDraft: prev.aiMode === preset.id ? prev.aiDraft : null,
                          }))
                        }
                        style={{ width: 224 }}
                        className={`rounded-xl border p-3 gap-2.5 ${
                          isSelected
                            ? "border-foreground bg-elevated"
                            : "border-border bg-card"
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
                            void handleCopyPrompt(preset.id);
                          }}
                          className={`flex-row items-center justify-center gap-1.5 rounded-lg border py-2 min-h-9 active:opacity-80 ${
                            isCopied
                              ? "border-foreground bg-foreground"
                              : "border-border bg-background"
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

                {/* Step-by-step instructions for using Lesson Style Blueprint prompts */}
                <View className="rounded-lg border border-border bg-background/80 p-3 gap-2">
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground"
                  >
                    How to use these prompts
                  </Text>
                  <View className="gap-1.5">
                    {[
                      {
                        step: "1",
                        text: "Swipe & pick a style above, then tap Copy Prompt. (If you already typed notes in the box, they are included automatically.)",
                      },
                      {
                        step: "2",
                        text: "Paste into ChatGPT, Gemini, or Claude — inside an existing chat to convert its reply above, or with your notes pasted below it.",
                      },
                      {
                        step: "3",
                        text: "Copy the ```json code block reply, come back here, tap Paste at the top, pick a folder, and tap Save.",
                      },
                    ].map((item) => (
                      <View key={item.step} className="flex-row items-start gap-2">
                        <View className="w-4 h-4 rounded-full bg-secondary border border-border items-center justify-center mt-0.5">
                          <Text
                            style={{ fontFamily: "monospace" }}
                            className="text-[9px] font-bold text-foreground"
                          >
                            {item.step}
                          </Text>
                        </View>
                        <Text className="text-[11px] text-muted-foreground flex-1 leading-4">
                          {item.text}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {!hasAiKey ? (
                    <View className="flex-row items-center justify-between gap-2 pt-1.5 border-t border-border">
                      <Text className="text-[11px] text-muted-foreground flex-1 leading-4">
                        Want 1-tap generation inside the app?
                      </Text>
                      <Button
                        variant="outline"
                        size="sm"
                        onPress={onOpenSettings}
                      >
                        Add AI Key
                      </Button>
                    </View>
                  ) : null}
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

      </KeyboardScrollView>
    </Animated.View>
  );
}
