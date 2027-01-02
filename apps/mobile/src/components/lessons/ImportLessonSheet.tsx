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
import { SeriesChecklistPreview } from "@/components/lessons/SeriesChecklistPreview";
import {
  importConceptJson,
  saveCustomConcept,
  saveLessonSeries,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import {
  LESSON_STYLE_PRESETS,
  buildLessonPromptTemplate,
  buildLessonSeriesPromptTemplate,
  diagnoseNonLessonJson,
  extractJsonObject,
  extractJsonPayload,
  looksLikeLessonJsonPayload,
  looksLikeLessonSeriesJsonPayload,
  normalizeFlexibleSeriesJson,
  type AiConversionMode,
  type SeriesPartCount,
  type UserImportConcept,
  type UserImportSeries,
} from "@/schemas/lesson";
import {
  generateLessonSeriesWithAi,
  generateLessonWithAi,
  type AiGeneratedLessonResult,
} from "@/services/aiLessonService";
import {
  parseQuickMarkdownToConcept,
  splitMarkdownIntoConceptSeries,
} from "@/services/markdownParser";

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
  onImportedSeries?: (savedParts: ConceptWithProgress[]) => void;
  onRequestClose: () => void;
}

export function ImportLessonSheet({
  sections,
  hasAiKey,
  draft,
  onChangeDraft,
  onOpenSettings,
  onImported,
  onImportedSeries,
  onRequestClose,
}: ImportLessonSheetProps) {
  const [importKind, setImportKind] = useState<"single" | "series">("single");
  const [seriesPartCount, setSeriesPartCount] = useState<SeriesPartCount>("auto");
  const [stagedSeries, setStagedSeries] = useState<{
    series: UserImportSeries;
    sourceLabel: string;
  } | null>(null);
  const [savingSeries, setSavingSeries] = useState(false);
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
  const [clipboardIsSeries, setClipboardIsSeries] = useState(false);
  const [pasteCheckState, setPasteCheckState] = useState<
    "idle" | "checking" | "json" | "notes"
  >("idle");
  const [detectedJson, setDetectedJson] = useState<boolean>(() =>
    looksLikeLessonJsonPayload(draft.content)
  );
  const [detectedSeriesJson, setDetectedSeriesJson] = useState<boolean>(() =>
    looksLikeLessonSeriesJsonPayload(draft.content)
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
      setDetectedSeriesJson(false);
      setJsonSuggestedFolder(null);
      setPasteCheckState("idle");
      return;
    }
    // Paint spinner FIRST before running JSON parsing off the render path
    setPasteCheckState("checking");
    detectTimerRef.current = setTimeout(() => {
      const matchedSeries = looksLikeLessonSeriesJsonPayload(trimmed);
      const matched = matchedSeries || looksLikeLessonJsonPayload(trimmed);
      setDetectedSeriesJson(matchedSeries);
      setDetectedJson(matched);
      if (matched) {
        try {
          const extracted = matchedSeries
            ? extractJsonPayload(trimmed)
            : extractJsonObject(trimmed);
          const decoded = JSON.parse(extracted) as Record<string, unknown> | unknown[];
          if (Array.isArray(decoded)) {
            const first = decoded[0] as Record<string, unknown> | undefined;
            const raw =
              first && typeof first.category === "string"
                ? first.category
                : first && typeof first.section === "string"
                  ? first.section
                  : null;
            setJsonSuggestedFolder(raw?.trim() || null);
          } else {
            const raw =
              typeof decoded.category === "string"
                ? decoded.category
                : typeof decoded.section === "string"
                  ? decoded.section
                  : null;
            setJsonSuggestedFolder(raw?.trim() || null);
          }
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
      setDetectedSeriesJson(false);
      setStagedSeries(null);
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
      if (clip) {
        const isClipSeries = looksLikeLessonSeriesJsonPayload(clip);
        const isClipLesson = isClipSeries || looksLikeLessonJsonPayload(clip);
        if (isClipLesson) {
          setClipboardIsSeries(isClipSeries);
          setClipboardJsonHint(clip);
          return;
        }
      }
      setClipboardIsSeries(false);
      setClipboardJsonHint(null);
    } catch {
      setClipboardIsSeries(false);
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

  const hasContent = draft.content.trim().length > 0;
  const hasBracePair =
    draft.content.includes("{") && draft.content.includes("}");
  const isSeriesJson = hasContent && detectedSeriesJson && !forceNotesMode;
  const isJson = hasContent && (detectedJson || forceJsonMode) && !forceNotesMode;

  const nonJsonDiagnosis = useMemo(() => {
    if (pasteCheckState !== "notes" || isJson || !draft.content.trim()) {
      return null;
    }
    return diagnoseNonLessonJson(draft.content);
  }, [pasteCheckState, isJson, draft.content]);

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
    setStagedSeries(null);
    onChangeDraft((prev) => ({ ...prev, content: text, aiDraft: null }));
    triggerPasteCheck(text);
  };

  const handleClearContent = () => {
    if (!draft.content.trim()) return;
    setConfirmClear(true);
  };

  const handleCopyPrompt = async (modeOverride?: AiConversionMode) => {
    const modeToCopy = modeOverride ?? draft.aiMode;
    const inlineNotes = !isJson && draft.content.trim() ? draft.content.trim() : undefined;
    const template =
      importKind === "series"
        ? buildLessonSeriesPromptTemplate(
            sections,
            modeToCopy,
            seriesPartCount,
            inlineNotes
          )
        : buildLessonPromptTemplate(sections, modeToCopy, inlineNotes);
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

  const handleStageSeriesJson = () => {
    setError(null);
    setActiveAction("json");
    try {
      const extracted = extractJsonPayload(draft.content.trim());
      const decoded: unknown = JSON.parse(extracted);
      const parsedSeries = normalizeFlexibleSeriesJson(decoded);
      setStagedSeries({
        series: parsedSeries,
        sourceLabel: "SERIES JSON",
      });
    } catch (err) {
      setError(formatFriendlyImportError(err));
    } finally {
      setActiveAction(null);
    }
  };

  const handleSplitSeriesOffline = () => {
    if (!draft.content.trim()) {
      setError("Paste your notes first.");
      return;
    }
    setError(null);
    setActiveAction("offline");
    try {
      const parsedSeries = splitMarkdownIntoConceptSeries(
        draft.title,
        effectiveSection,
        draft.content,
        seriesPartCount
      );
      setStagedSeries({
        series: parsedSeries,
        sourceLabel: "OFFLINE SPLIT",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not split notes offline.");
    } finally {
      setActiveAction(null);
    }
  };

  const handleConfirmSaveSeries = async (payload: {
    category: string;
    lessons: UserImportConcept[];
    replaceOriginal: boolean;
  }) => {
    setSavingSeries(true);
    setError(null);
    try {
      const savedParts = await saveLessonSeries({
        category: payload.category,
        lessons: payload.lessons,
        prefixPartNumbers: true,
      });
      setStagedSeries(null);
      if (onImportedSeries) {
        onImportedSeries(savedParts);
      } else if (savedParts[0]) {
        onImported(savedParts[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save lesson series.");
    } finally {
      setSavingSeries(false);
    }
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
      if (importKind === "series") {
        const result = await generateLessonSeriesWithAi(
          draft.content,
          sections,
          draft.aiMode,
          seriesPartCount
        );
        setStagedSeries({
          series: result.series,
          sourceLabel: result.usedFallback
            ? `${result.providerLabel} (fallback)`
            : result.providerLabel,
        });
        return;
      }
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
                setDetectedJson(false);
                setDetectedSeriesJson(false);
                setStagedSeries(null);
                setJsonSuggestedFolder(null);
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
                setClipboardIsSeries(false);
                setForceNotesMode(false);
                setForceJsonMode(false);
                setStagedSeries(null);
                setError(null);
                onChangeDraft((prev) => ({
                  ...prev,
                  content: payload,
                  aiDraft: null,
                }));
                triggerPasteCheck(payload);
              }}
              className="rounded-lg bg-foreground px-3.5 py-3 flex-row items-center justify-between gap-2 active:opacity-85"
            >
              <View className="flex-1 min-w-0">
                <Text className="text-xs font-bold text-background">
                  {clipboardIsSeries
                    ? "Series JSON found in clipboard"
                    : "Lesson JSON found in clipboard"}
                </Text>
                <Text className="text-[11px] text-background/70">
                  Tap here to paste &amp; detect instantly
                </Text>
              </View>
              <View className="shrink-0 rounded-md bg-background px-2.5 py-1.5">
                <Text className="text-[11px] font-bold text-foreground">
                  {clipboardIsSeries ? "Paste Series" : "Paste JSON"}
                </Text>
              </View>
            </Pressable>
          ) : null}

          {/* Paste / Clear Action Strip (wraps cleanly inside card) */}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              {pasteCheckState === "checking" ? (
                <View className="flex-row items-center gap-1.5 rounded-full border border-foreground bg-secondary px-2.5 py-1">
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-foreground">
                    Checking...
                  </Text>
                </View>
              ) : (
                <Badge variant={isJson ? "default" : "outline"}>
                  {isSeriesJson
                    ? "SERIES JSON DETECTED"
                    : isJson
                      ? "JSON DETECTED"
                      : "NOTES / TEXT"}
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
            onFocus={() => {
              if (draft.content.trim().length === 0) {
                void checkClipboardForJson();
              }
            }}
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
          ) : nonJsonDiagnosis ? (
            <View
              className={`rounded-lg border px-3 py-2.5 gap-1 ${
                nonJsonDiagnosis.kind === "plain_notes"
                  ? "border-border bg-background"
                  : "border-foreground bg-background"
              }`}
            >
              <Text
                className={`text-xs font-semibold leading-4 ${
                  nonJsonDiagnosis.kind === "plain_notes"
                    ? "text-muted-foreground"
                    : "text-foreground"
                }`}
              >
                {nonJsonDiagnosis.kind === "truncated"
                  ? "Why it wasn't detected: Cut-off JSON"
                  : nonJsonDiagnosis.kind === "syntax"
                    ? "Why it wasn't detected: JSON syntax error"
                    : nonJsonDiagnosis.kind === "missing_schema"
                      ? "Why it wasn't detected: Missing lesson structure"
                      : "Plain notes detected"}
              </Text>
              <Text className="text-[11px] text-muted-foreground leading-4">
                {nonJsonDiagnosis.reason}
              </Text>
              <Text className="text-[11px] text-foreground/85 leading-4 mt-0.5">
                {`What to do: ${nonJsonDiagnosis.action}`}
              </Text>
            </View>
          ) : null}

          {stagedSeries ? (
            <Animated.View entering={FadeInDown.duration(180)}>
              <SeriesChecklistPreview
                series={stagedSeries.series}
                sourceLabel={stagedSeries.sourceLabel}
                existingSections={sections}
                defaultSection={useAutoFolder ? stagedSeries.series.category : effectiveSection}
                saving={savingSeries}
                onCancel={() => setStagedSeries(null)}
                onConfirmSave={handleConfirmSaveSeries}
              />
            </Animated.View>
          ) : isSeriesJson ? (
            <View className="gap-3">
              <View className="rounded-lg border border-foreground bg-background px-3 py-2.5">
                <Text className="text-xs font-semibold text-foreground leading-5">
                  Multi-part Lesson Series JSON detected. Preview &amp; pick which parts to save as chained lessons.
                </Text>
              </View>
              <Button
                variant="default"
                loading={activeAction === "json"}
                disabled={isBusy}
                onPress={handleStageSeriesJson}
              >
                Preview &amp; Choose Series Parts
              </Button>
            </View>
          ) : isJson ? (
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
              {/* Single Lesson vs Split into Series Toggle */}
              <View className="gap-2">
                <View className="flex-row gap-2">
                  {(
                    [
                      ["single", "Single Lesson"],
                      ["series", "Split into Series"],
                    ] as const
                  ).map(([val, label]) => {
                    const active = importKind === val;
                    return (
                      <Pressable
                        key={`ik-${val}`}
                        onPress={() => {
                          setImportKind(val);
                          setStagedSeries(null);
                        }}
                        className={`flex-1 rounded-lg border py-2.5 px-3 items-center ${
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

                {importKind === "series" ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, alignItems: "center" }}
                  >
                    <Text className="text-[11px] text-muted-foreground mr-1">
                      Parts:
                    </Text>
                    {(["auto", 3, 4, 5, 6, 7, 8] as const).map((cnt) => {
                      const active = seriesPartCount === cnt;
                      return (
                        <Pressable
                          key={`spc-${String(cnt)}`}
                          onPress={() => setSeriesPartCount(cnt)}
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
                ) : null}
              </View>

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
                      {importKind === "series"
                        ? "Split into Series with AI"
                        : draft.aiDraft
                          ? "Regenerate with AI"
                          : "Create Visual Lesson"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={activeAction === "offline"}
                      disabled={isBusy || !draft.content.trim()}
                      onPress={() =>
                        importKind === "series"
                          ? handleSplitSeriesOffline()
                          : void handleSaveOffline()
                      }
                    >
                      {importKind === "series"
                        ? "Split Offline & Preview Parts"
                        : `Save Offline to "${effectiveSection}"`}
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
                    placeholder={
                      importKind === "series"
                        ? "Series Title (optional)"
                        : "Title (optional)"
                    }
                  />
                  {renderSectionPicker("Save To Folder")}
                  <Button
                    variant="default"
                    loading={activeAction === "offline"}
                    disabled={isBusy || !draft.content.trim()}
                    onPress={() =>
                      importKind === "series"
                        ? handleSplitSeriesOffline()
                        : void handleSaveOffline()
                    }
                  >
                    {importKind === "series"
                      ? "Split Offline & Preview Parts"
                      : `Save to "${effectiveSection}"`}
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
