import * as SQLite from "expo-sqlite";
import {
  ConceptLinkSchema,
  ConceptSchema,
  FeynmanAttemptSchema,
  SectionSchema,
  extractJsonObject,
  normalizeFlexibleLessonJson,
  parseStoredLessonBlocks,
  type Concept,
  type ConceptLink,
  type ConceptLinkRelation,
  type FeynmanAttempt,
  type FeynmanSelfRating,
  type LessonBlock,
  type Section,
} from "@/schemas/lesson";
import {
  WELCOME_SECTION_DESCRIPTION,
  WELCOME_SECTION_NAME,
  buildWelcomeConcept,
} from "@/db/welcomeLesson";
import { slugify } from "@/services/markdownParser";
import { formatSeriesPartTitle } from "@/schemas/lesson";
import {
  AI_REVIEW_SKIPPED_MARKER,
  parseFeynmanDraft,
  serializeFeynmanDraft,
  type FeynmanDraft,
} from "@/services/feynmanEngine";
import type { JourneyEdge } from "@/services/journeyGraph";
import type {
  FolderQuizMode,
  FolderQuizQuestion,
  SavedFolderQuiz,
} from "@/services/folderQuizService";
import {
  ActiveClockStateSchema,
  ClockSessionSchema,
  DEFAULT_POMODORO_CONFIG,
  PomodoroConfigSchema,
  type ActiveClockState,
  type ClockMode,
  type ClockSession,
  type PomodoroConfig,
} from "@/schemas/clock";

const DB_NAME = "omega_local.db";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initPromise: Promise<void> | null = null;

interface ConceptRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  tagline: string;
  source_hash: string;
  sort_order: number | null;
  is_custom_override: number;
  updated_at: string;
  deleted_at: string | null;
  blocks_json: string;
  completed_at: string | null;
  next_review_at: string | null;
  interval_days: number | null;
  ease_factor: number | null;
  repetitions: number | null;
  feynman_note: string | null;
}

interface FeynmanAttemptRow {
  id: string;
  concept_id: string;
  explanation: string;
  self_rating: string;
  ai_clarity_score: number | null;
  offline_coverage_score: number | null;
  ai_provider: string | null;
  what_clicked: string | null;
  missing_gap: string | null;
  gap_closed: number | null;
  is_custom_override: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ConceptLinkRow {
  id: string;
  source_id: string;
  target_id: string;
  relation: string;
  is_custom_override: number;
  updated_at: string;
  deleted_at: string | null;
}

interface SectionRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface ConceptWithProgress extends Concept {
  completedAt: string | null;
  nextReviewAt: string | null;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  feynmanNote: string | null;
}

function generateId(): string {
  const segment = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .slice(1);
  return `${segment()}${segment()}-${segment()}-4${segment().slice(1)}-8${segment().slice(1)}-${segment()}${segment()}${segment()}`;
}

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  }
  return dbPromise;
}

