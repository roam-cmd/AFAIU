import { z } from "zod";

export const SectionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  sortOrder: z.number().int().default(0),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable().default(null),
});

export const ChecklistRowSchema = z.object({
  icon: z.string().optional(),
  label: z.string().min(1),
  detail: z.string().optional(),
  status: z.enum(["included", "excluded", "neutral"]).default("included"),
});

export const MicroCardSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  icon: z.string().optional(),
  badge: z.string().optional(),
  bullets: z.array(z.string().min(1)).optional(),
  checklist: z.array(ChecklistRowSchema).optional(),
  diff: z.array(z.string()).optional(),
  command: z.string().optional(),
  effect: z.string().optional(),
});

export const FlowNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sublabel: z.string().optional(),
  icon: z.string().optional(),
});

export const FlowEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
});

export const TerminalStepSchema = z.object({
  command: z.string().min(1),
  output: z.string().min(1),
  note: z.string().min(1),
});

export const MicroCardsBlockSchema = z.object({
  type: z.literal("micro_cards"),
  heading: z.string().min(1),
  cards: z.array(MicroCardSchema).min(1),
});

export const FlowDiagramBlockSchema = z.object({
  type: z.literal("flow_diagram"),
  heading: z.string().min(1),
  caption: z.string().optional(),
  nodes: z.array(FlowNodeSchema).min(2).max(6),
  edges: z.array(FlowEdgeSchema).min(1),
});

export const TerminalSimBlockSchema = z.object({
  type: z.literal("terminal_sim"),
  heading: z.string().min(1),
  steps: z.array(TerminalStepSchema).min(1),
});

export const CommandBuilderBlockSchema = z.object({
  type: z.literal("command_builder"),
  heading: z.string().min(1),
  prompt: z.string().min(1),
  tokens: z.array(z.string().min(1)).min(2),
  expectedOrder: z.array(z.string().min(1)).min(2),
  explanation: z.string().min(1),
});

export const PredictOutputBlockSchema = z.object({
  type: z.literal("predict_output"),
  heading: z.string().min(1),
  command: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(4),
  correctIndex: z.number().int().min(0),
  explanation: z.string().min(1),
});

export const ComparisonTableBlockSchema = z.object({
  type: z.literal("comparison_table"),
  heading: z.string().min(1),
  headers: z.array(z.string().min(1)).min(2),
  rows: z.array(z.array(z.string()).min(2)).min(1),
});

export const FlashcardItemSchema = z.object({
  front: z.string().min(1),
  back: z.string().min(1),
});

export const FlashcardsBlockSchema = z.object({
  type: z.literal("flashcards"),
  heading: z.string().min(1),
  cards: z.array(FlashcardItemSchema).min(1),
});

export const TimelineStepSchema = z.object({
  title: z.string().min(1),
  detail: z.string().min(1),
  icon: z.string().optional(),
  codeLabel: z.string().optional(),
  code: z.string().optional(),
});

export const StepTimelineBlockSchema = z.object({
  type: z.literal("step_timeline"),
  heading: z.string().min(1),
  intro: z.string().optional(),
  steps: z.array(TimelineStepSchema).min(2),
});

export const ArchitectureNodeSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  meta: z.string().optional(),
  icon: z.string().optional(),
});

export const ArchitectureLayerSchema = z.object({
  connectorLabel: z.string().optional(),
  nodes: z.array(ArchitectureNodeSchema).min(1).max(3),
});

export const ArchitectureCardBlockSchema = z.object({
  type: z.literal("architecture_card"),
  heading: z.string().min(1),
  caption: z.string().optional(),
  layers: z.array(ArchitectureLayerSchema).min(2),
});

export const QuizQuestionSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(4),
  correctIndex: z.number().int().min(0),
  explanation: z.string().optional(),
});

export const QuizCardBlockSchema = z.object({
  type: z.literal("quiz_card"),
  heading: z.string().min(1),
  questions: z.array(QuizQuestionSchema).min(1),
});

