import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, Rect } from "react-native-svg";
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { Check, Sparkles } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  skipFeynmanAttemptAiReview,
  updateFeynmanAttemptAiReview,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import type { FeynmanAttempt } from "@/schemas/lesson";
import {
  evaluateFeynmanFollowUpWithAi,
  spotFeynmanGapsWithAi,
  type AiFeynmanFeedback,
} from "@/services/aiLessonService";
import {
  buildLessonDigest,
  isAttemptAiSkipped,
  isAttemptPendingAiReview,
} from "@/services/feynmanEngine";

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface FeynmanHistoryFlowProps {
  attempts: FeynmanAttempt[];
  concept?: ConceptWithProgress;
  hasAiKey?: boolean;
  initialSelectedId?: string | null;
  onOpenSettings?: () => void;
  onAttemptUpdated?: (updated: FeynmanAttempt) => void;
}

const NODE_HEIGHT = 64;
const ROW_GAP = 32;
const PAD_X = 14;
const PAD_Y = 16;

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Recent";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatFullDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function ratingLabel(rating: FeynmanAttempt["selfRating"]): string {
  if (rating === "nailed") return "NAILED IT";
  if (rating === "shaky") return "SHAKY";
  return "FORGOT";
}

function AttemptEdge({
  d,
  lit,
  dashOffset,
}: {
  d: string;
  lit: boolean;
  dashOffset: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));

  if (!lit) {
    return (
      <Path
        d={d}
        stroke="#71717A"
        strokeWidth={1.3}
        strokeOpacity={0.4}
        fill="none"
      />
    );
  }

  return (
    <>
      <Path
        d={d}
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeOpacity={0.26}
        strokeLinecap="round"
        fill="none"
      />
      <AnimatedPath
        d={d}
        stroke="#FFFFFF"
        strokeWidth={2}
        strokeOpacity={0.95}
        strokeDasharray="7 7"
        strokeLinecap="round"
        fill="none"
        animatedProps={animatedProps}
      />
    </>
  );
}

