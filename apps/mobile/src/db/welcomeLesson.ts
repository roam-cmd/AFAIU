import type { Concept } from "../schemas/lesson";

export const WELCOME_SECTION_NAME = "Getting Started";
export const WELCOME_SECTION_DESCRIPTION =
  "A quick 1-minute walkthrough of AFAIU — delete this folder anytime.";

export function buildWelcomeConcept(): Concept {
  const now = new Date().toISOString();
  return {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "how-afaiu-works",
    title: "How AFAIU Works",
    category: WELCOME_SECTION_NAME,
    tagline:
      "Turn any notes into visual lessons, edit & connect them, practice with Feynman history, and track spaced reviews.",
    sourceHash: "afaiu-welcome-v2",
    sortOrder: 0,
    isCustomOverride: false,
    updatedAt: now,
    deletedAt: null,
    blocks: [
      {
        type: "micro_cards",
        heading: "What You Can Do in AFAIU",
        cards: [
          {
            title: "1. Paste, Pick Folder & Edit Anytime",
            summary:
              "Tap **+** to paste notes, Markdown, or JSON and pick the exact **Folder** (or **Auto**). Tap **Edit** inside any lesson to tweak blocks visually, edit Raw JSON, or **Refine with AI**.",
          },
          {
            title: "2. Practice with Feynman & History",
            summary:
              "Rebuild the flow, explain it in **2–3 plain sentences**, and get an instant **AI Gap Spotter (1–5)** + offline score. Every attempt saves to your **React Flow History** with dates & ratings.",
          },
          {
            title: "3. Connect Lessons & Order Folders",
            summary:
              "Wire **Prerequisite → This**, **This → Next**, or **Related** links inside any lesson — they lock straight onto your **Journey** graph. Inside folders, filter (**Unread / Due**) or set a **Custom** order.",
          },
          {
            title: "4. Spaced Reviews & Calendar Heatmap",
            summary:
              "Rating any review (**Forgot / Shaky / Nailed It**) marks the lesson Read and schedules your next review. Open the **Review** tab for the **Date Dial**, **All Schedules** monochrome calendar, and **Android Due-Day Alerts** in Settings.",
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
            label: "Paste & Organize",
            sublabel: "Import notes or JSON into any folder; edit or link lessons anytime.",
          },
          {
            id: "visual",
            label: "Visual Lesson",
            sublabel: "Short cards, React Flow diagrams, tables, terminal sims, and quizzes.",
          },
          {
            id: "feynman",
            label: "Teach & Track History",
            sublabel: "Explain simply without peeking, spot AI gaps, and log your clarity score.",
          },
          {
            id: "mastery",
            label: "Calendar & Journey",
            sublabel: "Auto-marks Read, shades your All Schedules calendar, and lights up Journey.",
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
            question: "What happens when you rate a lesson in Feynman Mode (even 'Forgot')?",
            options: [
              "Nothing is saved until you tap Complete manually",
              "It logs your explanation history, marks the lesson Read, and schedules your next Spaced Repetition date",
              "It deletes the lesson from your folder",
            ],
            correctIndex: 1,
            explanation:
              "Every spaced-repetition rating logs your attempt in Feynman History, marks the lesson Read, and schedules the next review ('Forgot' is due tomorrow).",
          },
          {
            question: "How do manual Connected Lessons interact with your Journey map?",
            options: [
              "They stay locked onto the Journey React Flow graph and animate when you tap a node",
              "They only work when connected to Wi-Fi",
              "They erase AI-generated connections",
            ],
            correctIndex: 0,
            explanation:
              "Prerequisite, Next Lesson, and Related links you add inside any lesson sync directly onto Journey as locked priority edges.",
          },
        ],
      },
    ],
  };
}