export const CalloutCardBlockSchema = z.object({
  type: z.literal("callout_card"),
  heading: z.string().min(1),
  variant: z.enum(["note", "tip", "warning", "important", "caution"]).default("note"),
  body: z.string().min(1),
  collapsibleLabel: z.string().optional(),
  collapsibleBody: z.string().optional(),
});

export const VisualComparePanelSchema = z.object({
  title: z.string().min(1),
  badge: z.string().optional(),
  verdict: z.enum(["good", "bad", "neutral"]).default("neutral"),
  code: z.string().optional(),
  rows: z.array(ChecklistRowSchema).min(1),
});

export const VisualCompareBlockSchema = z.object({
  type: z.literal("visual_compare"),
  heading: z.string().min(1),
  caption: z.string().optional(),
  layout: z.enum(["stack", "side_by_side"]).default("stack"),
  panels: z.array(VisualComparePanelSchema).min(1).max(3),
});

export const CardGridItemSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  badge: z.string().optional(),
  icon: z.string().optional(),
  highlight: z.enum(["active", "normal"]).default("normal"),
});

export const CardGridBlockSchema = z.object({
  type: z.literal("card_grid"),
  heading: z.string().min(1),
  bannerTitle: z.string().optional(),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
  items: z.array(CardGridItemSchema).min(1),
  footerStat: z.string().optional(),
  footerIcon: z.string().optional(),
  footerDetail: z.string().optional(),
});

export const SlotLaneSchema = z.object({
  label: z.string().min(1),
  badge: z.string().optional(),
  highlight: z.enum(["active", "normal", "dim"]).default("normal"),
  slots: z.array(z.string().min(1)).min(1),
});

export const SlotLanesBlockSchema = z.object({
  type: z.literal("slot_lanes"),
  heading: z.string().min(1),
  caption: z.string().optional(),
  lanes: z.array(SlotLaneSchema).min(1),
});

export const CellMatrixCellSchema = z.object({
  label: z.string().min(1),
  state: z.enum(["normal", "scanned", "match", "skipped"]).default("normal"),
});

export const CellMatrixBlockSchema = z.object({
  type: z.literal("cell_matrix"),
  heading: z.string().min(1),
  badge: z.string().optional(),
  columns: z.union([z.literal(3), z.literal(4), z.literal(5)]).default(5),
  cells: z.array(CellMatrixCellSchema).min(1),
  caption: z.string().optional(),
  footerBadge: z.string().optional(),
});

export const UnsupportedBlockSchema = z.object({
  type: z.literal("unsupported_block"),
  heading: z.string().default("Update available to view this block"),
  originalType: z.string().min(1),
});

export const LessonBlockSchema = z.discriminatedUnion("type", [
  MicroCardsBlockSchema,
  FlowDiagramBlockSchema,
  TerminalSimBlockSchema,
  CommandBuilderBlockSchema,
  PredictOutputBlockSchema,
  ComparisonTableBlockSchema,
  FlashcardsBlockSchema,
  StepTimelineBlockSchema,
  ArchitectureCardBlockSchema,
  QuizCardBlockSchema,
  CalloutCardBlockSchema,
  VisualCompareBlockSchema,
  SlotLanesBlockSchema,
  CardGridBlockSchema,
  CellMatrixBlockSchema,
  UnsupportedBlockSchema,
]);

/**
 * Parses stored `blocks_json` from SQLite without failing the entire library
 * when an older app bundle encounters a newer block type from cloud sync.
 */
export function parseStoredLessonBlocks(rawBlocksJson: string): LessonBlock[] {
  const decoded: unknown = JSON.parse(rawBlocksJson);
  if (!Array.isArray(decoded)) {
    throw new Error("Stored blocks payload must be an array.");
  }
  return decoded.map((item) => {
    const parsed = LessonBlockSchema.safeParse(item);
    if (parsed.success) {
      return parsed.data;
    }
    const originalType =
      item &&
      typeof item === "object" &&
      "type" in item &&
      typeof (item as { type: unknown }).type === "string" &&
      (item as { type: string }).type.trim().length > 0
        ? (item as { type: string }).type.trim()
        : "unknown";
    return {
      type: "unsupported_block" as const,
      heading: "Update available to view this block",
      originalType,
    };
  });
}

