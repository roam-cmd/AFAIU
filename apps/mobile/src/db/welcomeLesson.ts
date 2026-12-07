import { ConceptSchema, type Concept } from "@/schemas/lesson";

export const WELCOME_SECTION_NAME = "Getting Started";
export const WELCOME_SECTION_DESCRIPTION =
  "A quick 1-minute walkthrough of AFAIU — delete this folder anytime.";

export function buildWelcomeConcept(): Concept {
  const now = new Date().toISOString();
  return ConceptSchema.parse({
    id: "00000000-0000-4000-8000-000000000001",
    slug: "how-afaiu-works",
    title: "How AFAIU Works",
    category: WELCOME_SECTION_NAME,
    tagline:
      "Turn any notes into bite-sized visual lessons, Feynman practice, and spaced repetition.",
    sourceHash: "afaiu-welcome-v1",
    isCustomOverride: false,
    updatedAt: now,
    deletedAt: null,
    blocks: [
      {
        type: "micro_cards",
        heading: "Three Steps to Real Understanding",
        cards: [
          {
            title: "1. Paste Any Notes",
            summary:
              "Tap **+** on the bottom bar to paste study notes, Markdown, or AI replies — works **100% offline** or with your own AI key.",
          },
          {
            title: "2. Practice with Feynman",
            summary:
              "Rebuild the concept flow, explain it in **2–3 plain sentences**, and spot blind spots before they stick.",
          },
          {
            title: "3. Lock It In Over Time",
            summary:
              "Use **Quick Drills**, **Cloze**, **Journey**, and the **Review** dial to bring concepts back right before you forget them.",
          },
        ],
      },
      {
        type: "flow_diagram",
        heading: "The AFAIU Learning Loop",
        caption: "Tap any node or hit Play to trace how raw notes become lasting mastery.",
        nodes: [
          {
            id: "paste",
            title: "Paste Notes",
            detail: "Start from any topic, lecture note, or AI explanation.",
          },
          {
            id: "visual",
            title: "Visual Lesson",
            detail: "Broken into short cards, diagrams, tables, and quizzes.",
          },
          {
            id: "feynman",
            title: "Teach It Simply",
            detail: "Explain it in plain words with zero peeking to expose gaps.",
          },
          {
            id: "mastery",
            title: "Spaced Mastery",
            detail: "Scheduled on the Review Dial and lit up on your Journey map.",
          },
        ],
        edges: [
          { from: "paste", to: "visual" },
          { from: "visual", to: "feynman" },
          { from: "feynman", to: "mastery" },
        ],
      },
      {
        type: "quiz_card",
        heading: "Quick Check",
        questions: [
          {
            question: "What is the fastest way to expose gaps in your understanding?",
            options: [
              "Re-reading the same notes ten times",
              "Explaining the concept simply in your own words without peeking",
              "Highlighting every sentence",
            ],
            correctIndex: 1,
            explanation:
              "The Feynman Technique reveals hidden blind spots immediately when you try to teach a concept simply.",
          },
        ],
      },
    ],
  });
}
