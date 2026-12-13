import React, { useRef, useState } from "react";
import { PanResponder, Pressable, ScrollView, Text as RNText, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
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

function FormattedText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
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
        return part;
      })}
    </Text>
  );
}

export function LessonRenderer({ blocks }: LessonRendererProps) {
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
                {block.cards.map((card, cardIdx) => (
                  <Card key={`${key}-card-${cardIdx}`} className="p-4 bg-card border-border">
                    <View className="flex-row items-start gap-2.5">
                      <View className="mt-0.5">
                        <TopicIcon
                          icon={card.icon}
                          text={`${card.title} ${card.summary}`}
                          size={16}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text className="flex-1 text-base font-semibold text-foreground">
                        {card.title}
                      </Text>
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
                    {card.command ? (
                      <View className="mt-3 rounded-md border border-border bg-background p-3">
                        <Text
                          style={{ fontFamily: "monospace" }}
                          className="text-xs text-foreground"
                        >
                          $ {card.command}
                        </Text>
                        {card.effect ? (
                          <Text className="text-xs text-muted-foreground mt-1.5">
                            → {card.effect}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Card>
                ))}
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
        }
      })}
    </View>
  );
}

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
      <View className="flex-row items-center justify-between mb-3">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground"
        >
          {block.heading}
        </Text>
        <Badge variant="outline">
          {`${index + 1} / ${block.cards.length}`}
        </Badge>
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
      <View className="flex-row items-center justify-between mb-3">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground"
        >
          {block.heading}
        </Text>
        <Badge variant="outline">
          {`${stepIdx + 1} / ${block.steps.length}`}
        </Badge>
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
                <View className="flex-row items-center gap-2">
                  <TopicIcon
                    icon={step.icon}
                    text={`${step.title} ${step.detail}`}
                    size={14}
                    color="#A1A1AA"
                  />
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {step.title}
                  </Text>
                </View>
                <FormattedText
                  text={step.detail}
                  className="text-sm text-muted-foreground mt-1 leading-5"
                />
                {step.code ? (
                  <View className="mt-2.5 rounded-md border border-border bg-background p-3">
                    {step.codeLabel ? (
                      <Text className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                        {step.codeLabel}
                      </Text>
                    ) : null}
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-xs text-foreground leading-5"
                    >
                      {step.code}
                    </Text>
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
      <View className="flex-row items-center justify-between mb-4">
        <Text
          variant="small"
          className="uppercase tracking-widest text-muted-foreground flex-1 pr-2"
        >
          {block.heading}
        </Text>
        <Badge variant="outline">
          {checked
            ? `${correctCount}/${totalCount} correct`
            : `${answeredCount}/${totalCount} answered`}
        </Badge>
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
