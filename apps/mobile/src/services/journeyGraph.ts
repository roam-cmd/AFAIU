import type { ConceptWithProgress } from "../db/conceptRepository.ts";

export interface JourneyEdge {
  from: string;
  to: string;
  label?: string;
  pinned?: boolean;
}

const STOPWORDS = new Set([
  "with",
  "from",
  "that",
  "this",
  "into",
  "your",
  "when",
  "what",
  "which",
  "where",
  "their",
  "there",
  "about",
  "using",
  "allows",
  "makes",
  "used",
  "only",
  "over",
  "also",
  "more",
  "each",
  "between",
  "tier",
  "linux",
  "basics",
]);

const tokenCache = new WeakMap<
  ConceptWithProgress,
  { key: string; tokens: Set<string> }
>();

function extractConceptTokens(concept: ConceptWithProgress): Set<string> {
  const cacheKey = `${concept.id}:${concept.updatedAt}`;
  const cached = tokenCache.get(concept);
  if (cached && cached.key === cacheKey) {
    return cached.tokens;
  }

  const tokens = new Set<string>();
  const addText = (text: string) => {
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9_+.-]+/g, " ")
      .split(/\s+/);
    for (const w of words) {
      if (w.length >= 4 && !STOPWORDS.has(w)) {
        tokens.add(w);
      }
    }
  };

  addText(concept.title);
  addText(concept.tagline);
  for (const block of concept.blocks) {
    if (block.type === "micro_cards") {
      for (const card of block.cards) {
        if (card.command) addText(card.command);
        addText(card.title);
      }
    } else if (block.type === "command_builder") {
      addText(block.expectedOrder.join(" "));
    }
  }
  tokenCache.set(concept, { key: cacheKey, tokens });
  return tokens;
}

export function pickDefaultJourneyFolder(
  concepts: ConceptWithProgress[],
  folderNames: string[],
  threshold = 30
): string {
  if (concepts.length <= threshold || folderNames.length === 0) {
    return "ALL";
  }
  const folderSet = new Set(folderNames);
  let latestCategory: string | null = null;
  let latestUpdated = "";
  for (const c of concepts) {
    if (!folderSet.has(c.category)) continue;
    if (c.updatedAt > latestUpdated) {
      latestUpdated = c.updatedAt;
      latestCategory = c.category;
    }
  }
  return latestCategory ?? folderNames[0] ?? "ALL";
}

export function computeJourneyGraphSignature(
  concepts: ConceptWithProgress[]
): string {
  return concepts
    .map((c) => `${c.id}:${c.category}`)
    .sort()
    .join("|");
}

/**
 * Deterministic 100% offline concept graph builder (DAG).
 * - Creates natural parallel foundation roots when >= 4 concepts exist
 * - Connects later concepts to their strongest earlier prerequisite by shared
 *   keywords/commands (or progression order when independent), supporting
 *   branching, fan-in, and cross-folder connections without any AI key.
 */
