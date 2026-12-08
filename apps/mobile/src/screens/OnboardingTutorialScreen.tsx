import React, { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn, FadeInRight } from "react-native-reanimated";
import {
  ArrowLeft,
  Brain,
  CalendarClock,
  Cloud,
  FolderKanban,
  GitBranch,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";

interface OnboardingTutorialScreenProps {
  onFinish: () => void;
}

interface TutorialStep {
  badge: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  highlights: Array<{ label: string; detail: string }>;
  tip: string;
}

const STEPS: TutorialStep[] = [
  {
    badge: "STEP 01 / 07 · WELCOME",
    title: "Welcome to AFAIU",
    subtitle:
      "As Far As I Understand — turn messy notes into bite-sized visual lessons, interactive diagrams, and lasting memory.",
    icon: <Sparkles size={26} color="#000000" />,
    highlights: [
      {
        label: "100% Offline-First",
        detail: "Everything is saved privately on your phone. No account or internet required.",
      },
      {
        label: "Learn Actively, Not Passively",
        detail: "Built around visual mental models, the Feynman Technique, and Spaced Repetition.",
      },
      {
        label: "5-Tab Bottom Bar",
        detail: "Switch anytime between Library, Practice, + Add, Journey, and Review.",
      },
    ],
    tip: "You can skip anytime or replay this tutorial later from the ⋮ menu on Home.",
  },
  {
    badge: "STEP 02 / 07 · LIBRARY",
    title: "Filing-Cabinet Library",
    subtitle:
      "Your study topics live as stacked folders with live completion counters inside every tab.",
    icon: <FolderKanban size={26} color="#000000" />,
    highlights: [
      {
        label: "Pull-Up Preview",
        detail: "Tap any folder tab to pull up its description, progress bar, and Open Folder button.",
      },
      {
        label: "Organize with ⋮",
        detail: "Tap ⋮ at the top to create a New Folder, or ⋮ on a folder card to edit or delete it.",
      },
      {
        label: "Instant Search",
        detail: "Tap the search icon on Home to filter both folders and individual lessons.",
      },
    ],
    tip: "We included 1 starter lesson (How AFAIU Works) so you can explore right away—delete it anytime.",
  },
  {
    badge: "STEP 03 / 07 · ADD LESSONS",
    title: "Paste Anything with +",
    subtitle:
      "Tap + in the center of the bottom bar to turn raw notes, Markdown, or AI replies into visual lessons.",
    icon: <Plus size={26} color="#000000" strokeWidth={2.5} />,
    highlights: [
      {
        label: "Offline Mode",
        detail: "Paste Markdown, bullet notes, tables, or command -> effect pairs and tap Save Offline.",
      },
      {
        label: "One-Tap AI Formatting",
        detail: "Choose Simplify & Visualize or Keep Exact Words to auto-build diagrams, flashcards, and quizzes.",
      },
      {
        label: "Free Copy-Prompt Flow",
        detail: "No API key? Copy our built-in prompt into ChatGPT or Gemini, then paste its JSON reply back here.",
      },
    ],
    tip: "Every lesson automatically renders interactive cards, React Flow diagrams, terminal sims, and quizzes.",
  },
  {
    badge: "STEP 04 / 07 · FEYNMAN MODE",
    title: "Teach It Simply",
    subtitle:
      "Open any lesson and tap Practice with Feynman to expose blind spots before they stick.",
    icon: <Brain size={26} color="#000000" />,
    highlights: [
      {
        label: "1. Adaptive Warm-Up",
        detail: "Wire building-block nodes on a React Flow canvas, assemble a CLI command, or answer a recall check.",
      },
      {
        label: "2. Explain Without Peeking",
        detail: "Write (or dictate) 2–3 plain sentences like you're teaching a friend.",
      },
      {
        label: "3. Spot Gaps & Rate",
        detail: "Check missed terms offline or run AI Gap Spotter + Beginner Follow-Up, then rate Forgot, Shaky, or Nailed It.",
      },
    ],
    tip: "Your rating automatically schedules your next spaced repetition review on the Review Dial.",
  },
  {
    badge: "STEP 05 / 07 · PRACTICE HUB",
    title: "Quick Drills & Cloze",
    subtitle:
      "Open the Practice tab (bolt icon) for fast, 100% offline active-recall workouts.",
    icon: <Zap size={26} color="#000000" />,
    highlights: [
      {
        label: "Interleaved Quick Drill",
        detail: "Choose 5, 10, 15, or All — mixes quizzes, flashcards, and command builders across all folders.",
      },
      {
        label: "Cloze / Fill-in-the-Blank",
        detail: "Pick any folder and card count. Hides key commands, flags, and bold terms — tap to reveal and rate.",
      },
      {
        label: "Direct Feynman Launcher",
        detail: "Launch today's due reviews in one tap or quick-pick any lesson to practice.",
      },
    ],
    tip: "Cloze ratings (Missed +1d / Got It +4d) feed directly into your Spaced Repetition calendar.",
  },
  {
    badge: "STEP 06 / 07 · JOURNEY & REVIEW",
    title: "Journey Map & Date Dial",
    subtitle:
      "Visualize how your concepts connect and stay ahead of forgetting with the polar Review Dial.",
    icon: <GitBranch size={26} color="#000000" />,
    highlights: [
      {
        label: "Interactive Journey Graph",
        detail: "Mastered nodes glow crisp white with animated lit edges; tap any node to jump straight to Lesson or Feynman.",
      },
      {
        label: "Offline + AI Graph Mapping",
        detail: "Auto-maps connections offline, or tap Organize AI to map true prerequisites (saved locally offline).",
      },
      {
        label: "Polar Review Date Dial",
        detail: "Swipe vertically anywhere on the Review tab to spin dates. Dots mark due reviews—tap to start your queue.",
      },
    ],
    tip: "A small dot appears on the Review icon in the bottom bar whenever lessons are due today.",
  },
  {
    badge: "STEP 07 / 07 · AI & CLOUD SYNC",
    title: "Optional AI & Cloud Sync",
    subtitle:
      "Open Settings from Home → ⋮ to connect free or BYOK AI agents and sync across devices.",
    icon: <Cloud size={26} color="#000000" />,
    highlights: [
      {
        label: "Multi-Provider AI + Fallback",
        detail: "Connect Gemini, ChatGPT, Claude, or OpenRouter (:free models only). Pick a Primary and auto-fallback on limits.",
      },
      {
        label: "Keys Stay Strictly on Device",
        detail: "Your AI API keys are stored privately in Android Keystore and are never uploaded or synced.",
      },
      {
        label: "Multi-Device Cloud Sync",
        detail: "Optionally register/sign in to sync folders, lessons, progress, and Journey graphs across phones.",
      },
    ],
    tip: "You're all set — tap Start Learning below to open your Library!",
  },
];

export function OnboardingTutorialScreen({
  onFinish,
}: OnboardingTutorialScreenProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const current = STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / STEPS.length) * 100);

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      className="flex-1 bg-transparent"
    >
      <View className="flex-1 justify-between">
        {/* Top Bar + Progress */}
        <View className="px-5 pt-4 pb-3 gap-3 border-b border-border">
          <View className="flex-row items-center justify-between gap-2">
            <Badge variant="outline">{current.badge}</Badge>
            <Pressable
              onPress={onFinish}
              hitSlop={10}
              className="px-2.5 py-1 rounded-md active:opacity-70"
            >
              <Text className="text-xs font-semibold text-muted-foreground">
                {isLast ? "Done" : "Skip"}
              </Text>
            </Pressable>
          </View>

          <View className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
            <View
              className="h-full bg-foreground rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </View>
        </View>

        {/* Scrollable Step Content */}
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 20, paddingBottom: 32 }}
        >
          <Animated.View
            key={`tut-${stepIdx}`}
            entering={FadeInRight.duration(180)}
            className="gap-4"
          >
            {/* Hero Monochrome White Header Card */}
            <View className="rounded-2xl bg-foreground p-5 border border-foreground gap-3">
              <View className="w-12 h-12 rounded-xl bg-background/10 items-center justify-center">
                {current.icon}
              </View>
              <View className="gap-1.5">
                <Text
                  style={{ fontFamily: "Jura_700Bold", fontSize: 26, lineHeight: 32 }}
                  className="text-background font-extrabold"
                >
                  {current.title}
                </Text>
                <Text className="text-sm text-background/75 leading-5">
                  {current.subtitle}
                </Text>
              </View>
            </View>

            {/* Step Feature Breakdown Cards */}
            <View className="gap-2.5">
              {current.highlights.map((item, idx) => (
                <Card
                  key={`hl-${stepIdx}-${idx}`}
                  className="p-4 border-border bg-card gap-1"
                >
                  <Text className="text-sm font-bold text-foreground">
                    {item.label}
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5">
                    {item.detail}
                  </Text>
                </Card>
              ))}
            </View>

            {/* Quick Pro Tip Strip */}
            <View className="rounded-xl border border-border bg-background/90 px-4 py-3 flex-row items-start gap-2.5">
              <CalendarClock size={15} color="#A1A1AA" style={{ marginTop: 2 }} />
              <Text className="flex-1 text-xs text-muted-foreground leading-5">
                {current.tip}
              </Text>
            </View>
          </Animated.View>
        </ScrollView>

        {/* Bottom Navigation Controls */}
        <View className="px-5 pt-3 pb-5 border-t border-border bg-background/90 gap-3">
          {/* Step Dots */}
          <View className="flex-row items-center justify-center gap-1.5">
            {STEPS.map((_, idx) => (
              <Pressable
                key={`dot-${idx}`}
                onPress={() => setStepIdx(idx)}
                hitSlop={6}
                style={{
                  width: idx === stepIdx ? 20 : 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor:
                    idx === stepIdx ? "#FFFFFF" : "rgba(255,255,255,0.22)",
                }}
              />
            ))}
          </View>

          <View className="flex-row gap-2.5">
            {!isFirst ? (
              <Button
                variant="outline"
                className="flex-1"
                icon={<ArrowLeft size={15} color="#FFFFFF" />}
                onPress={() => setStepIdx((prev) => Math.max(0, prev - 1))}
              >
                Back
              </Button>
            ) : null}

            <Button
              variant="default"
              className="flex-1"
              onPress={() => {
                if (isLast) {
                  onFinish();
                } else {
                  setStepIdx((prev) => Math.min(STEPS.length - 1, prev + 1));
                }
              }}
            >
              {isLast ? "Start Learning →" : "Next →"}
            </Button>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}
