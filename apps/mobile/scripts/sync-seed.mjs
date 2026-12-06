import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, "..");
const logsPath = path.resolve(mobileRoot, "../../content/logs.md");
const seedPath = path.resolve(mobileRoot, "assets/seed/concepts.json");

const args = process.argv.slice(2);
const syncAll = args.includes("--all");
const tierArg = args.find((arg) => arg.startsWith("--tier="));
const targetTier = syncAll ? null : Number(tierArg?.split("=")[1] ?? "1");

function slugify(input) {
  return (
    input
      .toLowerCase()
      .replace(/`/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "concept"
  );
}

function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16);
}

function deterministicUuid(slug) {
  const hash = crypto.createHash("sha256").update(`omega:${slug}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function cleanInlineMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function firstTwoSentences(text, maxLen = 220) {
  const cleaned = cleanInlineMarkdown(text);
  const sentences = cleaned.match(/[^.!?]+[.!?]+/g);
  if (!sentences) return cleaned.slice(0, maxLen);
  const combined = sentences.slice(0, 2).join(" ").trim();
  return combined.length > maxLen ? `${combined.slice(0, maxLen - 1)}…` : combined;
}

function shortTierLabel(tierHeading) {
  const match = tierHeading.match(/^Tier\s+(\d+):\s*(.+)$/);
  if (!match) return tierHeading.trim();
  const num = match[1];
  const shortNames = {
    "1": "Tier 1 · Linux",
    "2": "Tier 2 · Python",
    "3": "Tier 3 · HTTP",
    "4": "Tier 4 · FastAPI",
    "5": "Tier 5 · Docker",
    "6": "Tier 6 · Security",
    "7": "Tier 7 · Systems",
  };
  return shortNames[num] ?? `Tier ${num}`;
}

function extractCommandPairs(body) {
  const pairs = [];
  const fenceRegex = /```(?:bash|sh|shell)?\n([\s\S]*?)```/g;
  let match;
  while ((match = fenceRegex.exec(body)) !== null) {
    const lines = match[1].split("\n");
    let pendingComment = "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("#")) {
        pendingComment = line.replace(/^#+\s*/, "").trim();
      } else if (!line.startsWith("@") && line.length <= 120) {
        pairs.push({
          command: line,
          effect: pendingComment || "Run this command in your shell.",
        });
        pendingComment = "";
      }
    }
  }
  return pairs;
}

function parseTieredLogs(markdown) {
  const results = [];
  const tierChunks = markdown.split(/^##\s+(Tier\s+\d+:[^\n]+)$/m);

  for (let i = 1; i < tierChunks.length; i += 2) {
    const tierHeading = tierChunks[i].trim();
    const tierBody = tierChunks[i + 1] ?? "";
    const tierNumMatch = tierHeading.match(/^Tier\s+(\d+)/);
    const tierNum = tierNumMatch ? Number(tierNumMatch[1]) : null;

    if (targetTier !== null && tierNum !== targetTier) {
      continue;
    }

    const category = shortTierLabel(tierHeading);
    const conceptChunks = tierBody.split(/^###\s+(\d+)\.\s+([^\n]+)$/m);

    for (let j = 1; j < conceptChunks.length; j += 3) {
      const num = conceptChunks[j].trim();
      const rawTitle = conceptChunks[j + 1].trim();
      const body = (conceptChunks[j + 2] ?? "").trim();
      if (!rawTitle) continue;

      const cleanTitle = rawTitle.replace(/`/g, "");
      const slug = `c${num}-${slugify(cleanTitle)}`;
      const sourceHash = sha256(`### ${num}. ${rawTitle}\n${body}`);

      const laymanMatch = body.match(
        /\*\*Layman's Terms[^*]*\*\*\s*\n?([\s\S]*?)(?=\n\*\*|\n---|\n###|$)/i
      );
      const formalMatch = body.match(
        /\*\*Formal Explanation:\*\*\s*\n?([\s\S]*?)(?=\n\*\*Commands|\n\*\*Layman|\n\*\*Example|\n---|$)/i
      );

      const laymanText = laymanMatch ? firstTwoSentences(laymanMatch[1], 240) : "";
      const formalSource = formalMatch
        ? formalMatch[1]
        : body.replace(/\*\*Date:\*\*[^\n]*/i, "");
      const formalText = firstTwoSentences(formalSource, 240);

      const commandPairs = extractCommandPairs(body);
      const cards = [];

      if (laymanText) {
        cards.push({
          title: "Mental Model",
          summary: laymanText,
        });
      }

      if (formalText) {
        cards.push({
          title: "How It Works",
          summary: formalText,
        });
      }

      for (const pair of commandPairs.slice(0, 3)) {
        cards.push({
          title: pair.command.split(/\s+/)[0] || "Command",
          summary: pair.effect,
          command: pair.command,
          effect: pair.effect,
        });
      }

      const safeCards =
        cards.length > 0
          ? cards
          : [{ title: cleanTitle, summary: "Concept from content/logs.md." }];

      const blocks = [
        {
          type: "micro_cards",
          heading: "Core Breakdown",
          cards: safeCards,
        },
      ];

      const buildable = commandPairs.find(
        (pair) => pair.command.split(/\s+/).length >= 2 && pair.command.split(/\s+/).length <= 7
      );
      if (buildable) {
        const expectedOrder = buildable.command.split(/\s+/).filter(Boolean);
        blocks.push({
          type: "command_builder",
          heading: "Build the Command",
          prompt: buildable.effect,
          tokens: [...expectedOrder].reverse(),
          expectedOrder,
          explanation: `${buildable.command} — ${buildable.effect}`,
        });
      }

      results.push({
        id: deterministicUuid(slug),
        slug,
        title: `#${num} · ${cleanTitle}`,
        category,
        tagline: laymanText
          ? firstTwoSentences(laymanText, 110)
          : firstTwoSentences(formalText || cleanTitle, 110),
        sourceHash,
        isCustomOverride: false,
        updatedAt: new Date().toISOString(),
        deletedAt: null,
        blocks,
      });
    }
  }

  return results;
}

if (!fs.existsSync(logsPath)) {
  console.error(`Missing canonical input file: ${logsPath}`);
  process.exit(1);
}

const existingSeed = fs.existsSync(seedPath)
  ? JSON.parse(fs.readFileSync(seedPath, "utf8"))
  : [];

const existingBySlug = new Map(existingSeed.map((item) => [item.slug, item]));
const parsedConcepts = parseTieredLogs(fs.readFileSync(logsPath, "utf8"));
const merged = [];
const seenSlugs = new Set();

for (const nextConcept of parsedConcepts) {
  seenSlugs.add(nextConcept.slug);
  const existing = existingBySlug.get(nextConcept.slug);

  if (existing) {
    if (existing.isCustomOverride) {
      merged.push(existing);
      continue;
    }
    if (existing.sourceHash === nextConcept.sourceHash) {
      merged.push(existing);
      continue;
    }
    if (existing.sourceHash.startsWith("curated-tier1-")) {
      merged.push({ ...existing, sourceHash: nextConcept.sourceHash });
      continue;
    }
    merged.push({ ...nextConcept, id: existing.id });
    continue;
  }

  merged.push(nextConcept);
}

for (const existing of existingSeed) {
  if (!seenSlugs.has(existing.slug) && existing.isCustomOverride) {
    merged.push(existing);
  }
}

fs.writeFileSync(seedPath, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
process.stdout.write(
  `Synced ${merged.length} concepts (${targetTier ? `Tier ${targetTier}` : "all tiers"}) from content/logs.md -> assets/seed/concepts.json\n`
);