export const ConceptSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  tagline: z.string().min(1),
  sourceHash: z.string().min(1),
  sortOrder: z.number().int().default(0),
  isCustomOverride: z.boolean().default(false),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable().default(null),
  blocks: z.array(LessonBlockSchema).min(1),
});

export const FeynmanSelfRatingSchema = z.enum(["forgot", "shaky", "nailed"]);

export const FeynmanAttemptSchema = z.object({
  id: z.string().min(1),
  conceptId: z.string().min(1),
  explanation: z.string(),
  selfRating: FeynmanSelfRatingSchema,
  aiClarityScore: z.number().int().min(1).max(5).nullable().default(null),
  offlineCoverageScore: z.number().int().min(1).max(5).default(3),
  aiProvider: z.string().default(""),
  whatClicked: z.string().default(""),
  missingGap: z.string().default(""),
  gapClosed: z.boolean().default(false),
  isCustomOverride: z.boolean().default(true),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable().default(null),
});

export const ConceptLinkRelationSchema = z.enum(["prerequisite", "related"]);

export const ConceptLinkSchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  targetId: z.string().min(1),
  relation: ConceptLinkRelationSchema.default("prerequisite"),
  isCustomOverride: z.boolean().default(true),
  updatedAt: z.string().min(1),
  deletedAt: z.string().nullable().default(null),
});

export const ConceptSeedPackSchema = z.array(ConceptSchema).min(1);

export const UserImportConceptSchema = z.object({
  slug: z.string().min(1).optional(),
  title: z.string().min(1),
  category: z.string().min(1).default("General"),
  tagline: z.string().min(1),
  sectionReason: z.string().optional(),
  blocks: z.array(LessonBlockSchema).min(1),
});

export type Section = z.infer<typeof SectionSchema>;
export type MicroCard = z.infer<typeof MicroCardSchema>;
export type FlowNode = z.infer<typeof FlowNodeSchema>;
export type FlowEdge = z.infer<typeof FlowEdgeSchema>;
export type TerminalStep = z.infer<typeof TerminalStepSchema>;
export type FlashcardItem = z.infer<typeof FlashcardItemSchema>;
export type LessonBlock = z.infer<typeof LessonBlockSchema>;
export type Concept = z.infer<typeof ConceptSchema>;
export type UserImportConcept = z.infer<typeof UserImportConceptSchema>;
export type FeynmanSelfRating = z.infer<typeof FeynmanSelfRatingSchema>;
export type FeynmanAttempt = z.infer<typeof FeynmanAttemptSchema>;
export type ConceptLinkRelation = z.infer<typeof ConceptLinkRelationSchema>;
export type ConceptLink = z.infer<typeof ConceptLinkSchema>;

