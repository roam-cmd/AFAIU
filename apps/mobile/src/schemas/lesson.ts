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
  keyTerms: z.array(z.string().min(1)).optional(),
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
  keyTerms: z.array(z.string().min(1)).optional(),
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
  let candidate = trimmed;

  if (!isRawJsonObject) {
    // Use O(n) indexOf/lastIndexOf instead of backtracking regexes
    const fenceJsonStart = trimmed.search(/```json\b/i);
    const fenceStart = fenceJsonStart !== -1 ? fenceJsonStart : trimmed.indexOf("```");
    const lastFence = trimmed.lastIndexOf("```");
    if (fenceStart !== -1 && lastFence > fenceStart) {
      const afterFenceLine = trimmed.indexOf("\n", fenceStart);
      const innerStart =
        afterFenceLine !== -1 && afterFenceLine < lastFence
          ? afterFenceLine + 1
          : fenceStart + 3;
      const inner = trimmed.slice(innerStart, lastFence).trim();
      if (inner.includes("{") && inner.includes("}")) {
        candidate = inner;
      }
    }
  }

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
  const blockErrors: string[] = [];

  if (Array.isArray(root.blocks)) {
    for (let i = 0; i < root.blocks.length; i += 1) {
      const item = root.blocks[i];
      const parsedBlock = LessonBlockSchema.safeParse(item);
      if (parsedBlock.success) {
        blocks.push(parsedBlock.data);
        continue;
      }
      const rec = asRecord(item);
      if (!rec) {
        blockErrors.push(`Block #${i + 1} is not a valid object.`);
        continue;
      }
      if (rec.type === "quiz" || rec.question) {
        const quiz = normalizeQuizItem(rec);
        if (quiz) {
          blocks.push(quiz);
          continue;
        }
      }
      // Recover flow_diagram with > 6 nodes by trimming to the first 6 valid nodes
      if (rec.type === "flow_diagram" && Array.isArray(rec.nodes) && rec.nodes.length > 6) {
        const trimmedNodes = rec.nodes.slice(0, 6);
        const validIds = new Set(
          trimmedNodes
            .map((n) => asRecord(n)?.id)
            .filter((id): id is string => typeof id === "string")
        );
        const trimmedEdges = Array.isArray(rec.edges)
          ? rec.edges.filter((e) => {
              const er = asRecord(e);
              return (
                er &&
                typeof er.from === "string" &&
                typeof er.to === "string" &&
                validIds.has(er.from) &&
                validIds.has(er.to)
              );
            })
          : [];
        const retry = LessonBlockSchema.safeParse({
          ...rec,
          nodes: trimmedNodes,
          edges: trimmedEdges.length > 0 ? trimmedEdges : [],
        });
        if (retry.success) {
          blocks.push(retry.data);
          continue;
        }
      }
      const blockType = typeof rec.type === "string" ? rec.type : "unknown";
      const firstIssue = parsedBlock.error.issues[0];
      const field = firstIssue?.path?.length ? `.${firstIssue.path.join(".")}` : "";
      blockErrors.push(
        `Block #${i + 1} ("${blockType}"${field}): ${firstIssue?.message ?? "invalid format"}`
      );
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

  if (blocks.length === 0) {
    const detail =
      blockErrors.length > 0
        ? ` (${blockErrors[0]})`
        : " Make sure the JSON includes at least one valid block in \"blocks\".";
    throw new Error(
      `No valid lesson blocks found in this JSON.${detail} Tip: re-copy the full JSON or tap "Use as Notes".`
    );
  }

  return UserImportConceptSchema.parse({
    title,
    category,
    tagline,
    sectionReason,
    blocks,
  });
}

export type AiConversionMode =
  | "enhance"
  | "concise"
  | "short"
  | "visuals"
  | "practice"
  | "code"
  | "exact";

export interface LessonStylePreset {
  id: AiConversionMode;
  title: string;
  badge: string;
  description: string;
}

export const LESSON_STYLE_PRESETS: LessonStylePreset[] = [
  {
    id: "enhance",
    title: "Full & Thorough",
    badge: "100% COMPLETE",
    description: "Every detail, diagram, example, and quiz.",
  },
  {
    id: "concise",
    title: "Concise",
    badge: "ZERO FLUFF",
    description: "All topics kept in tight 1-line points.",
  },
  {
    id: "short",
    title: "Short Summary",
    badge: "60s TL;DR",
    description: "Top 3–4 takeaways plus 1 quick visual.",
  },
  {
    id: "visuals",
    title: "Visuals-Only",
    badge: "NO PROSE",
    description: "Diagrams, matrices, tables, and grids only.",
  },
  {
    id: "practice",
    title: "Practice & Quiz",
    badge: "80% RECALL",
    description: "1 anchor card plus flashcards, quizzes & sims.",
  },
  {
    id: "code",
    title: "Code Breakdown",
    badge: "LINE BY LINE",
    description: "Explains code snippets or files line by line.",
  },
  {
    id: "exact",
    title: "Keep Exact Words",
    badge: "VERBATIM",
    description: "Preserves original wording without rewriting.",
  },
];

function getModePromptConfig(mode: AiConversionMode): {
  modeInstruction: string;
  completenessRule: string;
  allowedBlocksLine: string;
  blocksSnippet: string;
} {
  switch (mode) {
    case "code":
      return {
        modeInstruction: `CODE BREAKDOWN MODE (LINE-BY-LINE WALKTHROUGH): Explain the provided code snippet or file strictly LINE BY LINE in execution order. For EVERY meaningful line or block, show the exact code line(s), explain what it does in plain English, note inputs/outputs/state changes, and highlight why it is written that way. Never skip lines or hand-wave boilerplate that affects behavior.`,
        completenessRule: `LINE-BY-LINE COMPLETENESS RULE:
- Walk through 100% of the code from top to bottom (imports, setup/config, functions, branches, loops, error handling, return values).
- Group trivial closing braces with their parent block, and give every meaningful line its own clear step inside "step_timeline" (with "codeLabel" as the line range e.g. "Lines 1–3" and "code" containing the exact snippet).
- End with a "callout_card" covering edge cases/gotchas and 1 "predict_output" or "quiz_card" tracing what the code outputs or does.`,
        allowedBlocksLine: `Prioritize "step_timeline" (for the line-by-line walkthrough with exact "code" and "codeLabel"), "micro_cards" (high-level overview, variables/state, key patterns), "callout_card" (edge cases, bugs, performance gotchas), "flow_diagram" (execution/data flow), and "predict_output" or "quiz_card" (code tracing check). Avoid nested double quotes inside "code" strings.`,
        blocksSnippet: `    {
      "type": "micro_cards",
      "heading": "File Overview",
      "cards": [
        { "icon": "code", "badge": "Purpose", "title": "What This Code Does", "summary": "1-2 plain sentences summarizing the whole snippet/file.", "bullets": ["Key input: ...", "Key output/side-effect: ..."] }
      ]
    },
    {
      "type": "step_timeline",
      "heading": "Line-by-Line Walkthrough",
      "intro": "Exact execution order from top to bottom.",
      "steps": [
        { "icon": "file", "title": "Line 1 — Short Label", "codeLabel": "Line 1", "code": "const x = 1;", "detail": "Plain-English explanation of exactly what this line does and why." },
        { "icon": "cpu", "title": "Lines 2–4 — Short Label", "codeLabel": "Lines 2–4", "code": "if (x > 0) return x;", "detail": "What this branch checks, what changes, and what it returns." }
      ]
    },
    {
      "type": "callout_card",
      "heading": "Gotchas & Edge Cases",
      "variant": "warning",
      "body": "Important edge case, error path, or performance note in the code."
    },
    {
      "type": "predict_output",
      "heading": "Trace the Code",
      "command": "fn(sampleInput)",
      "question": "What does this return or do for the input above?",
      "options": ["Result A", "Result B", "Result C"],
      "correctIndex": 0,
      "explanation": "Step-by-step trace confirming the output."
    }`,
      };

    case "concise":
      return {
        modeInstruction: `CONCISE MODE (ALL TOPICS, ZERO FLUFF): Cover 100% of the topics, concepts, edge cases, and examples in the source text, but strip ALL filler, repetition, and wordy phrasing. Use crisp 1-line bullets, punchy summaries (max 1 short sentence per card), and compact visual blocks.`,
        completenessRule: `CONCISENESS RULE:
- Keep EVERY distinct topic/concept from the source, but express each point in the fewest clear words possible.
- Avoid redundant intros, repeated summaries, or multi-sentence paragraphs.`,
        allowedBlocksLine: `Use the most compact matching blocks from: "micro_cards", "visual_compare", "card_grid", "slot_lanes", "cell_matrix", "callout_card", "architecture_card", "step_timeline", "comparison_table", "flow_diagram", "flashcards", "quiz_card", "command_builder", "terminal_sim", "predict_output".`,
        blocksSnippet: `    {
      "type": "micro_cards",
      "heading": "Key Points",
      "cards": [
        { "icon": "zap", "badge": "Core", "title": "Short Title", "summary": "One crisp line.", "bullets": ["Tight fact 1", "Tight fact 2"] }
      ]
    },
    {
      "type": "comparison_table",
      "heading": "Quick Comparison",
      "headers": ["Aspect", "Option A", "Option B"],
      "rows": [["Key diff", "Short A", "Short B"]]
    },
    {
      "type": "callout_card",
      "heading": "Rule of Thumb",
      "variant": "tip",
      "body": "One-sentence takeaway."
    }`,
      };

    case "short":
      return {
        modeInstruction: `SHORT SUMMARY MODE (60-SECOND TL;DR): Distill the source into a fast, high-impact 1-minute cheat sheet. Include ONLY the top 3–4 essential takeaways in 1 compact "micro_cards" block plus 1 clear visual block (e.g., "architecture_card", "flow_diagram", "comparison_table", or "card_grid").`,
        completenessRule: `BREVITY RULE:
- Produce ONLY 2 blocks total (1 compact "micro_cards" with 3–4 short cards + 1 visual block).
- Do NOT include long lists, extra quizzes, or minor edge cases — focus strictly on what someone must remember in 60 seconds.`,
        allowedBlocksLine: `Use 1 "micro_cards" block (3–4 short cards) + 1 visual block from: "flow_diagram", "architecture_card", "visual_compare", "card_grid", "slot_lanes", "cell_matrix", "comparison_table".`,
        blocksSnippet: `    {
      "type": "micro_cards",
      "heading": "TL;DR (Top 3–4 Takeaways)",
      "cards": [
        { "icon": "zap", "title": "Core Idea", "summary": "1 short sentence." },
        { "icon": "layers", "title": "How It Works", "summary": "1 short sentence." },
        { "icon": "check", "title": "Why It Matters", "summary": "1 short sentence." }
      ]
    },
    {
      "type": "architecture_card",
      "heading": "At a Glance",
      "caption": "1-sentence visual summary.",
      "layers": [
        { "nodes": [{ "icon": "git-branch", "title": "Input / Trigger", "subtitle": "Starting point" }] },
        { "connectorLabel": "Produces", "nodes": [{ "icon": "check", "title": "Outcome", "subtitle": "Key result" }] }
      ]
    }`,
      };

    case "visuals":
      return {
        modeInstruction: `VISUALS-ONLY MODE (STRICTLY NO PROSE CARDS): Express 100% of the topic purely through visual blocks and 1-line captions. Do NOT use "micro_cards" or "callout_card" prose paragraphs at all.`,
        completenessRule: `STRICT VISUAL RULE:
- NEVER output "micro_cards" or text-heavy paragraphs.
- Translate EVERY concept, relationship, step, comparison, and sequence into visual blocks ("flow_diagram", "architecture_card", "visual_compare", "cell_matrix", "slot_lanes", "card_grid", "step_timeline", "comparison_table") with crisp 1-line labels and captions.`,
        allowedBlocksLine: `Allowed blocks ONLY: "flow_diagram", "architecture_card", "visual_compare", "cell_matrix", "slot_lanes", "card_grid", "step_timeline", "comparison_table". (DO NOT use "micro_cards", "callout_card", "flashcards", or "quiz_card".)`,
        blocksSnippet: `    {
      "type": "architecture_card",
      "heading": "How the Parts Connect",
      "caption": "1-line caption explaining the structure.",
      "layers": [
        { "nodes": [{ "icon": "git-branch", "title": "Root / Entry", "subtitle": "Top-level item" }] },
        { "connectorLabel": "Splits into", "nodes": [{ "icon": "layers", "title": "Left Branch", "subtitle": "Path A" }, { "icon": "layers", "title": "Right Branch", "subtitle": "Path B" }] }
      ]
    },
    {
      "type": "visual_compare",
      "heading": "Before vs. After",
      "caption": "Visual check of what changes.",
      "panels": [
        {
          "title": "Approach A",
          "badge": "Broad",
          "verdict": "bad",
          "rows": [
            { "icon": "file", "label": "Item 1", "status": "included" },
            { "icon": "lock", "label": "Extra item", "status": "included" }
          ]
        },
        {
          "title": "Approach B",
          "badge": "Focused",
          "verdict": "good",
          "rows": [
            { "icon": "file", "label": "Item 1", "status": "included" },
            { "icon": "lock", "label": "Extra item", "status": "excluded" }
          ]
        }
      ]
    },
    {
      "type": "cell_matrix",
      "heading": "Step-by-Step Grid",
      "badge": "Visual scan",
      "columns": 5,
      "cells": [
        { "label": "1", "state": "scanned" },
        { "label": "2", "state": "scanned" },
        { "label": "3", "state": "match" },
        { "label": "4", "state": "skipped" },
        { "label": "5", "state": "skipped" }
      ],
      "caption": "Inspect items until the match is found.",
      "footerBadge": "3 items checked"
    },
    {
      "type": "comparison_table",
      "heading": "Side-by-Side Matrix",
      "headers": ["Aspect", "Option A", "Option B"],
      "rows": [["Key trait", "Value A", "Value B"]]
    }`,
      };

    case "practice":
      return {
        modeInstruction: `PRACTICE & QUIZ-HEAVY MODE (80% ACTIVE RECALL): Start with EXACTLY 1 compact anchor "micro_cards" block (1–2 short cards summarizing the core mental model), then make ~80% of the lesson interactive recall blocks: rich "flashcards", a multi-question "quiz_card" (4–6 varied questions covering definitions, scenarios, and pitfalls), plus "command_builder" / "predict_output" / "terminal_sim" whenever commands, syntax, or code appear in the topic.`,
        completenessRule: `ACTIVE RECALL RULE:
- Include only 1 short anchor "micro_cards" block (no long lecture cards).
- Put the majority of the concepts into "flashcards" (4–6 cards) and "quiz_card" (4–6 questions with clear explanations).
- Whenever CLI commands, formulas, or code snippets apply, add "command_builder", "predict_output", or "terminal_sim".`,
        allowedBlocksLine: `Use 1 short "micro_cards" anchor block + interactive recall blocks from: "flashcards", "quiz_card", "command_builder", "predict_output", "terminal_sim".`,
        blocksSnippet: `    {
      "type": "micro_cards",
      "heading": "Quick Anchor",
      "cards": [
        { "icon": "layers", "badge": "Overview", "title": "Core Mental Model", "summary": "1–2 crisp sentences before jumping into active recall." }
      ]
    },
    {
      "type": "flashcards",
      "heading": "Recall Deck",
      "cards": [
        { "front": "What is the key role of X?", "back": "Crisp direct answer." },
        { "front": "When would you avoid Y?", "back": "Concise scenario answer." }
      ]
    },
    {
      "type": "quiz_card",
      "heading": "Scenario & Recall Quiz",
      "questions": [
        { "question": "Which option best handles scenario A?", "options": ["Choice A", "Choice B", "Choice C"], "correctIndex": 1, "explanation": "Why B is right." },
        { "question": "What common mistake should you avoid?", "options": ["Mistake 1", "Correct practice", "Mistake 2"], "correctIndex": 1, "explanation": "Why option 2 is safer." }
      ]
    }`,
      };

    case "exact":
      return {
        modeInstruction: `STRICT FIDELITY MODE (100% COMPLETE): Preserve 100% of the user's exact wording, explanations, examples, code snippets, numbers, edge cases, and quiz questions verbatim. Do NOT summarize away, rewrite, or omit ANY details—split long sections across multiple cards and blocks so nothing is lost.`,
        completenessRule: `CRITICAL COMPLETENESS RULE:
- Do NOT leave out, paraphrase, or compress ANY part of the source text.
- If the explanation has many details, add more cards in "micro_cards" or more blocks in "blocks" rather than shortening the content.`,
        allowedBlocksLine: `Use the richest matching blocks from: "micro_cards", "visual_compare", "card_grid", "slot_lanes", "cell_matrix", "callout_card", "architecture_card", "step_timeline", "comparison_table", "flow_diagram", "flashcards", "quiz_card", "command_builder", "terminal_sim", "predict_output".`,
        blocksSnippet: `    {
      "type": "micro_cards",
      "heading": "Core Breakdown",
      "cards": [
        { "icon": "layers", "badge": "Exact", "title": "Section Title", "summary": "Verbatim 1–2 sentences from the source.", "bullets": ["Exact point 1", "Exact point 2"] }
      ]
    },
    {
      "type": "callout_card",
      "heading": "Key Note",
      "variant": "note",
      "body": "Exact caveat or takeaway from the source."
    }`,
      };

    case "enhance":
    default:
      return {
        modeInstruction: `AI ENHANCE MODE (100% COMPLETE): Include EVERYTHING from the notes/explanation above — every section, sub-point, example, code snippet, edge case, warning, and takeaway. Do NOT summarize away, condense, or drop details; instead, split rich explanations across MORE cards and matching visual blocks so every detail stays scannable, and add helpful mental models, diagrams, and quizzes.`,
        completenessRule: `CRITICAL COMPLETENESS RULE:
- Do NOT leave out or compress parts of the explanation. Every point, example, step, comparison, and caveat in the source text must appear in the JSON.
- If the explanation has many details, add more cards in "micro_cards" or more blocks in "blocks" rather than shortening the content.`,
        allowedBlocksLine: `Use the richest matching blocks from: "micro_cards", "visual_compare", "card_grid", "slot_lanes", "cell_matrix", "callout_card", "architecture_card", "step_timeline", "comparison_table", "flow_diagram", "flashcards", "quiz_card", "command_builder", "terminal_sim", "predict_output".`,
        blocksSnippet: `    {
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
    }`,
      };
  }
}

export function buildLessonPromptTemplate(
  existingSections: string[],
  mode: AiConversionMode = "enhance",
  rawNotes?: string
): string {
  const sectionLine =
    existingSections.length > 0
      ? `Existing sections: ${JSON.stringify(existingSections)}. Pick the best matching existing section for "category", OR suggest a concise new section name if none fit.`
      : `Choose a concise section name for "category" (e.g. "Biology", "History", "Finance", "Software").`;

  const { modeInstruction, completenessRule, allowedBlocksLine, blocksSnippet } =
    getModePromptConfig(mode);

  const trimmedNotes = rawNotes?.trim() ?? "";
  const sourceBlock = trimmedNotes
    ? `SOURCE NOTES TO CONVERT:\n${trimmedNotes}`
    : `SOURCE TO CONVERT:\n- If notes or text are provided below this instruction, convert that text.\n- If nothing is provided below this instruction, convert YOUR PREVIOUS EXPLANATION / RESPONSE above in this conversation (do NOT ask me to paste notes).`;

  return `Convert the source explanation/notes into a SINGLE valid JSON object wrapped inside a \`\`\`json code block (important: MUST be inside a \`\`\`json code block so the Copy button works cleanly; avoid nested double quotes inside "code" strings).

${modeInstruction}

${completenessRule}

${sectionLine}

${allowedBlocksLine}
- Inline formatting inside summaries, bullets, details, and callouts: **bold**, *italic*, ~~strikethrough~~, \`inline code\`, and <kbd>Key</kbd> keycaps.
- Optional "icon" on micro_cards, visual_compare rows, architecture_card nodes, flow_diagram nodes, and step_timeline steps: pick from ["monitor","server","database","shield","lock","key","cloud","terminal","box","cart","wallet","tag","refresh","git-branch","layers","cpu","globe","file","check","zap","clock","bell","users","code"].
- Optional "badge" on micro_cards (e.g. "Recommended", "Pitfall", "Fast") and optional "checklist" ([{ "icon", "label", "status": "included"|"excluded"|"neutral" }]) or "diff" (["- old line", "+ new line"]).

Required JSON shape:
{
  "title": "Short Concept Title",
  "category": "Section Name",
  "tagline": "One crisp sentence (max 14 words).",
  "sectionReason": "Why this belongs in the chosen or newly suggested section.",
  "keyTerms": ["real concept term 1", "real concept term 2", "real concept term 3"],
  "blocks": [
${blocksSnippet}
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
export const UserImportSeriesSchema = z.object({
  seriesTitle: z.string().min(1),
  category: z.string().min(1),
  sectionReason: z.string().optional(),
  lessons: z.array(UserImportConceptSchema).min(2).max(15),
});

export type SeriesPartCount = "auto" | 3 | 4 | 5 | 6 | 7 | 8;
export type UserImportSeries = z.infer<typeof UserImportSeriesSchema>;

const EXISTING_PART_PREFIX_RE =
  /^\s*(?:part|pt\.?)\s*\d+(?:\s*(?:\/|of)\s*\d+)?\s*(?:[·:\-–—]|$)\s*/i;

export function stripExistingPartPrefix(title: string): string {
  const cleaned = title.replace(EXISTING_PART_PREFIX_RE, "").trim();
  return cleaned || title.trim();
}

export function formatSeriesPartTitle(
  title: string,
  partIndexZeroBased: number,
  totalParts: number
): string {
  const base = stripExistingPartPrefix(title);
  if (totalParts <= 1) return base;
  return `Part ${partIndexZeroBased + 1}/${totalParts} · ${base}`;
}

export function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {}
  }

  let candidate = trimmed;
  const fenceJsonStart = trimmed.search(/```json\b/i);
  const fenceStart = fenceJsonStart !== -1 ? fenceJsonStart : trimmed.indexOf("```");
  const lastFence = trimmed.lastIndexOf("```");
  if (fenceStart !== -1 && lastFence > fenceStart) {
    const afterFenceLine = trimmed.indexOf("\n", fenceStart);
    const innerStart =
      afterFenceLine !== -1 && afterFenceLine < lastFence
        ? afterFenceLine + 1
        : fenceStart + 3;
    const inner = trimmed.slice(innerStart, lastFence).trim();
    if (
      (inner.includes("{") && inner.includes("}")) ||
      (inner.includes("[") && inner.includes("]"))
    ) {
      candidate = inner;
    }
  }

  const firstObj = candidate.indexOf("{");
  const lastObj = candidate.lastIndexOf("}");
  const firstArr = candidate.indexOf("[");
  const lastArr = candidate.lastIndexOf("]");

  const hasArr = firstArr !== -1 && lastArr > firstArr;
  const hasObj = firstObj !== -1 && lastObj > firstObj;
  const pickArr = hasArr && (!hasObj || firstArr < firstObj);

  if (!hasArr && !hasObj) {
    throw new Error(
      "No JSON object or array found. Copy the ```json code block reply and try again."
    );
  }

  const sliced = pickArr
    ? candidate.slice(firstArr, lastArr + 1)
    : candidate.slice(firstObj, lastObj + 1);

  try {
    JSON.parse(sliced);
    return sliced;
  } catch {
    const cleaned = sliced
      .replace(/\\\\"/g, '\\"')
      .replace(/\\([^"\\/bfnrtu])/g, "$1")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");
    JSON.parse(cleaned);
    return cleaned;
  }
}

export function normalizeFlexibleSeriesJson(decoded: unknown): UserImportSeries {
  if (Array.isArray(decoded)) {
    const lessons = decoded.map((item) => normalizeFlexibleLessonJson(item));
    if (lessons.length < 2) {
      throw new Error("A lesson series needs at least 2 lesson parts.");
    }
    const baseTitle = stripExistingPartPrefix(lessons[0].title);
    const category = lessons[0].category || "General";
    return UserImportSeriesSchema.parse({
      seriesTitle: baseTitle,
      category,
      lessons: lessons.slice(0, 15).map((l) => ({
        ...l,
        category: l.category || category,
      })),
    });
  }

  const root = asRecord(decoded);
  if (!root) {
    throw new Error("Expected a JSON object or array describing a lesson series.");
  }

  const rawList = Array.isArray(root.lessons)
    ? root.lessons
    : Array.isArray(root.parts)
      ? root.parts
      : null;

  if (!rawList || rawList.length < 2) {
    throw new Error('Series JSON must include a "lessons" array with at least 2 parts.');
  }

  const seriesCategory =
    asString(root.category) ??
    asString(root.section) ??
    asString(root.tier) ??
    "General";

  const lessons = rawList.slice(0, 15).map((item) => {
    const normalized = normalizeFlexibleLessonJson(item);
    return {
      ...normalized,
      category:
        normalized.category && normalized.category !== "General"
          ? normalized.category
          : seriesCategory,
    };
  });

  const seriesTitle =
    asString(root.seriesTitle) ??
    asString(root.title) ??
    asString(root.topic) ??
    stripExistingPartPrefix(lessons[0].title);

  return UserImportSeriesSchema.parse({
    seriesTitle,
    category: seriesCategory,
    sectionReason: asString(root.sectionReason),
    lessons,
  });
}

export function buildLessonSeriesPromptTemplate(
  existingSections: string[],
  mode: AiConversionMode = "enhance",
  partCount: SeriesPartCount = "auto",
  rawNotes?: string
): string {
  const sectionLine =
    existingSections.length > 0
      ? `Existing sections: ${JSON.stringify(existingSections)}. Pick the best matching existing section for "category", OR suggest a concise new section name (e.g. the series topic name) if none fit.`
      : `Choose a concise section name for "category" (e.g. the series topic name).`;

  const countInstruction =
    partCount === "auto"
      ? `Choose the ideal number of parts (between 2 and 10) so EACH lesson teaches ONE crisp, Feynman-sized mental model a student can explain back in 2–3 sentences.`
      : `Break the material into EXACTLY ${partCount} progressive parts so EACH lesson teaches ONE crisp, Feynman-sized mental model a student can explain back in 2–3 sentences.`;

  const { modeInstruction, completenessRule, allowedBlocksLine, blocksSnippet } =
    getModePromptConfig(mode);

  const trimmedNotes = rawNotes?.trim() ?? "";
  const sourceBlock = trimmedNotes
    ? `SOURCE NOTES TO SPLIT INTO A SERIES:\n${trimmedNotes}`
    : `SOURCE TO SPLIT INTO A SERIES:\n- If notes or text are provided below this instruction, split that text.\n- If nothing is provided below this instruction, split YOUR PREVIOUS EXPLANATION / RESPONSE above in this conversation (do NOT ask me to paste notes).`;

  return `Split the giant concept/notes below into a progressive multi-part lesson SERIES and return ONLY a SINGLE valid JSON object wrapped inside a \`\`\`json code block (no prose outside the code block; avoid nested double quotes inside "code" strings).

SERIES SPLITTING RULES:
- ${countInstruction}
- Order parts logically from foundation → mechanism → practical application / edge cases (Part 1 → Part 2 → Part 3...).
- Preserve 100% of the important details across the combined series — split across parts instead of summarizing away content.
- Keep each lesson's "title" concise (do NOT worry about adding "Part 1/N" prefixes — the app adds them automatically).

STYLE MODE FOR EVERY PART:
${modeInstruction}

${completenessRule}

${sectionLine}

${allowedBlocksLine}
- Inline formatting inside summaries, bullets, details, and callouts: **bold**, *italic*, ~~strikethrough~~, \`inline code\`, and <kbd>Key</kbd> keycaps.

Required SERIES JSON shape:
{
  "seriesTitle": "Overall Big Topic Name",
  "category": "Section Name",
  "sectionReason": "Why these parts belong together in this section.",
  "lessons": [
    {
      "title": "Focused Sub-Concept Title",
      "category": "Section Name",
      "tagline": "One crisp sentence (max 14 words).",
      "keyTerms": ["term 1", "term 2"],
      "blocks": [
${blocksSnippet}
      ]
    }
  ]
}

${sourceBlock}
`;
}

export function looksLikeLessonSeriesJsonPayload(text: string): boolean {
  const trimmed = text.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!trimmed) return false;

  let candidate: string | null = null;
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    candidate = trimmed;
  } else {
    const fenceJsonIdx = trimmed.search(/```json\b/i);
    const openIdx =
      fenceJsonIdx !== -1
        ? fenceJsonIdx
        : trimmed.startsWith("```")
          ? 0
          : -1;
    const closeIdx = trimmed.lastIndexOf("```");
    if (openIdx !== -1 && closeIdx > openIdx) {
      const nl = trimmed.indexOf("\n", openIdx);
      const innerStart = nl !== -1 && nl < closeIdx ? nl + 1 : openIdx + 3;
      const inner = trimmed.slice(innerStart, closeIdx).trim();
      if (
        (inner.startsWith("{") && inner.endsWith("}")) ||
        (inner.startsWith("[") && inner.endsWith("]"))
      ) {
        candidate = inner;
      }
    }
    if (!candidate) {
      const firstBrace = trimmed.indexOf("{");
      const lastBrace = trimmed.lastIndexOf("}");
      const firstArr = trimmed.indexOf("[");
      const lastArr = trimmed.lastIndexOf("]");
      if (
        firstBrace !== -1 &&
        lastBrace > firstBrace &&
        /\\?"(?:lessons|parts)\\?"\s*:\s*\[/i.test(trimmed)
      ) {
        candidate = trimmed.slice(firstBrace, lastBrace + 1);
      } else if (
        firstArr !== -1 &&
        lastArr > firstArr &&
        (lastArr - firstArr >= trimmed.length * 0.5 || firstArr <= 240)
      ) {
        candidate = trimmed.slice(firstArr, lastArr + 1);
      }
    }
  }

  if (!candidate) return false;

  const hasSeriesKey =
    /\\?"(?:lessons|parts)\\?"\s*:\s*\[/i.test(candidate) &&
    /\\?"blocks\\?"\s*:\s*\[/i.test(candidate);
  const blockMatches = candidate.match(/\\?"blocks\\?"\s*:\s*\[/gi);
  const isArrayOfLessons =
    candidate.startsWith("[") &&
    blockMatches !== null &&
    blockMatches.length >= 2;

  return hasSeriesKey || isArrayOfLessons;
}

export interface JsonDetectionDiagnosis {
  kind: "truncated" | "syntax" | "missing_schema" | "plain_notes";
  reason: string;
  action: string;
}

export function diagnoseNonLessonJson(text: string): JsonDetectionDiagnosis {
  const trimmed = text.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!trimmed) {
    return {
      kind: "plain_notes",
      reason: "Empty input.",
      action: "Paste study notes or a lesson JSON.",
    };
  }

  const looksJsonShaped =
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    /```json\b/i.test(trimmed) ||
    /\\?"(?:blocks|lessons|parts|seriesTitle)\\?"\s*:/.test(trimmed);

  if (!looksJsonShaped) {
    return {
      kind: "plain_notes",
      reason: "Treated as plain notes (no lesson JSON structure found).",
      action:
        "Pick a style below and tap Copy Prompt to convert with AI, or tap Save Offline.",
    };
  }

  const rawOpenBraces = (trimmed.match(/\{/g) || []).length;
  const rawCloseBraces = (trimmed.match(/\}/g) || []).length;
  const rawOpenBrackets = (trimmed.match(/\[/g) || []).length;
  const rawCloseBrackets = (trimmed.match(/\]/g) || []).length;

  const isTruncated =
    rawOpenBraces > rawCloseBraces ||
    rawOpenBrackets > rawCloseBrackets ||
    ((trimmed.startsWith("{") || trimmed.startsWith("[")) &&
      !trimmed.endsWith("}") &&
      !trimmed.endsWith("]"));

  if (isTruncated) {
    return {
      kind: "truncated",
      reason:
        "Looks like cut-off JSON — the closing } or ] is missing (common on Samsung/Android keyboard paste bars with long series JSON).",
      action:
        "Clear the box, then tap the top Paste button (or the clipboard banner) instead of the keyboard bar, or re-copy the complete JSON block.",
    };
  }

  let candidate = trimmed;
  try {
    candidate = extractJsonPayload(trimmed);
  } catch {
    return {
      kind: "syntax",
      reason:
        "Looks like lesson JSON, but it has a syntax error (such as a trailing comma, missing quote, smart quote, or extra text inside the block).",
      action:
        "Re-copy only the JSON code block from your AI chat, or tap Use as JSON to preview the exact parse error.",
    };
  }

  try {
    const parsed: unknown = JSON.parse(candidate);
    if (Array.isArray(parsed)) {
      return {
        kind: "missing_schema",
        reason:
          'Valid JSON array, but it needs at least 2 lesson objects with a "blocks" array to import as a series.',
        action:
          "Make sure you copied the JSON generated by this app's Lesson Prompt, or tap Use as Notes to save it as plain text.",
      };
    }
    if (parsed && typeof parsed === "object") {
      return {
        kind: "missing_schema",
        reason:
          'Valid JSON, but it is missing a lesson "blocks" array (or a "lessons" array for a multi-part series).',
        action:
          "Regenerate using this app's Copy Prompt button, or tap Use as Notes to convert it.",
      };
    }
  } catch {
    return {
      kind: "syntax",
      reason:
        "Looks like lesson JSON, but it has a syntax error (such as a trailing comma, missing quote, smart quote, or extra text inside the block).",
      action:
        "Re-copy only the JSON code block from your AI chat, or tap Use as JSON to preview the exact parse error.",
    };
  }

  return {
    kind: "plain_notes",
    reason: "Treated as plain notes (not a recognized lesson JSON format).",
    action:
      "Pick a style below to copy an AI prompt, or tap Save Offline.",
  };
}

export function looksLikeLessonJsonPayload(text: string): boolean {
  // Strip invisible BOM / zero-width chars often added by mobile Copy buttons
  const trimmed = text.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!trimmed) return false;

  let candidate: string | null = null;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    candidate = trimmed;
  } else {
    // Handle fenced JSON even when inner code blocks contain ``` or an intro precedes the fence
    const fenceJsonIdx = trimmed.search(/```json\b/i);
    const openIdx =
      fenceJsonIdx !== -1
        ? fenceJsonIdx
        : trimmed.startsWith("```")
          ? 0
          : -1;
    const closeIdx = trimmed.lastIndexOf("```");
    if (openIdx !== -1 && closeIdx > openIdx) {
      const nl = trimmed.indexOf("\n", openIdx);
      const innerStart = nl !== -1 && nl < closeIdx ? nl + 1 : openIdx + 3;
      const inner = trimmed.slice(innerStart, closeIdx).trim();
      if (inner.startsWith("{") && inner.endsWith("}")) {
        candidate = inner;
      }
    }
    // Also detect raw lesson JSON pasted with "json\n", intro prose, or trailing text
    if (!candidate) {
      const firstBrace = trimmed.indexOf("{");
      const lastBrace = trimmed.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        const sliced = trimmed.slice(firstBrace, lastBrace + 1);
        const dominatesInput = sliced.length >= trimmed.length * 0.5;
        const shortPrefix = firstBrace <= 320;
        const hasBlocksKey = /\\?"blocks\\?"\s*:\s*\[/i.test(sliced);
        if (hasBlocksKey && (dominatesInput || shortPrefix)) {
          candidate = sliced;
        }
      }
    }
  }

  if (!candidate) return false;

  const hasBlocks = /\\?"blocks\\?"\s*:\s*\[/i.test(candidate);
  const hasLessonShape =
    /\\?"(?:title|topic)\\?"\s*:/i.test(candidate) &&
    /\\?"(?:tagline|summary|cards|flashcards|quiz|questions|diagram|flow|steps)\\?"\s*:/i.test(
      candidate
    );

  return hasBlocks || hasLessonShape;
}
