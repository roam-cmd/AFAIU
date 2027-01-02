import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import {
  Bookmark,
  Check,
  Copy,
  ListChecks,
  Play,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import type { ConceptWithProgress } from "@/db/conceptRepository";
import {
  buildFolderQuizPrompt,
  buildOfflineFolderQuiz,
  clampQuizCount,
  parseFolderQuizJson,
  type FolderQuizMode,
  type FolderQuizQuestion,
  type SavedFolderQuiz,
} from "@/services/folderQuizService";
import { generateFolderQuizWithAi } from "@/services/aiLessonService";
import {
  buildFolderScopeOptions,
  getScopeDisplayLabel,
  matchesFolderScope,
} from "@/services/folderPaths";

const DIFFICULTY_OPTIONS: Array<{
  id: FolderQuizMode;
  label: string;
  hint: string;
}> = [
  { id: "easy", label: "Easy", hint: "Core facts" },
  { id: "medium", label: "Medium", hint: "Application" },
  { id: "difficult", label: "Difficult", hint: "Complex" },
  { id: "mixed", label: "Mixed", hint: "Easy → Hard" },
];

const COUNT_PRESETS = [10, 15, 20] as const;

export interface ActiveFolderQuizSession {
  savedQuizId: string | null;
  folderName: string;
  title: string;
  difficultyMode: FolderQuizMode;
  questions: FolderQuizQuestion[];
}

interface FolderQuizSetupCardProps {
  concepts: ConceptWithProgress[];
  folderNames: string[];
  hasAiKey: boolean;
  savedQuizzes: SavedFolderQuiz[];
  onStartQuiz: (session: ActiveFolderQuizSession) => void;
  onDeleteSavedQuiz: (quizId: string) => Promise<void>;
  onOpenLesson?: (slug: string) => void;
}

export function FolderQuizSetupCard({
  concepts,
  folderNames,
  hasAiKey,
  savedQuizzes,
  onStartQuiz,
  onDeleteSavedQuiz,
}: FolderQuizSetupCardProps) {
  const [selectedFolder, setSelectedFolder] = useState<string>(
    folderNames[0] ?? ""
  );
  const [difficultyMode, setDifficultyMode] = useState<FolderQuizMode>("mixed");
  const [countPreset, setCountPreset] = useState<number | "custom">(10);
  const [customCountStr, setCustomCountStr] = useState("25");
  const [busy, setBusy] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const scopeOptions = useMemo(
    () => buildFolderScopeOptions(folderNames),
    [folderNames]
  );

  const effectiveFolder = scopeOptions.some((opt) => opt.value === selectedFolder)
    ? selectedFolder
    : (scopeOptions[0]?.value ?? "");

  const effectiveFolderLabel = getScopeDisplayLabel(effectiveFolder);

  const folderConcepts = useMemo(
    () => concepts.filter((c) => matchesFolderScope(c.category, effectiveFolder)),
    [concepts, effectiveFolder]
  );

  const targetCount = useMemo(() => {
    if (countPreset === "custom") {
      return clampQuizCount(Number(customCountStr));
    }
    return countPreset;
  }, [countPreset, customCountStr]);

  const handleGenerateAiQuiz = async () => {
    if (!effectiveFolder || folderConcepts.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await generateFolderQuizWithAi({
        folderName: effectiveFolderLabel,
        concepts: folderConcepts,
        difficultyMode,
        count: targetCount,
      });
      onStartQuiz({
        savedQuizId: null,
        folderName: effectiveFolderLabel,
        title: result.title,
        difficultyMode,
        questions: result.questions,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate quiz. Try Copy Quiz Prompt or Offline Quiz."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStartOfflineQuiz = () => {
    if (!effectiveFolder || folderConcepts.length === 0) return;
    setError(null);
    setNotice(null);
    const questions = buildOfflineFolderQuiz(
      folderConcepts,
      difficultyMode,
      targetCount
    );
    if (questions.length === 0) {
      setError("Add at least 2 lessons or a quiz block to this folder first.");
      return;
    }
    onStartQuiz({
      savedQuizId: null,
      folderName: effectiveFolderLabel,
      title: `${effectiveFolderLabel} — Offline Quiz`,
      difficultyMode,
      questions,
    });
  };

  const handleCopyPrompt = async () => {
    if (!effectiveFolder || folderConcepts.length === 0) return;
    setError(null);
    const prompt = buildFolderQuizPrompt({
      folderName: effectiveFolderLabel,
      concepts: folderConcepts,
      difficultyMode,
      count: targetCount,
    });
    await Clipboard.setStringAsync(prompt);
    setCopiedPrompt(true);
    setPasteBoxOpen(true);
    setNotice(
      `Quiz prompt copied with ${folderConcepts.length} lesson${folderConcepts.length === 1 ? "" : "s"} embedded. Paste into ChatGPT/Gemini, then paste its JSON reply below.`
    );
    setTimeout(() => setCopiedPrompt(false), 2200);
  };

  const handleImportPastedQuiz = async (rawSource?: string) => {
    setError(null);
    setNotice(null);
    try {
      const text = rawSource ?? (pasteDraft.trim() || (await Clipboard.getStringAsync()));
      if (!text.trim()) {
        setError("Clipboard is empty. Copy the JSON quiz reply first.");
        return;
      }
      setPasteDraft(text);
      const parsed = parseFolderQuizJson(text, folderConcepts);
      setPasteDraft("");
      setPasteBoxOpen(false);
      onStartQuiz({
        savedQuizId: null,
        folderName: effectiveFolder,
        title: parsed.title,
        difficultyMode,
        questions: parsed.questions,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not parse quiz JSON."
      );
    }
  };

  return (
    <Card className="p-4 border-border bg-card gap-3.5">
      <View className="flex-row items-center justify-between gap-2.5">
        <View className="flex-row items-center gap-2 flex-1 min-w-0">
          <ListChecks size={18} color="#FFFFFF" />
          <Text className="text-base font-bold text-foreground flex-1" numberOfLines={1}>
            Folder Multiple-Choice Quiz
          </Text>
        </View>
        <View className="shrink-0">
          <Badge variant="outline">{`${folderConcepts.length} ${
            folderConcepts.length === 1 ? "LESSON" : "LESSONS"
          }`}</Badge>
        </View>
      </View>

      <Text className="text-xs text-muted-foreground leading-5">
        Pick a folder and difficulty (Easy, Medium, Difficult, or Mixed) for accurate MCQs based strictly on that folder&apos;s lessons.
      </Text>

      {/* Folder Picker */}
      {scopeOptions.length > 0 ? (
        <View className="gap-1.5">
          <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
            Folder
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {scopeOptions.map((opt) => {
              const active = effectiveFolder === opt.value;
              return (
                <Pressable
                  key={`fqf-${opt.value}`}
                  onPress={() => {
                    setSelectedFolder(opt.value);
                    setError(null);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 ${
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
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Difficulty Selector */}
      <View className="gap-1.5">
        <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
          Difficulty
        </Text>
        <View className="gap-2">
          {[DIFFICULTY_OPTIONS.slice(0, 2), DIFFICULTY_OPTIONS.slice(2, 4)].map(
            (row, rowIdx) => (
              <View key={`fqd-row-${rowIdx}`} className="flex-row gap-2">
                {row.map((opt) => {
                  const active = difficultyMode === opt.id;
                  return (
                    <Pressable
                      key={`fqd-${opt.id}`}
                      onPress={() => setDifficultyMode(opt.id)}
                      className={`flex-1 rounded-lg border px-3 py-2.5 items-center ${
                        active
                          ? "border-foreground bg-foreground"
                          : "border-border bg-background"
                      }`}
                    >
                      <Text
                        numberOfLines={1}
                        className={`text-xs font-bold ${
                          active ? "text-background" : "text-foreground"
                        }`}
                      >
                        {opt.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className={`text-[10px] mt-0.5 ${
                          active
                            ? "text-background/70"
                            : "text-muted-foreground"
                        }`}
                      >
                        {opt.hint}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )
          )}
        </View>
      </View>

      {/* Question Count */}
      <View className="gap-1.5">
        <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
          Questions (Max 50)
        </Text>
        <View className="flex-row flex-wrap items-center gap-2">
          {COUNT_PRESETS.map((num) => {
            const active = countPreset === num;
            return (
              <Pressable
                key={`fqc-${num}`}
                onPress={() => setCountPreset(num)}
                className={`rounded-full border px-4 py-1.5 ${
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
                  {String(num)}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setCountPreset("custom")}
            className={`rounded-full border px-3.5 py-1.5 ${
              countPreset === "custom"
                ? "border-foreground bg-foreground"
                : "border-border bg-background"
            }`}
          >
            <Text
              className={`text-xs font-semibold ${
                countPreset === "custom" ? "text-background" : "text-foreground"
              }`}
            >
              Custom
            </Text>
          </Pressable>
          {countPreset === "custom" ? (
            <View className="w-20">
              <Input
                value={customCountStr}
                onChangeText={(val) =>
                  setCustomCountStr(val.replace(/[^0-9]/g, "").slice(0, 2))
                }
                keyboardType="number-pad"
                placeholder="1–50"
                size="sm"
              />
            </View>
          ) : null}
        </View>
      </View>

      {/* Primary Actions */}
      <View className="gap-2">
        {hasAiKey ? (
          <Button
            variant="default"
            loading={busy}
            disabled={folderConcepts.length === 0}
            icon={<Sparkles size={14} color="#000000" />}
            onPress={() => void handleGenerateAiQuiz()}
          >
            {`Generate ${targetCount}-Question Smart Quiz`}
          </Button>
        ) : null}

        <View className="flex-row gap-2">
          <Button
            variant={hasAiKey ? "outline" : "default"}
            size="sm"
            className="flex-1"
            disabled={busy || folderConcepts.length === 0}
            icon={
              copiedPrompt ? (
                <Check size={13} color={hasAiKey ? "#FFFFFF" : "#000000"} />
              ) : (
                <Copy size={13} color={hasAiKey ? "#FFFFFF" : "#000000"} />
              )
            }
            onPress={() => void handleCopyPrompt()}
          >
            {copiedPrompt ? "Copied!" : "Copy Quiz Prompt"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={busy || folderConcepts.length === 0}
            onPress={handleStartOfflineQuiz}
          >
            Offline Quiz
          </Button>
        </View>

        <Button
          variant="ghost"
          size="sm"
          onPress={() => setPasteBoxOpen((prev) => !prev)}
        >
          {pasteBoxOpen ? "Hide JSON Paste Box" : "Paste Quiz JSON from AI Chat"}
        </Button>

        {pasteBoxOpen ? (
          <View className="gap-2 rounded-lg border border-border bg-background p-3">
            <Input
              value={pasteDraft}
              onChangeText={setPasteDraft}
              placeholder="Paste the ```json quiz reply here..."
              multiline
              className="min-h-24"
              style={{ fontFamily: "monospace", fontSize: 11 }}
            />
            <Button
              variant="default"
              size="sm"
              onPress={() => void handleImportPastedQuiz()}
            >
              Start Quiz from JSON
            </Button>
          </View>
        ) : null}
      </View>

      {notice ? (
        <View className="rounded-lg border border-border bg-secondary px-3 py-2">
          <Text className="text-xs text-foreground leading-5">{notice}</Text>
        </View>
      ) : null}

      {error ? (
        <View className="rounded-lg border border-foreground bg-foreground px-3 py-2">
          <Text className="text-xs font-medium text-background leading-5">
            {error}
          </Text>
        </View>
      ) : null}

      {/* Saved Quiz Sessions */}
      {savedQuizzes.length > 0 ? (
        <View className="gap-2 pt-2 border-t border-border">
          <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
            {`Saved Quiz Sessions (${savedQuizzes.length})`}
          </Text>
          <View className="gap-2">
            {savedQuizzes.map((sq) => (
              <View key={sq.id} className="gap-1.5">
                {confirmDeleteId === sq.id ? (
                  <InlineConfirmCard
                    title="Delete Saved Quiz?"
                    message={`Remove "${sq.title}" from your saved quizzes?`}
                    confirmLabel="Delete"
                    onCancel={() => setConfirmDeleteId(null)}
                    onConfirm={() => {
                      setConfirmDeleteId(null);
                      void onDeleteSavedQuiz(sq.id);
                    }}
                  />
                ) : (
                  <View className="rounded-lg border border-border bg-background p-3 flex-row items-center justify-between gap-2">
                    <View className="flex-1 min-w-0 gap-0.5">
                      <Text
                        numberOfLines={1}
                        className="text-xs font-bold text-foreground"
                      >
                        {sq.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-[11px] text-muted-foreground"
                      >
                        {`${sq.folderName} · ${sq.questions.length} Qs · ${sq.difficultyMode.toUpperCase()}${
                          sq.lastScore !== null && sq.lastTotal !== null
                            ? ` · Last ${sq.lastScore}/${sq.lastTotal}`
                            : ""
                        }`}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      <Pressable
                        onPress={() =>
                          onStartQuiz({
                            savedQuizId: sq.id,
                            folderName: sq.folderName,
                            title: sq.title,
                            difficultyMode: sq.difficultyMode,
                            questions: sq.questions,
                          })
                        }
                        className="rounded-md bg-foreground px-2.5 py-1.5 flex-row items-center gap-1 active:opacity-80"
                      >
                        <Play size={11} color="#000000" />
                        <Text className="text-[11px] font-bold text-background">
                          Retake
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setConfirmDeleteId(sq.id)}
                        className="rounded-md border border-border p-1.5 active:opacity-70"
                        accessibilityLabel={`Delete ${sq.title}`}
                      >
                        <Trash2 size={13} color="#A1A1AA" />
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

interface FolderQuizRunnerProps {
  session: ActiveFolderQuizSession;
  onExit: () => void;
  onSaveSession: (input: {
    id?: string;
    folderName: string;
    title: string;
    difficultyMode: FolderQuizMode;
    questions: FolderQuizQuestion[];
    score: number;
  }) => Promise<string>;
  onUpdateSavedScore: (quizId: string, score: number, total: number) => Promise<void>;
  onReviewLesson: (slug: string) => void;
}

export function FolderQuizRunner({
  session,
  onExit,
  onSaveSession,
  onUpdateSavedScore,
  onReviewLesson,
}: FolderQuizRunnerProps) {
  const [questions, setQuestions] = useState(session.questions);
  const [savedQuizId, setSavedQuizId] = useState<string | null>(
    session.savedQuizId
  );
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<
    Array<{ question: FolderQuizQuestion; correct: boolean }>
  >([]);
  const [done, setDone] = useState(false);
  const [saveTitle, setSaveTitle] = useState(session.title);
  const [saving, setSaving] = useState(false);
  const [savedConfirm, setSavedConfirm] = useState(false);

  const current = questions[index];
  const score = results.filter((r) => r.correct).length;

  const handleNext = () => {
    if (!current || picked === null) return;
    const isRight = picked === current.correctIndex;
    const nextResults = [...results, { question: current, correct: isRight }];
    setResults(nextResults);
    if (index + 1 >= questions.length) {
      setDone(true);
      const finalScore = nextResults.filter((r) => r.correct).length;
      if (savedQuizId && questions.length === session.questions.length) {
        void onUpdateSavedScore(savedQuizId, finalScore, questions.length);
      }
    } else {
      setIndex((prev) => prev + 1);
      setPicked(null);
    }
  };

  const handleRetryMissed = () => {
    const missed = results.filter((r) => !r.correct).map((r) => r.question);
    if (missed.length === 0) return;
    setQuestions(missed);
    setIndex(0);
    setPicked(null);
    setResults([]);
    setDone(false);
  };

  const handleSaveQuiz = async () => {
    setSaving(true);
    try {
      const id = await onSaveSession({
        id: savedQuizId ?? undefined,
        folderName: session.folderName,
        title: saveTitle.trim() || session.title,
        difficultyMode: session.difficultyMode,
        questions: session.questions,
        score,
      });
      setSavedQuizId(id);
      setSavedConfirm(true);
    } finally {
      setSaving(false);
    }
  };

  const diffBreakdown = useMemo(() => {
    const stats = {
      easy: { right: 0, total: 0 },
      medium: { right: 0, total: 0 },
      difficult: { right: 0, total: 0 },
    };
    for (const r of results) {
      const bucket = stats[r.question.difficulty];
      bucket.total += 1;
      if (r.correct) bucket.right += 1;
    }
    return stats;
  }, [results]);

  const weakLessons = useMemo(() => {
    const map = new Map<string, { title: string; slug: string; misses: number }>();
    for (const r of results) {
      if (r.correct) continue;
      const key = r.question.sourceLessonTitle;
      const existing = map.get(key) ?? {
        title: r.question.sourceLessonTitle,
        slug: r.question.sourceLessonSlug,
        misses: 0,
      };
      existing.misses += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.misses - a.misses);
  }, [results]);

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center justify-between mb-5 gap-2">
          <Button variant="outline" size="sm" onPress={onExit}>
            Exit
          </Button>
          <Badge variant="outline">
            {done
              ? "QUIZ COMPLETE"
              : `Q ${index + 1} / ${questions.length}`}
          </Badge>
        </View>

        {done ? (
          <Animated.View
            entering={FadeInDown.duration(180)}
            className="gap-4"
          >
            <View className="rounded-xl bg-foreground p-5 border border-foreground gap-3">
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-xs font-bold uppercase tracking-widest text-background/60"
              >
                {session.folderName}
              </Text>
              <Text className="text-3xl font-extrabold text-background">
                {`${score} / ${questions.length}`}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {(["easy", "medium", "difficult"] as const).map((diff) => {
                  const s = diffBreakdown[diff];
                  if (s.total === 0) return null;
                  return (
                    <View
                      key={diff}
                      className="rounded-full border border-background/25 px-3 py-1"
                    >
                      <Text className="text-[11px] font-semibold text-background">
                        {`${diff.toUpperCase()}: ${s.right}/${s.total}`}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {weakLessons.length > 0 ? (
              <Card className="p-4 border-border bg-card gap-2.5">
                <Text className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Lessons to Review
                </Text>
                {weakLessons.map((wl) => (
                  <Pressable
                    key={wl.title}
                    disabled={!wl.slug}
                    onPress={() => {
                      if (wl.slug) onReviewLesson(wl.slug);
                    }}
                    className="rounded-lg border border-border bg-background px-3 py-2.5 flex-row items-center justify-between gap-2 active:opacity-80"
                  >
                    <Text className="text-xs font-semibold text-foreground flex-1">
                      {wl.title}
                    </Text>
                    <Badge variant="outline">{`${wl.misses} missed`}</Badge>
                  </Pressable>
                ))}
              </Card>
            ) : null}

            <Card className="p-4 border-border bg-card gap-2.5">
              <View className="flex-row items-center gap-1.5">
                <Bookmark size={14} color="#FFFFFF" />
                <Text className="text-xs font-semibold uppercase tracking-widest text-foreground">
                  Save Quiz Session
                </Text>
              </View>
              <Input
                value={saveTitle}
                onChangeText={setSaveTitle}
                placeholder="Quiz title..."
                size="sm"
              />
              <Button
                variant={savedConfirm ? "outline" : "default"}
                size="sm"
                loading={saving}
                onPress={() => void handleSaveQuiz()}
              >
                {savedConfirm ? "✓ Saved to Practice Page" : "Save Quiz Session"}
              </Button>
            </Card>

            <View className="flex-row gap-2">
              {weakLessons.length > 0 ? (
                <Button
                  variant="outline"
                  className="flex-1"
                  onPress={handleRetryMissed}
                >
                  Retry Missed
                </Button>
              ) : null}
              <Button variant="default" className="flex-1" onPress={onExit}>
                Done
              </Button>
            </View>
          </Animated.View>
        ) : current ? (
          <Card className="p-4 border-border bg-card gap-4">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Badge variant="secondary">{current.sourceLessonTitle}</Badge>
              <Badge variant="outline">{current.difficulty.toUpperCase()}</Badge>
            </View>

            <Text className="text-base font-semibold text-foreground leading-6">
              {current.question}
            </Text>

            <View className="gap-2">
              {current.options.map((opt, optIdx) => {
                const isPicked = picked === optIdx;
                const isCorrect = optIdx === current.correctIndex;
                const showResult = picked !== null;
                return (
                  <Pressable
                    key={`fqr-${optIdx}`}
                    disabled={showResult}
                    onPress={() => setPicked(optIdx)}
                    className={`rounded-lg border px-3.5 py-3 min-h-11 justify-center ${
                      showResult && isCorrect
                        ? "border-foreground bg-foreground"
                        : isPicked
                          ? "border-foreground bg-secondary"
                          : "border-border bg-background"
                    }`}
                  >
                    <Text
                      className={`text-sm leading-5 ${
                        showResult && isCorrect
                          ? "text-background font-semibold"
                          : "text-foreground"
                      }`}
                    >
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {picked !== null ? (
              <Animated.View
                entering={FadeInDown.duration(160)}
                className="rounded-lg border border-foreground bg-background p-3 gap-1.5"
              >
                <Text className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {picked === current.correctIndex ? "✓ Correct!" : "✗ Not quite"}
                </Text>
                <Text className="text-xs text-muted-foreground leading-5">
                  {current.explanation}
                </Text>
              </Animated.View>
            ) : null}

            {picked !== null ? (
              <Button variant="default" onPress={handleNext}>
                {index + 1 >= questions.length
                  ? "View Quiz Summary"
                  : "Next Question"}
              </Button>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>
    </Animated.View>
  );
}
