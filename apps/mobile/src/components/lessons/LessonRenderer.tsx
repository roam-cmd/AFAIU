import React, { useEffect, useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  ScrollView,
  Text as RNText,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Lightbulb,
  Minus,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { FlowDiagram } from "@/components/visuals/FlowDiagram";
import { NodeFlowCanvas } from "@/components/visuals/NodeFlowCanvas";
import { TopicIcon } from "@/components/visuals/TopicIcon";
import type { CanvasEdge, CanvasNode } from "@/components/visuals/flowLayout";
import type { LessonBlock } from "@/schemas/lesson";

interface LessonRendererProps {
  blocks: LessonBlock[];
}

const FORMATTED_TEXT_REGEX =
  /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|<kbd>[^<]+<\/kbd>)/g;

const FormattedText = React.memo(function FormattedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = text.split(FORMATTED_TEXT_REGEX);
  return (
    <Text className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <RNText
              key={`fmt-${idx}`}
              style={{ fontWeight: "700", color: "#FFFFFF" }}
            >
              {part.slice(2, -2)}
            </RNText>
          );
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return (
            <RNText
              key={`fmt-${idx}`}
              style={{ fontStyle: "italic", color: "#E4E4E7" }}
            >
              {part.slice(1, -1)}
            </RNText>
          );
        }
        if (part.startsWith("~~") && part.endsWith("~~") && part.length > 4) {
          return (
            <RNText
              key={`fmt-${idx}`}
              style={{
                textDecorationLine: "line-through",
                color: "#71717A",
              }}
            >
              {part.slice(2, -2)}
            </RNText>
          );
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return (
            <RNText
              key={`fmt-${idx}`}
              style={{
                fontFamily: "monospace",
                color: "#FFFFFF",
                backgroundColor: "#18181B",
              }}
            >
              {` ${part.slice(1, -1)} `}
            </RNText>
          );
        }
        if (part.startsWith("<kbd>") && part.endsWith("</kbd>") && part.length > 11) {
          return (
            <RNText
              key={`fmt-${idx}`}
              style={{
                fontFamily: "monospace",
                fontWeight: "700",
                color: "#000000",
                backgroundColor: "#E4E4E7",
              }}
            >
              {` ${part.slice(5, -6)} `}
            </RNText>
          );
        }
        return part;
      })}
    </Text>
  );
});

