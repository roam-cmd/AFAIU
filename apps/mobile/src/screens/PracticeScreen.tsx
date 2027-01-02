import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { Brain, Layers, Shuffle, Sparkles } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import {
  FolderQuizRunner,
  FolderQuizSetupCard,
  type ActiveFolderQuizSession,
} from "@/components/lessons/FolderQuizCard";
import {
  deleteSavedQuiz,
  listPendingAiFeynmanItems,
  listSavedQuizzes,
  saveFolderQuiz,
  skipFeynmanAttemptAiReview,
  updateSavedQuizScore,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import type { FeynmanAttempt } from "@/schemas/lesson";
import {
  formatMissedRolloverLabel,
  isReviewDue,
  sortDueConceptsOldestFirst,
  summarizeMissedRollover,
} from "@/services/feynmanEngine";
import type { SavedFolderQuiz } from "@/services/folderQuizService";
import { buildFolderScopeOptions } from "@/services/folderPaths";
import {
  buildClozeCards,
  buildInterleavedDrill,
  countAvailableClozeItems,
  countAvailableDrillItems,
  type ClozeItem,
  type DrillItem,
} from "@/services/practiceEngine";

interface PracticeScreenProps {
  concepts: ConceptWithProgress[];
  folderNames: string[];
  hasAiKey: boolean;
  onStartFeynmanConcept: (slug: string) => void;
  onOpenLessonForAiReview?: (slug: string, attemptId: string) => void;
  onStartDueReviewQueue: () => void;
  onClozeRated: (conceptId: string, gotIt: boolean) => Promise<void>;
  onSessionActiveChange: (active: boolean) => void;
}

type CountChoice = 5 | 10 | 15 | "all";
const COUNT_OPTIONS: Array<{ value: CountChoice; label: string }> = [
  { value: 5, label: "5" },
  { value: 10, label: "10" },
  { value: 15, label: "15" },
  { value: "all", label: "All" },
];

export function PracticeScreen({
  concepts,
  folderNames,
  hasAiKey,
  onStartFeynmanConcept,
  onOpenLessonForAiReview,
  onStartDueReviewQueue,
  onClozeRated,
  onSessionActiveChange,
}: PracticeScreenProps) {
  // Setup choices
  const [drillCount, setDrillCount] = useState<CountChoice>(5);
  const [clozeFolder, setClozeFolder] = useState<string>("ALL");
  const [clozeCount, setClozeCount] = useState<CountChoice>(5);

  // Active session state
  const [activeMode, setActiveMode] = useState<
    "hub" | "drill" | "cloze" | "folder_quiz"
  >("hub");
  const [activeFolderQuiz, setActiveFolderQuiz] =
    useState<ActiveFolderQuizSession | null>(null);
  const [savedQuizzes, setSavedQuizzes] = useState<SavedFolderQuiz[]>([]);
  const [pendingAttempts, setPendingAttempts] = useState<FeynmanAttempt[]>([]);
  const [draftConceptIds, setDraftConceptIds] = useState<string[]>([]);
  const [skippingAttemptId, setSkippingAttemptId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listSavedQuizzes().then((rows) => {
      if (!cancelled) setSavedQuizzes(rows);
    });
    void listPendingAiFeynmanItems().then((res) => {
      if (!cancelled) {
        setPendingAttempts(res.pendingAttempts);
        setDraftConceptIds(res.draftConceptIds);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [concepts]);

  const refreshSavedQuizzes = async () => {
    const rows = await listSavedQuizzes();
    setSavedQuizzes(rows);
  };

  const refreshPendingAiQueue = async () => {
    const res = await listPendingAiFeynmanItems();
    setPendingAttempts(res.pendingAttempts);
    setDraftConceptIds(res.draftConceptIds);
  };

  const conceptById = useMemo(() => {
    const map = new Map<string, ConceptWithProgress>();
    for (const c of concepts) map.set(c.id, c);
    return map;
  }, [concepts]);

  const validDraftConcepts = useMemo(() => {
    const list: ConceptWithProgress[] = [];
    for (const cid of draftConceptIds) {
      const match = conceptById.get(cid);
      if (match) list.push(match);
    }
    return list;
  }, [draftConceptIds, conceptById]);

  const validPendingAttempts = useMemo(
    () =>
      pendingAttempts
        .map((attempt) => {
          const concept = conceptById.get(attempt.conceptId);
          return concept ? { attempt, concept } : null;
        })
        .filter((x): x is { attempt: FeynmanAttempt; concept: ConceptWithProgress } => x !== null),
    [pendingAttempts, conceptById]
  );

  const totalPendingAi = validDraftConcepts.length + validPendingAttempts.length;

  // Drill runner state
  const [drillItems, setDrillItems] = useState<DrillItem[]>([]);
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillScore, setDrillScore] = useState(0);
  const [drillQuizPick, setDrillQuizPick] = useState<number | null>(null);
  const [drillFlipped, setDrillFlipped] = useState(false);
  const [drillCmdPicked, setDrillCmdPicked] = useState<number[]>([]);
  const [drillCmdChecked, setDrillCmdChecked] = useState(false);
  const [drillDone, setDrillDone] = useState(false);

  // Cloze runner state
  const [clozeItems, setClozeItems] = useState<ClozeItem[]>([]);
  const [clozeIndex, setClozeIndex] = useState(0);
  const [clozeRevealed, setClozeRevealed] = useState(false);
  const [clozeScore, setClozeScore] = useState(0);
  const [clozeDone, setClozeDone] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);

  useEffect(() => {
    onSessionActiveChange(activeMode !== "hub");
    return () => onSessionActiveChange(false);
  }, [activeMode, onSessionActiveChange]);

  const clozeScopeOptions = useMemo(
    () => buildFolderScopeOptions(folderNames),
    [folderNames]
  );

  const totalDrillAvailable = useMemo(
    () => countAvailableDrillItems(concepts),
    [concepts]
  );

  const totalClozeAvailable = useMemo(
    () => countAvailableClozeItems(concepts, clozeFolder),
    [concepts, clozeFolder]
  );

  const dueConcepts = useMemo(
    () => sortDueConceptsOldestFirst(concepts.filter((c) => isReviewDue(c.nextReviewAt))),
    [concepts]
  );

  const missedRolloverSummary = useMemo(
    () => summarizeMissedRollover(concepts),
    [concepts]
  );

  const scheduledConcepts = useMemo(
    () =>
      concepts
        .filter((c) => Boolean(c.nextReviewAt))
        .sort(
          (a, b) =>
            Date.parse(a.nextReviewAt!) - Date.parse(b.nextReviewAt!)
        ),
    [concepts]
  );

  const startDrill = () => {
    const items = buildInterleavedDrill(concepts, drillCount);
    if (items.length === 0) return;
    setDrillItems(items);
    setDrillIndex(0);
    setDrillScore(0);
    setDrillQuizPick(null);
    setDrillFlipped(false);
    setDrillCmdPicked([]);
    setDrillCmdChecked(false);
    setDrillDone(false);
    setActiveMode("drill");
  };

  const advanceDrill = (earnedPoint: boolean) => {
    const nextScore = earnedPoint ? drillScore + 1 : drillScore;
    setDrillScore(nextScore);
    if (drillIndex + 1 >= drillItems.length) {
      setDrillDone(true);
    } else {
      setDrillIndex((prev) => prev + 1);
      setDrillQuizPick(null);
      setDrillFlipped(false);
      setDrillCmdPicked([]);
      setDrillCmdChecked(false);
    }
  };

  const startCloze = () => {
    const items = buildClozeCards(concepts, clozeFolder, clozeCount);
    if (items.length === 0) return;
    setClozeItems(items);
    setClozeIndex(0);
    setClozeRevealed(false);
    setClozeScore(0);
    setClozeDone(false);
    setActiveMode("cloze");
  };

  const handleRateCloze = async (gotIt: boolean) => {
    const current = clozeItems[clozeIndex];
    if (!current || ratingBusy) return;
    setRatingBusy(true);
    try {
      await onClozeRated(current.conceptId, gotIt);
      if (gotIt) setClozeScore((prev) => prev + 1);
      if (clozeIndex + 1 >= clozeItems.length) {
        setClozeDone(true);
      } else {
        setClozeIndex((prev) => prev + 1);
        setClozeRevealed(false);
      }
    } finally {
      setRatingBusy(false);
    }
  };

  // --- INTERLEAVED QUICK DRILL RUNNER ---
  if (activeMode === "drill") {
    const current = drillItems[drillIndex];
    return (
      <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between mb-5 gap-2">
            <Button variant="outline" size="sm" onPress={() => setActiveMode("hub")}>
              Exit
            </Button>
            <Badge variant="outline">
              {drillDone
                ? "DRILL COMPLETE"
                : `DRILL ${drillIndex + 1} / ${drillItems.length}`}
            </Badge>
          </View>

          {drillDone ? (
            <Animated.View
              entering={FadeInDown.duration(180)}
              className="rounded-xl bg-foreground p-5 border border-foreground gap-4"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-xs font-bold uppercase tracking-widest text-background/60"
              >
                INTERLEAVED DRILL COMPLETE
              </Text>
              <Text className="text-3xl font-extrabold text-background">
                {`${drillScore} / ${drillItems.length}`}
              </Text>
              <Text className="text-sm text-background/75 leading-5">
                Mixing concepts across folders strengthens long-term recall and transfer.
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={startDrill}
                  className="flex-1 rounded-lg border border-background/25 py-3 items-center active:opacity-75"
                >
                  <Text className="text-xs font-semibold text-background">
                    Run Again
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setActiveMode("hub")}
                  className="flex-1 rounded-lg bg-background py-3 items-center active:opacity-80"
                >
                  <Text className="text-xs font-semibold text-foreground">
                    Done
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : current ? (
            <Card className="p-4 border-border bg-card gap-4">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Badge variant="secondary">{current.category}</Badge>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                  {current.kind === "quiz"
                    ? "Quick Check"
                    : current.kind === "flashcard"
                      ? "Flashcard"
                      : "Command Builder"}
                </Text>
              </View>

              <Text className="text-xs font-semibold text-muted-foreground">
                {current.conceptTitle}
              </Text>

              {current.kind === "quiz" ? (
                <View className="gap-3">
                  <Text className="text-base font-semibold text-foreground leading-6">
                    {current.question}
                  </Text>
                  <View className="gap-2">
                    {current.options.map((opt, idx) => {
                      const picked = drillQuizPick === idx;
                      const isRight = idx === current.correctIndex;
                      const showResult = drillQuizPick !== null;
                      return (
                        <Pressable
                          key={`dq-${idx}`}
                          disabled={showResult}
                          onPress={() => setDrillQuizPick(idx)}
                          className={`rounded-lg border px-3.5 py-3 min-h-11 justify-center ${
                            showResult && isRight
                              ? "border-foreground bg-foreground"
                              : picked
                                ? "border-foreground bg-secondary"
                                : "border-border bg-background"
                          }`}
                        >
                          <Text
                            className={`text-sm leading-5 ${
                              showResult && isRight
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

                  {drillQuizPick !== null ? (
                    <View className="gap-3">
                      <View className="rounded-lg border border-foreground bg-background p-3 gap-1">
                        <Text className="text-xs font-semibold uppercase tracking-wider text-foreground">
                          {drillQuizPick === current.correctIndex
                            ? "Correct!"
                            : "Not quite"}
                        </Text>
                        <Text className="text-xs text-muted-foreground leading-5">
                          {current.explanation}
                        </Text>
                      </View>
                      <Button
                        variant="default"
                        onPress={() =>
                          advanceDrill(drillQuizPick === current.correctIndex)
                        }
                      >
                        {drillIndex + 1 >= drillItems.length ? "Finish Drill" : "Next →"}
                      </Button>
                    </View>
                  ) : null}
                </View>
              ) : current.kind === "flashcard" ? (
                <View className="gap-3">
                  <Pressable
                    onPress={() => setDrillFlipped((prev) => !prev)}
                    className={`rounded-xl border p-5 min-h-40 justify-center gap-2 ${
                      drillFlipped
                        ? "border-foreground bg-foreground"
                        : "border-border bg-background"
                    }`}
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className={`text-[10px] uppercase tracking-widest ${
                        drillFlipped ? "text-background/60" : "text-muted-foreground"
                      }`}
                    >
                      {drillFlipped ? "ANSWER" : "TAP TO REVEAL"}
                    </Text>
                    <Text
                      className={`text-base font-semibold leading-6 ${
                        drillFlipped ? "text-background" : "text-foreground"
                      }`}
                    >
                      {drillFlipped ? current.back : current.front}
                    </Text>
                  </Pressable>

                  {drillFlipped ? (
                    <View className="flex-row gap-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        onPress={() => advanceDrill(false)}
                      >
                        Missed
                      </Button>
                      <Button
                        variant="default"
                        className="flex-1"
                        onPress={() => advanceDrill(true)}
                      >
                        Got It
                      </Button>
                    </View>
                  ) : (
                    <Button variant="outline" onPress={() => setDrillFlipped(true)}>
                      Reveal Answer
                    </Button>
                  )}
                </View>
              ) : (() => {
                const assembled = drillCmdPicked.map((i) => current.tokens[i]);
                const complete = assembled.length === current.expectedOrder.length;
                const correct =
                  complete &&
                  assembled.every((t, idx) => t === current.expectedOrder[idx]);
                return (
                  <View className="gap-3">
                    <Text className="text-sm text-foreground leading-5">
                      {current.prompt}
                    </Text>
                    <View className="min-h-14 rounded-lg border border-border bg-background p-3 flex-row flex-wrap items-center gap-2">
                      {assembled.length === 0 ? (
                        <Text
                          style={{ fontFamily: "monospace" }}
                          className="text-xs text-muted-foreground"
                        >
                          Tap tokens in order...
                        </Text>
                      ) : (
                        drillCmdPicked.map((tokIdx) => (
                          <Pressable
                            key={`dc-sel-${tokIdx}`}
                            disabled={drillCmdChecked}
                            onPress={() =>
                              setDrillCmdPicked((prev) =>
                                prev.filter((i) => i !== tokIdx)
                              )
                            }
                            className="rounded border border-foreground bg-foreground px-2.5 py-1.5"
                          >
                            <Text
                              style={{ fontFamily: "monospace" }}
                              className="text-xs font-semibold text-background"
                            >
                              {current.tokens[tokIdx]}
                            </Text>
                          </Pressable>
                        ))
                      )}
                    </View>

                    <View className="flex-row flex-wrap gap-2">
                      {current.tokens.map((tok, idx) => {
                        const used = drillCmdPicked.includes(idx);
                        return (
                          <Pressable
                            key={`dc-tok-${idx}`}
                            disabled={used || drillCmdChecked}
                            onPress={() =>
                              setDrillCmdPicked((prev) => [...prev, idx])
                            }
                            className={`rounded-md border px-3 py-2 min-h-10 justify-center ${
                              used
                                ? "border-border bg-background opacity-30"
                                : "border-border bg-secondary"
                            }`}
                          >
                            <Text
                              style={{ fontFamily: "monospace" }}
                              className="text-xs text-foreground"
                            >
                              {tok}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {drillCmdChecked ? (
                      <View className="gap-3">
                        <View className="rounded-lg border border-foreground bg-background p-3 gap-1">
                          <Text className="text-xs font-semibold uppercase tracking-wider text-foreground">
                            {correct ? "Correct!" : `Expected: ${current.expectedOrder.join(" ")}`}
                          </Text>
                          <Text className="text-xs text-muted-foreground leading-5">
                            {current.explanation}
                          </Text>
                        </View>
                        <Button
                          variant="default"
                          onPress={() => advanceDrill(correct)}
                        >
                          {drillIndex + 1 >= drillItems.length ? "Finish Drill" : "Next →"}
                        </Button>
                      </View>
                    ) : (
                      <View className="flex-row gap-2">
                        <Button
                          variant="outline"
                          className="flex-1"
                          onPress={() => setDrillCmdPicked([])}
                        >
                          Reset
                        </Button>
                        <Button
                          variant="default"
                          className="flex-1"
                          disabled={!complete}
                          onPress={() => setDrillCmdChecked(true)}
                        >
                          Check
                        </Button>
                      </View>
                    )}
                  </View>
                );
              })()}
            </Card>
          ) : null}
        </ScrollView>
      </Animated.View>
    );
  }

  // --- CLOZE / FILL-IN-THE-BLANK RUNNER ---
  if (activeMode === "cloze") {
    const current = clozeItems[clozeIndex];
    return (
      <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        >
          <View className="flex-row items-center justify-between mb-5 gap-2">
            <Button variant="outline" size="sm" onPress={() => setActiveMode("hub")}>
              Exit
            </Button>
            <Badge variant="outline">
              {clozeDone
                ? "CLOZE COMPLETE"
                : `CLOZE ${clozeIndex + 1} / ${clozeItems.length}`}
            </Badge>
          </View>

          {clozeDone ? (
            <Animated.View
              entering={FadeInDown.duration(180)}
              className="rounded-xl bg-foreground p-5 border border-foreground gap-4"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-xs font-bold uppercase tracking-widest text-background/60"
              >
                CLOZE SESSION COMPLETE
              </Text>
              <Text className="text-3xl font-extrabold text-background">
                {`${clozeScore} / ${clozeItems.length}`}
              </Text>
              <Text className="text-sm text-background/75 leading-5">
                Your Spaced Repetition schedule on the Review tab has been updated automatically.
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  onPress={startCloze}
                  className="flex-1 rounded-lg border border-background/25 py-3 items-center active:opacity-75"
                >
                  <Text className="text-xs font-semibold text-background">
                    Practice Again
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setActiveMode("hub")}
                  className="flex-1 rounded-lg bg-background py-3 items-center active:opacity-80"
                >
                  <Text className="text-xs font-semibold text-foreground">
                    Done
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : current ? (
            <Card className="p-4 border-border bg-card gap-4">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Badge variant="secondary">{current.category}</Badge>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                  {current.hint}
                </Text>
              </View>

              <Text className="text-xs font-semibold text-muted-foreground">
                {current.conceptTitle}
              </Text>

              <Pressable
                onPress={() => setClozeRevealed(true)}
                className="rounded-xl border border-border bg-background p-5 min-h-40 justify-center gap-3"
              >
                <Text className="text-base text-foreground leading-7">
                  {current.before}
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className={`font-bold ${
                      clozeRevealed
                        ? "bg-foreground text-background"
                        : "text-muted-foreground"
                    }`}
                  >
                    {clozeRevealed ? ` ${current.hidden} ` : " [ ______ ] "}
                  </Text>
                  {current.after}
                </Text>

                {!clozeRevealed ? (
                  <Text className="text-xs text-muted-foreground">
                    Recall the hidden piece in your head, then tap to reveal.
                  </Text>
                ) : null}
              </Pressable>

              {clozeRevealed ? (
                <View className="flex-row gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    loading={ratingBusy}
                    onPress={() => void handleRateCloze(false)}
                  >
                    Missed (+1d)
                  </Button>
                  <Button
                    variant="default"
                    className="flex-1"
                    loading={ratingBusy}
                    onPress={() => void handleRateCloze(true)}
                  >
                    Got It (+4d)
                  </Button>
                </View>
              ) : (
                <Button variant="default" onPress={() => setClozeRevealed(true)}>
                  Reveal Blank
                </Button>
              )}
            </Card>
          ) : null}
        </ScrollView>
      </Animated.View>
    );
  }

  // --- DEDICATED FOLDER MULTIPLE-CHOICE QUIZ RUNNER ---
  if (activeMode === "folder_quiz" && activeFolderQuiz) {
    return (
      <FolderQuizRunner
        session={activeFolderQuiz}
        onExit={() => {
          setActiveFolderQuiz(null);
          setActiveMode("hub");
          void refreshSavedQuizzes();
        }}
        onSaveSession={async (input) => {
          const saved = await saveFolderQuiz({
            id: input.id,
            folderName: input.folderName,
            title: input.title,
            difficultyMode: input.difficultyMode,
            questions: input.questions,
            lastScore: input.score,
            lastTotal: input.questions.length,
          });
          await refreshSavedQuizzes();
          return saved.id;
        }}
        onUpdateSavedScore={async (quizId, score, total) => {
          await updateSavedQuizScore(quizId, score, total);
          await refreshSavedQuizzes();
        }}
        onReviewLesson={(slug) => {
          setActiveFolderQuiz(null);
          setActiveMode("hub");
          onStartFeynmanConcept(slug);
        }}
      />
    );
  }

  // --- PRACTICE HUB ---
  return (
    <View className="flex-1 bg-transparent">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
      >
        <View className="mb-5">
          <Text variant="h2" className="text-foreground">
            Practice
          </Text>
          <Text variant="muted" className="mt-1">
            Active recall tools — 100% offline, powered by your lessons.
          </Text>
        </View>

        <View className="gap-4">
          {/* Pending Offline AI Reviews & Drafts Queue */}
          {totalPendingAi > 0 ? (
            <Card className="p-4 border-foreground bg-card gap-3">
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2 flex-1 min-w-0">
                  <Sparkles size={16} color="#FFFFFF" />
                  <Text
                    className="text-base font-bold text-foreground flex-1"
                    numberOfLines={1}
                  >
                    Pending AI Reviews
                  </Text>
                </View>
                <Badge variant="default">{`${totalPendingAi} WAITING`}</Badge>
              </View>
              <Text className="text-xs text-muted-foreground leading-5">
                Answers saved while offline. Run AI inspection & follow-ups when you have Wi-Fi, or mark any item as no AI needed.
              </Text>

              <View className="gap-2">
                {validDraftConcepts.map((c) => (
                  <View
                    key={`aidraft-${c.id}`}
                    className="rounded-lg border border-border bg-background p-3 gap-2"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          className="text-xs font-semibold text-foreground"
                        >
                          {c.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-[11px] text-muted-foreground"
                        >
                          {c.category}
                        </Text>
                      </View>
                      <Badge variant="outline">DRAFT</Badge>
                    </View>
                    <Button
                      variant="default"
                      size="sm"
                      onPress={() => onStartFeynmanConcept(c.slug)}
                    >
                      Resume Draft & Run AI
                    </Button>
                  </View>
                ))}

                {validPendingAttempts.slice(0, 6).map(({ attempt, concept: c }) => (
                  <View
                    key={`aiatt-${attempt.id}`}
                    className="rounded-lg border border-border bg-background p-3 gap-2"
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <View className="flex-1 min-w-0">
                        <Text
                          numberOfLines={1}
                          className="text-xs font-semibold text-foreground"
                        >
                          {c.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-[11px] text-muted-foreground"
                        >
                          {c.category}
                        </Text>
                      </View>
                      <Badge variant="outline">
                        {`OFFLINE ${attempt.offlineCoverageScore}/5`}
                      </Badge>
                    </View>
                    <View className="flex-row gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        className="flex-1"
                        onPress={() => {
                          if (onOpenLessonForAiReview) {
                            onOpenLessonForAiReview(c.slug, attempt.id);
                          } else {
                            onStartFeynmanConcept(c.slug);
                          }
                        }}
                      >
                        Inspect with AI
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={skippingAttemptId === attempt.id}
                        disabled={skippingAttemptId !== null}
                        onPress={async () => {
                          setSkippingAttemptId(attempt.id);
                          try {
                            await skipFeynmanAttemptAiReview(attempt.id);
                            await refreshPendingAiQueue();
                          } finally {
                            setSkippingAttemptId(null);
                          }
                        }}
                      >
                        No AI Needed
                      </Button>
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {/* 0. Dedicated Smart Folder Multiple-Choice Quiz */}
          <FolderQuizSetupCard
            concepts={concepts}
            folderNames={folderNames}
            hasAiKey={hasAiKey}
            savedQuizzes={savedQuizzes}
            onStartQuiz={(session) => {
              setActiveFolderQuiz(session);
              setActiveMode("folder_quiz");
            }}
            onDeleteSavedQuiz={async (quizId) => {
              await deleteSavedQuiz(quizId);
              await refreshSavedQuizzes();
            }}
          />

          {/* 1. Interleaved Quick Drill */}
          <Card className="p-4 border-border bg-card gap-3.5">
            <View className="flex-row items-center justify-between gap-2.5">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                <Shuffle size={18} color="#FFFFFF" />
                <Text className="text-base font-bold text-foreground flex-1" numberOfLines={1}>
                  Interleaved Quick Drill
                </Text>
              </View>
              <View className="shrink-0">
                <Badge variant="outline">{`${totalDrillAvailable} READY`}</Badge>
              </View>
            </View>

            <Text className="text-xs text-muted-foreground leading-5">
              Mixed questions, flashcards, and command builders shuffled across all folders.
            </Text>

            <View className="gap-1.5">
              <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
                How many items?
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COUNT_OPTIONS.map((opt) => {
                  const active = drillCount === opt.value;
                  return (
                    <Pressable
                      key={`dc-${String(opt.value)}`}
                      onPress={() => setDrillCount(opt.value)}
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
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Button
              variant="default"
              disabled={totalDrillAvailable === 0}
              onPress={startDrill}
            >
              Start Mixed Drill
            </Button>
          </Card>

          {/* 2. Cloze / Fill-in-the-Blank */}
          <Card className="p-4 border-border bg-card gap-3.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                <Layers size={18} color="#FFFFFF" />
                <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                  Cloze / Fill-in-the-Blank
                </Text>
              </View>
              <Badge variant="outline">{`${totalClozeAvailable} READY`}</Badge>
            </View>

            <Text className="text-xs text-muted-foreground leading-5">
              Hides key CLI commands, flags, and bold terms — tap to reveal and feed Spaced Repetition.
            </Text>

            <View className="gap-1.5">
              <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
                Folder
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                <Pressable
                  onPress={() => setClozeFolder("ALL")}
                  className={`rounded-full border px-3.5 py-1.5 ${
                    clozeFolder === "ALL"
                      ? "border-foreground bg-foreground"
                      : "border-border bg-background"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      clozeFolder === "ALL" ? "text-background" : "text-foreground"
                    }`}
                  >
                    All Folders
                  </Text>
                </Pressable>
                {clozeScopeOptions.map((opt) => {
                  const active = clozeFolder === opt.value;
                  return (
                    <Pressable
                      key={`cf-${opt.value}`}
                      onPress={() => setClozeFolder(opt.value)}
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

            <View className="gap-1.5">
              <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
                How many cards?
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COUNT_OPTIONS.map((opt) => {
                  const active = clozeCount === opt.value;
                  return (
                    <Pressable
                      key={`cc-${String(opt.value)}`}
                      onPress={() => setClozeCount(opt.value)}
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
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Button
              variant="default"
              disabled={totalClozeAvailable === 0}
              onPress={startCloze}
            >
              Start Cloze Recall
            </Button>
          </Card>

          {/* 3. Feynman Technique Hub */}
          <Card className="p-4 border-border bg-card gap-3.5">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                <Brain size={18} color="#FFFFFF" />
                <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                  Feynman Technique
                </Text>
              </View>
              <Badge variant={dueConcepts.length > 0 ? "default" : "outline"}>
                {dueConcepts.length > 0 ? `${dueConcepts.length} DUE` : "READY"}
              </Badge>
            </View>

            <Text className="text-xs text-muted-foreground leading-5">
              Rebuild the flow, teach it in plain words, spot blind spots, and schedule spaced reviews.
            </Text>

            {missedRolloverSummary.summaryText ? (
              <View className="rounded-lg border border-foreground bg-background px-3 py-2">
                <Text className="text-xs text-foreground leading-5">
                  {missedRolloverSummary.summaryText}
                </Text>
              </View>
            ) : null}

            {dueConcepts.length > 0 ? (
              <Button variant="default" onPress={onStartDueReviewQueue}>
                {`Review ${dueConcepts.length} Due Today${missedRolloverSummary.missedCount > 0 ? " (Oldest First)" : ""}`}
              </Button>
            ) : null}

            {scheduledConcepts.length > 0 ? (
              <View className="gap-2 pt-1 border-t border-border">
                <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {`Spaced Repetition Schedule (${scheduledConcepts.length})`}
                </Text>
                <View className="gap-1.5">
                  {scheduledConcepts.slice(0, 6).map((c) => {
                    const dueNow = isReviewDue(c.nextReviewAt);
                    const missedLabel = dueNow
                      ? formatMissedRolloverLabel(c.nextReviewAt)
                      : null;
                    const dateLabel = c.nextReviewAt
                      ? new Date(c.nextReviewAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })
                      : "";
                    return (
                      <Pressable
                        key={`sr-${c.id}`}
                        onPress={() => onStartFeynmanConcept(c.slug)}
                        className={`rounded-lg border bg-background px-3 py-2 flex-row items-center justify-between gap-2 active:opacity-80 ${
                          missedLabel ? "border-foreground" : "border-border"
                        }`}
                      >
                        <View className="flex-1 min-w-0">
                          <Text
                            numberOfLines={1}
                            className="text-xs font-semibold text-foreground"
                          >
                            {c.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-[11px] text-muted-foreground"
                          >
                            {missedLabel ? `${c.category} · ${missedLabel}` : c.category}
                          </Text>
                        </View>
                        <Badge variant={dueNow ? "default" : "outline"}>
                          {dueNow ? "DUE TODAY" : dateLabel}
                        </Badge>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {concepts.length > 0 ? (
              <View className="gap-1.5">
                <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  Quick Pick a Lesson
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {concepts.slice(0, 10).map((c) => (
                    <Pressable
                      key={`fp-${c.id}`}
                      onPress={() => onStartFeynmanConcept(c.slug)}
                      className="rounded-lg border border-border bg-background px-3 py-2.5 max-w-52 flex-row items-center gap-2 active:opacity-75"
                    >
                      <Sparkles size={13} color="#FFFFFF" />
                      <Text
                        numberOfLines={1}
                        className="text-xs font-semibold text-foreground shrink"
                      >
                        {c.title}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}
