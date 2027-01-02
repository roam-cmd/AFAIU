import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ConceptLinkSchema,
  ConceptSchema,
  ConceptSeedPackSchema,
  FeynmanAttemptSchema,
  UserImportConceptSchema,
  buildLessonPromptTemplate,
  buildLessonSeriesPromptTemplate,
  diagnoseNonLessonJson,
  extractJsonObject,
  extractJsonPayload,
  formatSeriesPartTitle,
  looksLikeLessonJsonPayload,
  looksLikeLessonSeriesJsonPayload,
  normalizeFlexibleLessonJson,
  normalizeFlexibleSeriesJson,
  parseStoredLessonBlocks,
  stripExistingPartPrefix,
} from "../schemas/lesson.ts";
import { buildProviderFallbackOrder } from "../services/aiProviderOrder.ts";
import {
  buildClozeCards,
  buildInterleavedDrill,
  countAvailableClozeItems,
  countAvailableDrillItems,
} from "../services/practiceEngine.ts";
import {
  buildOfflineJourneyEdges,
  mergePinnedAndAutoJourneyEdges,
  pickDefaultJourneyFolder,
  sanitizeJourneyEdges,
} from "../services/journeyGraph.ts";
import { evaluatePasswordStrength } from "../services/passwordPolicy.ts";
import { resolveTopicIconKey } from "../components/visuals/topicIconKey.ts";
import { buildWelcomeConcept } from "../db/welcomeLesson.ts";
import {
  buildFolderScopeOptions,
  formatFolderPath,
  getSubfoldersForParent,
  groupFoldersForRoot,
  makeParentScopeValue,
  matchesFolderScope,
  parseFolderPath,
} from "../services/folderPaths.ts";
import {
  parseQuickMarkdownToConcept,
  slugify,
  splitExistingConceptOffline,
  splitMarkdownIntoConceptSeries,
} from "../services/markdownParser.ts";
import {
  buildSmartLayers,
  computeCanvasLayout,
  filterLayoutViewport,
} from "../components/visuals/flowLayout.ts";
import {
  buildFolderQuizPrompt,
  buildOfflineFolderQuiz,
  clampQuizCount,
  parseFolderQuizJson,
} from "../services/folderQuizService.ts";
import {
  DEFAULT_POMODORO_CONFIG,
  ClockSessionSchema,
} from "../schemas/clock.ts";
import {
  computeClockAnalytics,
  computeElapsedMs,
  computeRemainingMs,
  formatClockMs,
  formatStudyDuration,
  getNextPomodoroPhase,
  isCountdownComplete,
  resolveDisplayTaskTitle,
  splitElapsedByLocalDay,
} from "../services/clockEngine.ts";
import {
  createHomeEntry,
  createTabEntry,
  patchTopNavEntry,
  popNavEntry,
  pushNavEntry,
  replaceTopNavEntry,
  stripDeletedLessonEntries,
} from "../services/navStack.ts";
import {
  AI_REVIEW_SKIPPED_MARKER,
  buildAdaptiveWarmUp,
  buildLessonDigest,
  buildReviewNotificationCopy,
  calculateNextReview,
  classifyAiNetworkError,
  evaluateOfflineFeynman,
  extractBuildingBlocks,
  extractKeyConcepts,
  formatMissedRolloverLabel,
  getOverdueDays,
  isAttemptAiSkipped,
  isAttemptPendingAiReview,
  isReviewDue,
  parseFeynmanDraft,
  serializeFeynmanDraft,
  shuffleBuildingBlocks,
  sortDueConceptsOldestFirst,
  summarizeMissedRollover,
} from "../services/feynmanEngine.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.resolve(__dirname, "../../assets/seed/concepts.json");

test("bundled seed pack strictly conforms to ConceptSeedPackSchema and internal invariants", () => {
  const raw = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const concepts = ConceptSeedPackSchema.parse(raw);

  assert.ok(concepts.length >= 13, "expected all 13 Tier 1 concepts");

  const slugs = new Set<string>();
  for (const concept of concepts) {
    assert.ok(!slugs.has(concept.slug), `duplicate slug: ${concept.slug}`);
    slugs.add(concept.slug);

    for (const block of concept.blocks) {
      if (block.type === "flow_diagram") {
        const nodeIds = new Set(block.nodes.map((n) => n.id));
        for (const edge of block.edges) {
          assert.ok(nodeIds.has(edge.from), `missing edge.from: ${edge.from}`);
          assert.ok(nodeIds.has(edge.to), `missing edge.to: ${edge.to}`);
        }
      }
      if (block.type === "predict_output") {
        assert.ok(
          block.correctIndex >= 0 && block.correctIndex < block.options.length,
          `invalid correctIndex in ${concept.slug}`
        );
      }
    }
  }
});

test("extractJsonObject unwraps markdown json fences, unescapes ChatGPT \\[ \\] brackets, and rejects plain Markdown", () => {
  const fenced = 'Here is your lesson:\n```json\n{"title":"Cloud","category":"Cloud","tagline":"Servers on demand.","blocks":[]}\n```';
  const extracted = extractJsonObject(fenced);
  assert.equal(JSON.parse(extracted).title, "Cloud");

  const chatGptEscaped =
    '{"title":"Cloud","category":"Tier 2","tagline":"Cloud basics.","blocks":\\[ { "type": "step_timeline", "heading": "Flow", "steps": \\[ { "title": "Req", "detail": "Sends GET" }, { "title": "Res", "detail": "Returns JSON", "code": "{ \\\\"id\\\\": 1, \\\\"name\\\\": \\\\"Keyboard\\\\" }" } \\] } \\]}';
  const cleaned = extractJsonObject(chatGptEscaped);
  const parsedEscaped = UserImportConceptSchema.parse(JSON.parse(cleaned));
  assert.equal(parsedEscaped.title, "Cloud");
  assert.equal(parsedEscaped.blocks[0].type, "step_timeline");

  assert.throws(
    () => extractJsonObject("# What is the Cloud?\n![img](https://images.openai.com/x)"),
    /No JSON object found/
  );
});

test("buildLessonPromptTemplate includes user sections and supports enhance vs exact modes", () => {
  const enhancePrompt = buildLessonPromptTemplate(["Tier 1 · Linux", "Cloud Computing"], "enhance");
  assert.ok(enhancePrompt.includes("Tier 1 · Linux"));
  assert.ok(enhancePrompt.includes("Cloud Computing"));
  assert.ok(enhancePrompt.includes("AI ENHANCE MODE"));

  const exactPrompt = buildLessonPromptTemplate(["Tier 1 · Linux"], "exact");
  assert.ok(exactPrompt.includes("STRICT FIDELITY MODE"));
  assert.ok(exactPrompt.includes("YOUR PREVIOUS EXPLANATION"));
  assert.ok(!exactPrompt.includes("My notes:"));

  const withNotesPrompt = buildLessonPromptTemplate(["General"], "enhance", "TCP uses a 3-way handshake.");
  assert.ok(withNotesPrompt.includes("SOURCE NOTES TO CONVERT:"));
  assert.ok(withNotesPrompt.includes("TCP uses a 3-way handshake."));

  const concisePrompt = buildLessonPromptTemplate(["General"], "concise");
  assert.ok(concisePrompt.includes("CONCISE MODE"));

  const shortPrompt = buildLessonPromptTemplate(["General"], "short");
  assert.ok(shortPrompt.includes("SHORT SUMMARY MODE"));

  const visualsPrompt = buildLessonPromptTemplate(["General"], "visuals");
  assert.ok(visualsPrompt.includes("VISUALS-ONLY MODE"));
  assert.ok(visualsPrompt.includes('NEVER output "micro_cards"'));

  const practicePrompt = buildLessonPromptTemplate(["General"], "practice");
  assert.ok(practicePrompt.includes("PRACTICE & QUIZ-HEAVY MODE"));
});

