import type { Concept, FeynmanAttempt } from "../schemas/lesson.ts";

export const AI_REVIEW_SKIPPED_MARKER = "skipped";

export type AiNetworkErrorKind = "offline" | "timeout";

export function classifyAiNetworkError(rawMessage: string): AiNetworkErrorKind | null {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("abort")
  ) {
    return "timeout";
  }
  if (
    lower.includes("network request failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("no internet") ||
    lower.includes("internet connection") ||
    lower.includes("network error") ||
    lower.includes("err_network") ||
    lower.includes("err_internet_disconnected") ||
    lower.includes("enotfound") ||
    lower.includes("econnrefused") ||
    lower.includes("eai_again") ||
    lower.includes("socket closed") ||
    lower.includes("unable to resolve host")
  ) {
    return "offline";
  }
  return null;
}

export function isAttemptAiSkipped(
  attempt: Pick<FeynmanAttempt, "aiClarityScore" | "aiProvider">
): boolean {
  return (
    attempt.aiClarityScore === null &&
    attempt.aiProvider === AI_REVIEW_SKIPPED_MARKER
  );
}

export function isAttemptPendingAiReview(
  attempt: Pick<FeynmanAttempt, "aiClarityScore" | "aiProvider" | "explanation">
): boolean {
  return (
    attempt.aiClarityScore === null &&
    attempt.aiProvider !== AI_REVIEW_SKIPPED_MARKER &&
    attempt.explanation.trim().length > 0
  );
}

export interface FeynmanDraft {
  step: "teach" | "check";
  explanation: string;
  implementation: string;
  followUpReply: string;
  followUpRounds: number;
  followUpHistory: Array<{ question: string; answer: string }>;
  updatedAt: string;
}

export function isFeynmanDraftEmpty(draft: Pick<FeynmanDraft, "explanation" | "implementation">): boolean {
  return draft.explanation.trim().length === 0 && draft.implementation.trim().length === 0;
}

export function serializeFeynmanDraft(draft: FeynmanDraft): string {
  return JSON.stringify(draft);
}

