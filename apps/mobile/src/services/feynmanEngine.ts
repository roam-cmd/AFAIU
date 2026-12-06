import type { Concept } from "../schemas/lesson.ts";

export type MasteryRating = "forgot" | "shaky" | "nailed";

export interface ReviewState {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: string | null;
}

export interface ScheduledReview extends ReviewState {
  nextReviewAt: string;
}

export interface BuildingBlockItem {
  id: string;
  label: string;
  detail?: string;
}

export type FeynmanWarmUp =
  | {
      kind: "blocks";
      items: BuildingBlockItem[];
      shuffled: BuildingBlockItem[];
    }
  | {
      kind: "command";
      prompt: string;
      tokens: string[];
      expectedOrder: string[];
      explanation: string;
    }
  | {
      kind: "quiz";
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    };

export interface OfflineFeynmanReport {
  wordCount: number;
  covered: string[];
  missed: string[];
  mentalModel: string;
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isReviewDue(
  nextReviewAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!nextReviewAt) return true;
  const dueDate = new Date(nextReviewAt);
  if (Number.isNaN(dueDate.getTime())) return true;
  return toLocalDayKey(dueDate) <= toLocalDayKey(now);
}

export function calculateNextReview(
  current: Partial<ReviewState>,
  rating: MasteryRating,
  now: Date = new Date()
): ScheduledReview {
  const prevInterval = current.intervalDays ?? 0;
  const prevEase = current.easeFactor ?? 2.5;
  const prevReps = current.repetitions ?? 0;

  // Anki-style guard: practicing early before the due date never inflates the interval
  if (rating !== "forgot" && current.nextReviewAt && !isReviewDue(current.nextReviewAt, now)) {
    return {
      intervalDays: prevInterval,
      easeFactor: prevEase,
      repetitions: prevReps,
      nextReviewAt: current.nextReviewAt,
    };
  }

  let intervalDays = 1;
  let easeFactor = prevEase;
  let repetitions = prevReps;

  if (rating === "forgot") {
    intervalDays = 1;
    repetitions = 0;
    easeFactor = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
  } else if (rating === "shaky") {
    intervalDays = prevInterval <= 1 ? 2 : Math.max(2, Math.round(prevInterval * 1.3));
    repetitions = prevReps + 1;
    easeFactor = Math.max(1.3, Number((prevEase - 0.1).toFixed(2)));
  } else {
    repetitions = prevReps + 1;
    if (repetitions === 1) {
      intervalDays = 4;
    } else if (repetitions === 2) {
      intervalDays = 7;
    } else {
      intervalDays = Math.min(60, Math.round(prevInterval * prevEase));
    }
    easeFactor = Math.min(3.0, Number((prevEase + 0.1).toFixed(2)));
  }

  const nextDate = new Date(now);
  nextDate.setDate(nextDate.getDate() + intervalDays);

  return {
    intervalDays,
    easeFactor,
    repetitions,
    nextReviewAt: nextDate.toISOString(),
  };
}

/**
 * Extracts 2–5 ordered causal building blocks ONLY from genuine sequence blocks
 * (flow_diagram, step_timeline, architecture_card, terminal_sim) — never generic card titles.
 */
export function extractBuildingBlocks(concept: Concept): BuildingBlockItem[] {
  for (const block of concept.blocks) {
    if (block.type === "flow_diagram" && block.nodes.length >= 2) {
      return block.nodes.slice(0, 5).map((n) => ({
        id: n.id,
        label: n.label,
        detail: n.sublabel,
      }));
    }
    if (block.type === "step_timeline" && block.steps.length >= 2) {
      return block.steps.slice(0, 5).map((s, idx) => ({
        id: `step-${idx}`,
        label: s.title,
        detail: s.detail,
      }));
    }
    if (block.type === "architecture_card" && block.layers.length >= 2) {
      return block.layers.slice(0, 5).map((layer, idx) => ({
        id: `layer-${idx}`,
        label: layer.nodes.map((n) => n.title).join(" / "),
        detail: layer.connectorLabel ?? layer.nodes[0]?.subtitle,
      }));
    }
    if (block.type === "terminal_sim" && block.steps.length >= 2) {
      return block.steps.slice(0, 5).map((s, idx) => ({
        id: `term-${idx}`,
        label: s.command,
        detail: s.note,
      }));
    }
  }
  return [];
}

/**
 * Picks the smartest Step 1 warm-up for a lesson:
 * 1) Real causal Building Blocks (flows/timelines/architectures/terminal sims)
 * 2) Command Builder (e.g. chmod +x backup.sh)
 * 3) 1-question Recall Check (predict_output / quiz_card)
 * 4) null -> jump cleanly to Teach It Simply
 */