test("UserImportConceptSchema rejects malformed payloads", () => {
  const result = UserImportConceptSchema.safeParse({
    title: "Broken Concept",
    tagline: "Missing blocks",
    blocks: [],
  });
  assert.equal(result.success, false);
});

test("parseQuickMarkdownToConcept converts ChatGPT markdown with images & headings cleanly", () => {
  const chatGptReply = `# What is the Cloud?
![diagram](https://images.openai.com/static-rsc-4/example)
## Core Idea
The cloud is simply someone else's computers rented on demand over the internet.
- Pay only for what you use instead of buying physical servers.`;

  const parsed = parseQuickMarkdownToConcept("", "Cloud Computing", chatGptReply);
  const validated = UserImportConceptSchema.parse(parsed);
  assert.equal(validated.title, "What is the Cloud?");
  assert.equal(validated.category, "Cloud Computing");
  assert.equal(validated.slug, slugify("What is the Cloud?"));
  assert.equal(validated.blocks[0].type, "micro_cards");
  if (validated.blocks[0].type === "micro_cards") {
    assert.ok(
      validated.blocks[0].cards.every((c) => !c.summary.includes("images.openai.com"))
    );
  }
});

test("parseQuickMarkdownToConcept converts command -> effect notes into cards and command_builder", () => {
  const parsed = parseQuickMarkdownToConcept(
    "tmux Basics",
    "Linux",
    "- `tmux new -s dev` -> Creates a named tmux session\n- `tmux attach -t dev` -> Reattaches to dev"
  );

  const validated = UserImportConceptSchema.parse(parsed);
  assert.equal(validated.slug, slugify("tmux Basics"));
  assert.equal(validated.blocks.length, 2);
  assert.equal(validated.blocks[0].type, "micro_cards");
  assert.equal(validated.blocks[1].type, "command_builder");
});

test("parseQuickMarkdownToConcept groups bullets under headings and extracts flows and quizzes", () => {
  const richNote = `# Understanding Cloud Hosting
## 1\\. First, what is cloud hosting?
Imagine you developed an app with three layers.
- Frontend: What users see.
- Backend: Processes requests.
- Database: Stores accounts.

## Request Flow
Client -> Load Balancer -> API Server -> PostgreSQL

## Quiz
Which layer stores user accounts?
A) Frontend
B) Database
C) DNS
Answer: B - The database persists structured data.`;

  const parsed = parseQuickMarkdownToConcept("", "Cloud", richNote);
  const validated = UserImportConceptSchema.parse(parsed);
  assert.equal(validated.title, "Understanding Cloud Hosting");
  const cardsBlock = validated.blocks.find((b) => b.type === "micro_cards");
  assert.ok(cardsBlock && cardsBlock.type === "micro_cards");
  assert.equal(cardsBlock.cards[0].title, "1. First, what is cloud hosting?");
  assert.equal(cardsBlock.cards[0].bullets?.length, 3);
  assert.ok(validated.blocks.some((b) => b.type === "flow_diagram"));
  const quizBlock = validated.blocks.find((b) => b.type === "predict_output");
  assert.ok(quizBlock && quizBlock.type === "predict_output");
  assert.equal(quizBlock.correctIndex, 1);
});

test("parseQuickMarkdownToConcept extracts tables, vertical ASCII diagrams, flashcards, and quizzes", () => {
  const chatGptReply = `# Cloud Hosting Architecture
## Core Components
- **Frontend**: What users see and interact with in the browser.
- **Backend**: Processes requests and talks to the database.
- **Database**: Stores user accounts and transactions reliably.

## Traffic Flow
\`\`\`text
User Browser
    ↓
Load Balancer
    ↓
FastAPI Backend
    ↓
PostgreSQL
\`\`\`

## Local vs Cloud
| Feature | Personal PC | Cloud Server |
| --- | --- | --- |
| Uptime | Stops when off | 99.9% always on |
| Scaling | Fixed hardware | Elastic capacity |

## Quiz
1. Which layer handles business logic?
- **A)** Frontend
- **B)** Backend
- **C)** DNS
**Answer:** B - The backend processes API requests and logic.`;

  const parsed = parseQuickMarkdownToConcept("", "Cloud", chatGptReply);
  const validated = UserImportConceptSchema.parse(parsed);
  assert.ok(validated.blocks.some((b) => b.type === "flow_diagram"), "expected vertical flow diagram");
  assert.ok(validated.blocks.some((b) => b.type === "comparison_table"), "expected comparison table");
  assert.ok(validated.blocks.some((b) => b.type === "flashcards"), "expected auto flashcards");
  const quiz = validated.blocks.find((b) => b.type === "predict_output");
  assert.ok(quiz && quiz.type === "predict_output", "expected quiz");
  assert.equal(quiz.correctIndex, 1);
});

test("UserImportConceptSchema validates step_timeline, architecture_card, and quiz_card blocks", () => {
  const richLesson = {
    title: "Cloud Hosting Fundamentals",
    category: "Cloud Computing",
    tagline: "How mobile apps talk to cloud APIs and databases.",
    blocks: [
      {
        type: "architecture_card",
        heading: "Horizontal Scaling",
        layers: [
          { nodes: [{ title: "Load Balancer", subtitle: "Distributes requests" }] },
          {
            connectorLabel: "Routes traffic",
            nodes: [
              { title: "Server 1", subtitle: "FastAPI" },
              { title: "Server 2", subtitle: "FastAPI" },
              { title: "Server 3", subtitle: "FastAPI" },
            ],
          },
          { nodes: [{ title: "Shared PostgreSQL", subtitle: "Managed DB" }] },
        ],
      },
      {
        type: "step_timeline",
        heading: "Request Lifecycle",
        steps: [
          {
            title: "App requests products",
            detail: "Sends HTTPS request to FastAPI.",
            codeLabel: "EXAMPLE REQUEST",
            code: "GET https://api.example.com/products",
          },
          {
            title: "API returns JSON",
            detail: "PostgreSQL rows are serialized and returned.",
          },
        ],
      },
      {
        type: "quiz_card",
        heading: "Cloud Hosting Fundamentals",
        questions: [
          {
            question: "What is horizontal scaling?",
            options: [
              "Increasing RAM on one server",
              "Adding more servers to handle demand",
              "Increasing APK size",
            ],
            correctIndex: 1,
            explanation: "Horizontal scaling adds server instances behind a load balancer.",
          },
        ],
      },
    ],
  };

  const validated = UserImportConceptSchema.parse(richLesson);
  assert.equal(validated.blocks.length, 3);
});

test("buildSmartLayers and computeCanvasLayout handle fan-out, fan-in, and cycles safely", () => {
  const nodes = [
    { id: "lb", title: "Load Balancer" },
    { id: "s1", title: "Server 1" },
    { id: "s2", title: "Server 2" },
    { id: "s3", title: "Server 3" },
    { id: "db", title: "PostgreSQL" },
  ];
  const edges = [
    { from: "lb", to: "s1" },
    { from: "lb", to: "s2" },
    { from: "lb", to: "s3" },
    { from: "s1", to: "db" },
    { from: "s2", to: "db" },
    { from: "s3", to: "db" },
  ];

  const layers = buildSmartLayers(nodes, edges);
  assert.equal(layers.length, 3);
  assert.equal(layers[0].length, 1);
  assert.equal(layers[1].length, 3);
  assert.equal(layers[2].length, 1);

  const layout = computeCanvasLayout(layers, edges, 340);
  assert.equal(layout.nodes.length, 5);
  assert.equal(layout.edges.length, 6);
  assert.ok(layout.totalHeight > 120);

  // Cycle safety
  const cyclic = buildSmartLayers(
    [{ id: "a", title: "A" }, { id: "b", title: "B" }],
    [{ from: "a", to: "b" }, { from: "b", to: "a" }]
  );
  assert.equal(cyclic.flat().length, 2);
});

