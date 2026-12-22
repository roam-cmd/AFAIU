import { z } from "zod";
import { extractJsonObject, type Concept } from "../schemas/lesson.ts";
import { buildLessonDigest } from "./feynmanEngine.ts";

export const QuizDifficultySchema = z.enum(["easy", "medium", "difficult"]);
export type QuizDifficulty = z.infer<typeof QuizDifficultySchema>;

export const FolderQuizModeSchema = z.enum([
  "easy",
  "medium",
  "difficult",
  "mixed",
]);
export type FolderQuizMode = z.infer<typeof FolderQuizModeSchema>;

export const FolderQuizQuestionSchema = z.object({
  id: z.string().min(1),
  difficulty: QuizDifficultySchema.default("medium"),
  sourceLessonTitle: z.string().min(1),
  sourceLessonSlug: z.string().default(""),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).min(2).max(6),
  correctIndex: z.number().int().min(0),
  explanation: z.string().min(1),
});

export type FolderQuizQuestion = z.infer<typeof FolderQuizQuestionSchema>;

export interface SavedFolderQuiz {
  id: string;
  folderName: string;
  title: string;
  difficultyMode: FolderQuizMode;
  questions: FolderQuizQuestion[];
  lastScore: number | null;
  lastTotal: number | null;
  lastTakenAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  isCustomOverride: boolean;
}

export function clampQuizCount(raw: number): number {
  if (!Number.isFinite(raw)) return 10;
  return Math.max(1, Math.min(50, Math.round(raw)));
}

export function buildFolderQuizDigest(concepts: Concept[]): string {
  const maxTotalChars = 14000;
  const parts: string[] = [];
  let totalChars = 0;

  for (const c of concepts) {
    const terms =
      c.keyTerms && c.keyTerms.length > 0
        ? `Key terms: ${c.keyTerms.join(", ")}\n`
        : "";
    const digest = buildLessonDigest(c);
    const section = `### ${c.title} (slug: ${c.slug})\n${terms}${digest}`;
    if (totalChars + section.length > maxTotalChars && parts.length > 0) {
      parts.push(`...(${concepts.length - parts.length} more lesson(s) omitted for length)`);
      break;
    }
    parts.push(section);
    totalChars += section.length;
  }

  return parts.join("\n\n");
}

function getDifficultyInstruction(mode: FolderQuizMode): string {
  switch (mode) {
    case "easy":
      return `ALL questions must be "easy": core definitions, purpose, direct recognition, and fundamental rules straight from the folder.`;
    case "medium":
      return `ALL questions must be "medium": practical application, trade-offs, comparing two approaches, or spotting common mistakes based on the folder.`;
    case "difficult":
      return `ALL questions must be "difficult": complex multi-step scenarios, edge cases, subtle architectural/debugging trade-offs, and realistic plausible distractors where all options sound smart — strictly grounded in the folder's actual lessons.`;
    case "mixed":
    default:
      return `Balance difficulties smoothly and ORDER THEM from Easy -> Medium -> Difficult (~35% "easy", ~35% "medium", ~30% "difficult"). Make "difficult" questions genuinely complex multi-step scenarios with plausible distractors.`;
  }
}

export function buildFolderQuizPrompt(params: {
  folderName: string;
  concepts: Concept[];
  difficultyMode: FolderQuizMode;
  count: number;
}): string {
  const targetCount = clampQuizCount(params.count);
  const digest = buildFolderQuizDigest(params.concepts);
  const difficultyGuide = getDifficultyInstruction(params.difficultyMode);

  return `Create a smart, accurate multiple-choice practice quiz strictly grounded in the folder "${params.folderName}" below.

QUIZ REQUIREMENTS:
- Generate EXACTLY ${targetCount} multiple-choice questions inside a SINGLE valid JSON object wrapped in a \`\`\`json code block.
- Difficulty mode: "${params.difficultyMode}". ${difficultyGuide}
- Every question MUST have EXACTLY 4 options, 1 unambiguously correct answer ("correctIndex": 0..3), and a crisp "explanation" teaching why the right answer wins and why the tempting wrong options fail.
- Vary the "correctIndex" evenly across 0, 1, 2, and 3 (do not always put the right answer at index 0 or 1).
- Ground every single question and answer ONLY in the lesson material provided below — never invent unrelated facts or contradict the lessons.
- Include the exact "sourceLessonTitle" and "sourceLessonSlug" from the lesson list below.

REQUIRED JSON SHAPE:
{
  "title": "${params.folderName} — ${params.difficultyMode === "mixed" ? "Mixed" : params.difficultyMode[0].toUpperCase() + params.difficultyMode.slice(1)} Quiz",
  "questions": [
    {
      "id": "q1",
      "difficulty": "easy",
      "sourceLessonTitle": "Exact Lesson Title",
      "sourceLessonSlug": "exact-lesson-slug",
      "question": "Clear, specific question?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 2,
      "explanation": "Why Option C is right and why the others fall short."
    }
  ]
}

FOLDER LESSONS ("${params.folderName}"):
${digest}
`;
}

