import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { Check, ChevronDown, ChevronUp, Sparkles } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import { BuildingBlocksFlowCanvas } from "@/components/visuals/BuildingBlocksFlowCanvas";
import { FeynmanHistoryFlow } from "@/components/visuals/FeynmanHistoryFlow";
import {
  clearFeynmanDraft,
  getAppMeta,
  getFeynmanDraft,
  listFeynmanAttempts,
  saveFeynmanDraft,
  setAppMeta,
  type ConceptWithProgress,
  type FeynmanAttemptInput,
} from "@/db/conceptRepository";
import type { FeynmanAttempt } from "@/schemas/lesson";
import {
  evaluateFeynmanFollowUpWithAi,
  spotFeynmanGapsWithAi,
  type AiFeynmanFeedback,
} from "@/services/aiLessonService";
import {
  buildAdaptiveWarmUp,
  buildLessonDigest,
  calculateNextReview,
  evaluateOfflineFeynman,
  formatMissedRolloverLabel,
  isReviewDue,
  type MasteryRating,
  type OfflineFeynmanReport,
} from "@/services/feynmanEngine";

interface FeynmanScreenProps {
  concept: ConceptWithProgress;
  hasAiKey: boolean;
  queuePosition?: { current: number; total: number } | null;
  onDirtyChange: (isDirty: boolean) => void;
  onOpenSettings: () => void;
  onCompleteReview: (payload: {
    conceptId: string;
    nextReviewAt: string;
    intervalDays: number;
    easeFactor: number;
    repetitions: number;
    feynmanNote: string;
    markCompleted: boolean;
    attempt?: FeynmanAttemptInput;
  }) => Promise<void>;
  onRequestClose: () => void;
  onSaveDraftAndExit?: () => void;
  onViewNotes?: () => void;
}

const MAX_FOLLOW_UP_ROUNDS = 2;

function computeOfflineCoverageScore(report: OfflineFeynmanReport | null): number {
  if (!report) return 3;
  const total = report.covered.length + report.missed.length;
  if (total === 0) return 4;
  const ratio = report.covered.length / total;
  return Math.min(5, Math.max(1, Math.round(1 + ratio * 4)));
}