test("feynmanEngine schedules SM-2 intervals, extracts building blocks, and checks offline coverage", () => {
  const baseDate = new Date("2026-12-06T00:00:00.000Z");
  const forgot = calculateNextReview({ intervalDays: 7, easeFactor: 2.5, repetitions: 2 }, "forgot", baseDate);
  assert.equal(forgot.intervalDays, 1);
  assert.equal(forgot.repetitions, 0);

  const nailed1 = calculateNextReview({ intervalDays: 0, easeFactor: 2.5, repetitions: 0 }, "nailed", baseDate);
  assert.equal(nailed1.intervalDays, 4);
  // Early re-practice on the same day must NOT inflate the interval
  assert.equal(isReviewDue(null, baseDate), false);
  assert.equal(isReviewDue(nailed1.nextReviewAt, baseDate), false);
  const earlyRepeat = calculateNextReview(nailed1, "nailed", baseDate);
  assert.equal(earlyRepeat.intervalDays, 4);
  assert.equal(earlyRepeat.nextReviewAt, nailed1.nextReviewAt);
  // When actually due (+4 days later), interval advances to 7 days
  const dueDate = new Date("2026-12-10T00:00:00.000Z");
  assert.equal(isReviewDue(nailed1.nextReviewAt, dueDate), true);
  const nailed2 = calculateNextReview(nailed1, "nailed", dueDate);
  assert.equal(nailed2.intervalDays, 7);

  const raw = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const concepts = ConceptSeedPackSchema.parse(raw);
  const sshConcept = concepts.find((c) => c.slug.includes("c76"))!;
  const blocks = extractBuildingBlocks(sshConcept);
  assert.ok(blocks.length >= 2);
  const shuffled = shuffleBuildingBlocks(blocks);
  assert.equal(shuffled.length, blocks.length);

  // Smart adaptive warm-up: c1 (chmod +x) has no flow -> should pick command_builder, not generic card titles
  const chmodConcept = concepts.find((c) => c.slug.includes("c1-"))!;
  const chmodWarmUp = buildAdaptiveWarmUp(chmodConcept);
  assert.equal(chmodWarmUp?.kind, "command");
  const sshWarmUp = buildAdaptiveWarmUp(sshConcept);
  assert.equal(sshWarmUp?.kind, "blocks");

  const report = evaluateOfflineFeynman(
    sshConcept,
    "SSH uses a local private key locked with chmod 400 to sign a server challenge."
  );
  assert.ok(report.covered.length >= 1);
  assert.ok(report.mentalModel.length > 0);
});

test("normalizeFlexibleLessonJson adapts alternative AI JSON shapes into strict lesson schema", () => {
  const flexible = {
    topic: "Cloud Hosting",
    section: "Cloud",
    description: "Run apps on remote managed servers.",
    cards: [
      { heading: "Layers", body: "Three main tiers.", points: ["Frontend", "Backend", "DB"] },
    ],
    diagram: {
      nodes: ["Browser", "API", "Postgres"],
    },
    quiz: [
      {
        question: "What handles logic?",
        choices: ["CSS", "Backend", "DNS"],
        answer: "Backend",
      },
    ],
  };

  const normalized = normalizeFlexibleLessonJson(flexible);
  assert.equal(normalized.title, "Cloud Hosting");
  assert.equal(normalized.category, "Cloud");
  assert.equal(normalized.blocks.length, 3);
});

test("looksLikeLessonJsonPayload ignores prose with embedded JSON snippets and detects real lesson JSON", () => {
  const chatGptNotesWithSnippet = `When a client requests /products, the server returns JSON:

\`\`\`json
{"id": 1, "name": "Keyboard", "price": 1500}
\`\`\`

This lets mobile apps render product lists easily.`;
  assert.equal(looksLikeLessonJsonPayload(chatGptNotesWithSnippet), false);

  const standaloneDataJson = `{"id": 1, "name": "Keyboard", "price": 1500}`;
  assert.equal(looksLikeLessonJsonPayload(standaloneDataJson), false);

  const realLessonJson = JSON.stringify({
    title: "REST APIs",
    category: "Backend",
    tagline: "HTTP methods and JSON responses.",
    blocks: [{ type: "micro_cards", heading: "Core", cards: [{ title: "GET", summary: "Reads data." }] }],
  });
  assert.equal(looksLikeLessonJsonPayload(realLessonJson), true);
  assert.equal(looksLikeLessonJsonPayload(`\`\`\`json\n${realLessonJson}\n\`\`\``), true);
});

test("buildProviderFallbackOrder puts primary first and falls back across connected agents only", () => {
  assert.deepEqual(
    buildProviderFallbackOrder("claude", {
      gemini: "g-key",
      openai: "o-key",
      claude: "c-key",
    }),
    ["claude", "gemini", "openai"]
  );

  assert.deepEqual(
    buildProviderFallbackOrder("openai", {
      gemini: "g-key",
      openai: null,
      claude: "c-key",
      openrouter: "or-key",
    }),
    ["gemini", "claude", "openrouter"]
  );

  assert.deepEqual(
    buildProviderFallbackOrder("gemini", {
      gemini: "",
      openai: null,
      claude: null,
    }),
    []
  );
});

test("practiceEngine builds interleaved drills across folders and offline cloze cards with folder & count limits", () => {
  const raw = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const seedConcepts = ConceptSeedPackSchema.parse(raw).map((c, idx) => ({
    ...c,
    category: idx % 2 === 0 ? "Tier 1 · Linux" : "Cloud Infrastructure",
    completedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    feynmanNote: null,
  }));

  const drill5 = buildInterleavedDrill(seedConcepts, 5);
  assert.equal(drill5.length, 5);
  // Consecutive items should interleave between the two folders
  assert.notEqual(drill5[0].category, drill5[1].category);

  const drillAll = buildInterleavedDrill(seedConcepts, "all");
  assert.ok(drillAll.length >= 10);
  assert.equal(countAvailableDrillItems(seedConcepts), drillAll.length);

  const clozeLinux = buildClozeCards(seedConcepts, "Tier 1 · Linux", 4);
  assert.equal(clozeLinux.length, 4);
  assert.ok(clozeLinux.every((c) => c.category === "Tier 1 · Linux"));
  assert.ok(clozeLinux.every((c) => c.hidden.trim().length >= 2));

  const clozeAll = buildClozeCards(seedConcepts, "ALL", "all");
  assert.ok(clozeAll.length >= 10);
  assert.equal(countAvailableClozeItems(seedConcepts, "ALL"), clozeAll.length);
  assert.equal(
    countAvailableClozeItems(seedConcepts, "Tier 1 · Linux"),
    buildClozeCards(seedConcepts, "Tier 1 · Linux", "all").length
  );
});