export function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const isRawJsonObject = trimmed.startsWith("{") && trimmed.endsWith("}");
  const outerFence = !isRawJsonObject
    ? trimmed.match(/^```(?:json)?\s*([\s\S]*)\s*```$/i)
    : null;
  const embeddedJsonFence =
    !isRawJsonObject && !outerFence
      ? trimmed.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/i)
      : null;
  const candidate = isRawJsonObject
    ? trimmed
    : (outerFence?.[1] ?? embeddedJsonFence?.[1] ?? trimmed).trim();

  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error(
      "No JSON object found. If you copied a normal ChatGPT reply, use 'Paste Markdown' or tap Convert as Notes below."
    );
  }

  const sliced = candidate.slice(firstBrace, lastBrace + 1);
  try {
    JSON.parse(sliced);
    return sliced;
  } catch {
    // Fix ChatGPT's mobile Copy button bugs:
    // 1) \\" (double-escaped quotes inside strings that prematurely close the string)
    // 2) Markdown-escaped punctuation (\[, \], \_, \., \-, \*, \(, \))
    const cleaned = sliced
      .replace(/\\\\"/g, '\\"')
      .replace(/\\([^"\\/bfnrtu])/g, "$1")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");
    try {
      JSON.parse(cleaned);
      return cleaned;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSON";
      throw new Error(
        `${msg} — Tip: In ChatGPT, tap "Copy code" on the \`\`\`json block (or re-copy the full JSON from { to }).`
      );
    }
  }
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | undefined {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

function normalizeQuizItem(raw: Record<string, unknown>): LessonBlock | null {
  const question = asString(raw.question) ?? asString(raw.prompt);
  const options = asStringArray(raw.options ?? raw.choices ?? raw.answers);
  if (!question || options.length < 2) return null;

  let correctIndex = 0;
  if (typeof raw.correctIndex === "number" && raw.correctIndex >= 0 && raw.correctIndex < options.length) {
    correctIndex = Math.floor(raw.correctIndex);
  } else if (typeof raw.answerIndex === "number" && raw.answerIndex >= 0 && raw.answerIndex < options.length) {
    correctIndex = Math.floor(raw.answerIndex);
  } else if (typeof raw.answer === "string") {
    const idx = options.findIndex(
      (opt) => opt.toLowerCase() === raw.answer?.toString().trim().toLowerCase()
    );
    if (idx >= 0) correctIndex = idx;
  }

  return {
    type: "predict_output",
    heading: asString(raw.heading) ?? "Quick Check",
    command: asString(raw.command) ?? asString(raw.context) ?? asString(raw.scenario) ?? "Concept Check",
    question,
    options: options.slice(0, 4),
    correctIndex: Math.min(correctIndex, Math.min(options.length, 4) - 1),
    explanation: asString(raw.explanation) ?? "Review the breakdown cards above.",
  };
}

/**
 * Adapts flexible AI-generated JSON shapes (e.g. `section`, `cards`, `diagram`, `quiz`, `questions`)
 * into our strict Zod `UserImportConceptSchema` without silent data corruption.
 */
export function normalizeFlexibleLessonJson(decoded: unknown): UserImportConcept {
  const direct = UserImportConceptSchema.safeParse(decoded);
  if (direct.success) {
    return direct.data;
  }

  const root = asRecord(decoded);
  if (!root) {
    throw new Error("Expected a JSON object describing a lesson.");
  }

  const title = asString(root.title) ?? asString(root.topic) ?? asString(root.name) ?? "Imported Lesson";
  const category =
    asString(root.category) ??
    asString(root.section) ??
    asString(root.tier) ??
    "General";
  const tagline =
    asString(root.tagline) ??
    asString(root.summary) ??
    asString(root.description) ??
    `Interactive lesson on ${title}.`;
  const sectionReason = asString(root.sectionReason);

  const blocks: LessonBlock[] = [];

  if (Array.isArray(root.blocks)) {
    for (const item of root.blocks) {
      const parsedBlock = LessonBlockSchema.safeParse(item);
      if (parsedBlock.success) {
        blocks.push(parsedBlock.data);
        continue;
      }
      const rec = asRecord(item);
      if (!rec) continue;
      if (rec.type === "quiz" || rec.question) {
        const quiz = normalizeQuizItem(rec);
        if (quiz) blocks.push(quiz);
      }
    }
  }

  if (Array.isArray(root.cards)) {
    const cards: MicroCard[] = [];
    for (const rawCard of root.cards) {
      const rec = asRecord(rawCard);
      if (!rec) continue;
      const cardTitle = asString(rec.title) ?? asString(rec.heading) ?? "Key Concept";
      const summary = asString(rec.summary) ?? asString(rec.body) ?? asString(rec.text);
      const bullets = asStringArray(rec.bullets ?? rec.points);
      if (summary || bullets.length > 0) {
        cards.push({
          title: cardTitle,
          summary: summary ?? bullets[0],
          bullets: bullets.length > 0 ? bullets : undefined,
          command: asString(rec.command),
          effect: asString(rec.effect),
        });
      }
    }
    if (cards.length > 0) {
      blocks.push({ type: "micro_cards", heading: "Core Breakdown", cards });
    }
  }

  const diagramObj = asRecord(root.diagram ?? root.flow ?? root.visualization);
  if (diagramObj && Array.isArray(diagramObj.nodes)) {
    const nodes = diagramObj.nodes
      .map((n, idx) => {
        const rec = asRecord(n);
        if (rec) {
          const label = asString(rec.label) ?? asString(rec.title);
          if (!label) return null;
          return {
            id: asString(rec.id) ?? `n${idx + 1}`,
            label,
            sublabel: asString(rec.sublabel) ?? asString(rec.detail),
          };
        }
        return typeof n === "string" && n.trim()
          ? { id: `n${idx + 1}`, label: n.trim() }
          : null;
      })
      .filter((n): n is NonNullable<typeof n> => n !== null)
      .slice(0, 6);

    if (nodes.length >= 2) {
      const edges = Array.isArray(diagramObj.edges) && diagramObj.edges.length > 0
        ? diagramObj.edges
            .map((e) => {
              const rec = asRecord(e);
              if (!rec) return null;
              const from = asString(rec.from);
              const to = asString(rec.to);
              if (!from || !to) return null;
              return { from, to, label: asString(rec.label) };
            })
            .filter((e): e is NonNullable<typeof e> => e !== null)
        : nodes.slice(0, -1).map((node, idx) => ({
            from: node.id,
            to: nodes[idx + 1].id,
          }));

      if (edges.length >= 1) {
        blocks.push({
          type: "flow_diagram",
          heading: asString(diagramObj.heading) ?? "Visual Flow",
          caption: asString(diagramObj.caption),
          nodes,
          edges,
        });
      }
    }
  }

  const quizSource = root.quiz ?? root.questions;
  if (Array.isArray(quizSource)) {
    for (const q of quizSource) {
      const rec = asRecord(q);
      if (!rec) continue;
      const normalized = normalizeQuizItem(rec);
      if (normalized) blocks.push(normalized);
    }
  } else {
    const singleQuiz = asRecord(quizSource);
    if (singleQuiz) {
      const normalized = normalizeQuizItem(singleQuiz);
      if (normalized) blocks.push(normalized);
    }
  }

  return UserImportConceptSchema.parse({
    title,
    category,
    tagline,
    sectionReason,
    blocks,
  });
}

export type AiConversionMode = "enhance" | "exact";

export function buildLessonPromptTemplate(
  existingSections: string[],
  mode: AiConversionMode = "enhance",
  rawNotes?: string
): string {
  const sectionLine =
    existingSections.length > 0
      ? `Existing sections: ${JSON.stringify(existingSections)}. Pick the best matching existing section for "category", OR suggest a concise new section name if none fit.`
      : `Choose a concise section name for "category" (e.g. "Biology", "History", "Finance", "Software").`;

  const modeInstruction =
    mode === "exact"
      ? `STRICT FIDELITY MODE (100% COMPLETE): Preserve 100% of the user's exact wording, explanations, examples, code snippets, numbers, edge cases, and quiz questions verbatim. Do NOT summarize away, rewrite, or omit ANY details—split long sections across multiple cards and blocks so nothing is lost.`
      : `AI ENHANCE MODE (100% COMPLETE): Include EVERYTHING from the notes/explanation above — every section, sub-point, example, code snippet, edge case, warning, and takeaway. Do NOT summarize away, condense, or drop details; instead, split rich explanations across MORE cards and matching visual blocks so every detail stays scannable, and add helpful mental models, diagrams, and quizzes.`;

  const trimmedNotes = rawNotes?.trim() ?? "";
  const sourceBlock = trimmedNotes
    ? `SOURCE NOTES TO CONVERT:\n${trimmedNotes}`
    : `SOURCE TO CONVERT:\n- If notes or text are provided below this instruction, convert that text.\n- If nothing is provided below this instruction, convert YOUR PREVIOUS EXPLANATION / RESPONSE above in this conversation (do NOT ask me to paste notes).`;

  return `Convert the source explanation/notes into a SINGLE valid JSON object wrapped inside a \`\`\`json code block (important: MUST be inside a \`\`\`json code block so the Copy button works cleanly; avoid nested double quotes inside "code" strings).

${modeInstruction}

CRITICAL COMPLETENESS RULE:
- Do NOT leave out or compress parts of the explanation. Every point, example, step, comparison, and caveat in the source text must appear in the JSON.
- If the explanation has many details, add more cards in "micro_cards" or more blocks in "blocks" rather than shortening the content.

${sectionLine}

Use the richest matching blocks from: "micro_cards", "visual_compare", "card_grid", "slot_lanes", "cell_matrix", "callout_card", "architecture_card", "step_timeline", "comparison_table", "flow_diagram", "flashcards", "quiz_card", "command_builder", "terminal_sim", "predict_output".
- Inline formatting inside summaries, bullets, details, and callouts: **bold**, *italic*, ~~strikethrough~~, \`inline code\`, and <kbd>Key</kbd> keycaps.
- Optional "icon" on micro_cards, visual_compare rows, architecture_card nodes, flow_diagram nodes, and step_timeline steps: pick from ["monitor","server","database","shield","lock","key","cloud","terminal","box","cart","wallet","tag","refresh","git-branch","layers","cpu","globe","file","check","zap","clock","bell","users","code"].
- Optional "badge" on micro_cards (e.g. "Recommended", "Pitfall", "Fast") and optional "checklist" ([{ "icon", "label", "status": "included"|"excluded"|"neutral" }]) or "diff" (["- old line", "+ new line"]).

Required JSON shape:
{
  "title": "Short Concept Title",
  "category": "Section Name",
  "tagline": "One crisp sentence (max 14 words).",
  "sectionReason": "Why this belongs in the chosen or newly suggested section.",
  "blocks": [
    {
      "type": "micro_cards",
      "heading": "Core Breakdown",
      "cards": [
        { "icon": "layers", "badge": "Key Rule", "title": "Core Idea", "summary": "1-2 short sentences with **bold**, *italic*, and \`code\`.", "bullets": ["Key point 1", "Key point 2"] }
      ]
    },
    {
      "type": "visual_compare",
      "heading": "Before vs. After",
      "caption": "Visual inspection of what is included vs. skipped",
      "panels": [
        {
          "title": "Broad Approach",
          "badge": "Unnecessary",
          "verdict": "bad",
          "code": "Example A",
          "rows": [
            { "icon": "file", "label": "Needed item", "status": "included" },
            { "icon": "lock", "label": "Extra item", "status": "included" }
          ]
        },
        {
          "title": "Focused Approach",
          "badge": "Recommended",
          "verdict": "good",
          "code": "Example B",
          "rows": [
            { "icon": "file", "label": "Needed item", "status": "included" },
            { "icon": "lock", "label": "Extra item", "status": "excluded" }
          ]
        }
      ]
    },
    {
      "type": "card_grid",
      "heading": "Side-by-Side or Grouped Items (1, 2, or 3 columns)",
      "bannerTitle": "Optional Shared Group Header",
      "columns": 2,
      "items": [
        { "icon": "layers", "title": "Item 1", "subtitle": "Short action", "badge": "Step 1" },
        { "icon": "layers", "title": "Item 2", "subtitle": "Short action", "badge": "Step 2" }
      ],
      "footerStat": "Total summary",
      "footerIcon": "refresh",
      "footerDetail": "Short breakdown or shared behavior note."
    },
    {
      "type": "slot_lanes",
      "heading": "Grouped Sequence / Batches",
      "caption": "Short 1-sentence summary of how items are grouped across lanes.",
      "lanes": [
        { "label": "Group 1", "badge": "PART A", "highlight": "active", "slots": ["1", "2", "3", "4", "5"] },
        { "label": "Group 2", "badge": "PART B", "highlight": "normal", "slots": ["6", "7", "8", "9", "10"] }
      ]
    },
    {
      "type": "cell_matrix",
      "heading": "Step-by-Step Search",
      "badge": "High effort on large sets",
      "columns": 5,
      "cells": [
        { "label": "1", "state": "scanned" },
        { "label": "2", "state": "scanned" },
        { "label": "3", "state": "scanned" },
        { "label": "4", "state": "match" },
        { "label": "5", "state": "skipped" }
      ],
      "caption": "Inspect items one by one until the target is found.",
      "footerBadge": "Many items checked"
    },
    {
      "type": "callout_card",
      "heading": "Important Distinction",
      "variant": "tip",
      "body": "Short 1-2 sentence takeaway, warning, or rule of thumb.",
      "collapsibleLabel": "Optional deep dive",
      "collapsibleBody": "Extra context hidden until tapped."
    },
    {
      "type": "architecture_card",
      "heading": "How the Parts Connect (or Branching Tree)",
      "caption": "Short 1-sentence caption (put 1 node in a layer to center a root, or 2-3 nodes in a layer to branch side-by-side)",
      "layers": [
        { "nodes": [{ "icon": "git-branch", "title": "Root / Entry", "subtitle": "Top-level item" }] },
        { "connectorLabel": "Splits into", "nodes": [{ "icon": "layers", "title": "Left Branch", "subtitle": "First path" }, { "icon": "layers", "title": "Right Branch", "subtitle": "Second path" }] }
      ]
    },
    {
      "type": "flow_diagram",
      "heading": "Branching Flow",
      "caption": "Interactive node-and-edge diagram for trees, pipelines, or decisions.",
      "nodes": [
        { "id": "root", "label": "Start / Root", "sublabel": "Top node" },
        { "id": "left", "label": "Left Path", "sublabel": "Branch A" },
        { "id": "right", "label": "Right Path", "sublabel": "Branch B" }
      ],
      "edges": [
        { "from": "root", "to": "left" },
        { "from": "root", "to": "right" }
      ]
    },
    {
      "type": "step_timeline",
      "heading": "Step-by-Step Flow",
      "steps": [
        { "title": "First Step", "detail": "What happens first." },
        { "title": "Next Step", "detail": "What happens next." }
      ]
    },
    {
      "type": "comparison_table",
      "heading": "Comparison",
      "headers": ["Aspect", "Option A", "Option B"],
      "rows": [["Key difference", "Detail A", "Detail B"]]
    },
    {
      "type": "quiz_card",
      "heading": "Test Your Understanding",
      "questions": [
        { "question": "Clear question?", "options": ["Choice A", "Choice B", "Choice C"], "correctIndex": 1, "explanation": "Why B is right." }
      ]
    }
  ]
}

${sourceBlock}
`;
}

/**
 * Detects whether the entire pasted text is an Omega Lesson JSON payload
 * (raw JSON object or a single fenced JSON code block with lesson keys).
 * Prevents normal notes containing an example ```json snippet from falsely
 * switching into JSON Import Mode.
 */
export function looksLikeLessonJsonPayload(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  let candidate: string | null = null;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    candidate = trimmed;
  } else {
    const wholeFence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (wholeFence) {
      const inner = wholeFence[1].trim();
      if (inner.startsWith("{") && inner.endsWith("}")) {
        candidate = inner;
      }
    }
  }

  if (!candidate) return false;

  const hasBlocks = /"blocks"\s*:\s*\[/i.test(candidate);
  const hasLessonShape =
    /"(?:title|topic)"\s*:/i.test(candidate) &&
    /"(?:tagline|summary|cards|flashcards|quiz|questions|diagram|flow|steps)"\s*:/i.test(
      candidate
    );

  return hasBlocks || hasLessonShape;
}
