import * as SQLite from "expo-sqlite";
import seedData from "../../assets/seed/concepts.json";
import {
  ConceptSchema,
  ConceptSeedPackSchema,
  SectionSchema,
  extractJsonObject,
  normalizeFlexibleLessonJson,
  type Concept,
  type LessonBlock,
  type Section,
} from "@/schemas/lesson";
import { slugify } from "@/services/markdownParser";
import type { JourneyEdge } from "@/services/journeyGraph";

const DB_NAME = "omega_local.db";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface ConceptRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  tagline: string;
  source_hash: string;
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

export async function initDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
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
    CREATE TABLE IF NOT EXISTS journey_graphs (
      scope TEXT PRIMARY KEY NOT NULL,
      signature TEXT NOT NULL,
      edges_json TEXT NOT NULL,
      provider_label TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_concepts_deleted_cat ON concepts(deleted_at, category);
    CREATE INDEX IF NOT EXISTS idx_progress_next_review ON lesson_progress(next_review_at);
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

  await seedConceptsIdempotent();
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

export async function seedConceptsIdempotent(): Promise<void> {
  const db = await getDb();
  const parsedSeed = ConceptSeedPackSchema.parse(seedData);
  const activeSeedSlugs = new Set(parsedSeed.map((c) => c.slug));

  const existingRows = await db.getAllAsync<{
    slug: string;
    is_custom_override: number;
  }>("SELECT slug, is_custom_override FROM concepts WHERE deleted_at IS NULL");

  for (const row of existingRows) {
    if (row.is_custom_override === 0 && !activeSeedSlugs.has(row.slug)) {
      await db.runAsync(
        "UPDATE concepts SET deleted_at = ? WHERE slug = ? AND is_custom_override = 0",
        [new Date().toISOString(), row.slug]
      );
    }
  }

  for (const concept of parsedSeed) {
    const defaultDesc =
      concept.category === "Tier 1 · Linux"
        ? "Linux permissions, shell scripting, SSH keys, UFW firewalls, and systemd foundations."
        : "";
    await ensureSection(concept.category, defaultDesc);

    const existing = await db.getFirstAsync<{
      id: string;
      source_hash: string;
      is_custom_override: number;
    }>(
      "SELECT id, source_hash, is_custom_override FROM concepts WHERE slug = ?",
      [concept.slug]
    );

    if (existing) {
      if (existing.is_custom_override === 1) {
        continue;
      }
      if (existing.source_hash === concept.sourceHash) {
        continue;
      }
      await db.runAsync(
        `UPDATE concepts
         SET title = ?, category = ?, tagline = ?, source_hash = ?, updated_at = ?, deleted_at = NULL, blocks_json = ?
         WHERE slug = ?`,
        [
          concept.title,
          concept.category,
          concept.tagline,
          concept.sourceHash,
          concept.updatedAt,
          JSON.stringify(concept.blocks),
          concept.slug,
        ]
      );
      continue;
    }

    await db.runAsync(
      `INSERT INTO concepts (id, slug, title, category, tagline, source_hash, is_custom_override, updated_at, deleted_at, blocks_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        concept.id,
        concept.slug,
        concept.title,
        concept.category,
        concept.tagline,
        concept.sourceHash,
        concept.isCustomOverride ? 1 : 0,
        concept.updatedAt,
        concept.deletedAt,
        JSON.stringify(concept.blocks),
      ]
    );
  }
}

function rowToConcept(row: ConceptRow): ConceptWithProgress {
  const parsedBlocks: LessonBlock[] = JSON.parse(row.blocks_json);
  const concept = ConceptSchema.parse({
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    tagline: row.tagline,
    sourceHash: row.source_hash,
    isCustomOverride: row.is_custom_override === 1,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    blocks: parsedBlocks,
  });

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
  });
}

export async function softDeleteConcept(conceptId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    "UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE id = ?",
    [now, now, conceptId]
  );
  await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
    conceptId,
  ]);
}

export async function renameSection(
  sectionId: string,
  oldName: string,
  newName: string,
  description?: string
): Promise<void> {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const db = await getDb();
  const now = new Date().toISOString();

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

  if (trimmed !== oldName) {
    await db.runAsync(
      "UPDATE concepts SET category = ?, updated_at = ?, is_custom_override = 1 WHERE category = ? AND deleted_at IS NULL",
      [trimmed, now, oldName]
    );
  }
}

export async function deleteSectionAndLessons(
  sectionId: string,
  sectionName: string
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();

  const matching = await db.getAllAsync<{ id: string }>(
    "SELECT id FROM concepts WHERE category = ? AND deleted_at IS NULL",
    [sectionName]
  );
  for (const row of matching) {
    await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
      row.id,
    ]);
  }
  await db.runAsync(
    "UPDATE concepts SET deleted_at = ?, updated_at = ?, is_custom_override = 1 WHERE category = ? AND deleted_at IS NULL",
    [now, now, sectionName]
  );
  await db.runAsync(
    "UPDATE sections SET deleted_at = ?, updated_at = ? WHERE id = ?",
    [now, now, sectionId]
  );
}

export async function saveCustomConcept(input: {
  slug?: string;
  title: string;
  category: string;
  tagline: string;
  blocks: LessonBlock[];
}): Promise<ConceptWithProgress> {
  const db = await getDb();
  const now = new Date().toISOString();
  const section = await ensureSection(input.category);
  const slug = input.slug ? slugify(input.slug) : slugify(input.title);

  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM concepts WHERE slug = ?",
    [slug]
  );

  const id = existing?.id ?? generateId();
  const concept = ConceptSchema.parse({
    id,
    slug,
    title: input.title,
    category: section.name,
    tagline: input.tagline,
    sourceHash: `custom-${now}`,
    isCustomOverride: true,
    updatedAt: now,
    deletedAt: null,
    blocks: input.blocks,
  });

  await db.runAsync(
    `INSERT INTO concepts (id, slug, title, category, tagline, source_hash, is_custom_override, updated_at, deleted_at, blocks_json)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, ?)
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

export async function saveFeynmanReview(params: {
  conceptId: string;
  nextReviewAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  feynmanNote: string;
  markCompleted: boolean;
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
    await db.runAsync("DELETE FROM lesson_progress WHERE concept_id = ?", [
      conceptId,
    ]);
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