export function buildOfflineJourneyEdges(
  concepts: ConceptWithProgress[],
  scope: string | "ALL"
): JourneyEdge[] {
  const list =
    scope === "ALL"
      ? concepts
      : concepts.filter((c) => c.category === scope);

  if (list.length <= 1) return [];

  const tokenSets = list.map((c) => extractConceptTokens(c));
  const edges: JourneyEdge[] = [];
  const edgeKeys = new Set<string>();

  const addEdge = (from: string, to: string, label?: string) => {
    if (from === to) return;
    const key = `${from}->${to}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push(label ? { from, to, label } : { from, to });
  };

  const countEarlierOverlaps = (
    inverted: Map<string, number[]>,
    targetTokens: Set<string>
  ): Map<number, number> => {
    const counts = new Map<number, number>();
    for (const tok of targetTokens) {
      const postings = inverted.get(tok);
      if (!postings) continue;
      for (let m = 0; m < postings.length; m++) {
        const idx = postings[m];
        counts.set(idx, (counts.get(idx) ?? 0) + 1);
      }
    }
    return counts;
  };

  const indexTokens = (
    inverted: Map<string, number[]>,
    idx: number,
    tokens: Set<string>
  ) => {
    for (const tok of tokens) {
      let postings = inverted.get(tok);
      if (!postings) {
        postings = [];
        inverted.set(tok, postings);
      }
      postings.push(idx);
    }
  };

  if (scope === "ALL") {
    // Group by folder so each folder forms a parallel starting track,
    // plus cross-folder links where topics share strong keywords (inverted-index accelerated).
    const folderInverted = new Map<string, Map<string, number[]>>();
    const lastInFolder = new Map<string, number>();
    const globalInverted = new Map<string, number[]>();

    for (let i = 0; i < list.length; i++) {
      const cat = list[i].category;
      const tokens = tokenSets[i];

      let fInverted = folderInverted.get(cat);
      if (!fInverted) {
        fInverted = new Map<string, number[]>();
        folderInverted.set(cat, fInverted);
      }

      const prevIdx = lastInFolder.get(cat);
      if (prevIdx !== undefined) {
        let bestPrev = prevIdx;
        let bestScore = 0;
        const folderCounts = countEarlierOverlaps(fInverted, tokens);
        for (const [candidateIdx, score] of folderCounts) {
          if (score > bestScore || (score === bestScore && candidateIdx < bestPrev)) {
            bestScore = score;
            bestPrev = candidateIdx;
          }
        }
        addEdge(list[bestPrev].id, list[i].id);
      }
      lastInFolder.set(cat, i);
      indexTokens(fInverted, i, tokens);

      if (i > 0) {
        const globalCounts = countEarlierOverlaps(globalInverted, tokens);
        let bestCross = -1;
        let bestCrossScore = 1;
        for (const [j, score] of globalCounts) {
          if (list[j].category === cat) continue;
          if (score > bestCrossScore || (score === bestCrossScore && j < bestCross)) {
            bestCrossScore = score;
            bestCross = j;
          }
        }
        if (bestCross >= 0) {
          addEdge(list[bestCross].id, list[i].id);
        }
      }
      indexTokens(globalInverted, i, tokens);
    }

    return edges;
  }

  // Single-folder DAG: allow 2 parallel roots when >= 4 concepts (like "Start here..." / "...or here!")
  const rootCount = list.length >= 4 ? 2 : 1;
  const inverted = new Map<string, number[]>();
  for (let r = 0; r < rootCount; r++) {
    indexTokens(inverted, r, tokenSets[r]);
  }

  for (let i = rootCount; i < list.length; i++) {
    const counts = countEarlierOverlaps(inverted, tokenSets[i]);
    let topIdx = -1;
    let topScore = 0;
    let secondIdx = -1;
    let secondScore = 0;

    for (const [j, score] of counts) {
      if (score > topScore || (score === topScore && j > topIdx)) {
        secondIdx = topIdx;
        secondScore = topScore;
        topIdx = j;
        topScore = score;
      } else if (score > secondScore || (score === secondScore && j > secondIdx)) {
        secondIdx = j;
        secondScore = score;
      }
    }

    if (topIdx >= 0 && topScore >= 1) {
      addEdge(list[topIdx].id, list[i].id);
      if (
        (secondIdx >= 0 && secondScore >= 2) ||
        (i === rootCount && rootCount === 2)
      ) {
        const chosenSecond =
          i === rootCount && rootCount === 2 ? (topIdx === 0 ? 1 : 0) : secondIdx;
        addEdge(list[chosenSecond].id, list[i].id);
      }
    } else if (i === rootCount && rootCount === 2) {
      // Converge the two foundation roots into node #3 (classic React Flow fan-in!)
      addEdge(list[0].id, list[i].id);
      addEdge(list[1].id, list[i].id);
    } else {
      addEdge(list[i - 1].id, list[i].id);
    }

    indexTokens(inverted, i, tokenSets[i]);
  }

  return edges;
}

/**
 * Strips invalid IDs, self-loops, and cycles from AI-generated edges.
 */
export function sanitizeJourneyEdges(
  rawEdges: Array<{
    from?: unknown;
    to?: unknown;
    label?: unknown;
    pinned?: boolean;
  }>,
  validIds: Set<string>
): JourneyEdge[] {
  const adj = new Map<string, string[]>();
  const result: JourneyEdge[] = [];
  const seen = new Set<string>();
  const visitedStamp = new Map<string, number>();
  let stamp = 0;

  const createsCycle = (from: string, to: string): boolean => {
    if (!adj.has(to)) return false;
    stamp += 1;
    const stack = [to];
    visitedStamp.set(to, stamp);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === from) return true;
      const nexts = adj.get(cur);
      if (!nexts) continue;
      for (let i = 0; i < nexts.length; i++) {
        const n = nexts[i];
        if (visitedStamp.get(n) === stamp) continue;
        visitedStamp.set(n, stamp);
        stack.push(n);
      }
    }
    return false;
  };

  for (const raw of rawEdges) {
    if (typeof raw.from !== "string" || typeof raw.to !== "string") continue;
    const from = raw.from.trim();
    const to = raw.to.trim();
    if (!validIds.has(from) || !validIds.has(to) || from === to) continue;
    const key = `${from}->${to}`;
    if (seen.has(key) || createsCycle(from, to)) continue;
    seen.add(key);
    const list = adj.get(from);
    if (list) {
      list.push(to);
    } else {
      adj.set(from, [to]);
    }
    result.push({
      from,
      to,
      label:
        typeof raw.label === "string" && raw.label.trim()
          ? raw.label.trim()
          : undefined,
      ...(raw.pinned ? { pinned: true } : {}),
    });
  }

  return result;
}

/**
 * Merges user-created manual links first (locked priority) with offline/AI edges,
 * guaranteeing an acyclic DAG where manual connections are always preserved.
 */
export function mergePinnedAndAutoJourneyEdges(
  manualLinks: Array<{
    sourceId: string;
    targetId: string;
    relation: "prerequisite" | "related";
  }>,
  autoEdges: JourneyEdge[],
  validIds: Set<string>
): JourneyEdge[] {
  const combined: Array<{
    from: string;
    to: string;
    label?: string;
    pinned?: boolean;
  }> = [
    ...manualLinks.map((lnk) => ({
      from: lnk.sourceId,
      to: lnk.targetId,
      label: lnk.relation === "related" ? "Related" : "Linked",
      pinned: true,
    })),
    ...autoEdges.map((e) => ({
      from: e.from,
      to: e.to,
      label: e.label,
      pinned: Boolean(e.pinned),
    })),
  ];
  return sanitizeJourneyEdges(combined, validIds);
}