export const LessonRenderer = React.memo(function LessonRenderer({
  blocks,
}: LessonRendererProps) {
  return (
    <View className="gap-4">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "micro_cards":
            return (
              <View key={key} className="gap-3">
                <Text
                  variant="small"
                  className="uppercase tracking-widest text-muted-foreground"
                >
                  {block.heading}
                </Text>
                {block.cards.map((card, cardIdx) => {
                  const stackCardHeader =
                    Boolean(card.badge) &&
                    card.title.length + (card.badge?.length ?? 0) > 32;
                  return (
                  <Card key={`${key}-card-${cardIdx}`} className="p-4 bg-card border-border">
                    <View
                      className={
                        stackCardHeader
                          ? "gap-1.5 items-start"
                          : "flex-row items-start justify-between gap-2"
                      }
                    >
                      <View className="flex-row items-start gap-2.5 flex-1 min-w-0">
                        <View className="mt-0.5 shrink-0">
                          <TopicIcon
                            icon={card.icon}
                            text={`${card.title} ${card.summary}`}
                            size={16}
                            color="#FFFFFF"
                          />
                        </View>
                        <Text className="flex-1 min-w-0 text-base font-semibold text-foreground">
                          {card.title}
                        </Text>
                      </View>
                      {card.badge ? (
                        <View className="shrink-0 max-w-full">
                          <Badge variant="outline">{card.badge}</Badge>
                        </View>
                      ) : null}
                    </View>
                    <FormattedText
                      text={card.summary}
                      className="text-sm leading-6 text-muted-foreground mt-1.5"
                    />
                    {card.bullets && card.bullets.length > 0 ? (
                      <View className="mt-2.5 gap-1.5 pl-1">
                        {card.bullets.map((bullet, bIdx) => (
                          <View
                            key={`${key}-card-${cardIdx}-b-${bIdx}`}
                            className="flex-row items-start gap-2"
                          >
                            <Text className="text-xs text-muted-foreground mt-0.5">
                              •
                            </Text>
                            <View className="flex-1">
                              <FormattedText
                                text={bullet}
                                className="text-sm leading-5 text-muted-foreground"
                              />
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {card.checklist && card.checklist.length > 0 ? (
                      <View className="mt-3 rounded-lg border border-border bg-background p-3 gap-2">
                        {card.checklist.map((row, rIdx) => {
                          const excluded = row.status === "excluded";
                          return (
                            <View
                              key={`${key}-card-${cardIdx}-chk-${rIdx}`}
                              className="flex-row items-start justify-between gap-2"
                              style={{ opacity: excluded ? 0.45 : 1 }}
                            >
                              <View className="flex-row items-start gap-2 flex-1 min-w-0">
                                <View className="shrink-0 pt-0.5">
                                  <TopicIcon
                                    icon={row.icon}
                                    text={row.label}
                                    size={13}
                                    color={excluded ? "#71717A" : "#FFFFFF"}
                                  />
                                </View>
                                <Text
                                  style={
                                    excluded
                                      ? { textDecorationLine: "line-through" }
                                      : undefined
                                  }
                                  className="text-xs font-medium text-foreground flex-1 min-w-0 leading-4"
                                >
                                  {row.label}
                                </Text>
                              </View>
                              {row.status === "included" ? (
                                <View className="shrink-0 pt-0.5">
                                  <Check size={13} color="#FFFFFF" />
                                </View>
                              ) : row.status === "excluded" ? (
                                <View className="shrink-0 pt-0.5">
                                  <X size={13} color="#71717A" />
                                </View>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : null}
                    {card.diff && card.diff.length > 0 ? (
                      <View className="mt-3 rounded-md border border-border bg-background overflow-hidden">
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ padding: 12, gap: 4 }}
                        >
                          <View className="gap-1">
                            {card.diff.map((line, dIdx) => {
                          const isRemoved = line.trimStart().startsWith("-");
                          const isAdded = line.trimStart().startsWith("+");
                          return (
                            <Text
                              key={`${key}-card-${cardIdx}-df-${dIdx}`}
                              style={{ fontFamily: "monospace" }}
                              className={`text-xs leading-5 ${
                                isAdded
                                  ? "text-foreground font-bold"
                                  : isRemoved
                                    ? "text-muted-foreground"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {line}
                            </Text>
                          );
                        })}
                          </View>
                        </ScrollView>
                      </View>
                    ) : null}
                    {card.command ? (
                      <View className="mt-3 rounded-md border border-border bg-background overflow-hidden">
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{
                            paddingHorizontal: 12,
                            paddingVertical: 10,
                          }}
                        >
                          <Text
                            style={{ fontFamily: "monospace" }}
                            className="text-xs text-foreground"
                          >
                            $ {card.command}
                          </Text>
                        </ScrollView>
                        {card.effect ? (
                          <Text className="text-xs text-muted-foreground px-3 pb-2.5">
                            → {card.effect}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Card>
                  );
                })}
              </View>
            );

          case "flow_diagram":
            return (
              <FlowDiagram
                key={key}
                heading={block.heading}
                caption={block.caption}
                nodes={block.nodes}
                edges={block.edges}
              />
            );

          case "comparison_table":
            return <ComparisonTableView key={key} block={block} />;

          case "flashcards":
            return <FlashcardsView key={key} block={block} />;

          case "step_timeline":
            return <StepTimelineView key={key} block={block} />;

          case "architecture_card":
            return <ArchitectureCardView key={key} block={block} />;

          case "quiz_card":
            return <QuizCardView key={key} block={block} />;

          case "terminal_sim":
            return <TerminalSimView key={key} block={block} />;

          case "command_builder":
            return <CommandBuilderView key={key} block={block} />;

          case "predict_output":
            return <PredictOutputView key={key} block={block} />;

          case "callout_card":
            return <CalloutCardView key={key} block={block} />;

          case "visual_compare":
            return <VisualCompareView key={key} block={block} />;

          case "slot_lanes":
            return <SlotLanesView key={key} block={block} />;

          case "card_grid":
            return <CardGridView key={key} block={block} />;

          case "cell_matrix":
            return <CellMatrixView key={key} block={block} />;

          case "unsupported_block":
            return (
              <Card
                key={key}
                className="bg-surface border-border rounded-xl p-4 gap-1.5"
              >
                <View className="flex-row items-center gap-2">
                  <Info size={14} color="#A1A1AA" />
                  <Text className="text-sm font-semibold text-foreground">
                    Update available to view this block
                  </Text>
                </View>
                <Text className="text-xs text-muted-foreground leading-5">
                  {`This lesson uses a newer visual block (${block.originalType}). Install the latest update or restart the app to view it.`}
                </Text>
              </Card>
            );
        }
      })}
    </View>
  );
});

function ComparisonTableView({
  block,
}: {
  block: Extract<LessonBlock, { type: "comparison_table" }>;
}) {
  return (
    <Card className="p-4 bg-card border-border">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground mb-3"
      >
        {block.heading}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="rounded-md border border-border overflow-hidden">
          <View className="flex-row bg-secondary border-b border-border">
            {block.headers.map((header, idx) => (
              <View
                key={`th-${idx}`}
                className="w-36 px-3 py-2.5 border-r border-border"
              >
                <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
                  {header}
                </Text>
              </View>
            ))}
          </View>
          {block.rows.map((row, rIdx) => (
            <View
              key={`tr-${rIdx}`}
              className="flex-row bg-background border-b border-border"
            >
              {block.headers.map((_, cIdx) => (
                <View
                  key={`td-${rIdx}-${cIdx}`}
                  className="w-36 px-3 py-2.5 border-r border-border"
                >
                  <FormattedText
                    text={row[cIdx] ?? ""}
                    className="text-xs text-muted-foreground leading-5"
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </Card>
  );
}

function FlashcardsView({
  block,
}: {
  block: Extract<LessonBlock, { type: "flashcards" }>;
}) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const current = block.cards[index];

  const swipeX = useSharedValue(0);
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: swipeX.value }],
  }));

  const handleStep = (delta: number) => {
    setFlipped(false);
    setIndex((prev) => {
      const nextIdx = Math.max(0, Math.min(block.cards.length - 1, prev + delta));
      if (nextIdx === prev) {
        swipeX.value = withSpring(0, { damping: 18, stiffness: 220 });
        return prev;
      }
      swipeX.value = delta > 0 ? 32 : -32;
      swipeX.value = withSpring(0, { damping: 18, stiffness: 220 });
      return nextIdx;
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        swipeX.value = Math.max(-64, Math.min(64, gesture.dx * 0.55));
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx < -34) {
          handleStep(1);
        } else if (gesture.dx > 34) {
          handleStep(-1);
        } else {
          swipeX.value = withSpring(0, { damping: 18, stiffness: 220 });
        }
      },
      onPanResponderTerminate: () => {
        swipeX.value = withSpring(0, { damping: 18, stiffness: 220 });
      },
    })
  ).current;

  return (
    <Card className="p-4 bg-card border-border">
      <View className="flex-row items-start justify-between gap-2 mb-3">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground flex-1 min-w-0"
        >
          {block.heading}
        </Text>
        <View className="shrink-0">
          <Badge variant="outline">
            {`${index + 1} / ${block.cards.length}`}
          </Badge>
        </View>
      </View>

      <Animated.View {...panResponder.panHandlers} style={cardAnimatedStyle}>
        <Pressable
          onPress={() => setFlipped((prev) => !prev)}
          className={`min-h-36 rounded-md border p-5 justify-center items-center ${
            flipped
              ? "border-foreground bg-foreground"
              : "border-border bg-background"
          }`}
        >
          <Text
            className={`text-xs uppercase tracking-widest mb-2 ${
              flipped ? "text-background/70" : "text-muted-foreground"
            }`}
          >
            {flipped ? "ANSWER (TAP TO FLIP)" : "TAP TO REVEAL · SWIPE FOR NEXT"}
          </Text>
          <Text
            className={`text-center text-base leading-6 ${
              flipped
                ? "text-background font-medium"
                : "text-foreground font-semibold"
            }`}
          >
            {flipped ? current.back : current.front}
          </Text>
        </Pressable>
      </Animated.View>

      <View className="flex-row gap-2 mt-3">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={index === 0}
          onPress={() => handleStep(-1)}
        >
          Previous
        </Button>
        <Button
          variant="default"
          size="sm"
          className="flex-1"
          disabled={index === block.cards.length - 1}
          onPress={() => handleStep(1)}
        >
          Next Card
        </Button>
      </View>
    </Card>
  );
}

function TerminalSimView({
  block,
}: {
  block: Extract<LessonBlock, { type: "terminal_sim" }>;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const current = block.steps[stepIdx];

  return (
    <Card className="p-4 bg-card border-border">
      <View className="flex-row items-start justify-between gap-2 mb-3">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground flex-1 min-w-0"
        >
          {block.heading}
        </Text>
        <View className="shrink-0">
          <Badge variant="outline">
            {`${stepIdx + 1} / ${block.steps.length}`}
          </Badge>
        </View>
      </View>

      <CardContent className="py-0">
        <View className="rounded-md border border-border bg-background p-3">
          <Text
            style={{ fontFamily: "monospace" }}
            className="text-xs text-foreground"
          >
            $ {current.command}
          </Text>
          <Separator className="my-2" />
          <Text
            style={{ fontFamily: "monospace" }}
            className="text-xs text-muted-foreground leading-5"
          >
            {current.output}
          </Text>
        </View>

        <Text className="text-sm text-foreground mt-3 leading-5">
          {current.note}
        </Text>

        <View className="flex-row gap-2 mt-4">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={stepIdx === 0}
            onPress={() => setStepIdx((prev) => Math.max(0, prev - 1))}
          >
            Previous
          </Button>
          <Button
            variant="default"
            size="sm"
            className="flex-1"
            disabled={stepIdx === block.steps.length - 1}
            onPress={() =>
              setStepIdx((prev) => Math.min(block.steps.length - 1, prev + 1))
            }
          >
            Next Step
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}

function CommandBuilderView({
  block,
}: {
  block: Extract<LessonBlock, { type: "command_builder" }>;
}) {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);

  const assembled = selectedIndices.map((i) => block.tokens[i]);
  const isComplete = assembled.length === block.expectedOrder.length;
  const isCorrect =
    isComplete &&
    assembled.every((token, idx) => token === block.expectedOrder[idx]);

  const handleToggleToken = (idx: number) => {
    setChecked(false);
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  return (
    <Card className="p-4 bg-card border-border">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground mb-1"
      >
        {block.heading}
      </Text>
      <Text className="text-sm text-foreground mb-3 leading-5">
        {block.prompt}
      </Text>

      <View className="min-h-14 rounded-md border border-border bg-background p-3 flex-row flex-wrap items-center gap-2">
        {assembled.length === 0 ? (
          <Text
            style={{ fontFamily: "monospace" }}
            className="text-xs text-muted-foreground"
          >
            Tap tokens below in order...
          </Text>
        ) : (
          selectedIndices.map((tokenIndex) => (
            <Pressable
              key={`selected-${tokenIndex}`}
              onPress={() => handleToggleToken(tokenIndex)}
              className="rounded border border-foreground bg-foreground px-2.5 py-1.5 min-h-9 justify-center"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-xs font-semibold text-background"
              >
                {block.tokens[tokenIndex]}
              </Text>
            </Pressable>
          ))
        )}
      </View>

      <View className="flex-row flex-wrap gap-2 mt-3">
        {block.tokens.map((token, idx) => {
          const used = selectedIndices.includes(idx);
          return (
            <Pressable
              key={`pool-${idx}`}
              disabled={used}
              onPress={() => handleToggleToken(idx)}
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

      <View className="flex-row gap-2 mt-4">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onPress={() => {
            setSelectedIndices([]);
            setChecked(false);
          }}
        >
          Reset
        </Button>
        <Button
          variant="default"
          size="sm"
          className="flex-1"
          disabled={!isComplete}
          onPress={() => setChecked(true)}
        >
          Check
        </Button>
      </View>

      {checked ? (
        <View className="mt-3 rounded-md border border-border bg-background p-3">
          <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
            {isCorrect ? "Correct" : "Not quite — try reordering"}
          </Text>
          <Text className="text-xs text-muted-foreground mt-1 leading-5">
            {block.explanation}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function PredictOutputView({
  block,
}: {
  block: Extract<LessonBlock, { type: "predict_output" }>;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const isCorrect = selected === block.correctIndex;

  return (
    <Card className="p-4 bg-card border-border">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground mb-2"
      >
        {block.heading}
      </Text>

      <View className="rounded-md border border-border bg-background p-3 mb-3">
        <Text
          style={{ fontFamily: "monospace" }}
          className="text-xs text-foreground leading-5"
        >
          $ {block.command}
        </Text>
      </View>

      <Text className="text-sm font-medium text-foreground mb-3">
        {block.question}
      </Text>

      <View className="gap-2">
        {block.options.map((option, idx) => {
          const isChosen = selected === idx;
          return (
            <Pressable
              key={`opt-${idx}`}
              onPress={() => setSelected(idx)}
              className={`rounded-md border px-3.5 py-3 min-h-12 justify-center ${
                isChosen
                  ? "border-foreground bg-foreground"
                  : "border-border bg-background"
              }`}
            >
              <Text
                className={`text-sm ${
                  isChosen ? "text-background font-semibold" : "text-foreground"
                }`}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selected !== null ? (
        <View className="mt-3 rounded-md border border-border bg-background p-3">
          <Text className="text-xs font-semibold text-foreground uppercase tracking-wider">
            {isCorrect ? "Correct" : "Review"}
          </Text>
          <Text className="text-xs text-muted-foreground mt-1 leading-5">
            {block.explanation}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function StepTimelineView({
  block,
}: {
  block: Extract<LessonBlock, { type: "step_timeline" }>;
}) {
  return (
    <Card className="p-4 bg-card border-border">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground mb-1"
      >
        {block.heading}
      </Text>
      {block.intro ? (
        <FormattedText
          text={block.intro}
          className="text-sm text-muted-foreground mb-3 leading-5"
        />
      ) : null}

      <View className="mt-2">
        {block.steps.map((step, idx) => {
          const isLast = idx === block.steps.length - 1;
          return (
            <View key={`timeline-${idx}`} className="flex-row">
              <View className="items-center mr-3">
                <View className="w-6 h-6 rounded-full border border-foreground bg-background items-center justify-center">
                  <Text className="text-xs font-semibold text-foreground">
                    {idx + 1}
                  </Text>
                </View>
                {!isLast ? (
                  <View className="w-px flex-1 bg-border my-1" />
                ) : null}
              </View>

              <View className={`flex-1 ${isLast ? "pb-1" : "pb-5"}`}>
                <View className="flex-row items-start gap-2">
                  <View className="shrink-0 pt-0.5">
                    <TopicIcon
                      icon={step.icon}
                      text={`${step.title} ${step.detail}`}
                      size={14}
                      color="#A1A1AA"
                    />
                  </View>
                  <Text className="flex-1 min-w-0 text-sm font-semibold text-foreground">
                    {step.title}
                  </Text>
                </View>
                <FormattedText
                  text={step.detail}
                  className="text-sm text-muted-foreground mt-1 leading-5"
                />
                {step.code ? (
                  <View className="mt-2.5 rounded-md border border-border bg-background overflow-hidden">
                    {step.codeLabel ? (
                      <Text className="text-[10px] uppercase tracking-widest text-muted-foreground px-3 pt-2.5">
                        {step.codeLabel}
                      </Text>
                    ) : null}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{
                        paddingHorizontal: 12,
                        paddingVertical: step.codeLabel ? 8 : 12,
                      }}
                    >
                      <Text
                        style={{ fontFamily: "monospace" }}
                        className="text-xs text-foreground leading-5"
                      >
                        {step.code}
                      </Text>
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function ArchitectureCardView({
  block,
}: {
  block: Extract<LessonBlock, { type: "architecture_card" }>;
}) {
  const explicitLayers: CanvasNode[][] = block.layers.map((layer, lIdx) =>
    layer.nodes.map((node, nIdx) => ({
      id: `l${lIdx}-n${nIdx}`,
      title: node.title,
      subtitle: node.subtitle,
      meta: node.meta,
      icon: node.icon,
    }))
  );

  const edges: CanvasEdge[] = [];
  for (let lIdx = 0; lIdx < explicitLayers.length - 1; lIdx += 1) {
    const currentLayer = explicitLayers[lIdx];
    const nextLayer = explicitLayers[lIdx + 1];
    const label = block.layers[lIdx + 1]?.connectorLabel;

    for (const fromNode of currentLayer) {
      for (const toNode of nextLayer) {
        edges.push({
          from: fromNode.id,
          to: toNode.id,
          label,
        });
      }
    }
  }

  return (
    <NodeFlowCanvas
      heading={block.heading}
      caption={block.caption}
      explicitLayers={explicitLayers}
      edges={edges}
    />
  );
}

function QuizCardView({
  block,
}: {
  block: Extract<LessonBlock, { type: "quiz_card" }>;
}) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);

  const answeredCount = Object.keys(answers).length;
  const totalCount = block.questions.length;
  const correctCount = block.questions.reduce(
    (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const selectOption = (qIdx: number, optIdx: number) => {
    if (checked) setChecked(false);
    setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  return (
    <Card className="p-4 bg-card border-border">
      <View className="flex-row items-start justify-between gap-2 mb-4">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground flex-1 min-w-0 pr-1"
        >
          {block.heading}
        </Text>
        <View className="shrink-0">
          <Badge variant="outline">
            {checked
              ? `${correctCount}/${totalCount} correct`
              : `${answeredCount}/${totalCount} answered`}
          </Badge>
        </View>
      </View>

      <View className="gap-5">
        {block.questions.map((q, qIdx) => {
          const picked = answers[qIdx];
          const isRight = picked === q.correctIndex;
          return (
            <View key={`quiz-q-${qIdx}`} className="gap-2">
              <Text className="text-sm font-semibold text-foreground leading-5">
                {`${qIdx + 1}. ${q.question}`}
              </Text>
              <View className="gap-2">
                {q.options.map((opt, optIdx) => {
                  const isSelected = picked === optIdx;
                  const isCorrectOption = checked && optIdx === q.correctIndex;
                  return (
                    <Pressable
                      key={`quiz-q-${qIdx}-opt-${optIdx}`}
                      onPress={() => selectOption(qIdx, optIdx)}
                      className={`flex-row items-center gap-3 rounded-md border px-3.5 py-3 min-h-11 ${
                        isSelected
                          ? "border-foreground bg-foreground"
                          : isCorrectOption
                            ? "border-foreground bg-secondary"
                            : "border-border bg-background"
                      }`}
                    >
                      <View
                        className={`w-4 h-4 rounded-full border items-center justify-center ${
                          isSelected
                            ? "border-background bg-background"
                            : "border-muted-foreground"
                        }`}
                      >
                        {isSelected ? (
                          <View className="w-2 h-2 rounded-full bg-foreground" />
                        ) : null}
                      </View>
                      <Text
                        className={`flex-1 text-sm ${
                          isSelected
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
              {checked ? (
                <Text className="text-xs text-muted-foreground mt-0.5 leading-5">
                  {isRight
                    ? `✓ Correct${q.explanation ? ` — ${q.explanation}` : ""}`
                    : `✗ Correct answer: ${q.options[q.correctIndex]}${q.explanation ? ` — ${q.explanation}` : ""}`}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      <View className="flex-row gap-2 mt-5">
        {checked ? (
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onPress={() => {
              setAnswers({});
              setChecked(false);
            }}
          >
            Reset
          </Button>
        ) : null}
        <Button
          variant="default"
          size="sm"
          className="flex-1"
          disabled={answeredCount < totalCount}
          onPress={() => setChecked(true)}
        >
          {checked ? `${correctCount} / ${totalCount} Correct` : "Check answers"}
        </Button>
      </View>
    </Card>
  );
}

function CalloutCardView({
  block,
}: {
  block: Extract<LessonBlock, { type: "callout_card" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const variantLabel = block.variant.toUpperCase();
  const isHighContrast =
    block.variant === "warning" ||
    block.variant === "caution" ||
    block.variant === "important";

  const renderIcon = () => {
    if (block.variant === "tip") return <Lightbulb size={15} color="#FFFFFF" />;
    if (block.variant === "warning" || block.variant === "caution") {
      return <AlertTriangle size={15} color="#FFFFFF" />;
    }
    if (block.variant === "important") {
      return <ShieldAlert size={15} color="#FFFFFF" />;
    }
    return <Info size={15} color="#FFFFFF" />;
  };

  return (
    <Card
      className={`p-4 bg-card gap-2.5 ${
        isHighContrast ? "border-foreground" : "border-border"
      }`}
    >
      <View
        className={
          block.heading.length + variantLabel.length > 30
            ? "gap-1.5 items-start"
            : "flex-row items-start justify-between gap-2"
        }
      >
        <View className="flex-row items-start gap-2 flex-1 min-w-0">
          <View className="shrink-0 pt-0.5">{renderIcon()}</View>
          <Text className="text-sm font-semibold text-foreground flex-1 min-w-0">
            {block.heading}
          </Text>
        </View>
        <View className="shrink-0 max-w-full">
          <Badge variant={isHighContrast ? "default" : "outline"}>
            {variantLabel}
          </Badge>
        </View>
      </View>

      <FormattedText
        text={block.body}
        className="text-sm text-muted-foreground leading-6"
      />

      {block.collapsibleBody ? (
        <View className="pt-1 border-t border-border gap-2">
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            className="flex-row items-center justify-between py-1"
          >
            <Text className="text-xs font-semibold text-foreground">
              {block.collapsibleLabel || "Details"}
            </Text>
            {expanded ? (
              <ChevronUp size={15} color="#FFFFFF" />
            ) : (
              <ChevronDown size={15} color="#A1A1AA" />
            )}
          </Pressable>
          {expanded ? (
            <FormattedText
              text={block.collapsibleBody}
              className="text-xs text-muted-foreground leading-5"
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function hasDenseComparePanel(
  panels: Extract<LessonBlock, { type: "visual_compare" }>["panels"]
): boolean {
  return panels.some((panel) => {
    if (panel.title.length > 18) return true;
    if (panel.badge && panel.badge.length > 12) return true;
    if (panel.code) {
      const longestLine = panel.code
        .split("\n")
        .reduce((max, line) => Math.max(max, line.length), 0);
      if (longestLine > 18) return true;
    }
    return panel.rows.some(
      (row) => row.label.length > 22 || Boolean(row.detail)
    );
  });
}

function VisualCompareView({
  block,
}: {
  block: Extract<LessonBlock, { type: "visual_compare" }>;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const wantsSideBySide =
    block.layout === "side_by_side" && block.panels.length === 2;
  const isSideBySide =
    wantsSideBySide &&
    windowWidth >= 360 &&
    (windowWidth >= 520 || !hasDenseComparePanel(block.panels));

  return (
    <Card className="p-4 bg-card border-border gap-3">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground"
      >
        {block.heading}
      </Text>
      {block.caption ? (
        <FormattedText
          text={block.caption}
          className="text-xs text-muted-foreground leading-5 -mt-1"
        />
      ) : null}

      <View className={isSideBySide ? "flex-row gap-2.5" : "gap-3"}>
        {block.panels.map((panel, pIdx) => {
          const stackHeader =
            isSideBySide ||
            (Boolean(panel.badge) &&
              panel.title.length + (panel.badge?.length ?? 0) > 30);

          return (
            <View
              key={`vc-panel-${pIdx}`}
              className={`rounded-xl border bg-background gap-2.5 ${
                isSideBySide ? "flex-1 min-w-0 p-3" : "p-3.5"
              } ${
                panel.verdict === "good"
                  ? "border-foreground"
                  : "border-border"
              }`}
            >
              <View
                className={
                  stackHeader
                    ? "gap-1.5 items-start"
                    : "flex-row items-start justify-between gap-2"
                }
              >
                <Text
                  className={
                    stackHeader
                      ? "text-sm font-bold text-foreground"
                      : "text-sm font-bold text-foreground flex-1 min-w-0"
                  }
                >
                  {panel.title}
                </Text>
                {panel.badge ? (
                  <View className="shrink-0 max-w-full">
                    <Badge
                      variant={panel.verdict === "good" ? "default" : "outline"}
                    >
                      {panel.badge}
                    </Badge>
                  </View>
                ) : null}
              </View>

              {panel.code ? (
                <View className="rounded-md border border-border bg-card overflow-hidden">
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-xs text-foreground leading-5"
                    >
                      {panel.code}
                    </Text>
                  </ScrollView>
                </View>
              ) : null}

              <View className="gap-2 pt-0.5">
                {panel.rows.map((row, rIdx) => {
                  const excluded = row.status === "excluded";
                  return (
                    <View
                      key={`vc-row-${pIdx}-${rIdx}`}
                      className="flex-row items-start justify-between gap-2"
                      style={{ opacity: excluded ? 0.45 : 1 }}
                    >
                      <View className="flex-row items-start gap-2 flex-1 min-w-0">
                        <View className="shrink-0 pt-0.5">
                          <TopicIcon
                            icon={row.icon}
                            text={row.label}
                            size={14}
                            color={excluded ? "#71717A" : "#FFFFFF"}
                          />
                        </View>
                        <View className="flex-1 min-w-0">
                          <Text
                            style={
                              excluded
                                ? { textDecorationLine: "line-through" }
                                : undefined
                            }
                            className="text-xs font-medium text-foreground leading-4"
                          >
                            {row.label}
                          </Text>
                          {row.detail ? (
                            <Text className="text-[11px] text-muted-foreground leading-4 mt-0.5">
                              {row.detail}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {row.status === "included" ? (
                        <View className="shrink-0 pt-0.5">
                          <Check size={14} color="#FFFFFF" />
                        </View>
                      ) : row.status === "excluded" ? (
                        <View className="shrink-0 pt-0.5">
                          <X size={14} color="#71717A" />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function SlotLanesView({
  block,
}: {
  block: Extract<LessonBlock, { type: "slot_lanes" }>;
}) {
  return (
    <Card className="p-4 bg-card border-border gap-3.5">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground"
      >
        {block.heading}
      </Text>

      <View className="gap-3.5">
        {block.lanes.map((lane, lIdx) => {
          const isActive = lane.highlight === "active";
          const isDim = lane.highlight === "dim";
          const stackLaneHeader =
            Boolean(lane.badge) &&
            lane.label.length + (lane.badge?.length ?? 0) > 30;
          return (
            <View key={`sl-lane-${lIdx}`} className="gap-2">
              <View
                className={
                  stackLaneHeader
                    ? "gap-1.5 items-start"
                    : "flex-row items-start justify-between gap-2"
                }
              >
                <Text
                  className={`text-sm font-semibold ${
                    stackLaneHeader ? "" : "flex-1 min-w-0"
                  } ${
                    isDim ? "text-muted-foreground" : "text-foreground"
                  }`}
                >
                  {lane.label}
                </Text>
                {lane.badge ? (
                  <View className="shrink-0 max-w-full">
                    <Badge variant={isActive ? "default" : "outline"}>
                      {lane.badge}
                    </Badge>
                  </View>
                ) : null}
              </View>

              <View className="flex-row flex-wrap gap-1.5">
                {lane.slots.map((slot, sIdx) => (
                  <View
                    key={`sl-${lIdx}-${sIdx}`}
                    className={`rounded-md border px-2.5 py-1.5 min-w-9 items-center justify-center ${
                      isActive
                        ? "border-foreground bg-foreground"
                        : isDim
                          ? "border-border bg-background opacity-50"
                          : "border-border bg-secondary"
                    }`}
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className={`text-xs font-semibold ${
                        isActive ? "text-background" : "text-foreground"
                      }`}
                    >
                      {slot}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>

      {block.caption ? (
        <FormattedText
          text={block.caption}
          className="text-xs text-muted-foreground leading-5 pt-1 border-t border-border"
        />
      ) : null}
    </Card>
  );
}

function CardGridView({
  block,
}: {
  block: Extract<LessonBlock, { type: "card_grid" }>;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const requestedCols = block.columns ?? 2;
  const hasDenseThreeColItem =
    requestedCols === 3 &&
    block.items.some(
      (item) => item.title.length > 10 || (item.badge?.length ?? 0) > 8
    );
  const hasDenseTwoColItem =
    block.items.some(
      (item) => item.title.length > 18 || (item.badge?.length ?? 0) > 12
    );
  const cols =
    windowWidth < 360 && requestedCols > 1
      ? 1
      : requestedCols === 3 && windowWidth < 430 && hasDenseThreeColItem
        ? hasDenseTwoColItem
          ? 1
          : 2
        : requestedCols === 2 && windowWidth < 430 && hasDenseTwoColItem
          ? 1
          : requestedCols;
  const rows: Array<typeof block.items> = [];
  for (let i = 0; i < block.items.length; i += cols) {
    rows.push(block.items.slice(i, i + cols));
  }

  return (
    <Card className="p-4 bg-card border-border gap-3.5">
      <Text
        variant="small"
        className="uppercase tracking-widest text-muted-foreground"
      >
        {block.heading}
      </Text>

      {block.bannerTitle ? (
        <View className="rounded-lg border border-border bg-secondary px-3 py-2.5 items-center justify-center">
          <Text className="text-sm font-bold text-foreground text-center">
            {block.bannerTitle}
          </Text>
        </View>
      ) : null}

      <View className="gap-2.5">
        {rows.map((rowItems, rIdx) => (
          <View
            key={`cg-row-${rIdx}`}
            className={cols > 1 ? "flex-row gap-2.5" : "gap-2.5"}
          >
            {rowItems.map((item, cIdx) => {
              const isActive = item.highlight === "active";
              return (
                <View
                  key={`cg-cell-${rIdx}-${cIdx}`}
                  className={`flex-1 min-w-0 rounded-xl border ${
                    cols === 3 ? "p-2.5" : "p-3"
                  } items-center justify-center gap-1 ${
                    isActive
                      ? "border-foreground bg-foreground"
                      : "border-border bg-background"
                  }`}
                >
                  {item.icon ? (
                    <TopicIcon
                      icon={item.icon}
                      text={`${item.title} ${item.subtitle ?? ""}`}
                      size={cols === 3 ? 13 : 14}
                      color={isActive ? "#000000" : "#FFFFFF"}
                    />
                  ) : null}
                  <Text
                    className={`${
                      cols === 3 ? "text-xs" : "text-sm"
                    } font-semibold text-center ${
                      isActive ? "text-background" : "text-foreground"
                    }`}
                  >
                    {item.title}
                  </Text>
                  {item.subtitle ? (
                    <Text
                      className={`${
                        cols === 3 ? "text-[11px]" : "text-xs"
                      } text-center ${
                        isActive
                          ? "text-background/75"
                          : "text-muted-foreground"
                      }`}
                    >
                      {item.subtitle}
                    </Text>
                  ) : null}
                  {item.badge ? (
                    <View className="mt-1">
                      <Badge variant={isActive ? "secondary" : "outline"}>
                        {item.badge}
                      </Badge>
                    </View>
                  ) : null}
                </View>
              );
            })}
            {cols > 1 && rowItems.length < cols
              ? Array.from({ length: cols - rowItems.length }).map((_, emptyIdx) => (
                  <View key={`cg-empty-${rIdx}-${emptyIdx}`} className="flex-1" />
                ))
              : null}
          </View>
        ))}
      </View>

      {block.footerStat || block.footerDetail ? (
        <View className="items-center pt-2 border-t border-border gap-1">
          {block.footerStat ? (
            <Text
              style={{ fontFamily: "Jura_700Bold", fontSize: 22 }}
              className="text-foreground font-extrabold text-center"
            >
              {block.footerStat}
            </Text>
          ) : null}
          {block.footerDetail ? (
            <View className="flex-row items-center justify-center gap-1.5">
              {block.footerIcon ? (
                <TopicIcon
                  icon={block.footerIcon}
                  text={block.footerDetail}
                  size={13}
                  color="#A1A1AA"
                />
              ) : null}
              <Text className="text-xs text-muted-foreground text-center">
                {block.footerDetail}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function CellMatrixView({
  block,
}: {
  block: Extract<LessonBlock, { type: "cell_matrix" }>;
}) {
  const hasAnimatableCells = block.cells.some(
    (c) => c.state === "scanned" || c.state === "match"
  );
  const [scanCursor, setScanCursor] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying) return;
    if (scanCursor !== null && block.cells[scanCursor]?.state === "match") {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      const next = scanCursor === null ? 0 : scanCursor + 1;
      if (next >= block.cells.length) {
        setIsPlaying(false);
        setScanCursor(null);
        return;
      }
      setScanCursor(next);
      if (block.cells[next]?.state === "match") {
        setIsPlaying(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [isPlaying, scanCursor, block.cells]);

  const rows: (typeof block.cells)[] = [];
  for (let i = 0; i < block.cells.length; i += block.columns) {
    rows.push(block.cells.slice(i, i + block.columns));
  }

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (scanCursor !== null && scanCursor >= block.cells.length - 1) {
      setScanCursor(0);
    } else if (scanCursor !== null && block.cells[scanCursor]?.state === "match") {
      setScanCursor(0);
    } else if (scanCursor === null) {
      setScanCursor(0);
    }
    setIsPlaying(true);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setScanCursor(null);
  };

  return (
    <Card className="bg-surface border-border rounded-xl p-4 gap-3">
      {(block.badge || hasAnimatableCells) ? (
        <View className="flex-row items-center justify-between gap-2 flex-wrap">
          {block.badge ? (
            <Badge variant="outline" className="border-border px-2 py-0.5">
              {block.badge}
            </Badge>
          ) : (
            <View />
          )}
          {hasAnimatableCells ? (
            <View className="flex-row items-center gap-1.5">
              <Pressable
                onPress={handleTogglePlay}
                className="flex-row items-center gap-1 rounded-md border border-border bg-elevated px-2.5 py-1 active:opacity-80"
              >
                <Play size={11} color="#FFFFFF" />
                <Text className="text-[11px] font-semibold text-foreground">
                  {isPlaying ? "Pause" : "Scan"}
                </Text>
              </Pressable>
              {scanCursor !== null ? (
                <Pressable
                  onPress={handleReset}
                  className="flex-row items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 active:opacity-80"
                >
                  <RotateCcw size={11} color="#A1A1AA" />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <FormattedText
        text={block.heading}
        className="text-sm font-bold text-foreground"
      />

      <View className="gap-1.5">
        {rows.map((row, rowIdx) => (
          <View key={rowIdx} className="flex-row gap-1.5">
            {row.map((cell, colIdx) => {
              const flatIndex = rowIdx * block.columns + colIdx;
              const isActiveCursor = scanCursor === flatIndex;
              const isVisited = scanCursor !== null && flatIndex < scanCursor;
              const isMatch = cell.state === "match";
              const isSkipped = cell.state === "skipped";
              const isScanned = cell.state === "scanned";

              const containerClass = isMatch
                ? isActiveCursor || scanCursor === null || isVisited
                  ? "bg-foreground border-foreground"
                  : "bg-elevated border-border"
                : isActiveCursor
                  ? "bg-elevated border-foreground"
                  : isSkipped
                    ? "bg-background border-border opacity-50"
                    : "bg-elevated border-border";

              const labelColorClass =
                isMatch && (isActiveCursor || scanCursor === null || isVisited)
                  ? "text-background font-bold"
                  : isSkipped
                    ? "text-subtle"
                    : "text-foreground font-semibold";

              const iconColor =
                isMatch && (isActiveCursor || scanCursor === null || isVisited)
                  ? "#09090B"
                  : isActiveCursor
                    ? "#FFFFFF"
                    : isSkipped
                      ? "#71717A"
                      : "#A1A1AA";

              return (
                <Pressable
                  key={flatIndex}
                  onPress={() => {
                    setIsPlaying(false);
                    setScanCursor(flatIndex);
                  }}
                  className={`flex-1 rounded-lg border py-2 px-1 items-center justify-center gap-1 ${containerClass}`}
                >
                  <Text
                    numberOfLines={1}
                    className={`text-xs font-mono ${labelColorClass}`}
                  >
                    {cell.label}
                  </Text>
                  {isMatch ? (
                    <Check size={12} color={iconColor} strokeWidth={2.5} />
                  ) : isScanned ? (
                    <Search size={11} color={iconColor} />
                  ) : isSkipped ? (
                    <Minus size={11} color={iconColor} />
                  ) : null}
                </Pressable>
              );
            })}
            {row.length < block.columns
              ? Array.from({ length: block.columns - row.length }).map(
                  (_, emptyIdx) => (
                    <View key={`empty-${emptyIdx}`} className="flex-1" />
                  )
                )
              : null}
          </View>
        ))}
      </View>

      {(block.caption || block.footerBadge) ? (
        <View className="flex-row items-center justify-between gap-2 pt-2 border-t border-border flex-wrap">
          {block.caption ? (
            <Text className="text-xs text-muted-foreground flex-1">
              {block.caption}
            </Text>
          ) : (
            <View className="flex-1" />
          )}
          {block.footerBadge ? (
            <Badge variant="outline" className="border-border px-2 py-0.5">
              {block.footerBadge}
            </Badge>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