export function parseFeynmanDraft(raw: string | null | undefined): FeynmanDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FeynmanDraft>;
    const explanation = typeof parsed.explanation === "string" ? parsed.explanation : "";
    const implementation = typeof parsed.implementation === "string" ? parsed.implementation : "";
    if (!explanation.trim() && !implementation.trim()) return null;
    const history = Array.isArray(parsed.followUpHistory)
      ? parsed.followUpHistory.filter(
          (h): h is { question: string; answer: string } =>
            Boolean(h) && typeof h.question === "string" && typeof h.answer === "string"
        )
      : [];
    return {
      step: parsed.step === "check" ? "check" : "teach",
      explanation,
      implementation,
      followUpReply: typeof parsed.followUpReply === "string" ? parsed.followUpReply : "",
      followUpRounds:
        typeof parsed.followUpRounds === "number" && Number.isFinite(parsed.followUpRounds)
          ? Math.max(0, Math.floor(parsed.followUpRounds))
          : 0,
      followUpHistory: history,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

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

const MONTHS_SHORT_FMT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const MS_PER_DAY = 86_400_000;

function toLocalDayEpochMs(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Returns how many local calendar days past due a lesson is (DST-safe).
 * Returns 0 if not scheduled, invalid, due today, or due in the future.
 */
export function getOverdueDays(
  nextReviewAt: string | null | undefined,
  now: Date = new Date()
): number {
  if (!nextReviewAt) return 0;
  const dueDate = new Date(nextReviewAt);
  if (Number.isNaN(dueDate.getTime())) return 0;
  const diffDays = Math.round(
    (toLocalDayEpochMs(now) - toLocalDayEpochMs(dueDate)) / MS_PER_DAY
  );
  return diffDays > 0 ? diffDays : 0;
}

export function formatShortDueDate(date: Date): string {
  return `${MONTHS_SHORT_FMT[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Human-readable rollover description for missed Feynman reviews moved to Today.
 * Returns null if the lesson is freshly due today or not overdue.
 */
export function formatMissedRolloverLabel(
  nextReviewAt: string | null | undefined,
  now: Date = new Date()
): string | null {
  const days = getOverdueDays(nextReviewAt, now);
  if (days <= 0 || !nextReviewAt) return null;
  if (days === 1) return "Missed yesterday · Moved to today";
  if (days === 2) return "Missed 2 days ago · Moved to today";
  const dueDate = new Date(nextReviewAt);
  return `Missed ${days}d ago (${formatShortDueDate(dueDate)}) · Moved to today`;
}

export function sortDueConceptsOldestFirst<
  T extends { nextReviewAt: string | null; title?: string },
>(items: T[]): T[] {
  const decorated = items.map((item) => {
    const ms = item.nextReviewAt ? Date.parse(item.nextReviewAt) : Number.POSITIVE_INFINITY;
    return {
      item,
      ms: Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms,
    };
  });
  decorated.sort((a, b) => {
    if (a.ms !== b.ms) return a.ms - b.ms;
    return (a.item.title ?? "").localeCompare(b.item.title ?? "");
  });
  return decorated.map((d) => d.item);
}

export interface MissedRolloverSummary {
  missedCount: number;
  scheduledTodayCount: number;
  totalDueCount: number;
  maxOverdueDays: number;
  oldestDateLabel: string | null;
  summaryText: string | null;
}

export function summarizeMissedRollover(
  concepts: Array<{ nextReviewAt: string | null }>,
  now: Date = new Date()
): MissedRolloverSummary {
  let missedCount = 0;
  let scheduledTodayCount = 0;
  let maxOverdueDays = 0;
  let oldestMs = Number.POSITIVE_INFINITY;

  for (let i = 0; i < concepts.length; i++) {
    const next = concepts[i].nextReviewAt;
    if (!isReviewDue(next, now) || !next) continue;
    const days = getOverdueDays(next, now);
    if (days > 0) {
      missedCount += 1;
      if (days > maxOverdueDays) maxOverdueDays = days;
      const ms = Date.parse(next);
      if (!Number.isNaN(ms) && ms < oldestMs) oldestMs = ms;
    } else {
      scheduledTodayCount += 1;
    }
  }

  const totalDueCount = missedCount + scheduledTodayCount;
  const oldestDateLabel = Number.isFinite(oldestMs)
    ? formatShortDueDate(new Date(oldestMs))
    : null;

  let summaryText: string | null = null;
  if (missedCount > 0) {
    const missedPhrase =
      missedCount === 1
        ? maxOverdueDays === 1
          ? "1 missed yesterday"
          : maxOverdueDays === 2
            ? "1 missed 2 days ago"
            : `1 missed ${maxOverdueDays}d ago${oldestDateLabel ? ` (${oldestDateLabel})` : ""}`
        : maxOverdueDays === 1
          ? `${missedCount} missed yesterday`
          : maxOverdueDays === 2
            ? `${missedCount} missed (oldest 2 days ago)`
            : `${missedCount} missed (oldest ${oldestDateLabel ?? `${maxOverdueDays}d ago`})`;
    summaryText =
      scheduledTodayCount > 0
        ? `${missedPhrase} moved to Today · ${scheduledTodayCount} scheduled today`
        : `${missedPhrase} moved to Today`;
  }

  return {
    missedCount,
    scheduledTodayCount,
    totalDueCount,
    maxOverdueDays,
    oldestDateLabel,
    summaryText,
  };
}

/**
 * Formats Android notification title & body for a scheduled or rolled-over review day,
 * clearly distinguishing missed earlier lessons from freshly due lessons.
 */
export function buildReviewNotificationCopy(
  items: Array<{ title: string; nextReviewAt: string | null }>,
  fireDate: Date
): { title: string; body: string } {
  const ordered = sortDueConceptsOldestFirst(items);
  const count = ordered.length;
  const summary = summarizeMissedRollover(ordered, fireDate);
  const titles = ordered.map((i) => i.title);
  const preview =
    count === 1
      ? `"${titles[0]}"`
      : `${titles.slice(0, 2).join(", ")}${count > 2 ? ` +${count - 2} more` : ""}`;

  if (summary.missedCount === 0) {
    return {
      title:
        count === 1
          ? "1 Lesson Due for Feynman Review"
          : `${count} Lessons Due for Feynman Review`,
      body:
        count === 1
          ? `${preview} is ready for a quick Feynman review.`
          : `${preview} are ready for Feynman review.`,
    };
  }

  const title =
    count === 1
      ? summary.maxOverdueDays === 1
        ? "1 Missed Lesson Moved to Today"
        : `1 Missed Lesson (${summary.maxOverdueDays}d ago) Moved to Today`
      : summary.scheduledTodayCount === 0
        ? `${count} Missed Lessons Moved to Today`
        : `${count} Lessons Due (${summary.missedCount} Missed Earlier)`;

  const oldestNote =
    summary.maxOverdueDays === 1
      ? "Missed yesterday · moved to today"
      : summary.maxOverdueDays === 2
        ? "Missed 2 days ago · moved to today"
        : `Missed ${summary.maxOverdueDays}d ago${summary.oldestDateLabel ? ` (${summary.oldestDateLabel})` : ""} · moved to today`;

  return {
    title,
    body: `${oldestNote}: ${preview}.`,
  };
}

export function isReviewDue(
  nextReviewAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!nextReviewAt) return false;
  const dueDate = new Date(nextReviewAt);
  if (Number.isNaN(dueDate.getTime())) return false;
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

const GENERIC_HEADING_RE =
  /^(mental model|key points?|key ideas?|key rules?|overview|core breakdown|core idea|core concept|summary|takeaways?|why it matters|how it works|common pitfalls?|pitfalls?|mistakes?|best practices?|recommendations?|rule of thumb|before vs\.? after|comparison|example|examples|notes?|important|warning|tip|tldr|tl;dr|quick anchor|deep dive|at a glance)$/i;
const LEADING_NUM_RE = /^\d+[.)]\s*/;
const NON_WORD_TERM_RE = /[^\w\s./+-]/g;
const INLINE_CODE_GLOBAL_RE = /`([^`]{2,40})`/g;
const INLINE_BOLD_GLOBAL_RE = /\*\*([^*]{2,40})\*\*/g;

function isGenericHeading(text: string): boolean {
  const cleaned = text
    .replace(LEADING_NUM_RE, "")
    .replace(NON_WORD_TERM_RE, "")
    .trim();
  if (cleaned.length < 2) return true;
  return GENERIC_HEADING_RE.test(cleaned);
}

function extractInlineTerms(text: string): string[] {
  const found: string[] = [];
  INLINE_CODE_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_CODE_GLOBAL_RE.exec(text)) !== null) {
    found.push(match[1].trim());
  }
  INLINE_BOLD_GLOBAL_RE.lastIndex = 0;
  while ((match = INLINE_BOLD_GLOBAL_RE.exec(text)) !== null) {
    found.push(match[1].trim());
  }
  return found;
}

export function extractKeyConcepts(
  concept: Concept,
  extraKeyTerms?: string[]
): string[] {
  const explicit =
    concept.keyTerms && concept.keyTerms.length > 0
      ? concept.keyTerms
      : extraKeyTerms && extraKeyTerms.length > 0
        ? extraKeyTerms
        : null;

  if (explicit) {
    const cleanedExplicit: string[] = [];
    const seen = new Set<string>();
    for (const raw of explicit) {
      const cleaned = raw.trim();
      const key = cleaned.toLowerCase();
      if (cleaned.length >= 2 && !seen.has(key)) {
        seen.add(key);
        cleanedExplicit.push(cleaned);
      }
    }
    if (cleanedExplicit.length > 0) {
      return cleanedExplicit.slice(0, 6);
    }
  }

  const primaryTerms: string[] = [];
  const fallbackTerms: string[] = [];

  for (const block of concept.blocks) {
    if (block.type === "micro_cards") {
      for (const card of block.cards) {
        if (card.command) {
          const firstToken = card.command.trim().split(/\s+/)[0];
          if (firstToken && firstToken.length >= 2) {
            primaryTerms.push(firstToken);
          }
        }
        primaryTerms.push(...extractInlineTerms(card.summary));
        for (const bullet of card.bullets ?? []) {
          primaryTerms.push(...extractInlineTerms(bullet));
        }
        if (card.title && !isGenericHeading(card.title)) {
          fallbackTerms.push(card.title);
        }
      }
    } else if (block.type === "callout_card") {
      primaryTerms.push(...extractInlineTerms(block.body));
    } else if (block.type === "step_timeline") {
      for (const step of block.steps) {
        primaryTerms.push(...extractInlineTerms(step.detail));
        if (step.title && !isGenericHeading(step.title)) {
          fallbackTerms.push(step.title);
        }
      }
    } else if (block.type === "flow_diagram") {
      for (const node of block.nodes) {
        if (!isGenericHeading(node.label)) {
          fallbackTerms.push(node.label);
        }
      }
    } else if (block.type === "architecture_card") {
      for (const layer of block.layers) {
        for (const node of layer.nodes) {
          if (!isGenericHeading(node.title)) {
            fallbackTerms.push(node.title);
          }
        }
      }
    } else if (block.type === "terminal_sim") {
      for (const step of block.steps) {
        const firstToken = step.command.trim().split(/\s+/)[0];
        if (firstToken && firstToken.length >= 2) {
          primaryTerms.push(firstToken);
        }
      }
    }
  }

  const unique: string[] = [];
  const seen = new Set<string>();
  const addList = (list: string[]) => {
    for (const raw of list) {
      const cleaned = raw
        .replace(/^\d+[.)]\s*/, "")
        .replace(/[^\w\s./+-]/g, "")
        .trim();
      const key = cleaned.toLowerCase();
      if (
        cleaned.length >= 2 &&
        cleaned.length <= 36 &&
        !seen.has(key) &&
        !STOP_WORDS.has(key) &&
        !isGenericHeading(cleaned)
      ) {
        seen.add(key);
        unique.push(cleaned);
      }
    }
  };

  addList(primaryTerms);
  if (unique.length < 4) {
    addList(fallbackTerms);
  }
  return unique.slice(0, 6);
}

/**
 * Builds a compact reference digest from the lesson's actual blocks so AI Gap
 * Spotter evaluates against full lesson content instead of only the 1-line tagline.
 */
export function buildLessonDigest(concept: Concept): string {
  const lines: string[] = [concept.tagline];

  for (const block of concept.blocks) {
    if (lines.join("\n").length > 1400) break;
    if (block.type === "micro_cards") {
      for (const card of block.cards.slice(0, 5)) {
        const cmd = card.command ? ` [cmd: ${card.command}]` : "";
        const bullets =
          card.bullets && card.bullets.length > 0
            ? ` (${card.bullets.slice(0, 3).join("; ")})`
            : "";
        lines.push(`- ${card.title}${cmd}: ${card.summary}${bullets}`);
      }
    } else if (block.type === "callout_card") {
      lines.push(`- Note (${block.heading}): ${block.body}`);
    } else if (block.type === "step_timeline") {
      lines.push(
        `- Steps: ${block.steps.map((s) => `${s.title}: ${s.detail}`).join(" -> ")}`
      );
    } else if (block.type === "terminal_sim") {
      lines.push(
        `- Commands: ${block.steps.map((s) => `${s.command} (${s.note})`).join("; ")}`
      );
    } else if (block.type === "comparison_table") {
      lines.push(`- Table (${block.heading}): ${block.headers.join(" | ")}`);
    } else if (block.type === "flow_diagram") {
      lines.push(
        `- Flow (${block.heading}): ${block.nodes.map((n) => n.label).join(" -> ")}`
      );
    } else if (block.type === "architecture_card") {
      lines.push(
        `- Structure (${block.heading}): ${block.layers
          .map((l) => l.nodes.map((n) => n.title).join("/"))
          .join(" -> ")}`
      );
    }
  }

  return lines.join("\n").slice(0, 1600);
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
  userExplanation: string,
  userImplementation?: string,
  extraKeyTerms?: string[]
): OfflineFeynmanReport {
  const combinedText = [userExplanation, userImplementation ?? ""]
    .filter((s) => s.trim().length > 0)
    .join(" ");
  const normalizedUser = combinedText.toLowerCase();
  const words = combinedText
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const keyTerms = extractKeyConcepts(concept, extraKeyTerms);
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