export function initDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = runInitDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function runInitDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA cache_size = -16000;
    PRAGMA temp_store = MEMORY;
    CREATE TABLE IF NOT EXISTS sections (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tagline TEXT NOT NULL,
      source_hash TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_custom_override INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      blocks_json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS lesson_progress (
      concept_id TEXT PRIMARY KEY NOT NULL,
      completed_at TEXT,
      next_review_at TEXT,
      interval_days INTEGER NOT NULL DEFAULT 0,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      repetitions INTEGER NOT NULL DEFAULT 0,
      feynman_note TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (concept_id) REFERENCES concepts(id)
    );
    CREATE TABLE IF NOT EXISTS feynman_attempts (
      id TEXT PRIMARY KEY NOT NULL,
      concept_id TEXT NOT NULL,
      explanation TEXT NOT NULL,
      self_rating TEXT NOT NULL,
      ai_clarity_score INTEGER,
      offline_coverage_score INTEGER NOT NULL DEFAULT 3,
      ai_provider TEXT NOT NULL DEFAULT '',
      what_clicked TEXT NOT NULL DEFAULT '',
      missing_gap TEXT NOT NULL DEFAULT '',
      gap_closed INTEGER NOT NULL DEFAULT 0,
      is_custom_override INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      FOREIGN KEY (concept_id) REFERENCES concepts(id)
    );
    CREATE TABLE IF NOT EXISTS concept_links (
      id TEXT PRIMARY KEY NOT NULL,
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      relation TEXT NOT NULL DEFAULT 'prerequisite',
      is_custom_override INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      UNIQUE(source_id, target_id)
    );
    CREATE TABLE IF NOT EXISTS journey_graphs (
      scope TEXT PRIMARY KEY NOT NULL,
      signature TEXT NOT NULL,
      edges_json TEXT NOT NULL,
      provider_label TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saved_quizzes (
      id TEXT PRIMARY KEY NOT NULL,
      folder_name TEXT NOT NULL,
      title TEXT NOT NULL,
      difficulty_mode TEXT NOT NULL DEFAULT 'mixed',
      questions_json TEXT NOT NULL,
      last_score INTEGER,
      last_total INTEGER,
      last_taken_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      is_custom_override INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS clock_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'stopwatch',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      section_name TEXT,
      concept_id TEXT,
      is_custom_override INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_concepts_deleted_cat ON concepts(deleted_at, category);
    CREATE INDEX IF NOT EXISTS idx_concepts_deleted_sort ON concepts(deleted_at, is_custom_override DESC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_progress_next_review ON lesson_progress(next_review_at);
    CREATE INDEX IF NOT EXISTS idx_feynman_attempts_concept ON feynman_attempts(concept_id, deleted_at, created_at);
    CREATE INDEX IF NOT EXISTS idx_feynman_attempts_pending ON feynman_attempts(deleted_at, ai_clarity_score, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_concept_links_active ON concept_links(deleted_at, source_id, target_id);
    CREATE INDEX IF NOT EXISTS idx_saved_quizzes_active ON saved_quizzes(deleted_at, updated_at);
    CREATE INDEX IF NOT EXISTS idx_clock_sessions_active ON clock_sessions(deleted_at, started_at);
  `);

  // Safe idempotent migration for sections.description
  const sectionCols = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(sections)"
  );
  if (!sectionCols.some((c) => c.name === "description")) {
    await db.execAsync(
      "ALTER TABLE sections ADD COLUMN description TEXT NOT NULL DEFAULT '';"
    );
  }

  // Safe idempotent migration for concepts.sort_order
  const conceptCols = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(concepts)"
  );
  if (!conceptCols.some((c) => c.name === "sort_order")) {
    await db.execAsync(
      "ALTER TABLE concepts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;"
    );
  }

  // Safe idempotent migrations for existing local SQLite databases
  const progressCols = await db.getAllAsync<{ name: string; notnull: number }>(
    "PRAGMA table_info(lesson_progress)"
  );
  const colSet = new Set(progressCols.map((c) => c.name));
  const completedCol = progressCols.find((c) => c.name === "completed_at");

  if (completedCol && completedCol.notnull === 1) {
    // Rebuild lesson_progress so completed_at is nullable (required for Forgot/Shaky SM-2 ratings)
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS lesson_progress_v2 (
        concept_id TEXT PRIMARY KEY NOT NULL,
        completed_at TEXT,
        next_review_at TEXT,
        interval_days INTEGER NOT NULL DEFAULT 0,
        ease_factor REAL NOT NULL DEFAULT 2.5,
        repetitions INTEGER NOT NULL DEFAULT 0,
        feynman_note TEXT,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (concept_id) REFERENCES concepts(id)
      );
      INSERT OR REPLACE INTO lesson_progress_v2 (concept_id, completed_at, updated_at)
      SELECT concept_id, completed_at, updated_at FROM lesson_progress;
      DROP TABLE lesson_progress;
      ALTER TABLE lesson_progress_v2 RENAME TO lesson_progress;
    `);
  } else {
    if (!colSet.has("next_review_at")) {
      await db.execAsync("ALTER TABLE lesson_progress ADD COLUMN next_review_at TEXT;");
    }
    if (!colSet.has("interval_days")) {
      await db.execAsync("ALTER TABLE lesson_progress ADD COLUMN interval_days INTEGER NOT NULL DEFAULT 0;");
    }
    if (!colSet.has("ease_factor")) {
      await db.execAsync("ALTER TABLE lesson_progress ADD COLUMN ease_factor REAL NOT NULL DEFAULT 2.5;");
    }
    if (!colSet.has("repetitions")) {
      await db.execAsync("ALTER TABLE lesson_progress ADD COLUMN repetitions INTEGER NOT NULL DEFAULT 0;");
    }
    if (!colSet.has("feynman_note")) {
      await db.execAsync("ALTER TABLE lesson_progress ADD COLUMN feynman_note TEXT;");
    }
  }

  // One-time backfill of existing feynman_note explanations into feynman_attempts
  const legacyNotes = await db.getAllAsync<{
    concept_id: string;
    feynman_note: string;
    completed_at: string | null;
    updated_at: string;
  }>(
    `SELECT p.concept_id, p.feynman_note, p.completed_at, p.updated_at
     FROM lesson_progress p
     WHERE p.feynman_note IS NOT NULL AND TRIM(p.feynman_note) != ''
       AND NOT EXISTS (
         SELECT 1 FROM feynman_attempts fa WHERE fa.concept_id = p.concept_id
       )`
  );
  for (const row of legacyNotes) {
    const ts = row.updated_at || new Date().toISOString();
    await db.runAsync(
      `INSERT INTO feynman_attempts (
         id, concept_id, explanation, self_rating, ai_clarity_score,
         offline_coverage_score, ai_provider, what_clicked, missing_gap,
         gap_closed, is_custom_override, created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, ?, NULL, 4, '', '', '', 0, 1, ?, ?, NULL)`,
      [
        generateId(),
        row.concept_id,
        row.feynman_note.trim(),
        row.completed_at ? "nailed" : "shaky",
        ts,
        ts,
      ]
    );
  }

  await seedStarterLessonIfFreshInstall();
}

export async function ensureSection(
  name: string,
  description = ""
): Promise<Section> {
  const db = await getDb();
  const trimmed = name.trim() || "General";
  const desc = description.trim();
  const now = new Date().toISOString();

  const existing = await db.getFirstAsync<SectionRow>(
    "SELECT id, name, description, sort_order, updated_at, deleted_at FROM sections WHERE name = ?",
    [trimmed]
  );

  if (existing) {
    const nextDesc = desc || existing.description || "";
    if (existing.deleted_at !== null || (desc && desc !== existing.description)) {
      await db.runAsync(
        "UPDATE sections SET description = ?, deleted_at = NULL, updated_at = ? WHERE id = ?",
        [nextDesc, now, existing.id]
      );
    }
    return SectionSchema.parse({
      id: existing.id,
      name: existing.name,
      description: nextDesc,
      sortOrder: existing.sort_order,
      updatedAt: existing.updated_at,
      deletedAt: null,
    });
  }

  const countRow = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM sections"
  );
  const sortOrder = countRow?.count ?? 0;
  const id = generateId();

  await db.runAsync(
    `INSERT INTO sections (id, name, description, sort_order, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, NULL)`,
    [id, trimmed, desc, sortOrder, now]
  );

  return SectionSchema.parse({
    id,
    name: trimmed,
    description: desc,
    sortOrder,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function listSections(): Promise<Section[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<SectionRow>(
    `SELECT id, name, description, sort_order, updated_at, deleted_at
     FROM sections
     WHERE deleted_at IS NULL
     ORDER BY sort_order ASC, name ASC`
  );
  return rows.map((row) =>
    SectionSchema.parse({
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      sortOrder: row.sort_order,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    })
  );
}

async function seedStarterLessonIfFreshInstall(): Promise<void> {
  const db = await getDb();
  const welcome = buildWelcomeConcept();
  const countRow = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM concepts"
  );

  if ((countRow?.count ?? 0) === 0) {
    await ensureSection(WELCOME_SECTION_NAME, WELCOME_SECTION_DESCRIPTION);
    await db.runAsync(
      `INSERT OR IGNORE INTO concepts (id, slug, title, category, tagline, source_hash, sort_order, is_custom_override, updated_at, deleted_at, blocks_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        welcome.id,
        welcome.slug,
        welcome.title,
        welcome.category,
        welcome.tagline,
        welcome.sourceHash,
        0,
        0,
        welcome.updatedAt,
        null,
        JSON.stringify(welcome.blocks),
      ]
    );
    return;
  }

  // Auto-upgrade the untouched starter lesson when Getting Started content evolves
  const existingWelcome = await db.getFirstAsync<{
    id: string;
    source_hash: string;
    is_custom_override: number;
    deleted_at: string | null;
  }>(
    `SELECT id, source_hash, is_custom_override, deleted_at
     FROM concepts WHERE slug = ?`,
    [welcome.slug]
  );

  if (
    existingWelcome &&
    existingWelcome.deleted_at === null &&
    existingWelcome.is_custom_override === 0 &&
    existingWelcome.source_hash !== welcome.sourceHash
  ) {
    await db.runAsync(
      `UPDATE concepts
       SET title = ?, tagline = ?, source_hash = ?, blocks_json = ?, updated_at = ?
       WHERE id = ?`,
      [
        welcome.title,
        welcome.tagline,
        welcome.sourceHash,
        JSON.stringify(welcome.blocks),
        welcome.updatedAt,
        existingWelcome.id,
      ]
    );
  }
}

const parsedConceptCache = new Map<string, { sig: string; concept: Concept }>();

function rowToConcept(row: ConceptRow): ConceptWithProgress {
  const sig = `${row.updated_at}|${row.source_hash}|${row.sort_order ?? 0}|${row.is_custom_override}|${row.category}|${row.slug}|${row.title}|${row.tagline.length}|${row.blocks_json.length}`;
  let cached = parsedConceptCache.get(row.id);
  let concept: Concept;

  if (cached && cached.sig === sig) {
    concept = cached.concept;
  } else {
    const parsedBlocks = parseStoredLessonBlocks(row.blocks_json);
    concept = ConceptSchema.parse({
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      tagline: row.tagline,
      sourceHash: row.source_hash,
      sortOrder: row.sort_order ?? 0,
      isCustomOverride: row.is_custom_override === 1,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      blocks: parsedBlocks,
    });
    parsedConceptCache.set(row.id, { sig, concept });
  }

  return {
    ...concept,
    completedAt: row.completed_at,
    nextReviewAt: row.next_review_at,
    intervalDays: row.interval_days ?? 0,
    easeFactor: row.ease_factor ?? 2.5,
    repetitions: row.repetitions ?? 0,
    feynmanNote: row.feynman_note,
  };
}

export async function listConcepts(): Promise<ConceptWithProgress[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ConceptRow>(`
    SELECT c.*,
           p.completed_at,
           p.next_review_at,
           p.interval_days,
           p.ease_factor,
           p.repetitions,
           p.feynman_note
    FROM concepts c
    LEFT JOIN lesson_progress p ON p.concept_id = c.id
    WHERE c.deleted_at IS NULL
    ORDER BY c.is_custom_override DESC, c.updated_at DESC
  `);
  return rows.map(rowToConcept);
}

export async function importConceptJson(
  rawText: string,
  overrideSection?: string
): Promise<ConceptWithProgress> {
  const extracted = extractJsonObject(rawText);
  const decoded: unknown = JSON.parse(extracted);
  const input = normalizeFlexibleLessonJson(decoded);
  return saveCustomConcept({
    ...input,
    category: overrideSection?.trim() || input.category,
    allowOverwrite: false,
  });
}

/**
 * Atomically saves a multi-part lesson series inside one SQLite transaction:
 * - Creates sequential Unread parts ("Part 1/N · Title")
 * - Auto-chains prerequisite concept_links: Part 1 -> Part 2 -> ... -> Part N
 * - Optionally replaces a giant lesson (rewiring incoming links to Part 1,
 *   outgoing links from Part N, and soft-deleting the replaced concept)
 */
export async function saveLessonSeries(params: {
  category: string;
  lessons: Array<{ title: string; tagline: string; blocks: LessonBlock[] }>;
  prefixPartNumbers?: boolean;
  replaceConceptId?: string | null;
}): Promise<ConceptWithProgress[]> {
  if (params.lessons.length === 0) {
    throw new Error("Select at least 1 lesson part to save.");
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const section = await ensureSection(params.category);
  const total = params.lessons.length;
  const shouldPrefix = params.prefixPartNumbers !== false && total > 1;
  const saved: ConceptWithProgress[] = [];

  await db.withTransactionAsync(async () => {
    let baseSortOrder = 0;
    if (params.replaceConceptId) {
      const orig = await db.getFirstAsync<{
        category: string;
        sort_order: number | null;
      }>("SELECT category, sort_order FROM concepts WHERE id = ?", [
        params.replaceConceptId,
      ]);
      if (orig && orig.category === section.name && orig.sort_order !== null) {
        baseSortOrder = orig.sort_order;
      } else {
        const countRow = await db.getFirstAsync<{ count: number }>(
          "SELECT COUNT(*) as count FROM concepts WHERE category = ? AND deleted_at IS NULL",
          [section.name]
        );
        baseSortOrder = countRow?.count ?? 0;
      }
    } else {
      const countRow = await db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) as count FROM concepts WHERE category = ? AND deleted_at IS NULL",
        [section.name]
      );
      baseSortOrder = countRow?.count ?? 0;
    }

    // Reserve unique slugs across existing DB rows and this batch
    const takenSlugs = new Set<string>();
    const existingSlugRows = await db.getAllAsync<{ slug: string }>(
      "SELECT slug FROM concepts"
    );
    for (const r of existingSlugRows) {
      takenSlugs.add(r.slug);
    }

    for (let i = 0; i < total; i++) {
      const rawLesson = params.lessons[i];
      const finalTitle = shouldPrefix
        ? formatSeriesPartTitle(rawLesson.title, i, total)
        : rawLesson.title.trim();

      const baseSlug = slugify(finalTitle);
      let slug = baseSlug;
      if (takenSlugs.has(slug)) {
        let suffix = 2;
        while (takenSlugs.has(`${baseSlug}-${suffix}`)) {
          suffix += 1;
        }
        slug = `${baseSlug}-${suffix}`;
      }
      takenSlugs.add(slug);

      const id = generateId();
      const sortOrder = baseSortOrder + i;
      const concept = ConceptSchema.parse({
        id,
        slug,
        title: finalTitle,
        category: section.name,
        tagline: rawLesson.tagline.trim() || `Part ${i + 1} of ${section.name}.`,
        sourceHash: `custom-series-${now}-${i}`,
        sortOrder,
        isCustomOverride: true,
        updatedAt: now,
        deletedAt: null,
        blocks: rawLesson.blocks,
      });

      await db.runAsync(
        `INSERT INTO concepts (id, slug, title, category, tagline, source_hash, sort_order, is_custom_override, updated_at, deleted_at, blocks_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, ?)`,
        [
          concept.id,
          concept.slug,
          concept.title,
          concept.category,
          concept.tagline,
          concept.sourceHash,
          concept.sortOrder,
          concept.updatedAt,
          JSON.stringify(concept.blocks),
        ]
      );

      saved.push({
        ...concept,
        completedAt: null,
        nextReviewAt: null,
        intervalDays: 0,
        easeFactor: 2.5,
        repetitions: 0,
        feynmanNote: null,
      });
    }

    // Auto-chain prerequisite links: Part 1 -> Part 2 -> ... -> Part N
    for (let i = 0; i < saved.length - 1; i++) {
      const fromId = saved[i].id;
      const toId = saved[i + 1].id;
      await db.runAsync(
        `INSERT INTO concept_links (id, source_id, target_id, relation, is_custom_override, updated_at, deleted_at)
         VALUES (?, ?, ?, 'prerequisite', 1, ?, NULL)
         ON CONFLICT(source_id, target_id) DO UPDATE SET
           relation = 'prerequisite',
           is_custom_override = 1,
           updated_at = excluded.updated_at,
           deleted_at = NULL`,
        [generateId(), fromId, toId, now]
      );
    }

    // If replacing an existing giant lesson, rewire its Journey links onto Part 1 / Part N and soft-delete it
    if (params.replaceConceptId && saved.length > 0) {
      const firstId = saved[0].id;
      const lastId = saved[saved.length - 1].id;
      const newIds = new Set(saved.map((c) => c.id));

      const oldLinks = await db.getAllAsync<ConceptLinkRow>(
        `SELECT * FROM concept_links
         WHERE deleted_at IS NULL AND (source_id = ? OR target_id = ?)`,
        [params.replaceConceptId, params.replaceConceptId]
      );

      for (const lnk of oldLinks) {
        if (lnk.target_id === params.replaceConceptId && !newIds.has(lnk.source_id)) {
          await db.runAsync(
            `INSERT INTO concept_links (id, source_id, target_id, relation, is_custom_override, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, 1, ?, NULL)
             ON CONFLICT(source_id, target_id) DO UPDATE SET
               relation = excluded.relation,
               is_custom_override = 1,
               updated_at = excluded.updated_at,
               deleted_at = NULL`,
            [generateId(), lnk.source_id, firstId, lnk.relation, now]
          );
        } else if (
          lnk.source_id === params.replaceConceptId &&
          !newIds.has(lnk.target_id)
        ) {
          await db.runAsync(
            `INSERT INTO concept_links (id, source_id, target_id, relation, is_custom_override, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, 1, ?, NULL)
             ON CONFLICT(source_id, target_id) DO UPDATE SET
               relation = excluded.relation,
               is_custom_override = 1,
               updated_at = excluded.updated_at,
               deleted_at = NULL`,
            [generateId(), lastId, lnk.target_id, lnk.relation, now]
          );
        }
      }

      await db.runAsync(
        `UPDATE concept_links SET deleted_at = ?, updated_at = ?, is_custom_override = 1
         WHERE deleted_at IS NULL AND (source_id = ? OR target_id = ?)`,
        [now, now, params.replaceConceptId, params.replaceConceptId]
      );
      await db.runAsync(
        `UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE id = ?`,
        [now, now, params.replaceConceptId]
      );
      await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
        params.replaceConceptId,
      ]);
      parsedConceptCache.delete(params.replaceConceptId);
    }
  });

  return saved;
}

export async function softDeleteConcept(conceptId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE id = ?",
      [now, now, conceptId]
    );
    await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
      conceptId,
    ]);
  });
  parsedConceptCache.delete(conceptId);
}

/**
 * Deletes multiple concepts atomically inside a single SQLite transaction
 * using chunked parameterized IN (...) clauses (avoids 2*N disk commits).
 */
export async function softDeleteConceptsBatch(conceptIds: string[]): Promise<void> {
  if (conceptIds.length === 0) return;
  const db = await getDb();
  const now = new Date().toISOString();
  const CHUNK_SIZE = 400;
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < conceptIds.length; i += CHUNK_SIZE) {
      const chunk = conceptIds.slice(i, i + CHUNK_SIZE);
      const placeholders = chunk.map(() => "?").join(", ");
      await db.runAsync(
        `UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE id IN (${placeholders})`,
        [now, now, ...chunk]
      );
      await db.runAsync(
        `DELETE FROM lesson_progress WHERE concept_id IN (${placeholders})`,
        chunk
      );
    }
  });
  for (const id of conceptIds) {
    parsedConceptCache.delete(id);
  }
}

export async function renameSection(
  sectionId: string | null,
  oldName: string,
  newName: string,
  description?: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const db = await getDb();
  const now = new Date().toISOString();

  if (sectionId) {
    if (description !== undefined) {
      await db.runAsync(
        "UPDATE sections SET name = ?, description = ?, updated_at = ? WHERE id = ?",
        [trimmed, description.trim(), now, sectionId]
      );
    } else {
      await db.runAsync(
        "UPDATE sections SET name = ?, updated_at = ? WHERE id = ?",
        [trimmed, now, sectionId]
      );
    }
  }

  if (trimmed !== oldName) {
    await db.runAsync(
      "UPDATE concepts SET category = ?, updated_at = ?, is_custom_override = 1 WHERE category = ? AND deleted_at IS NULL",
      [trimmed, now, oldName]
    );

    // Rename any 1-level subfolders ("oldName / Child" -> "trimmed / Child")
    const prefix = `${oldName} / `;
    const childSections = await db.getAllAsync<{ id: string; name: string }>(
      "SELECT id, name FROM sections WHERE name LIKE ? AND deleted_at IS NULL",
      [`${prefix}%`]
    );
    for (const child of childSections) {
      const nextChildName = `${trimmed} / ${child.name.slice(prefix.length)}`;
      await db.runAsync(
        "UPDATE sections SET name = ?, updated_at = ? WHERE id = ?",
        [nextChildName, now, child.id]
      );
      await db.runAsync(
        "UPDATE concepts SET category = ?, updated_at = ?, is_custom_override = 1 WHERE category = ? AND deleted_at IS NULL",
        [nextChildName, now, child.name]
      );
    }
  }
}

export async function deleteSectionAndLessons(
  sectionId: string | null,
  sectionName: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const prefix = `${sectionName} / `;

  const matching = await db.getAllAsync<{ id: string }>(
    "SELECT id FROM concepts WHERE (category = ? OR category LIKE ?) AND deleted_at IS NULL",
    [sectionName, `${prefix}%`]
  );
  for (const row of matching) {
    await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
      row.id,
    ]);
  }
  await db.runAsync(
    "UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE (category = ? OR category LIKE ?) AND deleted_at IS NULL",
    [now, now, sectionName, `${prefix}%`]
  );
  if (sectionId) {
    await db.runAsync(
      "UPDATE sections SET deleted_at = ?, updated_at = ? WHERE id = ?",
      [now, now, sectionId]
    );
  }
  await db.runAsync(
    "UPDATE sections SET deleted_at = ?, updated_at = ? WHERE (name = ? OR name LIKE ?) AND deleted_at IS NULL",
    [now, now, sectionName, `${prefix}%`]
  );
}

/**
 * Atomically moves one or more lessons to another folder or 1-level subfolder
 * (creating the destination section if it does not exist yet).
 */
export async function moveConceptsToCategory(
  conceptIds: string[],
  targetCategory: string
): Promise<string> {
  const uniqueIds = Array.from(new Set(conceptIds.filter(Boolean)));
  const cleanedTarget = targetCategory.trim();
  if (uniqueIds.length === 0 || !cleanedTarget) {
    return cleanedTarget;
  }

  const db = await getDb();
  const now = new Date().toISOString();
  const section = await ensureSection(cleanedTarget);

  const countRow = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM concepts WHERE category = ? AND deleted_at IS NULL",
    [section.name]
  );
  let nextSortOrder = countRow?.count ?? 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const id of uniqueIds) {
      const existing = await tx.getFirstAsync<{ category: string }>(
        "SELECT category FROM concepts WHERE id = ? AND deleted_at IS NULL",
        [id]
      );
      if (!existing || existing.category === section.name) continue;
      await tx.runAsync(
        `UPDATE concepts
         SET category = ?, sort_order = ?, updated_at = ?, is_custom_override = 1
         WHERE id = ? AND deleted_at IS NULL`,
        [section.name, nextSortOrder, now, id]
      );
      nextSortOrder += 1;
    }
  });

  return section.name;
}

export async function saveCustomConcept(input: {
  slug?: string;
  title: string;
  category: string;
  tagline: string;
  blocks: LessonBlock[];
  allowOverwrite?: boolean;
}): Promise<ConceptWithProgress> {
  const db = await getDb();
  const now = new Date().toISOString();
  const section = await ensureSection(input.category);
  const baseSlug = input.slug ? slugify(input.slug) : slugify(input.title);
  const shouldOverwrite = input.allowOverwrite !== false;

  let slug = baseSlug;
  let existing: { id: string; sort_order: number | null } | null = null;

  if (shouldOverwrite) {
    existing = await db.getFirstAsync<{ id: string; sort_order: number | null }>(
      "SELECT id, sort_order FROM concepts WHERE slug = ?",
      [slug]
    );
  } else {
    const takenRows = await db.getAllAsync<{ slug: string }>(
      "SELECT slug FROM concepts WHERE slug = ? OR slug LIKE ?",
      [baseSlug, `${baseSlug}-%`]
    );
    const takenSet = new Set(takenRows.map((r) => r.slug));
    if (takenSet.has(baseSlug)) {
      let suffix = 2;
      while (takenSet.has(`${baseSlug}-${suffix}`)) {
        suffix += 1;
      }
      slug = `${baseSlug}-${suffix}`;
    }
  }

  let sortOrder = existing?.sort_order ?? null;
  if (sortOrder === null) {
    const countRow = await db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) as count FROM concepts WHERE category = ? AND deleted_at IS NULL",
      [section.name]
    );
    sortOrder = countRow?.count ?? 0;
  }

  const id = existing?.id ?? generateId();
  const concept = ConceptSchema.parse({
    id,
    slug,
    title: input.title,
    category: section.name,
    tagline: input.tagline,
    sourceHash: `custom-${now}`,
    sortOrder,
    isCustomOverride: true,
    updatedAt: now,
    deletedAt: null,
    blocks: input.blocks,
  });

  await db.runAsync(
    `INSERT INTO concepts (id, slug, title, category, tagline, source_hash, sort_order, is_custom_override, updated_at, deleted_at, blocks_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, ?)
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       category = excluded.category,
       tagline = excluded.tagline,
       source_hash = excluded.source_hash,
       is_custom_override = 1,
       updated_at = excluded.updated_at,
       deleted_at = NULL,
       blocks_json = excluded.blocks_json`,
    [
      concept.id,
      concept.slug,
      concept.title,
      concept.category,
      concept.tagline,
      concept.sourceHash,
      concept.sortOrder,
      concept.updatedAt,
      JSON.stringify(concept.blocks),
    ]
  );

  return {
    ...concept,
    completedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    feynmanNote: null,
  };
}

export async function updateExistingConcept(
  conceptId: string,
  input: {
    title: string;
    category: string;
    tagline: string;
    blocks: LessonBlock[];
  }
): Promise<ConceptWithProgress> {
  const db = await getDb();
  const now = new Date().toISOString();
  const section = await ensureSection(input.category);

  const existing = await db.getFirstAsync<{
    slug: string;
    sort_order: number | null;
  }>("SELECT slug, sort_order FROM concepts WHERE id = ?", [conceptId]);

  const baseSlug = slugify(input.title) || existing?.slug || `lesson-${Date.now()}`;
  let candidateSlug = baseSlug;
  let suffix = 2;
  while (true) {
    const collision = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM concepts WHERE slug = ? AND id != ?",
      [candidateSlug, conceptId]
    );
    if (!collision) break;
    candidateSlug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const concept = ConceptSchema.parse({
    id: conceptId,
    slug: candidateSlug,
    title: input.title.trim(),
    category: section.name,
    tagline: input.tagline.trim(),
    sourceHash: `edited-${now}`,
    sortOrder: existing?.sort_order ?? 0,
    isCustomOverride: true,
    updatedAt: now,
    deletedAt: null,
    blocks: input.blocks,
  });

  await db.runAsync(
    `UPDATE concepts SET
       slug = ?,
       title = ?,
       category = ?,
       tagline = ?,
       source_hash = ?,
       is_custom_override = 1,
       updated_at = ?,
       deleted_at = NULL,
       blocks_json = ?
     WHERE id = ?`,
    [
      concept.slug,
      concept.title,
      concept.category,
      concept.tagline,
      concept.sourceHash,
      concept.updatedAt,
      JSON.stringify(concept.blocks),
      conceptId,
    ]
  );

  const refreshed = await db.getFirstAsync<ConceptRow>(
    `SELECT c.*,
            p.completed_at,
            p.next_review_at,
            p.interval_days,
            p.ease_factor,
            p.repetitions,
            p.feynman_note
     FROM concepts c
     LEFT JOIN lesson_progress p ON p.concept_id = c.id
     WHERE c.id = ?`,
    [conceptId]
  );

  if (refreshed) {
    return rowToConcept(refreshed);
  }

  return {
    ...concept,
    completedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    feynmanNote: null,
  };
}

export async function updateConceptsOrder(orderedIds: string[]): Promise<void> {
  if (orderedIds.length === 0) return;
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (let idx = 0; idx < orderedIds.length; idx += 1) {
      await db.runAsync(
        `UPDATE concepts SET sort_order = ?, updated_at = ?, is_custom_override = 1 WHERE id = ?`,
        [idx, now, orderedIds[idx]]
      );
    }
  });
}

export interface FeynmanAttemptInput {
  explanation: string;
  selfRating: FeynmanSelfRating;
  aiClarityScore: number | null;
  offlineCoverageScore: number;
  aiProvider?: string;
  whatClicked?: string;
  missingGap?: string;
  gapClosed?: boolean;
}

export async function saveFeynmanReview(params: {
  conceptId: string;
  nextReviewAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  feynmanNote: string;
  markCompleted: boolean;
  attempt?: FeynmanAttemptInput;
}): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const existing = await db.getFirstAsync<{ completed_at: string | null }>(
    "SELECT completed_at FROM lesson_progress WHERE concept_id = ?",
    [params.conceptId]
  );
  const completedAt = params.markCompleted
    ? existing?.completed_at ?? now
    : existing?.completed_at ?? null;

  await db.runAsync(
    `INSERT INTO lesson_progress (concept_id, completed_at, next_review_at, interval_days, ease_factor, repetitions, feynman_note, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(concept_id) DO UPDATE SET
       completed_at = excluded.completed_at,
       next_review_at = excluded.next_review_at,
       interval_days = excluded.interval_days,
       ease_factor = excluded.ease_factor,
       repetitions = excluded.repetitions,
       feynman_note = excluded.feynman_note,
       updated_at = excluded.updated_at`,
    [
      params.conceptId,
      completedAt,
      params.nextReviewAt,
      params.intervalDays,
      params.easeFactor,
      params.repetitions,
      params.feynmanNote,
      now,
    ]
  );

  if (params.attempt && params.attempt.explanation.trim().length > 0) {
    const a = params.attempt;
    await db.runAsync(
      `INSERT INTO feynman_attempts (
         id, concept_id, explanation, self_rating, ai_clarity_score,
         offline_coverage_score, ai_provider, what_clicked, missing_gap,
         gap_closed, is_custom_override, created_at, updated_at, deleted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
      [
        generateId(),
        params.conceptId,
        a.explanation.trim(),
        a.selfRating,
        a.aiClarityScore,
        Math.min(5, Math.max(1, Math.round(a.offlineCoverageScore))),
        a.aiProvider?.trim() ?? "",
        a.whatClicked?.trim() ?? "",
        a.missingGap?.trim() ?? "",
        a.gapClosed ? 1 : 0,
        now,
        now,
      ]
    );
  }
}

export async function listFeynmanAttempts(
  conceptId: string
): Promise<FeynmanAttempt[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<FeynmanAttemptRow>(
    `SELECT * FROM feynman_attempts
     WHERE concept_id = ? AND deleted_at IS NULL
     ORDER BY created_at ASC`,
    [conceptId]
  );
  return rows.map(rowToFeynmanAttempt);
}

function rowToFeynmanAttempt(r: FeynmanAttemptRow): FeynmanAttempt {
  return FeynmanAttemptSchema.parse({
    id: r.id,
    conceptId: r.concept_id,
    explanation: r.explanation,
    selfRating:
      r.self_rating === "forgot" || r.self_rating === "shaky" || r.self_rating === "nailed"
        ? r.self_rating
        : "shaky",
    aiClarityScore: r.ai_clarity_score,
    offlineCoverageScore: r.offline_coverage_score ?? 3,
    aiProvider: r.ai_provider ?? "",
    whatClicked: r.what_clicked ?? "",
    missingGap: r.missing_gap ?? "",
    gapClosed: (r.gap_closed ?? 0) === 1,
    isCustomOverride: r.is_custom_override === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
  });
}

export async function updateFeynmanAttemptAiReview(params: {
  id: string;
  aiClarityScore: number | null;
  aiProvider: string;
  whatClicked?: string;
  missingGap?: string;
  gapClosed?: boolean;
  explanation?: string;
}): Promise<FeynmanAttempt | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  const existing = await db.getFirstAsync<FeynmanAttemptRow>(
    `SELECT * FROM feynman_attempts WHERE id = ? AND deleted_at IS NULL`,
    [params.id]
  );
  if (!existing) return null;

  const nextExplanation =
    params.explanation !== undefined ? params.explanation : existing.explanation;
  const nextWhatClicked =
    params.whatClicked !== undefined ? params.whatClicked.trim() : existing.what_clicked;
  const nextMissingGap =
    params.missingGap !== undefined ? params.missingGap.trim() : existing.missing_gap;
  const nextGapClosed =
    params.gapClosed !== undefined ? (params.gapClosed ? 1 : 0) : existing.gap_closed;

  await db.runAsync(
    `UPDATE feynman_attempts
     SET explanation = ?,
         ai_clarity_score = ?,
         ai_provider = ?,
         what_clicked = ?,
         missing_gap = ?,
         gap_closed = ?,
         is_custom_override = 1,
         updated_at = ?
     WHERE id = ?`,
    [
      nextExplanation,
      params.aiClarityScore,
      params.aiProvider.trim(),
      nextWhatClicked,
      nextMissingGap,
      nextGapClosed,
      now,
      params.id,
    ]
  );

  const updated = await db.getFirstAsync<FeynmanAttemptRow>(
    `SELECT * FROM feynman_attempts WHERE id = ?`,
    [params.id]
  );
  return updated ? rowToFeynmanAttempt(updated) : null;
}

export async function skipFeynmanAttemptAiReview(id: string): Promise<FeynmanAttempt | null> {
  return updateFeynmanAttemptAiReview({
    id,
    aiClarityScore: null,
    aiProvider: AI_REVIEW_SKIPPED_MARKER,
  });
}

export async function listPendingAiFeynmanItems(): Promise<{
  pendingAttempts: FeynmanAttempt[];
  draftConceptIds: string[];
}> {
  const db = await getDb();
  const [attemptRows, draftRows] = await Promise.all([
    db.getAllAsync<FeynmanAttemptRow>(
      `SELECT fa.*
       FROM feynman_attempts fa
       INNER JOIN concepts c ON c.id = fa.concept_id AND c.deleted_at IS NULL
       WHERE fa.deleted_at IS NULL
         AND fa.ai_clarity_score IS NULL
         AND COALESCE(fa.ai_provider, '') != ?
         AND TRIM(fa.explanation) != ''
       ORDER BY fa.created_at DESC`,
      [AI_REVIEW_SKIPPED_MARKER]
    ),
    db.getAllAsync<{ key: string; value: string }>(
      `SELECT key, value FROM app_meta WHERE key LIKE 'feynman_draft:%'`
    ),
  ]);

  const draftConceptIds: string[] = [];
  for (const row of draftRows) {
    if (parseFeynmanDraft(row.value)) {
      const conceptId = row.key.slice("feynman_draft:".length);
      if (conceptId) draftConceptIds.push(conceptId);
    }
  }

  return {
    pendingAttempts: attemptRows.map(rowToFeynmanAttempt),
    draftConceptIds,
  };
}

export async function listConceptLinks(): Promise<ConceptLink[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ConceptLinkRow>(
    `SELECT l.*
     FROM concept_links l
     INNER JOIN concepts s ON s.id = l.source_id AND s.deleted_at IS NULL
     INNER JOIN concepts t ON t.id = l.target_id AND t.deleted_at IS NULL
     WHERE l.deleted_at IS NULL
     ORDER BY l.updated_at ASC`
  );
  return rows.map((r) =>
    ConceptLinkSchema.parse({
      id: r.id,
      sourceId: r.source_id,
      targetId: r.target_id,
      relation: r.relation === "related" ? "related" : "prerequisite",
      isCustomOverride: r.is_custom_override === 1,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at,
    })
  );
}

export async function upsertConceptLink(params: {
  sourceId: string;
  targetId: string;
  relation: ConceptLinkRelation;
}): Promise<ConceptLink> {
  if (params.sourceId === params.targetId) {
    throw new Error("A lesson cannot connect to itself.");
  }
  const db = await getDb();
  const now = new Date().toISOString();

  // Soft-delete any reverse edge so there is never an A->B and B->A collision
  await db.runAsync(
    `UPDATE concept_links SET deleted_at = ?, updated_at = ?, is_custom_override = 1
     WHERE source_id = ? AND target_id = ? AND deleted_at IS NULL`,
    [now, now, params.targetId, params.sourceId]
  );

  const existing = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM concept_links WHERE source_id = ? AND target_id = ?`,
    [params.sourceId, params.targetId]
  );
  const id = existing?.id ?? generateId();

  await db.runAsync(
    `INSERT INTO concept_links (id, source_id, target_id, relation, is_custom_override, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, 1, ?, NULL)
     ON CONFLICT(source_id, target_id) DO UPDATE SET
       relation = excluded.relation,
       is_custom_override = 1,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [id, params.sourceId, params.targetId, params.relation, now]
  );

  return ConceptLinkSchema.parse({
    id,
    sourceId: params.sourceId,
    targetId: params.targetId,
    relation: params.relation,
    isCustomOverride: true,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function removeConceptLink(linkId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE concept_links SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE id = ?`,
    [now, now, linkId]
  );
}

export async function toggleConceptCompleted(
  conceptId: string,
  completed: boolean
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  if (completed) {
    await db.runAsync(
      `INSERT INTO lesson_progress (concept_id, completed_at, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(concept_id) DO UPDATE SET completed_at = excluded.completed_at, updated_at = excluded.updated_at`,
      [conceptId, now, now]
    );
  } else {
    // Keep SM-2 review schedule & Feynman notes intact when marking unread!
    await db.runAsync(
      `UPDATE lesson_progress SET completed_at = NULL, updated_at = ? WHERE concept_id = ?`,
      [now, conceptId]
    );
  }
}

export async function getCachedJourneyGraph(
  scope: string,
  signature: string
): Promise<{ edges: JourneyEdge[]; providerLabel: string } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    signature: string;
    edges_json: string;
    provider_label: string;
  }>(
    `SELECT signature, edges_json, provider_label FROM journey_graphs WHERE scope = ?`,
    [scope]
  );
  if (!row || row.signature !== signature) return null;
  try {
    const parsed = JSON.parse(row.edges_json) as JourneyEdge[];
    if (!Array.isArray(parsed)) return null;
    return { edges: parsed, providerLabel: row.provider_label };
  } catch {
    return null;
  }
}

export async function saveCachedJourneyGraph(
  scope: string,
  signature: string,
  edges: JourneyEdge[],
  providerLabel: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO journey_graphs (scope, signature, edges_json, provider_label, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(scope) DO UPDATE SET
       signature = excluded.signature,
       edges_json = excluded.edges_json,
       provider_label = excluded.provider_label,
       updated_at = excluded.updated_at`,
    [scope, signature, JSON.stringify(edges), providerLabel, now]
  );
}

export interface SyncSectionRecord {
  id: string;
  name: string;
  description: string;
  sort_order: number;
  updated_at: string;
  deleted_at: string | null;
}

export interface SyncConceptRecord {
  id: string;
  slug: string;
  title: string;
  category: string;
  tagline: string;
  source_hash: string;
  sort_order?: number;
  is_custom_override: boolean;
  blocks: LessonBlock[];
  updated_at: string;
  deleted_at: string | null;
}

export interface SyncProgressRecord {
  concept_id: string;
  completed_at: string | null;
  next_review_at: string | null;
  interval_days: number;
  ease_factor: number;
  repetitions: number;
  feynman_note: string | null;
  updated_at: string;
}

export interface SyncJourneyGraphRecord {
  scope: string;
  signature: string;
  edges: JourneyEdge[];
  provider_label: string;
  updated_at: string;
}

export interface SyncFeynmanAttemptRecord {
  id: string;
  concept_id: string;
  explanation: string;
  self_rating: string;
  ai_clarity_score: number | null;
  offline_coverage_score: number;
  ai_provider: string;
  what_clicked: string;
  missing_gap: string;
  gap_closed: boolean;
  is_custom_override: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface SyncConceptLinkRecord {
  id: string;
  source_id: string;
  target_id: string;
  relation: string;
  is_custom_override: boolean;
  updated_at: string;
  deleted_at: string | null;
}

export interface SyncClockSessionRecord {
  id: string;
  title: string;
  mode: string;
  duration_seconds: number;
  started_at: string;
  ended_at: string;
  section_name: string | null;
  concept_id: string | null;
  is_custom_override: boolean;
  updated_at: string;
  deleted_at: string | null;
}

export interface SyncSnapshotPayload {
  sections: SyncSectionRecord[];
  concepts: SyncConceptRecord[];
  progress: SyncProgressRecord[];
  journey_graphs: SyncJourneyGraphRecord[];
  feynman_attempts?: SyncFeynmanAttemptRecord[];
  concept_links?: SyncConceptLinkRecord[];
  clock_sessions?: SyncClockSessionRecord[];
}

export async function exportSyncSnapshot(): Promise<SyncSnapshotPayload> {
  const db = await getDb();

  const sectionRows = await db.getAllAsync<SectionRow>(
    `SELECT id, name, description, sort_order, updated_at, deleted_at FROM sections`
  );
  const conceptRows = await db.getAllAsync<{
    id: string;
    slug: string;
    title: string;
    category: string;
    tagline: string;
    source_hash: string;
    sort_order: number | null;
    is_custom_override: number;
    blocks_json: string;
    updated_at: string;
    deleted_at: string | null;
  }>(
    `SELECT id, slug, title, category, tagline, source_hash, sort_order, is_custom_override, blocks_json, updated_at, deleted_at FROM concepts`
  );
  const progressRows = await db.getAllAsync<{
    concept_id: string;
    completed_at: string | null;
    next_review_at: string | null;
    interval_days: number;
    ease_factor: number;
    repetitions: number;
    feynman_note: string | null;
    updated_at: string;
  }>(
    `SELECT concept_id, completed_at, next_review_at, interval_days, ease_factor, repetitions, feynman_note, updated_at FROM lesson_progress`
  );
  const graphRows = await db.getAllAsync<{
    scope: string;
    signature: string;
    edges_json: string;
    provider_label: string;
    updated_at: string;
  }>(
    `SELECT scope, signature, edges_json, provider_label, updated_at FROM journey_graphs`
  );
  const attemptRows = await db.getAllAsync<FeynmanAttemptRow>(
    `SELECT * FROM feynman_attempts`
  );
  const linkRows = await db.getAllAsync<ConceptLinkRow>(
    `SELECT * FROM concept_links`
  );
  const clockRows = await db.getAllAsync<ClockSessionRow>(
    `SELECT * FROM clock_sessions`
  );

  return {
    sections: sectionRows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description ?? "",
      sort_order: r.sort_order,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
    concepts: conceptRows.map((r) => {
      let blocks: LessonBlock[] = [];
      try {
        blocks = JSON.parse(r.blocks_json) as LessonBlock[];
      } catch {}
      return {
        id: r.id,
        slug: r.slug,
        title: r.title,
        category: r.category,
        tagline: r.tagline,
        source_hash: r.source_hash,
        sort_order: r.sort_order ?? 0,
        is_custom_override: r.is_custom_override === 1,
        blocks,
        updated_at: r.updated_at,
        deleted_at: r.deleted_at,
      };
    }),
    progress: progressRows,
    journey_graphs: graphRows.map((r) => {
      let edges: JourneyEdge[] = [];
      try {
        edges = JSON.parse(r.edges_json) as JourneyEdge[];
      } catch {}
      return {
        scope: r.scope,
        signature: r.signature,
        edges,
        provider_label: r.provider_label,
        updated_at: r.updated_at,
      };
    }),
    feynman_attempts: attemptRows.map((r) => ({
      id: r.id,
      concept_id: r.concept_id,
      explanation: r.explanation,
      self_rating: r.self_rating,
      ai_clarity_score: r.ai_clarity_score,
      offline_coverage_score: r.offline_coverage_score ?? 3,
      ai_provider: r.ai_provider ?? "",
      what_clicked: r.what_clicked ?? "",
      missing_gap: r.missing_gap ?? "",
      gap_closed: (r.gap_closed ?? 0) === 1,
      is_custom_override: r.is_custom_override === 1,
      created_at: r.created_at,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
    concept_links: linkRows.map((r) => ({
      id: r.id,
      source_id: r.source_id,
      target_id: r.target_id,
      relation: r.relation,
      is_custom_override: r.is_custom_override === 1,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
    clock_sessions: clockRows.map((r) => ({
      id: r.id,
      title: r.title,
      mode: r.mode,
      duration_seconds: r.duration_seconds,
      started_at: r.started_at,
      ended_at: r.ended_at,
      section_name: r.section_name,
      concept_id: r.concept_id,
      is_custom_override: r.is_custom_override === 1,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
  };
}

function isIncomingNewer(incomingIso: string, existingIso: string): boolean {
  const inc = Date.parse(incomingIso);
  const ext = Date.parse(existingIso);
  if (Number.isNaN(inc)) return false;
  if (Number.isNaN(ext)) return true;
  return inc >= ext;
}

export async function getAppMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = ?`,
    [key]
  );
  return row?.value ?? null;
}

export async function setAppMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function deleteAppMeta(key: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM app_meta WHERE key = ?`, [key]);
}

const FEYNMAN_DRAFT_PREFIX = "feynman_draft:";

export async function getFeynmanDraft(conceptId: string): Promise<FeynmanDraft | null> {
  const raw = await getAppMeta(`${FEYNMAN_DRAFT_PREFIX}${conceptId}`);
  return parseFeynmanDraft(raw);
}

export async function saveFeynmanDraft(
  conceptId: string,
  draft: FeynmanDraft
): Promise<void> {
  await setAppMeta(`${FEYNMAN_DRAFT_PREFIX}${conceptId}`, serializeFeynmanDraft(draft));
}

export async function clearFeynmanDraft(conceptId: string): Promise<void> {
  await deleteAppMeta(`${FEYNMAN_DRAFT_PREFIX}${conceptId}`);
}

interface SavedQuizRow {
  id: string;
  folder_name: string;
  title: string;
  difficulty_mode: string;
  questions_json: string;
  last_score: number | null;
  last_total: number | null;
  last_taken_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  is_custom_override: number;
}

export async function listSavedQuizzes(
  folderName?: string
): Promise<SavedFolderQuiz[]> {
  const db = await getDb();
  const rows = folderName
    ? await db.getAllAsync<SavedQuizRow>(
        `SELECT * FROM saved_quizzes WHERE deleted_at IS NULL AND folder_name = ? ORDER BY updated_at DESC`,
        [folderName]
      )
    : await db.getAllAsync<SavedQuizRow>(
        `SELECT * FROM saved_quizzes WHERE deleted_at IS NULL ORDER BY updated_at DESC`
      );

  const results: SavedFolderQuiz[] = [];
  for (const r of rows) {
    let questions: FolderQuizQuestion[] = [];
    try {
      const decoded = JSON.parse(r.questions_json) as unknown;
      if (Array.isArray(decoded)) {
        questions = decoded as FolderQuizQuestion[];
      }
    } catch {
      continue;
    }
    if (questions.length === 0) continue;
    const mode =
      r.difficulty_mode === "easy" ||
      r.difficulty_mode === "medium" ||
      r.difficulty_mode === "difficult" ||
      r.difficulty_mode === "mixed"
        ? (r.difficulty_mode as FolderQuizMode)
        : "mixed";
    results.push({
      id: r.id,
      folderName: r.folder_name,
      title: r.title,
      difficultyMode: mode,
      questions,
      lastScore: r.last_score,
      lastTotal: r.last_total,
      lastTakenAt: r.last_taken_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at,
      isCustomOverride: r.is_custom_override === 1,
    });
  }
  return results;
}

export async function saveFolderQuiz(input: {
  id?: string;
  folderName: string;
  title: string;
  difficultyMode: FolderQuizMode;
  questions: FolderQuizQuestion[];
  lastScore?: number | null;
  lastTotal?: number | null;
}): Promise<SavedFolderQuiz> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = input.id ?? generateId();
  const score = input.lastScore ?? null;
  const total = input.lastTotal ?? input.questions.length;
  const takenAt = score !== null ? now : null;

  await db.runAsync(
    `INSERT INTO saved_quizzes (
       id, folder_name, title, difficulty_mode, questions_json,
       last_score, last_total, last_taken_at, created_at, updated_at,
       deleted_at, is_custom_override
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       difficulty_mode = excluded.difficulty_mode,
       questions_json = excluded.questions_json,
       last_score = excluded.last_score,
       last_total = excluded.last_total,
       last_taken_at = excluded.last_taken_at,
       updated_at = excluded.updated_at,
       deleted_at = NULL`,
    [
      id,
      input.folderName,
      input.title.trim() || `${input.folderName} Quiz`,
      input.difficultyMode,
      JSON.stringify(input.questions),
      score,
      total,
      takenAt,
      now,
      now,
    ]
  );

  return {
    id,
    folderName: input.folderName,
    title: input.title.trim() || `${input.folderName} Quiz`,
    difficultyMode: input.difficultyMode,
    questions: input.questions,
    lastScore: score,
    lastTotal: total,
    lastTakenAt: takenAt,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    isCustomOverride: true,
  };
}

export async function updateSavedQuizScore(
  quizId: string,
  score: number,
  total: number
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE saved_quizzes
     SET last_score = ?, last_total = ?, last_taken_at = ?, updated_at = ?
     WHERE id = ?`,
    [score, total, now, now, quizId]
  );
}

export async function deleteSavedQuiz(quizId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE saved_quizzes SET deleted_at = ?, updated_at = ? WHERE id = ?`,
    [now, now, quizId]
  );
}

export async function applySyncSnapshot(
  snapshot: SyncSnapshotPayload
): Promise<void> {
  const db = await getDb();

  await db.withTransactionAsync(async () => {
    const [
      existingSectionRows,
      existingConceptRows,
      existingProgressRows,
      existingGraphRows,
      existingAttemptRows,
      existingLinkRows,
      existingClockRows,
    ] = await Promise.all([
      db.getAllAsync<{ id: string; name: string; updated_at: string }>(
        `SELECT id, name, updated_at FROM sections`
      ),
      db.getAllAsync<{ id: string; slug: string; updated_at: string }>(
        `SELECT id, slug, updated_at FROM concepts`
      ),
      db.getAllAsync<{ concept_id: string; updated_at: string }>(
        `SELECT concept_id, updated_at FROM lesson_progress`
      ),
      db.getAllAsync<{ scope: string; updated_at: string }>(
        `SELECT scope, updated_at FROM journey_graphs`
      ),
      db.getAllAsync<{ id: string; updated_at: string }>(
        `SELECT id, updated_at FROM feynman_attempts`
      ),
      db.getAllAsync<{ id: string; updated_at: string }>(
        `SELECT id, updated_at FROM concept_links`
      ),
      db.getAllAsync<{ id: string; updated_at: string }>(
        `SELECT id, updated_at FROM clock_sessions`
      ),
    ]);

    const secById = new Map(existingSectionRows.map((r) => [r.id, r]));
    const secByName = new Map(existingSectionRows.map((r) => [r.name, r]));
    const conById = new Map(existingConceptRows.map((r) => [r.id, r]));
    const conBySlug = new Map(existingConceptRows.map((r) => [r.slug, r]));
    const progByConceptId = new Map(
      existingProgressRows.map((r) => [r.concept_id, r.updated_at])
    );
    const graphByScope = new Map(
      existingGraphRows.map((r) => [r.scope, r.updated_at])
    );
    const attemptById = new Map(
      existingAttemptRows.map((r) => [r.id, r.updated_at])
    );
    const linkById = new Map(
      existingLinkRows.map((r) => [r.id, r.updated_at])
    );
    const clockById = new Map(
      existingClockRows.map((r) => [r.id, r.updated_at])
    );

    for (const sec of snapshot.sections) {
      const existing = secById.get(sec.id) ?? secByName.get(sec.name);
      if (!existing) {
        await db.runAsync(
          `INSERT INTO sections (id, name, description, sort_order, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [sec.id, sec.name, sec.description, sec.sort_order, sec.updated_at, sec.deleted_at]
        );
        const rec = { id: sec.id, name: sec.name, updated_at: sec.updated_at };
        secById.set(sec.id, rec);
        secByName.set(sec.name, rec);
      } else if (isIncomingNewer(sec.updated_at, existing.updated_at)) {
        await db.runAsync(
          `UPDATE sections SET id = ?, name = ?, description = ?, sort_order = ?, updated_at = ?, deleted_at = ?
           WHERE id = ?`,
          [sec.id, sec.name, sec.description, sec.sort_order, sec.updated_at, sec.deleted_at, existing.id]
        );
        secById.delete(existing.id);
        secByName.delete(existing.name);
        const rec = { id: sec.id, name: sec.name, updated_at: sec.updated_at };
        secById.set(sec.id, rec);
        secByName.set(sec.name, rec);
      }
    }

    for (const c of snapshot.concepts) {
      const existing = conById.get(c.id) ?? conBySlug.get(c.slug);
      const blocksStr = JSON.stringify(c.blocks);
      if (!existing) {
        await db.runAsync(
          `INSERT INTO concepts (
             id, slug, title, category, tagline, source_hash, sort_order,
             is_custom_override, updated_at, deleted_at, blocks_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            c.slug,
            c.title,
            c.category,
            c.tagline,
            c.source_hash,
            c.sort_order ?? 0,
            c.is_custom_override ? 1 : 0,
            c.updated_at,
            c.deleted_at,
            blocksStr,
          ]
        );
        const rec = { id: c.id, slug: c.slug, updated_at: c.updated_at };
        conById.set(c.id, rec);
        conBySlug.set(c.slug, rec);
      } else if (isIncomingNewer(c.updated_at, existing.updated_at)) {
        await db.runAsync(
          `UPDATE concepts SET
             slug = ?, title = ?, category = ?, tagline = ?, source_hash = ?, sort_order = ?,
             is_custom_override = ?, updated_at = ?, deleted_at = ?, blocks_json = ?
           WHERE id = ?`,
          [
            c.slug,
            c.title,
            c.category,
            c.tagline,
            c.source_hash,
            c.sort_order ?? 0,
            c.is_custom_override ? 1 : 0,
            c.updated_at,
            c.deleted_at,
            blocksStr,
            existing.id,
          ]
        );
        conBySlug.delete(existing.slug);
        const rec = { id: existing.id, slug: c.slug, updated_at: c.updated_at };
        conById.set(existing.id, rec);
        conBySlug.set(c.slug, rec);
      }
    }

    for (const p of snapshot.progress) {
      const existingUpdatedAt = progByConceptId.get(p.concept_id);
      if (!existingUpdatedAt || isIncomingNewer(p.updated_at, existingUpdatedAt)) {
        await db.runAsync(
          `INSERT INTO lesson_progress (
             concept_id, completed_at, next_review_at, interval_days,
             ease_factor, repetitions, feynman_note, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(concept_id) DO UPDATE SET
             completed_at = excluded.completed_at,
             next_review_at = excluded.next_review_at,
             interval_days = excluded.interval_days,
             ease_factor = excluded.ease_factor,
             repetitions = excluded.repetitions,
             feynman_note = excluded.feynman_note,
             updated_at = excluded.updated_at`,
          [
            p.concept_id,
            p.completed_at,
            p.next_review_at,
            p.interval_days,
            p.ease_factor,
            p.repetitions,
            p.feynman_note,
            p.updated_at,
          ]
        );
        progByConceptId.set(p.concept_id, p.updated_at);
      }
    }

    for (const g of snapshot.journey_graphs) {
      const existingUpdatedAt = graphByScope.get(g.scope);
      if (!existingUpdatedAt || isIncomingNewer(g.updated_at, existingUpdatedAt)) {
        await db.runAsync(
          `INSERT INTO journey_graphs (scope, signature, edges_json, provider_label, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(scope) DO UPDATE SET
             signature = excluded.signature,
             edges_json = excluded.edges_json,
             provider_label = excluded.provider_label,
             updated_at = excluded.updated_at`,
          [g.scope, g.signature, JSON.stringify(g.edges), g.provider_label, g.updated_at]
        );
        graphByScope.set(g.scope, g.updated_at);
      }
    }

    for (const fa of snapshot.feynman_attempts ?? []) {
      const existingUpdatedAt = attemptById.get(fa.id);
      if (!existingUpdatedAt || isIncomingNewer(fa.updated_at, existingUpdatedAt)) {
        await db.runAsync(
          `INSERT OR REPLACE INTO feynman_attempts (
             id, concept_id, explanation, self_rating, ai_clarity_score,
             offline_coverage_score, ai_provider, what_clicked, missing_gap,
             gap_closed, is_custom_override, created_at, updated_at, deleted_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            fa.id,
            fa.concept_id,
            fa.explanation,
            fa.self_rating,
            fa.ai_clarity_score,
            fa.offline_coverage_score ?? 3,
            fa.ai_provider ?? "",
            fa.what_clicked ?? "",
            fa.missing_gap ?? "",
            fa.gap_closed ? 1 : 0,
            fa.is_custom_override ? 1 : 0,
            fa.created_at,
            fa.updated_at,
            fa.deleted_at,
          ]
        );
        attemptById.set(fa.id, fa.updated_at);
      }
    }

    for (const lnk of snapshot.concept_links ?? []) {
      const existingUpdatedAt = linkById.get(lnk.id);
      if (!existingUpdatedAt || isIncomingNewer(lnk.updated_at, existingUpdatedAt)) {
        await db.runAsync(
          `INSERT INTO concept_links (
             id, source_id, target_id, relation, is_custom_override, updated_at, deleted_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(source_id, target_id) DO UPDATE SET
             id = excluded.id,
             relation = excluded.relation,
             is_custom_override = excluded.is_custom_override,
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at`,
          [
            lnk.id,
            lnk.source_id,
            lnk.target_id,
            lnk.relation,
            lnk.is_custom_override ? 1 : 0,
            lnk.updated_at,
            lnk.deleted_at,
          ]
        );
        linkById.set(lnk.id, lnk.updated_at);
      }
    }

    for (const cs of snapshot.clock_sessions ?? []) {
      const existingUpdatedAt = clockById.get(cs.id);
      if (!existingUpdatedAt || isIncomingNewer(cs.updated_at, existingUpdatedAt)) {
        await db.runAsync(
          `INSERT OR REPLACE INTO clock_sessions (
             id, title, mode, duration_seconds, started_at, ended_at,
             section_name, concept_id, is_custom_override, updated_at, deleted_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            cs.id,
            cs.title,
            cs.mode,
            cs.duration_seconds,
            cs.started_at,
            cs.ended_at,
            cs.section_name,
            cs.concept_id,
            cs.is_custom_override ? 1 : 0,
            cs.updated_at,
            cs.deleted_at,
          ]
        );
        clockById.set(cs.id, cs.updated_at);
      }
    }
  });
  parsedConceptCache.clear();
}

interface ClockSessionRow {
  id: string;
  title: string;
  mode: string;
  duration_seconds: number;
  started_at: string;
  ended_at: string;
  section_name: string | null;
  concept_id: string | null;
  is_custom_override: number;
  updated_at: string;
  deleted_at: string | null;
}

const META_ACTIVE_CLOCK = "active_clock_state_v1";
const META_POMODORO_CONFIG = "pomodoro_config_v1";

function rowToClockSession(r: ClockSessionRow): ClockSession | null {
  const parsed = ClockSessionSchema.safeParse({
    id: r.id,
    title: r.title,
    mode: r.mode,
    durationSeconds: r.duration_seconds,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    sectionName: r.section_name ?? null,
    conceptId: r.concept_id ?? null,
    isCustomOverride: r.is_custom_override === 1,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at ?? null,
  });
  return parsed.success ? parsed.data : null;
}

export async function listClockSessions(): Promise<ClockSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ClockSessionRow>(
    `SELECT * FROM clock_sessions WHERE deleted_at IS NULL ORDER BY started_at DESC`
  );
  const sessions: ClockSession[] = [];
  for (const r of rows) {
    const parsed = rowToClockSession(r);
    if (parsed) sessions.push(parsed);
  }
  return sessions;
}

export async function saveClockSession(input: {
  title: string;
  mode: ClockMode;
  durationSeconds: number;
  startedAt: string;
  endedAt: string;
  sectionName: string | null;
  conceptId: string | null;
}): Promise<ClockSession> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = generateId();
  const cleanTitle = (input.title.trim() || "Study Session").slice(0, 160);
  const safeDuration = Math.max(0, Math.round(input.durationSeconds));

  await db.runAsync(
    `INSERT INTO clock_sessions (
       id, title, mode, duration_seconds, started_at, ended_at,
       section_name, concept_id, is_custom_override, updated_at, deleted_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL)`,
    [
      id,
      cleanTitle,
      input.mode,
      safeDuration,
      input.startedAt,
      input.endedAt,
      input.sectionName,
      input.conceptId,
      now,
    ]
  );

  return ClockSessionSchema.parse({
    id,
    title: cleanTitle,
    mode: input.mode,
    durationSeconds: safeDuration,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    sectionName: input.sectionName,
    conceptId: input.conceptId,
    isCustomOverride: true,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function updateClockSession(params: {
  id: string;
  title: string;
  sectionName: string | null;
  conceptId: string | null;
}): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE clock_sessions
     SET title = ?, section_name = ?, concept_id = ?, is_custom_override = 1, updated_at = ?
     WHERE id = ?`,
    [(params.title.trim() || "Study Session").slice(0, 160), params.sectionName, params.conceptId, now, params.id]
  );
}

export async function extendClockSession(params: {
  id: string;
  addDurationSeconds: number;
  endedAt: string;
}): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const add = Math.max(0, Math.round(params.addDurationSeconds));
  await db.runAsync(
    `UPDATE clock_sessions
     SET duration_seconds = duration_seconds + ?, ended_at = ?, is_custom_override = 1, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [add, params.endedAt, now, params.id]
  );
}

export async function softDeleteClockSession(id: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE clock_sessions SET deleted_at = ?, updated_at = ? WHERE id = ?`,
    [now, now, id]
  );
}

export async function getActiveClockState(): Promise<ActiveClockState | null> {
  const raw = await getAppMeta(META_ACTIVE_CLOCK);
  if (!raw) return null;
  try {
    const parsed = ActiveClockStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveActiveClockState(
  state: ActiveClockState | null
): Promise<void> {
  if (!state) {
    const db = await getDb();
    await db.runAsync(`DELETE FROM app_meta WHERE key = ?`, [META_ACTIVE_CLOCK]);
    return;
  }
  await setAppMeta(META_ACTIVE_CLOCK, JSON.stringify(state));
}

export async function getPomodoroConfig(): Promise<PomodoroConfig> {
  const raw = await getAppMeta(META_POMODORO_CONFIG);
  if (!raw) return DEFAULT_POMODORO_CONFIG;
  try {
    const parsed = PomodoroConfigSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_POMODORO_CONFIG;
  } catch {
    return DEFAULT_POMODORO_CONFIG;
  }
}

export async function savePomodoroConfig(
  config: PomodoroConfig
): Promise<void> {
  const safe = PomodoroConfigSchema.parse(config);
  await setAppMeta(META_POMODORO_CONFIG, JSON.stringify(safe));
}