test("journeyGraph builds acyclic offline DAGs and sanitizes AI edges against cycles and invalid IDs", () => {
  const raw = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const seedConcepts = ConceptSeedPackSchema.parse(raw).map((c) => ({
    ...c,
    completedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    feynmanNote: null,
  }));

  const edges = buildOfflineJourneyEdges(seedConcepts, seedConcepts[0].category);
  assert.ok(edges.length >= seedConcepts.length - 2);

  const validIds = new Set(["a", "b", "c"]);
  const sanitized = sanitizeJourneyEdges(
    [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "a" }, // cycle -> dropped
      { from: "a", to: "a" }, // self-loop -> dropped
      { from: "a", to: "ghost" }, // invalid -> dropped
    ],
    validIds
  );
  assert.deepEqual(sanitized, [
    { from: "a", to: "b", label: undefined },
    { from: "b", to: "c", label: undefined },
  ]);
});

test("evaluatePasswordStrength enforces 8+ chars, upper, lower, number, and special char", () => {
  assert.equal(evaluatePasswordStrength("Short1!").valid, false);
  assert.equal(evaluatePasswordStrength("alllowercase1!").valid, false);
  assert.equal(evaluatePasswordStrength("ALLUPPERCASE1!").valid, false);
  assert.equal(evaluatePasswordStrength("NoNumbersHere!").valid, false);
  assert.equal(evaluatePasswordStrength("NoSpecial1234").valid, false);
  assert.equal(evaluatePasswordStrength("StrongPass1!").valid, true);
});

test("buildWelcomeConcept strictly conforms to ConceptSchema", () => {
  const welcome = ConceptSchema.parse(buildWelcomeConcept());
  assert.equal(welcome.slug, "how-afaiu-works");
  assert.equal(welcome.blocks.length, 3);
});

test("FeynmanAttemptSchema, ConceptLinkSchema, and mergePinnedAndAutoJourneyEdges preserve locked manual connections", () => {
  const attempt = FeynmanAttemptSchema.parse({
    id: "att-1",
    conceptId: "c-1",
    explanation: "SQLite runs embedded inside the mobile app process.",
    selfRating: "nailed",
    aiClarityScore: 5,
    offlineCoverageScore: 4,
    aiProvider: "Gemini",
    whatClicked: "Embedded file DB distinction.",
    missingGap: "",
    gapClosed: true,
    createdAt: "2026-12-13T10:00:00Z",
    updatedAt: "2026-12-13T10:00:00Z",
  });
  assert.equal(attempt.aiClarityScore, 5);
  assert.equal(attempt.isCustomOverride, true);

  const link = ConceptLinkSchema.parse({
    id: "lnk-1",
    sourceId: "c-2",
    targetId: "c-1",
    relation: "prerequisite",
    updatedAt: "2026-12-13T10:00:00Z",
  });
  assert.equal(link.relation, "prerequisite");

  // Manual link c-2 -> c-1 must win and block conflicting auto edge c-1 -> c-2
  const validIds = new Set(["c-1", "c-2", "c-3"]);
  const merged = mergePinnedAndAutoJourneyEdges(
    [{ sourceId: "c-2", targetId: "c-1", relation: "prerequisite" }],
    [
      { from: "c-1", to: "c-2" }, // would cycle against manual c-2 -> c-1 -> dropped!
      { from: "c-1", to: "c-3" },
    ],
    validIds
  );
  assert.deepEqual(merged, [
    { from: "c-2", to: "c-1", label: "Linked", pinned: true },
    { from: "c-1", to: "c-3", label: undefined },
  ]);
});

test("resolveTopicIconKey matches explicit icons and offline title keywords", () => {
  assert.equal(resolveTopicIconKey("wallet", "Random"), "wallet");
  assert.equal(resolveTopicIconKey(undefined, "React frontend / Browser"), "monitor");
  assert.equal(resolveTopicIconKey(undefined, "FastAPI backend"), "server");
  assert.equal(resolveTopicIconKey(undefined, "Session storage"), "database");
  assert.equal(resolveTopicIconKey(undefined, "Cart validation"), "cart");
  assert.equal(resolveTopicIconKey(undefined, "Discount validation"), "tag");
});

test("UserImportConceptSchema validates callout_card, visual_compare, and micro_card badges/checklists", () => {
  const parsed = UserImportConceptSchema.parse({
    title: "SELECT * vs Explicit Columns",
    category: "Databases",
    tagline: "Fetch only the columns your query actually needs.",
    blocks: [
      {
        type: "callout_card",
        heading: "Key Rule",
        variant: "tip",
        body: "Use `SELECT id, username` with **explicit** column names.",
        collapsibleLabel: "Why it matters",
        collapsibleBody: "Reduces payload size and avoids leaking `password_hash`.",
      },
      {
        type: "visual_compare",
        heading: "Visual Comparison",
        panels: [
          {
            title: "All 5 columns",
            badge: "Unnecessary data",
            verdict: "bad",
            code: "SELECT *",
            rows: [
              { icon: "database", label: "id", status: "included" },
              { icon: "database", label: "password_hash", status: "included" },
            ],
          },
          {
            title: "Only needed columns",
            badge: "Fetches only needed columns",
            verdict: "good",
            code: "SELECT id, username",
            rows: [
              { icon: "database", label: "id", status: "included" },
              { icon: "database", label: "password_hash", status: "excluded" },
            ],
          },
        ],
      },
      {
        type: "slot_lanes",
        heading: "Grouped Sequence",
        caption: "Items grouped across consecutive batches.",
        lanes: [
          { label: "Group 1", badge: "PART A", highlight: "active", slots: ["1", "2", "3"] },
          { label: "Group 2", badge: "PART B", highlight: "normal", slots: ["4", "5", "6"] },
        ],
      },
      {
        type: "card_grid",
        heading: "Side-by-Side Tiles",
        bannerTitle: "Shared Group Header",
        columns: 3,
        items: [
          { icon: "layers", title: "Item 1", subtitle: "Action", badge: "Step 1" },
          { icon: "layers", title: "Item 2", subtitle: "Action", badge: "Step 2" },
          { icon: "layers", title: "Item 3", subtitle: "Action", badge: "Step 3" },
        ],
        footerStat: "3 total",
        footerIcon: "refresh",
        footerDetail: "Shared group summary",
      },
      {
        type: "cell_matrix",
        heading: "Step-by-Step Search",
        badge: "High effort",
        columns: 5,
        cells: [
          { label: "1", state: "scanned" },
          { label: "2", state: "match" },
          { label: "3", state: "skipped" },
        ],
        caption: "Inspect items until match",
        footerBadge: "Many items checked",
      },
    ],
  });
  assert.equal(parsed.blocks.length, 5);
});

test("parseStoredLessonBlocks falls back to unsupported_block for unknown future block types", () => {
  const blocks = parseStoredLessonBlocks(
    JSON.stringify([
      {
        type: "callout_card",
        heading: "Known",
        variant: "note",
        body: "Valid block",
      },
      {
        type: "future_3d_graph",
        nodes: [1, 2, 3],
      },
    ])
  );
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0]?.type, "callout_card");
  assert.deepEqual(blocks[1], {
    type: "unsupported_block",
    heading: "Update available to view this block",
    originalType: "future_3d_graph",
  });
});

test("extractJsonObject preserves raw JSON that contains inner markdown code fences", () => {
  const raw = JSON.stringify({
    title: "HTTP Caching",
    category: "Backend",
    tagline: "Cache responses safely.",
    blocks: [
      {
        type: "micro_cards",
        heading: "Headers",
        cards: [
          {
            title: "Example",
            summary: "Use ```http\nCache-Control: max-age=60\n``` in responses.",
          },
        ],
      },
    ],
  });
  const extracted = extractJsonObject(raw);
  const parsed = JSON.parse(extracted) as { title: string };
  assert.equal(parsed.title, "HTTP Caching");
});