export function FeynmanHistoryFlow({
  attempts,
  concept,
  hasAiKey = false,
  initialSelectedId = null,
  onOpenSettings,
  onAttemptUpdated,
}: FeynmanHistoryFlowProps) {
  const [canvasWidth, setCanvasWidth] = useState(300);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId && attempts.some((a) => a.id === initialSelectedId)
      ? initialSelectedId
      : (attempts[attempts.length - 1]?.id ?? null)
  );
  const [busyAttemptId, setBusyAttemptId] = useState<string | null>(null);
  const [aiErrors, setAiErrors] = useState<Record<string, string>>({});
  const [followUpFeedbackById, setFollowUpFeedbackById] = useState<
    Record<string, AiFeynmanFeedback>
  >({});
  const [followUpReplyById, setFollowUpReplyById] = useState<
    Record<string, string>
  >({});
  const appliedInitialRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      initialSelectedId &&
      appliedInitialRef.current !== initialSelectedId &&
      attempts.some((a) => a.id === initialSelectedId)
    ) {
      appliedInitialRef.current = initialSelectedId;
      setSelectedId(initialSelectedId);
      return;
    }
    if (attempts.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !attempts.some((a) => a.id === selectedId)) {
      setSelectedId(attempts[attempts.length - 1].id);
    }
  }, [attempts, initialSelectedId, selectedId]);

  const lessonDigest = useMemo(
    () => (concept ? buildLessonDigest(concept) : ""),
    [concept]
  );

  const handleInspectWithAi = async (attempt: FeynmanAttempt) => {
    if (!concept || busyAttemptId) return;
    setBusyAttemptId(attempt.id);
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[attempt.id];
      return next;
    });
    try {
      const feedback = await spotFeynmanGapsWithAi({
        conceptTitle: concept.title,
        referenceSummary: lessonDigest,
        userExplanation: attempt.explanation.trim(),
      });
      const updated = await updateFeynmanAttemptAiReview({
        id: attempt.id,
        aiClarityScore: feedback.clarityScore,
        aiProvider: feedback.providerLabel ?? "",
        whatClicked: feedback.whatClicked,
        missingGap: feedback.missingGap,
        gapClosed: feedback.gapClosed,
      });
      if (updated) {
        onAttemptUpdated?.(updated);
      }
      if (!feedback.gapClosed && feedback.followUpQuestion) {
        setFollowUpFeedbackById((prev) => ({
          ...prev,
          [attempt.id]: feedback,
        }));
      }
    } catch (err) {
      setAiErrors((prev) => ({
        ...prev,
        [attempt.id]:
          err instanceof Error ? err.message : "Could not inspect answer with AI.",
      }));
    } finally {
      setBusyAttemptId(null);
    }
  };

  const handleSkipAiReview = async (attempt: FeynmanAttempt) => {
    if (busyAttemptId) return;
    setBusyAttemptId(attempt.id);
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[attempt.id];
      return next;
    });
    try {
      const updated = await skipFeynmanAttemptAiReview(attempt.id);
      if (updated) {
        onAttemptUpdated?.(updated);
      }
    } finally {
      setBusyAttemptId(null);
    }
  };

  const handleSubmitHistoryFollowUp = async (attempt: FeynmanAttempt) => {
    if (!concept || busyAttemptId) return;
    const activeFeedback = followUpFeedbackById[attempt.id];
    const reply = (followUpReplyById[attempt.id] ?? "").trim();
    if (!activeFeedback?.followUpQuestion || reply.length < 4) return;

    setBusyAttemptId(attempt.id);
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[attempt.id];
      return next;
    });
    try {
      const result = await evaluateFeynmanFollowUpWithAi({
        conceptTitle: concept.title,
        referenceSummary: lessonDigest,
        previousExplanation: attempt.explanation.trim(),
        followUpQuestion: activeFeedback.followUpQuestion,
        userFollowUpAnswer: reply,
      });
      const appendedExplanation = `${attempt.explanation.trim()}\n\nFollow-up — Q: ${activeFeedback.followUpQuestion}\nA: ${reply}`;
      const updated = await updateFeynmanAttemptAiReview({
        id: attempt.id,
        explanation: appendedExplanation,
        aiClarityScore: result.clarityScore,
        aiProvider: result.providerLabel ?? "",
        whatClicked: result.whatClicked,
        missingGap: result.missingGap,
        gapClosed: result.gapClosed,
      });
      if (updated) {
        onAttemptUpdated?.(updated);
      }
      setFollowUpReplyById((prev) => ({ ...prev, [attempt.id]: "" }));
      if (result.gapClosed || !result.followUpQuestion) {
        setFollowUpFeedbackById((prev) => {
          const next = { ...prev };
          delete next[attempt.id];
          return next;
        });
      } else {
        setFollowUpFeedbackById((prev) => ({
          ...prev,
          [attempt.id]: result,
        }));
      }
    } catch (err) {
      setAiErrors((prev) => ({
        ...prev,
        [attempt.id]:
          err instanceof Error ? err.message : "Could not check follow-up answer.",
      }));
    } finally {
      setBusyAttemptId(null);
    }
  };

  const dashOffset = useSharedValue(14);
  const hasMultipleAttempts = attempts.length > 1;
  useEffect(() => {
    if (!hasMultipleAttempts) {
      cancelAnimation(dashOffset);
      dashOffset.value = 14;
      return;
    }
    dashOffset.value = withRepeat(
      withTiming(0, { duration: 950, easing: Easing.linear }),
      -1,
      false
    );
    return () => {
      cancelAnimation(dashOffset);
    };
  }, [hasMultipleAttempts, dashOffset]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextW = Math.round(e.nativeEvent.layout.width);
    if (nextW > 0 && Math.abs(nextW - canvasWidth) > 2) {
      setCanvasWidth(nextW);
    }
  };

  const positioned = useMemo(() => {
    const count = attempts.length;
    if (count === 0) return { nodes: [], totalHeight: 0 };

    const useZigZag = count >= 2 && canvasWidth >= 260;
    const nodeWidth = useZigZag
      ? Math.min(184, Math.max(136, Math.round(canvasWidth * 0.56)))
      : Math.min(240, Math.max(180, canvasWidth - PAD_X * 2));

    const nodes = attempts.map((attempt, idx) => {
      const top = PAD_Y + idx * (NODE_HEIGHT + ROW_GAP);
      const left = !useZigZag
        ? Math.round((canvasWidth - nodeWidth) / 2)
        : idx % 2 === 0
          ? PAD_X
          : Math.max(PAD_X, canvasWidth - PAD_X - nodeWidth);
      return {
        attempt,
        index: idx,
        x: left,
        y: top,
        width: nodeWidth,
        height: NODE_HEIGHT,
      };
    });

    const totalHeight =
      PAD_Y * 2 + count * NODE_HEIGHT + Math.max(0, count - 1) * ROW_GAP;
    return { nodes, totalHeight };
  }, [attempts, canvasWidth]);

  const selectedAttempt = useMemo(() => {
    if (attempts.length === 0) return null;
    return (
      attempts.find((a) => a.id === selectedId) ??
      attempts[attempts.length - 1]
    );
  }, [attempts, selectedId]);

  const selectedIndex = useMemo(() => {
    if (!selectedAttempt) return -1;
    return attempts.findIndex((a) => a.id === selectedAttempt.id);
  }, [attempts, selectedAttempt]);

  if (attempts.length === 0) {
    return null;
  }

  return (
    <View className="gap-3">
      {/* React Flow Attempt Progression Canvas */}
      <View
        onLayout={handleLayout}
        style={{ height: Math.max(96, positioned.totalHeight) }}
        className="relative rounded-xl border border-border bg-background overflow-hidden"
      >
        <Svg
          width={canvasWidth}
          height={Math.max(96, positioned.totalHeight)}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 0 }}
        >
          <Defs>
            <Pattern
              id="feynman-history-grid"
              width="16"
              height="16"
              patternUnits="userSpaceOnUse"
            >
              <Circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity={0.14} />
            </Pattern>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={canvasWidth}
            height={Math.max(96, positioned.totalHeight)}
            fill="url(#feynman-history-grid)"
          />

          {positioned.nodes.slice(0, -1).map((fromNode, idx) => {
            const toNode = positioned.nodes[idx + 1];
            const x1 = fromNode.x + fromNode.width / 2;
            const y1 = fromNode.y + fromNode.height;
            const x2 = toNode.x + toNode.width / 2;
            const y2 = toNode.y;
            const midY = (y1 + y2) / 2;
            const d = `M ${x1} ${y1} C ${x1} ${midY} ${x2} ${midY} ${x2} ${y2}`;
            const score =
              toNode.attempt.aiClarityScore ??
              toNode.attempt.offlineCoverageScore;
            const touchesSelection =
              selectedAttempt !== null &&
              (fromNode.attempt.id === selectedAttempt.id ||
                toNode.attempt.id === selectedAttempt.id);
            const lit =
              touchesSelection ||
              toNode.attempt.selfRating === "nailed" ||
              score >= 4;
            return (
              <AttemptEdge
                key={`fa-edge-${fromNode.attempt.id}`}
                d={d}
                lit={lit}
                dashOffset={dashOffset}
              />
            );
          })}
        </Svg>

        {positioned.nodes.map((node) => {
          const { attempt, index } = node;
          const isSelected = selectedAttempt?.id === attempt.id;
          const score = attempt.aiClarityScore ?? attempt.offlineCoverageScore;
          const isStrong = attempt.selfRating === "nailed" || score >= 4;
          const scoreText =
            attempt.aiClarityScore !== null
              ? `AI ${attempt.aiClarityScore}/5`
              : `OFF ${attempt.offlineCoverageScore}/5`;

          return (
            <View
              key={attempt.id}
              style={{
                position: "absolute",
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
              }}
            >
              {/* Top Port */}
              {index > 0 ? (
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
                    isSelected || isStrong
                      ? "bg-foreground border border-background"
                      : "bg-background border border-foreground/60"
                  }
                />
              ) : null}

              <Pressable
                onPress={() => setSelectedId(attempt.id)}
                style={[
                  {
                    width: node.width,
                    height: node.height,
                    borderRadius: 12,
                  },
                  isSelected
                    ? {
                        shadowColor: "#FFFFFF",
                        shadowOpacity: 0.4,
                        shadowRadius: 10,
                        elevation: 5,
                      }
                    : undefined,
                ]}
                className={`border px-3 py-2 justify-between active:opacity-85 ${
                  isSelected
                    ? "bg-foreground border-foreground"
                    : isStrong
                      ? "bg-card border-foreground"
                      : "bg-card border-border"
                }`}
              >
                <View className="flex-row items-center justify-between gap-1.5">
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isSelected ? "text-background/75" : "text-muted-foreground"
                    }`}
                  >
                    {`#${index + 1} · ${formatShortDate(attempt.createdAt)}`}
                  </Text>
                  <View
                    className={`rounded px-1.5 py-0.5 flex-row items-center gap-1 ${
                      isSelected
                        ? "bg-background"
                        : "bg-secondary border border-border"
                    }`}
                  >
                    {attempt.aiClarityScore !== null ? (
                      <Sparkles
                        size={9}
                        color={isSelected ? "#FFFFFF" : "#A1A1AA"}
                      />
                    ) : null}
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className={`text-[10px] font-bold ${
                        isSelected ? "text-foreground" : "text-foreground"
                      }`}
                    >
                      {scoreText}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center gap-1.5">
                  {isStrong ? (
                    <Check
                      size={11}
                      color={isSelected ? "#000000" : "#FFFFFF"}
                      strokeWidth={2.75}
                    />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    className={`text-xs font-semibold shrink ${
                      isSelected ? "text-background" : "text-foreground"
                    }`}
                  >
                    {ratingLabel(attempt.selfRating)}
                  </Text>
                </View>
              </Pressable>

              {/* Bottom Port */}
              {index < positioned.nodes.length - 1 ? (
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
                    isSelected || isStrong
                      ? "bg-foreground border border-background"
                      : "bg-background border border-foreground/60"
                  }
                />
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Selected Attempt Detail Card */}
      {selectedAttempt ? (
        <Animated.View
          key={selectedAttempt.id}
          entering={FadeInDown.duration(160)}
        >
          <Card className="p-3.5 border-border bg-background gap-2.5">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[11px] font-semibold text-muted-foreground"
              >
                {`Attempt #${selectedIndex + 1} · ${formatFullDateTime(selectedAttempt.createdAt)}`}
              </Text>
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Badge variant="default">
                  {selectedAttempt.aiClarityScore !== null
                    ? `AI ${selectedAttempt.aiClarityScore}/5${selectedAttempt.aiProvider ? ` · ${selectedAttempt.aiProvider}` : ""}`
                    : isAttemptAiSkipped(selectedAttempt)
                      ? `Offline Only · ${selectedAttempt.offlineCoverageScore}/5`
                      : `Offline ${selectedAttempt.offlineCoverageScore}/5`}
                </Badge>
                <Badge variant="outline">
                  {ratingLabel(selectedAttempt.selfRating)}
                </Badge>
              </View>
            </View>

            <View className="rounded-md border border-border bg-card p-3 gap-1">
              <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Your Explanation
              </Text>
              <Text className="text-sm text-foreground leading-5">
                {selectedAttempt.explanation}
              </Text>
            </View>

            {selectedAttempt.whatClicked ? (
              <View className="rounded-md border border-border bg-card p-2.5 gap-0.5">
                <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  AI · What Clicked
                </Text>
                <Text className="text-xs text-foreground leading-5">
                  {selectedAttempt.whatClicked}
                </Text>
              </View>
            ) : null}

            {selectedAttempt.missingGap ? (
              <View className="rounded-md border border-border bg-card p-2.5 gap-0.5">
                <Text className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {selectedAttempt.gapClosed
                    ? "AI · Gap Closed ✓"
                    : "AI · Gap Noted"}
                </Text>
                <Text className="text-xs text-muted-foreground leading-5">
                  {selectedAttempt.missingGap}
                </Text>
              </View>
            ) : null}

            {/* Pending AI Review / Offline Upgrade / No AI Needed Controls */}
            {concept && isAttemptPendingAiReview(selectedAttempt) ? (
              <View className="rounded-md border border-foreground bg-card p-3 gap-2.5">
                <View className="gap-0.5">
                  <Text className="text-[10px] font-semibold uppercase tracking-wider text-foreground">
                    Saved Offline — Ready for AI Review
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5">
                    Inspect this exact recorded answer with AI to get a 1–5 clarity score and follow-up question, or mark it done without AI.
                  </Text>
                </View>

                {aiErrors[selectedAttempt.id] ? (
                  <View className="rounded-md border border-foreground bg-background p-2.5">
                    <Text className="text-xs text-foreground leading-5">
                      {aiErrors[selectedAttempt.id]}
                    </Text>
                  </View>
                ) : null}

                {hasAiKey ? (
                  <Button
                    variant="default"
                    size="sm"
                    loading={busyAttemptId === selectedAttempt.id}
                    disabled={busyAttemptId !== null}
                    icon={<Sparkles size={13} color="#000000" />}
                    onPress={() => void handleInspectWithAi(selectedAttempt)}
                  >
                    {aiErrors[selectedAttempt.id]
                      ? "Retry AI Review & Follow-Up"
                      : "Inspect with AI & Get Follow-Up"}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => onOpenSettings?.()}
                  >
                    Connect AI Key in Settings
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyAttemptId !== null}
                  onPress={() => void handleSkipAiReview(selectedAttempt)}
                >
                  No AI Needed — Keep Offline Only
                </Button>
              </View>
            ) : null}

            {/* Quiet indicator when user chose "No AI Needed" */}
            {isAttemptAiSkipped(selectedAttempt) ? (
              <View className="rounded-md border border-border bg-card p-2.5 flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-[11px] text-muted-foreground">
                  Kept offline only — no AI follow-up requested.
                </Text>
                {concept && hasAiKey ? (
                  <Pressable
                    disabled={busyAttemptId !== null}
                    onPress={() => void handleInspectWithAi(selectedAttempt)}
                    hitSlop={6}
                  >
                    <Text className="text-[11px] font-semibold text-foreground underline">
                      Run AI Anyway
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* Inline Beginner Follow-Up right after upgrading an offline attempt */}
            {concept &&
            followUpFeedbackById[selectedAttempt.id] &&
            !followUpFeedbackById[selectedAttempt.id].gapClosed &&
            followUpFeedbackById[selectedAttempt.id].followUpQuestion ? (
              <View className="rounded-md border border-foreground bg-card p-3 gap-2.5">
                <View className="gap-1">
                  <Text className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Beginner Follow-Up
                  </Text>
                  <Text className="text-sm font-semibold text-foreground leading-5">
                    {followUpFeedbackById[selectedAttempt.id].followUpQuestion}
                  </Text>
                </View>

                {aiErrors[selectedAttempt.id] ? (
                  <View className="rounded-md border border-foreground bg-background p-2.5">
                    <Text className="text-xs text-foreground leading-5">
                      {aiErrors[selectedAttempt.id]}
                    </Text>
                  </View>
                ) : null}

                <Input
                  multiline
                  numberOfLines={3}
                  value={followUpReplyById[selectedAttempt.id] ?? ""}
                  editable={busyAttemptId !== selectedAttempt.id}
                  onChangeText={(txt) =>
                    setFollowUpReplyById((prev) => ({
                      ...prev,
                      [selectedAttempt.id]: txt,
                    }))
                  }
                  placeholder="Type your quick 1–2 sentence answer..."
                  textAlignVertical="top"
                  className={`min-h-20 py-2.5 ${
                    busyAttemptId === selectedAttempt.id ? "opacity-60" : ""
                  }`}
                />

                <Button
                  variant="default"
                  size="sm"
                  loading={busyAttemptId === selectedAttempt.id}
                  disabled={
                    busyAttemptId !== null ||
                    (followUpReplyById[selectedAttempt.id] ?? "").trim().length < 4
                  }
                  onPress={() => void handleSubmitHistoryFollowUp(selectedAttempt)}
                >
                  {aiErrors[selectedAttempt.id]
                    ? "Retry Follow-Up Answer"
                    : "Answer & Re-Check Clarity"}
                </Button>
              </View>
            ) : null}
          </Card>
        </Animated.View>
      ) : null}
    </View>
  );
}