export function FeynmanScreen({
  concept,
  hasAiKey,
  queuePosition,
  onDirtyChange,
  onOpenSettings,
  onCompleteReview,
  onRequestClose,
  onSaveDraftAndExit,
  onViewNotes,
}: FeynmanScreenProps) {
  const warmUp = useMemo(() => buildAdaptiveWarmUp(concept), [concept]);
  const isDueReview = useMemo(
    () => isReviewDue(concept.nextReviewAt),
    [concept.nextReviewAt]
  );
  const missedRolloverLabel = useMemo(
    () => formatMissedRolloverLabel(concept.nextReviewAt),
    [concept.nextReviewAt]
  );

  // Skip Step 1 Warm-Up on DUE reviews so Day 3+ reviews start 100% cold
  const [step, setStep] = useState<"warmup" | "teach" | "check">(
    warmUp && !isDueReview ? "warmup" : "teach"
  );

  // Adaptive Warm-Up state
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const [pickedQuizIdx, setPickedQuizIdx] = useState<number | null>(null);
  const [warmUpChecked, setWarmUpChecked] = useState(false);

  // Step 2: Teach It Simply (always starts blank for genuine no-peeking recall)
  const [explanation, setExplanation] = useState("");
  const [implementation, setImplementation] = useState("");
  const [implNotApplicable, setImplNotApplicable] = useState(false);
  const implMetaKey = `feynman_impl_na:${concept.id}`;
  const lessonDigest = useMemo(() => buildLessonDigest(concept), [concept]);

  // Step 3: Offline + Optional AI Gap Spotter + Close-the-Gap Reply
  const [offlineReport, setOfflineReport] = useState<OfflineFeynmanReport | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiFeynmanFeedback | null>(null);
  const [followUpReply, setFollowUpReply] = useState("");
  const [followUpRounds, setFollowUpRounds] = useState(0);
  const [followUpHistory, setFollowUpHistory] = useState<
    Array<{ question: string; answer: string }>
  >([]);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savingRating, setSavingRating] = useState(false);
  const [confirmingRating, setConfirmingRating] = useState<MasteryRating | null>(null);
  const [pastAttempts, setPastAttempts] = useState<FeynmanAttempt[]>([]);
  const [showPastHistory, setShowPastHistory] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftLoadedRef = useRef(false);
  const draftClearedBySubmitRef = useRef(false);
  const prevHasAiKeyRef = useRef(hasAiKey);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let cancelled = false;
    draftLoadedRef.current = false;
    draftClearedBySubmitRef.current = false;
    setDraftRestored(false);
    void Promise.all([
      listFeynmanAttempts(concept.id),
      getAppMeta(implMetaKey),
      getFeynmanDraft(concept.id),
    ]).then(([rows, implVal, savedDraft]) => {
      if (cancelled) return;
      setPastAttempts(rows);
      const isNa = implVal === "1";
      setImplNotApplicable(isNa);
      if (savedDraft) {
        setExplanation(savedDraft.explanation);
        setImplementation(savedDraft.implementation);
        setFollowUpReply(savedDraft.followUpReply);
        setFollowUpRounds(savedDraft.followUpRounds);
        setFollowUpHistory(savedDraft.followUpHistory);
        setDraftRestored(true);
        onDirtyChange(true);
        if (savedDraft.step === "check" && savedDraft.explanation.trim().length > 0) {
          const activeImpl = isNa ? undefined : savedDraft.implementation.trim();
          setOfflineReport(
            evaluateOfflineFeynman(concept, savedDraft.explanation, activeImpl)
          );
          setStep("check");
        } else {
          setStep("teach");
        }
      }
      draftLoadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [concept.id, implMetaKey]);

  // Debounced auto-save draft while typing so offline answers are never lost
  useEffect(() => {
    if (!draftLoadedRef.current || draftClearedBySubmitRef.current) return;
    const hasContent =
      explanation.trim().length > 0 || implementation.trim().length > 0;
    const timer = setTimeout(() => {
      if (draftClearedBySubmitRef.current) return;
      if (!hasContent) {
        void clearFeynmanDraft(concept.id);
        return;
      }
      void saveFeynmanDraft(concept.id, {
        step: step === "check" ? "check" : "teach",
        explanation,
        implementation,
        followUpReply,
        followUpRounds,
        followUpHistory,
        updatedAt: new Date().toISOString(),
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [
    concept.id,
    step,
    explanation,
    implementation,
    followUpReply,
    followUpRounds,
    followUpHistory,
  ]);

  const handleSaveDraftAndExit = async () => {
    draftClearedBySubmitRef.current = true;
    if (explanation.trim().length > 0 || implementation.trim().length > 0) {
      await saveFeynmanDraft(concept.id, {
        step: step === "check" ? "check" : "teach",
        explanation,
        implementation,
        followUpReply,
        followUpRounds,
        followUpHistory,
        updatedAt: new Date().toISOString(),
      });
    }
    onDirtyChange(false);
    if (onSaveDraftAndExit) {
      onSaveDraftAndExit();
    } else {
      onRequestClose();
    }
  };

  const handleClearRestoredDraft = () => {
    setExplanation("");
    setImplementation("");
    setFollowUpReply("");
    setFollowUpRounds(0);
    setFollowUpHistory([]);
    setOfflineReport(null);
    setAiFeedback(null);
    setAiError(null);
    setDraftRestored(false);
    onDirtyChange(false);
    void clearFeynmanDraft(concept.id);
    setStep("teach");
  };

  const toggleBlock = (id: string) => {
    setWarmUpChecked(false);
    setPickedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleCommandToken = (idx: number) => {
    setWarmUpChecked(false);
    setPickedTokenIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const handleExplanationChange = (text: string) => {
    setExplanation(text);
    onDirtyChange(text.trim().length > 0 || implementation.trim().length > 0);
  };

  const handleImplementationChange = (text: string) => {
    setImplementation(text);
    onDirtyChange(explanation.trim().length > 0 || text.trim().length > 0);
  };

  const handleToggleImplNotApplicable = () => {
    setImplNotApplicable((prev) => {
      const next = !prev;
      void setAppMeta(implMetaKey, next ? "1" : "0");
      return next;
    });
  };

  const runAiGapCheck = useCallback(
    async () => {
      if (!explanation.trim()) return;
      setLoadingAi(true);
      setAiError(null);
      try {
        const feedback = await spotFeynmanGapsWithAi({
          conceptTitle: concept.title,
          referenceSummary: lessonDigest,
          userExplanation: explanation.trim(),
          userImplementation: implNotApplicable
            ? undefined
            : implementation.trim() || undefined,
        });
        setAiFeedback(feedback);
        setFollowUpRounds(0);
        setFollowUpReply("");
      } catch (err) {
        setAiError(
          err instanceof Error ? err.message : "Could not run AI gap check."
        );
      } finally {
        setLoadingAi(false);
      }
    },
    [concept.title, lessonDigest, explanation, implementation, implNotApplicable]
  );

  // If the user just connected an AI key from Settings and returned to Step 3, auto-run AI check!
  useEffect(() => {
    const justConnected = !prevHasAiKeyRef.current && hasAiKey;
    prevHasAiKeyRef.current = hasAiKey;
    if (justConnected && step === "check" && !aiFeedback && !loadingAi) {
      void runAiGapCheck();
    }
  }, [hasAiKey, step, aiFeedback, loadingAi, runAiGapCheck]);

  const handleRunOfflineCheck = () => {
    const activeImpl = implNotApplicable ? undefined : implementation.trim();
    const report = evaluateOfflineFeynman(concept, explanation, activeImpl);
    setOfflineReport(report);
    setAiFeedback(null);
    setFollowUpReply("");
    setFollowUpRounds(0);
    setFollowUpHistory([]);
    setAiError(null);
    setStep("check");
    if (hasAiKey) {
      void runAiGapCheck();
    }
  };

  const handleSubmitFollowUp = async () => {
    const trimmedAnswer = followUpReply.trim();
    if (!aiFeedback || !trimmedAnswer) return;
    const askedQuestion = aiFeedback.followUpQuestion;
    setLoadingAi(true);
    setAiError(null);
    try {
      const updated = await evaluateFeynmanFollowUpWithAi({
        conceptTitle: concept.title,
        referenceSummary: lessonDigest,
        previousExplanation: explanation.trim(),
        userImplementation: implNotApplicable
          ? undefined
          : implementation.trim() || undefined,
        followUpQuestion: askedQuestion,
        userFollowUpAnswer: trimmedAnswer,
      });
      setAiFeedback(updated);
      setFollowUpHistory((prev) => [
        ...prev,
        { question: askedQuestion, answer: trimmedAnswer },
      ]);
      setFollowUpRounds((prev) => prev + 1);
      setFollowUpReply("");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not check follow-up answer.");
    } finally {
      setLoadingAi(false);
    }
  };

  const handleRequestRate = (rating: MasteryRating) => {
    setSaveError(null);
    setConfirmingRating(rating);
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const handleRate = async (rating: MasteryRating) => {
    setSavingRating(true);
    setSaveError(null);
    try {
      const scheduled = calculateNextReview(
        {
          intervalDays: concept.intervalDays,
          easeFactor: concept.easeFactor,
          repetitions: concept.repetitions,
          nextReviewAt: concept.nextReviewAt,
        },
        rating
      );
      const offlineCoverageScore = computeOfflineCoverageScore(offlineReport);
      const implSummary = implNotApplicable
        ? "\n\nImplementation: Not applicable"
        : implementation.trim()
          ? `\n\nImplementation:\n${implementation.trim()}`
          : "";
      const fullExplanation = [
        explanation.trim(),
        implSummary,
        ...followUpHistory.map(
          (entry, idx) =>
            `\n\nFollow-up ${idx + 1} — Q: ${entry.question}\nA: ${entry.answer}`
        ),
      ].join("");
      draftClearedBySubmitRef.current = true;
      await clearFeynmanDraft(concept.id);
      onDirtyChange(false);
      await onCompleteReview({
        conceptId: concept.id,
        nextReviewAt: scheduled.nextReviewAt,
        intervalDays: scheduled.intervalDays,
        easeFactor: scheduled.easeFactor,
        repetitions: scheduled.repetitions,
        feynmanNote: fullExplanation,
        markCompleted: true,
        attempt: {
          explanation: fullExplanation,
          selfRating: rating,
          aiClarityScore: aiFeedback?.clarityScore ?? null,
          offlineCoverageScore,
          aiProvider: aiFeedback?.providerLabel ?? "",
          whatClicked: aiFeedback?.whatClicked ?? "",
          missingGap: aiFeedback?.missingGap ?? "",
          gapClosed: aiFeedback?.gapClosed ?? false,
        },
      });
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save review schedule."
      );
    } finally {
      setSavingRating(false);
    }
  };

  const isEarlyPractice = Boolean(concept.nextReviewAt) && !isReviewDue(concept.nextReviewAt);
  const existingDueLabel = concept.nextReviewAt
    ? new Date(concept.nextReviewAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : null;

  const previewForgot = calculateNextReview(concept, "forgot");
  const previewShaky = calculateNextReview(concept, "shaky");
  const previewNailed = calculateNextReview(concept, "nailed");

  // Highlight the rating button matching the AI Clarity score (so 1/5 never highlights Nailed It)
  const recommendedRating: MasteryRating =
    aiFeedback !== null
      ? aiFeedback.clarityScore <= 2
        ? "forgot"
        : aiFeedback.clarityScore === 3
          ? "shaky"
          : "nailed"
      : "nailed";

  const warmUpSubtitle =
    warmUp?.kind === "blocks"
      ? "Step 1 · Snap the core building blocks in order."
      : warmUp?.kind === "command"
        ? "Step 1 · Assemble the command from memory."
        : "Step 1 · Quick recall check before teaching.";

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <KeyboardScrollView
        ref={scrollRef}
        className="flex-1"
        basePaddingBottom={120}
      >
          <View className="relative px-5 pt-4 pb-6 border-b border-border overflow-hidden">
            <View className="flex-row items-center justify-between mb-4">
              <Button variant="outline" size="sm" onPress={onRequestClose}>
                Exit
              </Button>
              <View className="flex-row items-center gap-2">
                {queuePosition ? (
                  <Badge variant="default">
                    {`REVIEW ${queuePosition.current}/${queuePosition.total}`}
                  </Badge>
                ) : null}
                <Badge variant="outline">FEYNMAN MODE</Badge>
              </View>
            </View>
            <Text variant="h3" className="text-foreground">
              {concept.title}
            </Text>
            <Text variant="muted" className="mt-1">
              {step === "warmup"
                ? warmUpSubtitle
                : step === "teach"
                  ? isDueReview || !warmUp
                    ? "Cold Recall · Explain this simply in 2–3 sentences."
                    : "Step 2 · Explain this simply in 2–3 sentences."
                  : isDueReview || !warmUp
                    ? "Gap Check · Spot any gaps & schedule your next review."
                    : "Step 3 · Spot any gaps & schedule your next review."}
            </Text>
            {missedRolloverLabel ? (
              <View className="self-start rounded-md border border-foreground bg-card px-2.5 py-1 mt-2">
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-[10px] font-semibold uppercase tracking-wide text-foreground"
                >
                  {missedRolloverLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <View className="px-5 pt-5 gap-4">
            {/* STEP 1: ADAPTIVE WARM-UP */}
            {step === "warmup" && warmUp ? (
              <Animated.View entering={FadeInDown.duration(200)} className="gap-3">
                {warmUp.kind === "blocks" ? (() => {
                  const isComplete = pickedIds.length === warmUp.items.length;
                  const isCorrect =
                    isComplete &&
                    pickedIds.every((id, idx) => id === warmUp.items[idx]?.id);
                  return (
                    <Card className="p-4 border-border bg-card gap-3">
                      <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                        Building Blocks Warm-Up
                      </Text>
                      <Text className="text-sm text-foreground leading-5">
                        Tap nodes below to wire them into the flow in order. Tap any placed node to remove it.
                      </Text>

                      <BuildingBlocksFlowCanvas
                        expectedItems={warmUp.items}
                        pickedIds={pickedIds}
                        checked={warmUpChecked}
                        onRemovePicked={toggleBlock}
                      />

                      <View className="flex-row flex-wrap gap-2">
                        {warmUp.shuffled.map((item) => {
                          const used = pickedIds.includes(item.id);
                          return (
                            <Pressable
                              key={`pool-${item.id}`}
                              disabled={used}
                              onPress={() => toggleBlock(item.id)}
                              className={`rounded-lg border px-3 py-2.5 flex-row items-center gap-2 ${
                                used
                                  ? "border-border bg-background opacity-25"
                                  : "border-border bg-secondary active:opacity-80"
                              }`}
                            >
                              <View className="w-2 h-2 rounded-full border border-foreground/60" />
                              <Text className="text-xs font-semibold text-foreground">
                                {item.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {warmUpChecked ? (
                        <Card className="p-3 border-foreground bg-background">
                          <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
                            {isCorrect
                              ? "Spot on — sequence locked in!"
                              : "Close — review the order or continue to teach it"}
                          </Text>
                        </Card>
                      ) : null}

                      <View className="flex-row gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onPress={() => {
                            setPickedIds([]);
                            setWarmUpChecked(false);
                          }}
                        >
                          Reset
                        </Button>
                        {!warmUpChecked ? (
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            disabled={!isComplete}
                            onPress={() => setWarmUpChecked(true)}
                          >
                            Check Order
                          </Button>
                        ) : (
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            onPress={() => setStep("teach")}
                          >
                            Next: Teach It
                          </Button>
                        )}
                      </View>
                    </Card>
                  );
                })() : warmUp.kind === "command" ? (() => {
                  const assembled = pickedTokenIndices.map((i) => warmUp.tokens[i]);
                  const isComplete = assembled.length === warmUp.expectedOrder.length;
                  const isCorrect =
                    isComplete &&
                    assembled.every((t, idx) => t === warmUp.expectedOrder[idx]);
                  return (
                    <Card className="p-4 border-border bg-card gap-3">
                      <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                        Command Warm-Up
                      </Text>
                      <Text className="text-sm text-foreground leading-5">
                        {warmUp.prompt}
                      </Text>

                      <View className="min-h-14 rounded-md border border-border bg-background p-3 flex-row flex-wrap items-center gap-2">
                        {assembled.length === 0 ? (
                          <Text
                            style={{ fontFamily: "monospace" }}
                            className="text-xs text-muted-foreground"
                          >
                            Tap tokens in order...
                          </Text>
                        ) : (
                          pickedTokenIndices.map((tokIdx) => (
                            <Pressable
                              key={`cmd-sel-${tokIdx}`}
                              onPress={() => toggleCommandToken(tokIdx)}
                              className="rounded border border-foreground bg-foreground px-2.5 py-1.5"
                            >
                              <Text
                                style={{ fontFamily: "monospace" }}
                                className="text-xs font-semibold text-background"
                              >
                                {warmUp.tokens[tokIdx]}
                              </Text>
                            </Pressable>
                          ))
                        )}
                      </View>

                      <View className="flex-row flex-wrap gap-2">
                        {warmUp.tokens.map((token, idx) => {
                          const used = pickedTokenIndices.includes(idx);
                          return (
                            <Pressable
                              key={`cmd-pool-${idx}`}
                              disabled={used}
                              onPress={() => toggleCommandToken(idx)}
                              className={`rounded-md border px-3 py-2 min-h-11 justify-center ${
                                used
                                  ? "border-border bg-background opacity-30"
                                  : "border-border bg-secondary"
                              }`}
                            >
                              <Text
                                style={{ fontFamily: "monospace" }}
                                className="text-xs text-foreground"
                              >
                                {token}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {warmUpChecked ? (
                        <Card className="p-3 border-foreground bg-background gap-1">
                          <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
                            {isCorrect ? "Correct!" : "Not quite — check below"}
                          </Text>
                          <Text className="text-xs text-muted-foreground leading-5">
                            {warmUp.explanation}
                          </Text>
                        </Card>
                      ) : null}

                      <View className="flex-row gap-2 pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onPress={() => {
                            setPickedTokenIndices([]);
                            setWarmUpChecked(false);
                          }}
                        >
                          Reset
                        </Button>
                        {!warmUpChecked ? (
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            disabled={!isComplete}
                            onPress={() => setWarmUpChecked(true)}
                          >
                            Check Command
                          </Button>
                        ) : (
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            onPress={() => setStep("teach")}
                          >
                            Next: Teach It
                          </Button>
                        )}
                      </View>
                    </Card>
                  );
                })() : (
                  <Card className="p-4 border-border bg-card gap-3">
                    <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                      Recall Warm-Up
                    </Text>
                    <Text className="text-sm font-semibold text-foreground leading-5">
                      {warmUp.question}
                    </Text>
                    <View className="gap-2">
                      {warmUp.options.map((opt, idx) => {
                        const selected = pickedQuizIdx === idx;
                        return (
                          <Pressable
                            key={`wu-q-${idx}`}
                            onPress={() => setPickedQuizIdx(idx)}
                            className={`rounded-md border px-3.5 py-3 min-h-11 justify-center ${
                              selected
                                ? "border-foreground bg-foreground"
                                : "border-border bg-background"
                            }`}
                          >
                            <Text
                              className={`text-sm ${
                                selected ? "text-background font-semibold" : "text-foreground"
                              }`}
                            >
                              {opt}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {pickedQuizIdx !== null ? (
                      <Card className="p-3 border-foreground bg-background gap-1">
                        <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
                          {pickedQuizIdx === warmUp.correctIndex ? "Correct!" : "Review"}
                        </Text>
                        <Text className="text-xs text-muted-foreground leading-5">
                          {warmUp.explanation}
                        </Text>
                      </Card>
                    ) : null}
                    <Button
                      variant="default"
                      size="sm"
                      disabled={pickedQuizIdx === null}
                      onPress={() => setStep("teach")}
                    >
                      Next: Teach It
                    </Button>
                  </Card>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => setStep("teach")}
                >
                  Skip warm-up → Go straight to Teach
                </Button>
              </Animated.View>
            ) : null}

            {/* STEP 2: TEACH IT SIMPLY */}
            {step === "teach" ? (
              <Animated.View entering={FadeInDown.duration(200)} className="gap-3">
                {draftRestored ? (
                  <View className="rounded-lg border border-border bg-card px-3 py-2 flex-row items-center justify-between gap-2">
                    <Text className="text-xs text-muted-foreground flex-1">
                      Saved offline draft restored — pick up where you left off.
                    </Text>
                    <Pressable onPress={handleClearRestoredDraft} hitSlop={8}>
                      <Text className="text-xs font-semibold text-foreground underline">
                        Clear
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
                <Card className="p-4 border-border bg-card gap-3">
                  <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                    Teach It Simply (No Peeking)
                  </Text>
                  <Text className="text-sm text-muted-foreground leading-5">
                    Explain <Text className="font-semibold text-foreground">{concept.title}</Text> in
                    2–3 plain sentences like you&apos;re teaching a friend. You can also use your keyboard mic.
                  </Text>

                  <Input
                    multiline
                    numberOfLines={6}
                    value={explanation}
                    onChangeText={handleExplanationChange}
                    onFocus={() => {
                      setTimeout(() => {
                        scrollRef.current?.scrollToEnd({ animated: true });
                      }, 180);
                    }}
                    placeholder="In simple words, this works by..."
                    textAlignVertical="top"
                    className="min-h-36 py-3"
                  />

                  <View className="gap-2.5 pt-2 border-t border-border">
                    <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                      How do you implement this?
                    </Text>

                    {implNotApplicable ? (
                      <View className="rounded-md border border-border bg-background px-3 py-2.5">
                        <Text className="text-xs text-muted-foreground leading-5">
                          Marked as Not applicable for this lesson (saved for future reviews).
                        </Text>
                      </View>
                    ) : (
                      <Input
                        multiline
                        numberOfLines={4}
                        value={implementation}
                        onChangeText={handleImplementationChange}
                        onFocus={() => {
                          setTimeout(() => {
                            scrollRef.current?.scrollToEnd({ animated: true });
                          }, 180);
                        }}
                        placeholder="Steps, code, query, command, or real-world action..."
                        textAlignVertical="top"
                        className="min-h-24 py-3"
                      />
                    )}

                    <Button
                      variant={implNotApplicable ? "default" : "outline"}
                      size="sm"
                      icon={
                        implNotApplicable ? (
                          <Check size={14} color="#000000" strokeWidth={2.5} />
                        ) : undefined
                      }
                      onPress={handleToggleImplNotApplicable}
                    >
                      {implNotApplicable
                        ? "Not applicable (Tap to add implementation)"
                        : "Not applicable to this concept"}
                    </Button>
                  </View>

                  {explanation.trim().length >= 6 &&
                  !implNotApplicable &&
                  implementation.trim().length < 4 ? (
                    <Text className="text-[11px] text-muted-foreground leading-4">
                      Add an implementation note above, or tap &quot;Not applicable to this concept&quot; to continue.
                    </Text>
                  ) : null}

                  <Button
                    variant="default"
                    disabled={
                      explanation.trim().length < 6 ||
                      (!implNotApplicable && implementation.trim().length < 4)
                    }
                    onPress={handleRunOfflineCheck}
                  >
                    Check My Explanation
                  </Button>

                  {onViewNotes ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onPress={onViewNotes}
                    >
                      View Notes Anyway
                    </Button>
                  ) : null}
                </Card>
              </Animated.View>
            ) : null}

            {/* STEP 3: OFFLINE & AI GAP CHECK + FOLLOW-UP REPLY + RATING */}
            {step === "check" && offlineReport ? (
              <Animated.View entering={FadeInDown.duration(200)} className="gap-4">
                <Card className="p-4 border-border bg-card gap-3">
                  <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                    {aiFeedback ? "Your Recall Summary" : "Offline Gap Check"}
                  </Text>

                  {!aiFeedback && offlineReport.covered.length > 0 ? (
                    <View className="gap-1.5">
                      <Text className="text-xs font-semibold text-foreground">
                        Mentioned
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5">
                        {offlineReport.covered.map((term) => (
                          <Badge key={`cov-${term}`} variant="default">
                            {`✓ ${term}`}
                          </Badge>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {!aiFeedback && offlineReport.missed.length > 0 ? (
                    <View className="gap-1.5">
                      <Text className="text-xs font-semibold text-muted-foreground">
                        Possibly Missed
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5">
                        {offlineReport.missed.map((term) => (
                          <Badge key={`miss-${term}`} variant="outline">
                            {`○ ${term}`}
                          </Badge>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  <View className="rounded-md border border-border bg-background p-3 gap-1.5">
                    <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Your Explanation
                    </Text>
                    <Text className="text-sm text-foreground leading-5">
                      {explanation.trim()}
                    </Text>
                  </View>

                  <View className="rounded-md border border-border bg-background p-3 gap-1.5">
                    <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Implementation
                    </Text>
                    <Text className="text-sm text-foreground leading-5">
                      {implNotApplicable
                        ? "Not applicable"
                        : implementation.trim()}
                    </Text>
                  </View>

                  <View className="rounded-md border border-border bg-background p-3 gap-1.5">
                    <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Core Mental Model
                    </Text>
                    <Text className="text-sm text-muted-foreground leading-5">
                      {offlineReport.mentalModel}
                    </Text>
                  </View>

                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => setStep("teach")}
                  >
                    Edit & Refine My Explanation
                  </Button>
                </Card>

                {/* Always-Visible AI Gap Spotter + Interactive Close-the-Gap Reply */}
                <Card className="p-4 border-border bg-card gap-3">
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <View className="flex-row items-center gap-1.5">
                      <Sparkles size={13} color="#FFFFFF" />
                      <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                        {aiFeedback?.providerLabel
                          ? `AI Gap Spotter · ${aiFeedback.providerLabel}${aiFeedback.usedFallback ? " (fallback)" : ""}`
                          : "AI Gap Spotter"}
                      </Text>
                    </View>
                    {aiFeedback ? (
                      <Badge variant="default">
                        {aiFeedback.gapClosed
                          ? `✓ Gap Closed (${aiFeedback.clarityScore}/5)`
                          : `Clarity ${aiFeedback.clarityScore}/5`}
                      </Badge>
                    ) : !hasAiKey ? (
                      <Badge variant="outline">
                        {`Offline ${computeOfflineCoverageScore(offlineReport)}/5`}
                      </Badge>
                    ) : null}
                  </View>

                  {!hasAiKey ? (
                    <View className="gap-2.5">
                      <Text className="text-xs text-muted-foreground leading-5">
                        No AI key connected yet. Add a Gemini, OpenAI, Claude, or free OpenRouter (:free) key to get automatic 1–5 AI clarity ratings and gap-closing follow-up questions.
                      </Text>
                      <Button
                        variant="outline"
                        size="sm"
                        onPress={onOpenSettings}
                      >
                        Add AI Key (Keeps Your Draft)
                      </Button>
                    </View>
                  ) : (
                    <>
                      {aiError ? (
                        <View className="rounded-md border border-foreground bg-background p-2.5">
                          <Text className="text-xs text-foreground leading-5">
                            {aiError}
                          </Text>
                        </View>
                      ) : null}

                      {loadingAi && !aiFeedback ? (
                        <View className="rounded-md border border-border bg-background p-3 gap-2">
                          <Text className="text-xs text-muted-foreground leading-5">
                            Scoring clarity (1–5) and checking your explanation for gaps...
                          </Text>
                        </View>
                      ) : null}

                      {aiFeedback ? (
                        <View className="gap-2.5">
                          <View className="rounded-md border border-border bg-background p-3">
                            <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                              What Clicked
                            </Text>
                            <Text className="text-sm text-foreground mt-1 leading-5">
                              {aiFeedback.whatClicked}
                            </Text>
                          </View>
                          <View className="rounded-md border border-border bg-background p-3">
                            <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                              Gap to Close
                            </Text>
                            <Text className="text-sm text-foreground mt-1 leading-5">
                              {aiFeedback.missingGap}
                            </Text>
                          </View>

                          {aiFeedback.miniExplanation ? (
                            <View className="rounded-md border border-foreground bg-background p-3.5 gap-2.5">
                              <View>
                                <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                  Quick Explanation
                                </Text>
                                <Text className="text-sm text-foreground mt-1 leading-5">
                                  {aiFeedback.miniExplanation}
                                </Text>
                              </View>
                              <Button
                                variant="outline"
                                size="sm"
                                onPress={() => {
                                  setAiFeedback(null);
                                  setFollowUpReply("");
                                  setStep("teach");
                                }}
                              >
                                Try Explaining It Now
                              </Button>
                            </View>
                          ) : null}

                          {!aiFeedback.gapClosed &&
                          aiFeedback.followUpQuestion &&
                          followUpRounds < MAX_FOLLOW_UP_ROUNDS ? (
                            <View className="rounded-md border border-foreground bg-background p-3.5 gap-3">
                              <View>
                                <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                  {`Beginner Follow-Up (${followUpRounds + 1}/${MAX_FOLLOW_UP_ROUNDS})`}
                                </Text>
                                <Text className="text-sm font-semibold text-foreground mt-1 leading-5">
                                  {aiFeedback.followUpQuestion}
                                </Text>
                              </View>

                              <Input
                                multiline
                                numberOfLines={3}
                                value={followUpReply}
                                editable={!loadingAi}
                                onChangeText={setFollowUpReply}
                                onFocus={() => {
                                  setTimeout(() => {
                                    scrollRef.current?.scrollToEnd({ animated: true });
                                  }, 180);
                                }}
                                placeholder="Type your quick 1–2 sentence answer..."
                                textAlignVertical="top"
                                className={`min-h-20 py-2.5 ${loadingAi ? "opacity-60" : ""}`}
                              />

                              <Button
                                variant="default"
                                size="sm"
                                loading={loadingAi}
                                disabled={followUpReply.trim().length < 4}
                                onPress={() => void handleSubmitFollowUp()}
                              >
                                {aiError ? "Retry Follow-Up Answer" : "Answer & Re-Check Clarity"}
                              </Button>
                            </View>
                          ) : null}
                        </View>
                      ) : (
                        <View className="gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            loading={loadingAi}
                            onPress={() => void runAiGapCheck()}
                          >
                            {aiError ? "Retry AI Gap Check" : "Run Deep AI Gap Check"}
                          </Button>
                          {aiError ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={loadingAi}
                              onPress={() => void handleSaveDraftAndExit()}
                            >
                              Save Draft & Exit (Review When Online)
                            </Button>
                          ) : null}
                        </View>
                      )}
                    </>
                  )}
                </Card>

                {/* Collapsible Past Explanations History + React Flow Progression (Step 3 only — zero peeking!) */}
                {pastAttempts.length > 0 ? (
                  <Card className="p-4 border-border bg-card gap-3">
                    <Pressable
                      onPress={() => setShowPastHistory((prev) => !prev)}
                      className="flex-row items-center justify-between"
                    >
                      <View className="flex-1 pr-2">
                        <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                          {`Past Explanations (${pastAttempts.length})`}
                        </Text>
                        <Text className="text-xs text-foreground mt-0.5">
                          Compare today&apos;s explanation with your React Flow history
                        </Text>
                      </View>
                      {showPastHistory ? (
                        <ChevronUp size={16} color="#FFFFFF" />
                      ) : (
                        <ChevronDown size={16} color="#A1A1AA" />
                      )}
                    </Pressable>

                    {showPastHistory ? (
                      <FeynmanHistoryFlow
                        attempts={pastAttempts}
                        concept={concept}
                        hasAiKey={hasAiKey}
                        onOpenSettings={onOpenSettings}
                        onAttemptUpdated={(updated) => {
                          setPastAttempts((prev) =>
                            prev.map((a) => (a.id === updated.id ? updated : a))
                          );
                        }}
                      />
                    ) : null}
                  </Card>
                ) : null}

                {/* Step 4: Spaced Repetition Rating */}
                <Card className="p-4 border-foreground bg-card gap-3">
                  <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                    How Well Did You Know This?
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5">
                    {isEarlyPractice && existingDueLabel
                      ? `Already scheduled for ${existingDueLabel} — practicing early won't inflate your schedule.`
                      : "Schedules your next review automatically on the Date Dial."}
                  </Text>

                  {saveError ? (
                    <Text className="text-xs text-foreground">{saveError}</Text>
                  ) : null}

                  {confirmingRating ? (() => {
                    const ratingTitle =
                      confirmingRating === "forgot"
                        ? "Confirm \"Forgot\"?"
                        : confirmingRating === "shaky"
                          ? "Confirm \"Shaky\"?"
                          : "Confirm \"Nailed It\"?";
                    const nextScheduleText =
                      confirmingRating === "forgot"
                        ? `Tomorrow (+${previewForgot.intervalDays}d)`
                        : isEarlyPractice && existingDueLabel
                          ? `Keep ${existingDueLabel} schedule`
                          : confirmingRating === "shaky"
                            ? `In ${previewShaky.intervalDays} days`
                            : `In ${previewNailed.intervalDays} days`;
                    return (
                      <InlineConfirmCard
                        title={ratingTitle}
                        message={`Marks "${concept.title}" as Read, saves your explanation to History, and schedules your next review (${nextScheduleText}).`}
                        confirmLabel="Confirm & Save"
                        loading={savingRating}
                        onCancel={() => setConfirmingRating(null)}
                        onConfirm={() => void handleRate(confirmingRating)}
                      />
                    );
                  })() : (
                    <View className="gap-2">
                      <Button
                        variant={recommendedRating === "forgot" ? "default" : "outline"}
                        loading={savingRating}
                        onPress={() => handleRequestRate("forgot")}
                      >
                        {`Forgot — Review Tomorrow (+${previewForgot.intervalDays}d)`}
                      </Button>
                      <Button
                        variant={recommendedRating === "shaky" ? "default" : "secondary"}
                        loading={savingRating}
                        onPress={() => handleRequestRate("shaky")}
                      >
                        {isEarlyPractice && existingDueLabel
                          ? `Shaky — Keep ${existingDueLabel} Schedule`
                          : `Shaky — Review in ${previewShaky.intervalDays} Days`}
                      </Button>
                      <Button
                        variant={recommendedRating === "nailed" ? "default" : "outline"}
                        loading={savingRating}
                        onPress={() => handleRequestRate("nailed")}
                      >
                        {isEarlyPractice && existingDueLabel
                          ? `Nailed It — Keep ${existingDueLabel} Schedule`
                          : `Nailed It — Review in ${previewNailed.intervalDays} Days`}
                      </Button>
                    </View>
                  )}
                </Card>
              </Animated.View>
            ) : null}
          </View>
      </KeyboardScrollView>
    </Animated.View>
  );
}