test("extractKeyConcepts prefers explicit keyTerms, extracts bold/code terms, and filters generic headings", () => {
  const withExplicit = ConceptSchema.parse({
    id: "kt-1",
    slug: "explicit-terms",
    title: "Resource Ownership",
    category: "Security",
    tagline: "Enforce who owns each record.",
    sourceHash: "h1",
    updatedAt: "2026-12-21T00:00:00Z",
    keyTerms: ["foreign key", "user_id", "IDOR"],
    blocks: [
      {
        type: "micro_cards",
        heading: "Core Breakdown",
        cards: [{ title: "Why It Matters", summary: "Stops unauthorized reads." }],
      },
    ],
  });
  assert.deepEqual(extractKeyConcepts(withExplicit), [
    "foreign key",
    "user_id",
    "IDOR",
  ]);

  const legacy = ConceptSchema.parse({
    id: "kt-2",
    slug: "legacy-terms",
    title: "Database Indexing",
    category: "Databases",
    tagline: "Speed up lookups with sorted indexes.",
    sourceHash: "h2",
    updatedAt: "2026-12-21T00:00:00Z",
    blocks: [
      {
        type: "micro_cards",
        heading: "Core Breakdown",
        cards: [
          {
            title: "Why It Matters",
            summary: "A **B-Tree** index avoids `Seq Scan` on large tables.",
          },
          {
            title: "Common Pitfalls",
            summary: "Too many indexes slow down `INSERT` writes.",
          },
        ],
      },
    ],
  });
  const extracted = extractKeyConcepts(legacy);
  assert.ok(extracted.includes("B-Tree"));
  assert.ok(extracted.includes("Seq Scan"));
  assert.ok(!extracted.includes("Why It Matters"));
  assert.ok(!extracted.includes("Common Pitfalls"));

  const digest = buildLessonDigest(legacy);
  assert.ok(digest.includes("B-Tree"));
  assert.ok(digest.includes("Seq Scan"));

  const report = evaluateOfflineFeynman(
    legacy,
    "It uses a B-Tree to find rows faster.",
    "Watch out for Seq Scan and INSERT cost."
  );
  assert.ok(report.covered.includes("B-Tree"));
  assert.ok(report.covered.includes("Seq Scan"));
});

test("folderQuizService clamps count, builds embedded prompts, parses JSON, and creates offline quizzes", () => {
  assert.equal(clampQuizCount(0), 1);
  assert.equal(clampQuizCount(80), 50);
  assert.equal(clampQuizCount(15), 15);

  const sampleConcepts = [
    ConceptSchema.parse({
      id: "fq-1",
      slug: "indexing",
      title: "Database Indexing",
      category: "Databases",
      tagline: "Sorted trees speed up lookups.",
      sourceHash: "h1",
      updatedAt: "2026-12-22T00:00:00Z",
      keyTerms: ["B-Tree", "Seq Scan"],
      blocks: [
        {
          type: "micro_cards",
          heading: "Core",
          cards: [
            { title: "B-Tree", summary: "Keeps keys sorted for log(n) lookup." },
          ],
        },
        {
          type: "quiz_card",
          heading: "Check",
          questions: [
            {
              question: "Why can too many indexes hurt write-heavy tables in production?",
              options: ["Reads slow down", "Every INSERT/UPDATE updates every index", "Tables shrink"],
              correctIndex: 1,
              explanation: "Write amplification occurs on every modified index.",
            },
          ],
        },
      ],
    }),
    ConceptSchema.parse({
      id: "fq-2",
      slug: "pooling",
      title: "Connection Pooling",
      category: "Databases",
      tagline: "Reuses open DB connections across requests.",
      sourceHash: "h2",
      updatedAt: "2026-12-22T00:00:00Z",
      blocks: [
        {
          type: "micro_cards",
          heading: "Core",
          cards: [{ title: "Pool", summary: "Avoids TCP/auth handshake overhead." }],
        },
      ],
    }),
    ConceptSchema.parse({
      id: "fq-3",
      slug: "transactions",
      title: "ACID Transactions",
      category: "Databases",
      tagline: "Groups SQL changes atomically.",
      sourceHash: "h3",
      updatedAt: "2026-12-22T00:00:00Z",
      blocks: [
        {
          type: "micro_cards",
          heading: "Core",
          cards: [{ title: "Atomicity", summary: "All succeed or all roll back." }],
        },
      ],
    }),
  ];

  const prompt = buildFolderQuizPrompt({
    folderName: "Databases",
    concepts: sampleConcepts,
    difficultyMode: "difficult",
    count: 15,
  });
  assert.ok(prompt.includes("EXACTLY 15"));
  assert.ok(prompt.includes("Database Indexing"));
  assert.ok(prompt.includes("Connection Pooling"));
  assert.ok(prompt.includes("complex multi-step scenarios"));

  const parsed = parseFolderQuizJson(
    JSON.stringify({
      title: "DB Mastery",
      questions: [
        {
          question: "What happens during a rollback?",
          options: ["Partial commit", "All writes undone", "Table dropped", "Index rebuilt"],
          correctIndex: 1,
          difficulty: "hard",
          sourceLessonTitle: "ACID Transactions",
          explanation: "Atomicity undoes all changes on failure.",
        },
      ],
    }),
    sampleConcepts
  );
  assert.equal(parsed.title, "DB Mastery");
  assert.equal(parsed.questions[0]?.difficulty, "difficult");
  assert.equal(parsed.questions[0]?.sourceLessonSlug, "transactions");

  const offline = buildOfflineFolderQuiz(sampleConcepts, "mixed", 10);
  assert.ok(offline.length >= 3);
  assert.equal(offline[0]?.difficulty, "easy");
});