export function buildAdaptiveWarmUp(concept: Concept): FeynmanWarmUp | null {
  const blocks = extractBuildingBlocks(concept);
  if (blocks.length >= 2) {
    return {
      kind: "blocks",
      items: blocks,
      shuffled: shuffleBuildingBlocks(blocks),
    };
  }

  for (const block of concept.blocks) {
    if (block.type === "command_builder") {
      return {
        kind: "command",
        prompt: block.prompt,
        tokens: block.tokens,
        expectedOrder: block.expectedOrder,
        explanation: block.explanation,
      };
    }
  }

  for (const block of concept.blocks) {
    if (block.type === "predict_output") {
      return {
        kind: "quiz",
        question: block.question,
        options: block.options,
        correctIndex: block.correctIndex,
        explanation: block.explanation,
      };
    }
    if (block.type === "quiz_card" && block.questions.length > 0) {
      const q = block.questions[0];
      return {
        kind: "quiz",
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation ?? "Review the lesson summary to verify.",
      };
    }
  }

  return null;
}

/**
 * Deterministic shuffle (never returns the exact same order if length >= 2).
 */
export function shuffleBuildingBlocks(items: BuildingBlockItem[]): BuildingBlockItem[] {
  if (items.length <= 1) return [...items];
  const copy = [...items];
  // Rotate + swap so it's always scrambled deterministically
  const first = copy.shift()!;
  copy.push(first);
  if (copy.length >= 3) {
    const tmp = copy[0];
    copy[0] = copy[copy.length - 2];
    copy[copy.length - 2] = tmp;
  }
  return copy;
}

const STOP_WORDS = new Set([
  "about", "after", "again", "all", "also", "and", "any", "are", "because",
  "been", "before", "between", "both", "but", "can", "core", "does", "each",
  "for", "from", "have", "how", "into", "its", "just", "key", "like", "mental",
  "model", "more", "most", "not", "one", "only", "other", "our", "out", "over",
  "step", "that", "the", "their", "them", "then", "there", "these", "they",
  "this", "through", "use", "used", "using", "very", "what", "when", "where",
  "which", "while", "why", "will", "with", "work", "works", "your",
]);

function extractKeyConcepts(concept: Concept): string[] {
  const candidates: string[] = [];

  for (const block of concept.blocks) {
    if (block.type === "micro_cards") {
      for (const card of block.cards) {
        if (card.title && !/^(mental model|key point|overview|core breakdown)$/i.test(card.title)) {
          candidates.push(card.title);
        }
        if (card.command) {
          const firstToken = card.command.trim().split(/\s+/)[0];
          if (firstToken && firstToken.length >= 2) {
            candidates.push(firstToken);
          }
        }
      }
    } else if (block.type === "flow_diagram") {
      for (const node of block.nodes) {
        candidates.push(node.label);
      }
    } else if (block.type === "architecture_card") {
      for (const layer of block.layers) {
        for (const node of layer.nodes) {
          candidates.push(node.title);
        }
      }
    }
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    const cleaned = raw
      .replace(/^\d+[.)]\s*/, "")
      .replace(/[^\w\s./+-]/g, "")
      .trim();
    const key = cleaned.toLowerCase();
    if (cleaned.length >= 2 && !seen.has(key) && !STOP_WORDS.has(key)) {
      seen.add(key);
      unique.push(cleaned);
    }
  }
  return unique.slice(0, 6);
}

function getCoreMentalModel(concept: Concept): string {
  for (const block of concept.blocks) {
    if (block.type === "micro_cards" && block.cards.length > 0) {
      const mental = block.cards.find((c) => /mental model/i.test(c.title));
      return mental?.summary ?? block.cards[0].summary;
    }
  }
  return concept.tagline;
}

export function evaluateOfflineFeynman(
  concept: Concept,
  userExplanation: string
): OfflineFeynmanReport {
  const normalizedUser = userExplanation.toLowerCase();
  const words = userExplanation
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const keyTerms = extractKeyConcepts(concept);
  const covered: string[] = [];
  const missed: string[] = [];

  for (const term of keyTerms) {
    const tokens = term
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

    const matched =
      normalizedUser.includes(term.toLowerCase()) ||
      (tokens.length > 0 && tokens.some((tok) => normalizedUser.includes(tok)));

    if (matched) {
      covered.push(term);
    } else {
      missed.push(term);
    }
  }

  return {
    wordCount: words.length,
    covered,
    missed,
    mentalModel: getCoreMentalModel(concept),
  };
}