export function parseFolderQuizJson(
  rawText: string,
  fallbackConcepts: Concept[] = []
): { title: string; questions: FolderQuizQuestion[] } {
  const extracted = extractJsonObject(rawText);
  const decoded = JSON.parse(extracted) as {
    title?: unknown;
    questions?: unknown;
  };

  if (!decoded || !Array.isArray(decoded.questions) || decoded.questions.length === 0) {
    throw new Error("Quiz JSON must contain a non-empty \"questions\" array.");
  }

  const slugByTitle = new Map<string, string>();
  for (const c of fallbackConcepts) {
    slugByTitle.set(c.title.trim().toLowerCase(), c.slug);
  }

  const questions: FolderQuizQuestion[] = [];
  for (let i = 0; i < decoded.questions.length; i++) {
    const raw = decoded.questions[i] as Record<string, unknown>;
    if (!raw || typeof raw !== "object") continue;

    const options = Array.isArray(raw.options)
      ? raw.options
          .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
          .map((o) => o.trim())
      : [];
    if (options.length < 2) continue;

    const rawIdx = Number(raw.correctIndex ?? raw.correct_index ?? 0);
    const correctIndex =
      Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length
        ? rawIdx
        : 0;

    const rawDiff =
      typeof raw.difficulty === "string"
        ? raw.difficulty.trim().toLowerCase()
        : "medium";
    const difficulty: QuizDifficulty =
      rawDiff === "easy" || rawDiff === "medium" || rawDiff === "difficult"
        ? rawDiff
        : rawDiff === "hard"
          ? "difficult"
          : "medium";

    const sourceTitle =
      typeof raw.sourceLessonTitle === "string" && raw.sourceLessonTitle.trim()
        ? raw.sourceLessonTitle.trim()
        : fallbackConcepts[0]?.title ?? "Folder Lesson";

    const sourceSlug =
      typeof raw.sourceLessonSlug === "string" && raw.sourceLessonSlug.trim()
        ? raw.sourceLessonSlug.trim()
        : slugByTitle.get(sourceTitle.toLowerCase()) ?? "";

    const parsed = FolderQuizQuestionSchema.safeParse({
      id:
        typeof raw.id === "string" && raw.id.trim()
          ? raw.id.trim()
          : `q-${i + 1}`,
      difficulty,
      sourceLessonTitle: sourceTitle,
      sourceLessonSlug: sourceSlug,
      question: typeof raw.question === "string" ? raw.question.trim() : "",
      options,
      correctIndex,
      explanation:
        typeof raw.explanation === "string" && raw.explanation.trim()
          ? raw.explanation.trim()
          : "Review the source lesson to confirm why this answer is correct.",
    });

    if (parsed.success) {
      questions.push(parsed.data);
    }
  }

  if (questions.length === 0) {
    throw new Error("No valid multiple-choice questions found in the JSON.");
  }

  const title =
    typeof decoded.title === "string" && decoded.title.trim()
      ? decoded.title.trim()
      : "Folder Practice Quiz";

  return { title, questions };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Instant 100% offline fallback quiz built from existing quiz_card /
 * predict_output blocks and sibling-concept distractors inside the folder.
 */
export function buildOfflineFolderQuiz(
  concepts: Concept[],
  difficultyMode: FolderQuizMode,
  count: number
): FolderQuizQuestion[] {
  const target = clampQuizCount(count);
  const easyPool: FolderQuizQuestion[] = [];
  const mediumPool: FolderQuizQuestion[] = [];
  const difficultPool: FolderQuizQuestion[] = [];

  for (const c of concepts) {
    for (let bIdx = 0; bIdx < c.blocks.length; bIdx++) {
      const b = c.blocks[bIdx];
      if (b.type === "quiz_card") {
        for (let qIdx = 0; qIdx < b.questions.length; qIdx++) {
          const q = b.questions[qIdx];
          if (q.options.length < 2) continue;
          const isScenario =
            q.question.length > 90 ||
            /\b(why|scenario|trade-?off|best|avoid|if|when|fail|prevent|cause)\b/i.test(
              q.question
            );
          const item: FolderQuizQuestion = {
            id: `${c.id}-qc-${bIdx}-${qIdx}`,
            difficulty: isScenario ? "difficult" : "medium",
            sourceLessonTitle: c.title,
            sourceLessonSlug: c.slug,
            question: q.question,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation ?? `Based on "${c.title}".`,
          };
          if (isScenario) difficultPool.push(item);
          else mediumPool.push(item);
        }
      } else if (b.type === "predict_output") {
        difficultPool.push({
          id: `${c.id}-po-${bIdx}`,
          difficulty: "difficult",
          sourceLessonTitle: c.title,
          sourceLessonSlug: c.slug,
          question: b.question,
          options: b.options,
          correctIndex: b.correctIndex,
          explanation: b.explanation,
        });
      }
    }
  }

  // Synthesize recognition MCQs using sibling concept taglines in the same folder
  if (concepts.length >= 2) {
    const taglines = concepts.map((c) => ({ title: c.title, tagline: c.tagline }));
    for (const c of concepts) {
      const distractors = shuffle(
        taglines.filter((t) => t.title !== c.title && t.tagline !== c.tagline)
      )
        .slice(0, 3)
        .map((d) => d.tagline);
      if (distractors.length < 2) continue;
      const rawOptions = shuffle([c.tagline, ...distractors]);
      easyPool.push({
        id: `${c.id}-def-easy`,
        difficulty: "easy",
        sourceLessonTitle: c.title,
        sourceLessonSlug: c.slug,
        question: `Which statement best describes "${c.title}"?`,
        options: rawOptions,
        correctIndex: rawOptions.indexOf(c.tagline),
        explanation: `"${c.title}" — ${c.tagline}`,
      });
    }
  }

  if (difficultyMode === "easy") {
    return shuffle([...easyPool, ...mediumPool, ...difficultPool]).slice(0, target);
  }
  if (difficultyMode === "medium") {
    return shuffle([...mediumPool, ...easyPool, ...difficultPool]).slice(0, target);
  }
  if (difficultyMode === "difficult") {
    return shuffle([...difficultPool, ...mediumPool, ...easyPool]).slice(0, target);
  }

  // Mixed: ramp Easy -> Medium -> Difficult
  const ordered = [
    ...shuffle(easyPool),
    ...shuffle(mediumPool),
    ...shuffle(difficultPool),
  ];
  return ordered.slice(0, target);
}