test("clockEngine computes drift-free elapsed/remaining, pomodoro transitions, and analytics", () => {
  const start = 1_700_000_000_000;
  const active = {
    status: "running" as const,
    mode: "countdown" as const,
    phase: "focus" as const,
    title: "Networking Study",
    sectionName: "Networking",
    conceptId: "c-net",
    sessionStartedAtMs: start,
    segmentStartedAtMs: start,
    accumulatedMs: 60_000,
    targetDurationMs: 1_500_000,
    pomodoroRound: 1,
    pomodoroConfig: DEFAULT_POMODORO_CONFIG,
  };
  assert.equal(computeElapsedMs(active, start + 120_000), 180_000);
  assert.equal(computeRemainingMs(active, start + 120_000), 1_320_000);
  assert.equal(isCountdownComplete(active, start + 120_000), false);
  assert.equal(isCountdownComplete(active, start + 1_440_000), true);
  assert.equal(formatClockMs(185_000), "03:05");
  assert.equal(formatClockMs(3_665_000), "01:01:05");
  assert.equal(formatStudyDuration(5400), "1:30");
  assert.equal(
    resolveDisplayTaskTitle({
      customTitle: "  ",
      lessonTitle: "TCP Handshake",
      sectionName: "Networking",
      mode: "countdown",
    }),
    "TCP Handshake"
  );

  // Pomodoro cycles: focus #1 -> short_break #1 -> focus #2, and focus #4 -> long_break #4
  assert.deepEqual(
    getNextPomodoroPhase("focus", 1, DEFAULT_POMODORO_CONFIG),
    { phase: "short_break", round: 1 }
  );
  assert.deepEqual(
    getNextPomodoroPhase("short_break", 1, DEFAULT_POMODORO_CONFIG),
    { phase: "focus", round: 2 }
  );
  assert.deepEqual(
    getNextPomodoroPhase("focus", 4, DEFAULT_POMODORO_CONFIG),
    { phase: "long_break", round: 4 }
  );

  const now = new Date("2026-12-23T15:00:00");
  const sessions = [
    ClockSessionSchema.parse({
      id: "cs-1",
      title: "Indexing Deep Dive",
      mode: "pomodoro",
      durationSeconds: 1800,
      startedAt: "2026-12-23T10:00:00",
      endedAt: "2026-12-23T10:30:00",
      sectionName: "Databases",
      conceptId: "c-idx",
      updatedAt: "2026-12-23T10:30:00Z",
    }),
    ClockSessionSchema.parse({
      id: "cs-2",
      title: "Manual Review",
      mode: "manual",
      durationSeconds: 3600,
      startedAt: "2026-12-22T14:00:00",
      endedAt: "2026-12-22T15:00:00",
      sectionName: "Databases",
      conceptId: null,
      updatedAt: "2026-12-22T15:00:00Z",
    }),
  ];
  const analytics = computeClockAnalytics(
    sessions,
    [{ id: "c-idx", title: "B-Tree Indexing", category: "Databases" }],
    now
  );
  assert.equal(analytics.todaySeconds, 1800);
  assert.equal(analytics.weekSeconds, 5400);
  assert.equal(analytics.allTimeSeconds, 5400);
  assert.equal(analytics.streakDays, 2);
  assert.equal(analytics.byFolder[0]?.label, "Databases");
  assert.equal(analytics.byFolder[0]?.seconds, 5400);
  assert.equal(analytics.byLesson[0]?.label, "B-Tree Indexing");

  // Long custom title is safely clamped to 160 chars so ClockSessionSchema never drops it
  const longTitle = resolveDisplayTaskTitle({
    customTitle: "A".repeat(250),
    mode: "stopwatch",
  });
  assert.equal(longTitle.length, 160);

  // Midnight-crossing stopwatch splits cleanly across local calendar days
  const lateNight = new Date(2026, 11, 23, 23, 40, 0, 0).getTime();
  const afterMidnight = new Date(2026, 11, 24, 0, 20, 0, 0).getTime();
  const split = splitElapsedByLocalDay(lateNight, afterMidnight, 2400);
  assert.equal(split.length, 2);
  assert.equal(split[0]?.dateKey, "2026-12-23");
  assert.equal(split[0]?.durationSeconds, 1200);
  assert.equal(split[1]?.dateKey, "2026-12-24");
  assert.equal(split[1]?.durationSeconds, 1200);

  // Same-day session stays as a single segment
  const sameDayEnd = new Date(2026, 11, 23, 23, 55, 0, 0).getTime();
  const single = splitElapsedByLocalDay(lateNight, sameDayEnd, 900);
  assert.equal(single.length, 1);
  assert.equal(single[0]?.durationSeconds, 900);
});

test("navStack preserves exact Back history across lessons, tabs, sub-views, and deletes", () => {
  // Home -> Folder -> Lesson A -> Connected Lesson B -> Mini-Timer Clock -> Back pops step-by-step
  let stack = [createHomeEntry()];
  stack = pushNavEntry(stack, { ...createHomeEntry(), mode: "section", activeSectionName: "Databases" });
  stack = pushNavEntry(stack, { ...createHomeEntry(), mode: "detail", selectedSlug: "lesson-a", activeSectionName: "Databases" });
  stack = pushNavEntry(stack, { ...createHomeEntry(), mode: "detail", selectedSlug: "lesson-b", activeSectionName: "Databases" });
  stack = pushNavEntry(stack, { ...createHomeEntry(), mode: "clock", selectedSlug: "lesson-b", activeSectionName: "Databases" });

  // Double-tap push does not duplicate top entry
  const deduped = pushNavEntry(stack, { ...createHomeEntry(), mode: "clock", selectedSlug: "lesson-b", activeSectionName: "Databases" });
  assert.equal(deduped.length, stack.length);

  let res = popNavEntry(stack);
  assert.equal(res.previous.mode, "detail");
  assert.equal(res.previous.selectedSlug, "lesson-b");

  res = popNavEntry(res.stack);
  assert.equal(res.previous.mode, "detail");
  assert.equal(res.previous.selectedSlug, "lesson-a");

  res = popNavEntry(res.stack);
  assert.equal(res.previous.mode, "section");
  assert.equal(res.previous.activeSectionName, "Databases");

  res = popNavEntry(res.stack);
  assert.equal(res.previous.mode, "home");

  // DateDial "list" -> Feynman -> Back restores "list"
  let ddStack = [createHomeEntry(), createTabEntry("dateDial", "dial")];
  ddStack = patchTopNavEntry(ddStack, { dateDialView: "list" });
  ddStack = pushNavEntry(ddStack, { ...createHomeEntry(), mode: "feynman", selectedSlug: "due-1" });
  const backFromFeynman = popNavEntry(ddStack);
  assert.equal(backFromFeynman.previous.mode, "dateDial");
  assert.equal(backFromFeynman.previous.dateDialView, "list");

  // Import -> Save replaces Import with new Lesson Detail so Back returns to Folder
  let impStack = [createHomeEntry(), { ...createHomeEntry(), mode: "section", activeSectionName: "Linux" }];
  impStack = pushNavEntry(impStack, { ...createHomeEntry(), mode: "import", activeSectionName: "Linux" });
  impStack = replaceTopNavEntry(impStack, { ...createHomeEntry(), mode: "detail", selectedSlug: "new-lesson", activeSectionName: "Linux" });
  assert.equal(popNavEntry(impStack).previous.mode, "section");

  // Deleting lesson-b while in Edit drops both edit+detail for lesson-b and lands back on lesson-a
  const editStack = [
    createHomeEntry(),
    { ...createHomeEntry(), mode: "section", activeSectionName: "Databases" },
    { ...createHomeEntry(), mode: "detail", selectedSlug: "lesson-a", activeSectionName: "Databases" },
    { ...createHomeEntry(), mode: "detail", selectedSlug: "lesson-b", activeSectionName: "Databases" },
    { ...createHomeEntry(), mode: "edit", selectedSlug: "lesson-b", activeSectionName: "Databases" },
  ];
  const afterDelete = stripDeletedLessonEntries(editStack, ["lesson-b"]);
  assert.equal(afterDelete[afterDelete.length - 1]?.selectedSlug, "lesson-a");
});

