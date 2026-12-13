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

function extractConceptTokens(concept: ConceptWithProgress): Set<string> {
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
  return tokens;
}

function overlapScore(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const token of a) {
    if (b.has(token)) count += 1;
  }
  return count;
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

  if (scope === "ALL") {
    // Group by folder so each folder forms a parallel starting track,
    // plus cross-folder links where topics share strong keywords.
    const byFolder = new Map<string, number[]>();
    list.forEach((c, idx) => {
      const arr = byFolder.get(c.category) ?? [];
      arr.push(idx);
      byFolder.set(c.category, arr);
    });

    for (const indices of byFolder.values()) {
      for (let k = 1; k < indices.length; k++) {
        const curIdx = indices[k];
        // Pick strongest earlier concept in the same folder (or immediate predecessor)
        let bestPrev = indices[k - 1];
        let bestScore = 0;
        for (let p = 0; p < k; p++) {
          const score = overlapScore(tokenSets[indices[p]], tokenSets[curIdx]);
          if (score > bestScore) {
            bestScore = score;
            bestPrev = indices[p];
          }
        }
        addEdge(list[bestPrev].id, list[curIdx].id);
      }
    }

    // Add up to 1 cross-folder semantic bridge per concept when overlap >= 2
    for (let i = 1; i < list.length; i++) {
      let bestCross = -1;
      let bestScore = 1;
      for (let j = 0; j < i; j++) {
        if (list[j].category === list[i].category) continue;
        const score = overlapScore(tokenSets[j], tokenSets[i]);
        if (score > bestScore) {
          bestScore = score;
          bestCross = j;
        }
      }
      if (bestCross >= 0) {
        addEdge(list[bestCross].id, list[i].id);
      }
    }

    return edges;
  }

  // Single-folder DAG: allow 2 parallel roots when >= 4 concepts (like "Start here..." / "...or here!")
  const rootCount = list.length >= 4 ? 2 : 1;

  for (let i = rootCount; i < list.length; i++) {
    const scored: Array<{ idx: number; score: number }> = [];
    for (let j = 0; j < i; j++) {
      scored.push({
        idx: j,
        score: overlapScore(tokenSets[j], tokenSets[i]),
      });
    }
    scored.sort((a, b) => b.score - a.score || b.idx - a.idx);

    const top = scored[0];
    if (top && top.score >= 1) {
      addEdge(list[top.idx].id, list[i].id);
      // Fan-in from a second parent if also strongly related (or converging the 2 roots)
      const second = scored[1];
      if (
        (second && second.score >= 2) ||
        (i === rootCount && rootCount === 2)
      ) {
        const secondIdx = i === rootCount && rootCount === 2 ? (top.idx === 0 ? 1 : 0) : second!.idx;
        addEdge(list[secondIdx].id, list[i].id);
      }
    } else if (i === rootCount && rootCount === 2) {
      // Converge the two foundation roots into node #3 (classic React Flow fan-in!)
      addEdge(list[0].id, list[i].id);
      addEdge(list[1].id, list[i].id);
    } else {
      addEdge(list[i - 1].id, list[i].id);
    }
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
  const adj = new Map<string, Set<string>>();
  const result: JourneyEdge[] = [];
  const seen = new Set<string>();

  const createsCycle = (from: string, to: string): boolean => {
    const visited = new Set<string>();
    const stack = [to];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === from) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      const nexts = adj.get(cur);
      if (nexts) {
        for (const n of nexts) stack.push(n);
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
    const set = adj.get(from) ?? new Set<string>();
    set.add(to);
    adj.set(from, set);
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