test("Journey optimization handles 300-node DAGs cleanly, picks smart default folders, and culls viewport slices", () => {
  const folderNames = ["Linux", "Databases", "Networking", "Security", "Docker"];
  const smallBatch = Array.from({ length: 12 }, (_, idx) => ({
    ...ConceptSchema.parse({
      id: `small-${idx}`,
      slug: `small-${idx}`,
      title: `Concept ${idx}`,
      category: folderNames[idx % folderNames.length]!,
      tagline: "Quick lesson.",
      sourceHash: `sh-${idx}`,
      updatedAt: `2026-12-${String((idx % 20) + 1).padStart(2, "0")}T10:00:00Z`,
      blocks: [{ type: "micro_cards", heading: "Core", cards: [{ title: "Card", summary: "Summary." }] }],
    }),
    completedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    feynmanNote: null,
  }));
  assert.equal(pickDefaultJourneyFolder(smallBatch, folderNames, 30), "ALL");

  const largeConcepts = Array.from({ length: 300 }, (_, idx) => {
    const folder = folderNames[idx % folderNames.length]!;
    return {
      ...ConceptSchema.parse({
        id: `big-${idx}`,
        slug: `big-${idx}`,
        title: `${folder} Topic ${idx} Indexing Socket Container`,
        category: folder,
        tagline: `Core mechanics for ${folder} module ${idx}.`,
        sourceHash: `bh-${idx}`,
        updatedAt:
          idx === 299
            ? "2026-12-27T12:00:00Z"
            : `2026-12-${String((idx % 26) + 1).padStart(2, "0")}T09:00:00Z`,
        blocks: [
          {
            type: "micro_cards",
            heading: "Core",
            cards: [
              {
                title: `Step ${idx % 10}`,
                summary: "Practical workflow detail.",
                command: `cmd_${idx % 15} --flag-${idx % 7}`,
              },
            ],
          },
        ],
      }),
      completedAt: idx % 3 === 0 ? "2026-12-20T00:00:00Z" : null,
      nextReviewAt: null,
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      feynmanNote: null,
    };
  });

  // 299 has 2026-12-27 and belongs to folderNames[299 % 5] === "Docker"
  assert.equal(pickDefaultJourneyFolder(largeConcepts, folderNames, 30), "Docker");

  const t0 = performance.now();
  const edges = buildOfflineJourneyEdges(largeConcepts, "ALL");
  const nodes = largeConcepts.map((c) => ({ id: c.id, title: c.title, subtitle: c.category }));
  const layers = buildSmartLayers(nodes, edges);
  const layout = computeCanvasLayout(layers, edges, 360);
  const elapsedMs = performance.now() - t0;

  assert.equal(layout.nodes.length, 300);
  assert.ok(edges.length >= 290);
  assert.ok(elapsedMs < 500, `Expected 300-node layout under 500ms, got ${elapsedMs.toFixed(1)}ms`);

  // Viewport culling mounts only the visible slice + preserves pinned active nodes
  const pinned = new Set(["big-299"]);
  const slice = filterLayoutViewport(layout, 500, 1400, pinned);
  assert.ok(slice.nodes.length > 0 && slice.nodes.length < 80);
  assert.ok(slice.nodes.some((n) => n.id === "big-299"));
});

test("feynmanEngine classifies offline vs slow-internet errors, skipped AI attempts, and drafts", () => {
  assert.equal(classifyAiNetworkError("Network request failed"), "offline");
  assert.equal(classifyAiNetworkError("TypeError: Failed to fetch"), "offline");
  assert.equal(classifyAiNetworkError("getaddrinfo ENOTFOUND api.openai.com"), "offline");
  assert.equal(classifyAiNetworkError("Request timed out after 15s"), "timeout");
  assert.equal(classifyAiNetworkError("AbortError: aborted"), "timeout");
  assert.equal(classifyAiNetworkError("429 quota exceeded"), null);

  assert.equal(
    isAttemptPendingAiReview({
      aiClarityScore: null,
      aiProvider: "",
      explanation: "A B-Tree keeps rows sorted.",
    }),
    true
  );
  assert.equal(
    isAttemptPendingAiReview({
      aiClarityScore: null,
      aiProvider: AI_REVIEW_SKIPPED_MARKER,
      explanation: "A B-Tree keeps rows sorted.",
    }),
    false
  );
  assert.equal(
    isAttemptAiSkipped({
      aiClarityScore: null,
      aiProvider: AI_REVIEW_SKIPPED_MARKER,
    }),
    true
  );
  assert.equal(
    isAttemptPendingAiReview({
      aiClarityScore: 4,
      aiProvider: "Gemini",
      explanation: "A B-Tree keeps rows sorted.",
    }),
    false
  );

  const raw = serializeFeynmanDraft({
    step: "check",
    explanation: "Connection pooling reuses open DB sockets.",
    implementation: "Use Pool with min_size and max_size.",
    followUpReply: "Because TCP handshakes are slow.",
    followUpRounds: 1,
    followUpHistory: [{ question: "Why reuse?", answer: "Less latency." }],
    updatedAt: "2026-12-28T10:00:00Z",
  });
  const parsed = parseFeynmanDraft(raw);
  assert.ok(parsed !== null);
  assert.equal(parsed?.step, "check");
  assert.equal(parsed?.followUpRounds, 1);
  assert.equal(parsed?.followUpHistory.length, 1);
  assert.equal(parseFeynmanDraft("not-json"), null);
  assert.equal(parseFeynmanDraft(JSON.stringify({ explanation: "   ", implementation: "" })), null);
});

test("feynmanEngine computes missed rollover labels, backlog-first order, and notification copy", () => {
  const now = new Date(2026, 11, 30, 10, 0, 0); // Dec 30, 2026 local
  const todayDue = new Date(2026, 11, 30, 9, 0, 0).toISOString();
  const yesterdayDue = new Date(2026, 11, 29, 9, 0, 0).toISOString();
  const twoDaysDue = new Date(2026, 11, 28, 9, 0, 0).toISOString();
  const fiveDaysDue = new Date(2026, 11, 25, 9, 0, 0).toISOString();

  assert.equal(getOverdueDays(null, now), 0);
  assert.equal(getOverdueDays(todayDue, now), 0);
  assert.equal(getOverdueDays(yesterdayDue, now), 1);
  assert.equal(getOverdueDays(twoDaysDue, now), 2);
  assert.equal(getOverdueDays(fiveDaysDue, now), 5);

  assert.equal(formatMissedRolloverLabel(todayDue, now), null);
  assert.equal(
    formatMissedRolloverLabel(yesterdayDue, now),
    "Missed yesterday · Moved to today"
  );
  assert.equal(
    formatMissedRolloverLabel(twoDaysDue, now),
    "Missed 2 days ago · Moved to today"
  );
  assert.equal(
    formatMissedRolloverLabel(fiveDaysDue, now),
    "Missed 5d ago (Dec 25) · Moved to today"
  );

  const unsorted = [
    { title: "Today Lesson", nextReviewAt: todayDue },
    { title: "Yesterday Lesson", nextReviewAt: yesterdayDue },
    { title: "Oldest Lesson", nextReviewAt: fiveDaysDue },
  ];
  const ordered = sortDueConceptsOldestFirst(unsorted);
  assert.deepEqual(
    ordered.map((x) => x.title),
    ["Oldest Lesson", "Yesterday Lesson", "Today Lesson"]
  );

  const summary = summarizeMissedRollover(unsorted, now);
  assert.equal(summary.missedCount, 2);
  assert.equal(summary.scheduledTodayCount, 1);
  assert.equal(summary.maxOverdueDays, 5);
  assert.equal(summary.oldestDateLabel, "Dec 25");
  assert.ok(summary.summaryText?.includes("2 missed (oldest Dec 25) moved to Today"));

  const notifMixed = buildReviewNotificationCopy(unsorted, now);
  assert.equal(notifMixed.title, "3 Lessons Due (2 Missed Earlier)");
  assert.ok(notifMixed.body.includes("Missed 5d ago (Dec 25) · moved to today"));
  assert.ok(notifMixed.body.includes("Oldest Lesson"));

  const notifSingleFresh = buildReviewNotificationCopy(
    [{ title: "Fresh Lesson", nextReviewAt: todayDue }],
    now
  );
  assert.equal(notifSingleFresh.title, "1 Lesson Due for Feynman Review");
});

test("lesson series splitting handles prompts, JSON detection/normalization, titles, and offline splitters", () => {
  assert.equal(stripExistingPartPrefix("Part 1/4 · Connection Pooling"), "Connection Pooling");
  assert.equal(
    formatSeriesPartTitle("Part 2/5 · Indexes", 1, 4),
    "Part 2/4 · Indexes"
  );

  const seriesPrompt = buildLessonSeriesPromptTemplate(["Databases"], "visuals", 3, "Explain ACID.");
  assert.ok(seriesPrompt.includes("EXACTLY 3 progressive parts"));
  assert.ok(seriesPrompt.includes("VISUALS-ONLY MODE"));
  assert.ok(seriesPrompt.includes("Explain ACID."));

  const seriesJson = JSON.stringify({
    seriesTitle: "Database Internals",
    category: "Databases",
    lessons: [
      {
        title: "Write-Ahead Log",
        category: "Databases",
        tagline: "Durability before table updates.",
        blocks: [{ type: "micro_cards", heading: "WAL", cards: [{ title: "Append", summary: "Sequential write." }] }],
      },
      {
        title: "MVCC Snapshots",
        category: "Databases",
        tagline: "Readers never block writers.",
        blocks: [{ type: "micro_cards", heading: "MVCC", cards: [{ title: "XID", summary: "Row versioning." }] }],
      },
    ],
  });
  assert.equal(looksLikeLessonSeriesJsonPayload(seriesJson), true);
  assert.equal(looksLikeLessonSeriesJsonPayload(`\`\`\`json\n${seriesJson}\n\`\`\``), true);
  assert.equal(
    looksLikeLessonSeriesJsonPayload(
      JSON.stringify({ title: "Single", blocks: [{ type: "micro_cards", heading: "One", cards: [] }] })
    ),
    false
  );

  const normalized = normalizeFlexibleSeriesJson(JSON.parse(extractJsonPayload(seriesJson)));
  assert.equal(normalized.lessons.length, 2);
  assert.equal(normalized.seriesTitle, "Database Internals");

  const arrayRaw = JSON.stringify([
    {
      title: "Part 1/2 · Auth",
      category: "Security",
      tagline: "Verify identity.",
      blocks: [{ type: "micro_cards", heading: "AuthN", cards: [{ title: "JWT", summary: "Signed token." }] }],
    },
    {
      title: "Part 2/2 · AuthZ",
      category: "Security",
      tagline: "Check permissions.",
      blocks: [{ type: "micro_cards", heading: "AuthZ", cards: [{ title: "RBAC", summary: "Role checks." }] }],
    },
  ]);
  assert.equal(looksLikeLessonSeriesJsonPayload(arrayRaw), true);
  const normalizedArr = normalizeFlexibleSeriesJson(JSON.parse(extractJsonPayload(arrayRaw)));
  assert.equal(normalizedArr.lessons.length, 2);
  assert.equal(normalizedArr.seriesTitle, "Auth");

  const longMd = `# Distributed Systems
## Replication
Primary streams changes to replicas.

## Sharding
Splits rows across nodes by key.

## Consensus
Raft elects one leader safely.

## Backpressure
Slows producers when queues fill.`;
  const mdSeries = splitMarkdownIntoConceptSeries("", "Systems", longMd, 3);
  assert.equal(mdSeries.seriesTitle, "Distributed Systems");
  assert.equal(mdSeries.lessons.length, 3);

  const giantLesson = {
    title: "SQL Tuning Deep Dive",
    category: "Databases",
    tagline: "Core indexing, plans, and pooling.",
    blocks: [
      {
        type: "micro_cards" as const,
        heading: "Core Breakdown",
        cards: [
          { title: "B-Tree Index", summary: "Sorted lookup tree." },
          { title: "Seq Scan", summary: "Full table read." },
          { title: "Covering Index", summary: "Avoids heap fetch." },
          { title: "Connection Pool", summary: "Reuses TCP sockets." },
        ],
      },
    ],
  };
  const offlineParts = splitExistingConceptOffline(giantLesson, "auto");
  assert.equal(offlineParts.lessons.length, 2);
  assert.equal(offlineParts.seriesTitle, "SQL Tuning Deep Dive");
});

test("diagnoseNonLessonJson explains truncated, syntax error, missing schema, and plain notes", () => {
  assert.equal(
    diagnoseNonLessonJson('{"seriesTitle": "Docker", "lessons": [{"title": "Part 1"').kind,
    "truncated"
  );
  assert.equal(
    diagnoseNonLessonJson('{"title": "Docker", "blocks": [,}]}').kind,
    "syntax"
  );
  assert.equal(
    diagnoseNonLessonJson('{"title": "Just an object"}').kind,
    "missing_schema"
  );
  assert.equal(
    diagnoseNonLessonJson('[{"title": "Only one"}]').kind,
    "missing_schema"
  );
  assert.equal(
    diagnoseNonLessonJson("docker ps lists running containers").kind,
    "plain_notes"
  );
});

test("folderPaths supports 1-level subfolders without breaking CI/CD slashes", () => {
  assert.deepEqual(parseFolderPath("AWS / EC2"), {
    parent: "AWS",
    child: "EC2",
    full: "AWS / EC2",
    isSubfolder: true,
  });
  assert.deepEqual(parseFolderPath("AWS / CI/CD"), {
    parent: "AWS",
    child: "CI/CD",
    full: "AWS / CI/CD",
    isSubfolder: true,
  });
  assert.deepEqual(parseFolderPath("CI/CD Basics"), {
    parent: null,
    child: "CI/CD Basics",
    full: "CI/CD Basics",
    isSubfolder: false,
  });
  assert.equal(formatFolderPath("AWS", "EC2"), "AWS / EC2");
  assert.equal(formatFolderPath("AWS", "Sub / Deep"), "AWS / Sub - Deep");

  const items = [
    { id: "1", name: "AWS / EC2", description: "", total: 7, completed: 2 },
    { id: "2", name: "AWS / CI/CD", description: "", total: 7, completed: 1 },
    { id: "3", name: "Docker", description: "Containers", total: 4, completed: 4 },
  ];

  const root = groupFoldersForRoot(items);
  assert.equal(root.length, 2);
  const aws = root.find((f) => f.name === "AWS");
  assert.ok(aws);
  assert.equal(aws.total, 14);
  assert.equal(aws.completed, 3);
  assert.equal(aws.subfolderCount, 2);
  assert.equal(aws.isParentGroup, true);
  assert.equal(aws.description, "2 subfolders");

  const subs = getSubfoldersForParent(items, "AWS");
  assert.deepEqual(subs.map((s) => s.shortName), ["CI/CD", "EC2"]);

  const scope = makeParentScopeValue("AWS");
  assert.equal(matchesFolderScope("AWS / EC2", scope), true);
  assert.equal(matchesFolderScope("AWS", scope), true);
  assert.equal(matchesFolderScope("Docker", scope), false);
  assert.equal(matchesFolderScope("AWS / EC2", "AWS / S3"), false);

  const opts = buildFolderScopeOptions(["AWS / EC2", "AWS / CI/CD", "Docker"]);
  assert.deepEqual(opts.map((o) => o.label), [
    "AWS (All)",
    "AWS / CI/CD",
    "AWS / EC2",
    "Docker",
  ]);
});

test("series schema accepts up to 15 parts and prompt advertises Auto (2-10)", () => {
  const prompt = buildLessonSeriesPromptTemplate(["AWS / EC2"], "enhance", "auto");
  assert.ok(prompt.includes("between 2 and 10"));

  const prompt7 = buildLessonSeriesPromptTemplate(["AWS / EC2"], "enhance", 7);
  assert.ok(prompt7.includes("EXACTLY 7 progressive parts"));
});
