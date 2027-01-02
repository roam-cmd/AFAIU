import type { ConceptWithProgress } from "../db/conceptRepository.ts";
import { matchesFolderScope } from "./folderPaths.ts";

export type DrillItem =
  | {
      id: string;
      kind: "quiz";
      conceptId: string;
      conceptSlug: string;
      conceptTitle: string;
      category: string;
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }
  | {
      id: string;
      kind: "flashcard";
      conceptId: string;
      conceptSlug: string;
      conceptTitle: string;
      category: string;
      front: string;
      back: string;
    }
  | {
      id: string;
      kind: "command";
      conceptId: string;
      conceptSlug: string;
      conceptTitle: string;
      category: string;
      prompt: string;
      tokens: string[];
      expectedOrder: string[];
      explanation: string;
    };

export interface ClozeItem {
  id: string;
  conceptId: string;
  conceptSlug: string;
  conceptTitle: string;
  category: string;
  before: string;
  hidden: string;
  after: string;
  hint: string;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Extracts quiz, flashcard, and command-builder items across all concepts
 * and interleaves them round-robin across different folders (categories).
 */
export function buildInterleavedDrill(
  concepts: ConceptWithProgress[],
  limit: number | "all"
): DrillItem[] {
  const byCategory = new Map<string, DrillItem[]>();

  for (const concept of concepts) {
    const list = byCategory.get(concept.category) ?? [];
    const conceptStartCount = list.length;

    for (let bIdx = 0; bIdx < concept.blocks.length; bIdx++) {
      const block = concept.blocks[bIdx];

      if (block.type === "predict_output") {
        list.push({
          id: `${concept.id}-po-${bIdx}`,
          kind: "quiz",
          conceptId: concept.id,
          conceptSlug: concept.slug,
          conceptTitle: concept.title,
          category: concept.category,
          question: block.question,
          options: block.options,
          correctIndex: block.correctIndex,
          explanation: block.explanation,
        });
      } else if (block.type === "quiz_card") {
        for (let qIdx = 0; qIdx < block.questions.length; qIdx++) {
          const q = block.questions[qIdx];
          list.push({
            id: `${concept.id}-qc-${bIdx}-${qIdx}`,
            kind: "quiz",
            conceptId: concept.id,
            conceptSlug: concept.slug,
            conceptTitle: concept.title,
            category: concept.category,
            question: q.question,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation ?? "Review the concept cards for details.",
          });
        }
      } else if (block.type === "flashcards") {
        for (let cIdx = 0; cIdx < block.cards.length; cIdx++) {
          const fc = block.cards[cIdx];
          list.push({
            id: `${concept.id}-fc-${bIdx}-${cIdx}`,
            kind: "flashcard",
            conceptId: concept.id,
            conceptSlug: concept.slug,
            conceptTitle: concept.title,
            category: concept.category,
            front: fc.front,
            back: fc.back,
          });
        }
      } else if (block.type === "command_builder") {
        list.push({
          id: `${concept.id}-cb-${bIdx}`,
          kind: "command",
          conceptId: concept.id,
          conceptSlug: concept.slug,
          conceptTitle: concept.title,
          category: concept.category,
          prompt: block.prompt,
          tokens: shuffleArray(block.tokens),
          expectedOrder: block.expectedOrder,
          explanation: block.explanation,
        });
      }
    }

    // Fallback: if a concept has only micro_cards, turn its top card into a flashcard
    if (list.length === conceptStartCount && concept.blocks.length > 0) {
      const micro = concept.blocks.find((b) => b.type === "micro_cards");
      if (micro && micro.type === "micro_cards" && micro.cards[0]) {
        list.push({
          id: `${concept.id}-mc-fallback`,
          kind: "flashcard",
          conceptId: concept.id,
          conceptSlug: concept.slug,
          conceptTitle: concept.title,
          category: concept.category,
          front: `What is the key idea of "${concept.title}"?`,
          back: micro.cards[0].summary,
        });
      }
    }

    if (list.length > 0) {
      byCategory.set(concept.category, list);
    }
  }

  // Shuffle within each folder and shuffle folder order
  const buckets = shuffleArray(
    Array.from(byCategory.values()).map((items) => shuffleArray(items))
  );

  // Round-robin interleave across folders using index pointers (O(N), no bucket.shift())
  const interleaved: DrillItem[] = [];
  let maxLen = 0;
  for (let b = 0; b < buckets.length; b++) {
    if (buckets[b].length > maxLen) maxLen = buckets[b].length;
  }
  for (let round = 0; round < maxLen; round++) {
    for (let b = 0; b < buckets.length; b++) {
      const item = buckets[b][round];
      if (item) {
        interleaved.push(item);
      }
    }
  }

  if (limit === "all") return interleaved;
  return interleaved.slice(0, Math.max(1, limit));
}

/**
 * Counts available drill items in O(N) without allocating objects or shuffling tokens.
 */
export function countAvailableDrillItems(
  concepts: ConceptWithProgress[]
): number {
  let total = 0;
  for (let i = 0; i < concepts.length; i++) {
    const concept = concepts[i];
    let conceptItems = 0;
    let hasMicroCard = false;
    for (let b = 0; b < concept.blocks.length; b++) {
      const block = concept.blocks[b];
      if (block.type === "predict_output" || block.type === "command_builder") {
        conceptItems += 1;
      } else if (block.type === "quiz_card") {
        conceptItems += block.questions.length;
      } else if (block.type === "flashcards") {
        conceptItems += block.cards.length;
      } else if (block.type === "micro_cards" && block.cards[0]) {
        hasMicroCard = true;
      }
    }
    total += conceptItems > 0 ? conceptItems : hasMicroCard ? 1 : 0;
  }
  return total;
}

function tryBlankMarkedTerm(
  sentence: string
): { before: string; hidden: string; after: string } | null {
  const clean = sentence.trim();
  if (clean.length < 16) return null;

  // Prefer inline `code` terms first
  const codeMatch = clean.match(/`([^`]{2,36})`/);
  if (codeMatch && codeMatch.index !== undefined) {
    const hidden = codeMatch[1].trim();
    const before = clean.slice(0, codeMatch.index).replace(/\*\*/g, "");
    const after = clean
      .slice(codeMatch.index + codeMatch[0].length)
      .replace(/\*\*/g, "");
    if (hidden.length >= 2) {
      return { before, hidden, after };
    }
  }

  // Next prefer **bold** key terms
  const boldMatch = clean.match(/\*\*([^*]{2,36})\*\*/);
  if (boldMatch && boldMatch.index !== undefined) {
    const hidden = boldMatch[1].trim();
    const before = clean.slice(0, boldMatch.index).replace(/`/g, "");
    const after = clean
      .slice(boldMatch.index + boldMatch[0].length)
      .replace(/`/g, "");
    if (hidden.length >= 2) {
      return { before, hidden, after };
    }
  }

  return null;
}

/**
 * Generates offline Cloze / Fill-in-the-Blank cards by hiding CLI commands,
 * flags, inline `code`, or **bold** key terms from existing lessons.
 */
export function buildClozeCards(
  concepts: ConceptWithProgress[],
  folderName: string | "ALL",
  limit: number | "all"
): ClozeItem[] {
  const filtered =
    folderName === "ALL"
      ? concepts
      : concepts.filter((c) => matchesFolderScope(c.category, folderName));

  const items: ClozeItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: ClozeItem) => {
    const sig = `${item.conceptId}:${item.hidden.toLowerCase()}`;
    if (seenKeys.has(sig)) return;
    seenKeys.add(sig);
    items.push(item);
  };

  for (const concept of filtered) {
    const conceptStartCount = items.length;
    for (let bIdx = 0; bIdx < concept.blocks.length; bIdx++) {
      const block = concept.blocks[bIdx];

      if (block.type === "micro_cards") {
        for (let cIdx = 0; cIdx < block.cards.length; cIdx++) {
          const card = block.cards[cIdx];
          if (card.command && card.command.trim().length >= 2) {
            pushUnique({
              id: `${concept.id}-clz-cmd-${bIdx}-${cIdx}`,
              conceptId: concept.id,
              conceptSlug: concept.slug,
              conceptTitle: concept.title,
              category: concept.category,
              before: "Run ",
              hidden: card.command.trim(),
              after: ` — ${card.summary.replace(/\*\*|`/g, "")}`,
              hint: card.title,
            });
            continue;
          }

          const marked = tryBlankMarkedTerm(card.summary);
          if (marked) {
            pushUnique({
              id: `${concept.id}-clz-sum-${bIdx}-${cIdx}`,
              conceptId: concept.id,
              conceptSlug: concept.slug,
              conceptTitle: concept.title,
              category: concept.category,
              ...marked,
              hint: card.title,
            });
          } else if (card.bullets) {
            for (let li = 0; li < card.bullets.length; li++) {
              const bMarked = tryBlankMarkedTerm(card.bullets[li]);
              if (bMarked) {
                pushUnique({
                  id: `${concept.id}-clz-bul-${bIdx}-${cIdx}-${li}`,
                  conceptId: concept.id,
                  conceptSlug: concept.slug,
                  conceptTitle: concept.title,
                  category: concept.category,
                  ...bMarked,
                  hint: card.title,
                });
                break;
              }
            }
          }
        }
      } else if (block.type === "command_builder") {
        const fullCmd = block.expectedOrder.join(" ").trim();
        if (fullCmd.length >= 2) {
          pushUnique({
            id: `${concept.id}-clz-cb-${bIdx}`,
            conceptId: concept.id,
            conceptSlug: concept.slug,
            conceptTitle: concept.title,
            category: concept.category,
            before: `${block.prompt}: `,
            hidden: fullCmd,
            after: "",
            hint: "CLI Command",
          });
        }
      }
    }

    // Fallback: ensure every concept can contribute at least 1 cloze from its tagline
    if (items.length === conceptStartCount) {
      const markedTagline = tryBlankMarkedTerm(concept.tagline);
      if (markedTagline) {
        pushUnique({
          id: `${concept.id}-clz-tag`,
          conceptId: concept.id,
          conceptSlug: concept.slug,
          conceptTitle: concept.title,
          category: concept.category,
          ...markedTagline,
          hint: concept.title,
        });
      } else {
        const words = concept.tagline.trim().split(/\s+/);
        const targetIdx = words.findIndex((w) => w.replace(/[^a-zA-Z0-9]/g, "").length >= 6);
        if (targetIdx >= 0) {
          pushUnique({
            id: `${concept.id}-clz-tag-word`,
            conceptId: concept.id,
            conceptSlug: concept.slug,
            conceptTitle: concept.title,
            category: concept.category,
            before: words.slice(0, targetIdx).join(" ") + (targetIdx > 0 ? " " : ""),
            hidden: words[targetIdx],
            after:
              targetIdx < words.length - 1
                ? " " + words.slice(targetIdx + 1).join(" ")
                : "",
            hint: concept.title,
          });
        }
      }
    }
  }

  const shuffled = shuffleArray(items);
  if (limit === "all") return shuffled;
  return shuffled.slice(0, Math.max(1, limit));
}

/**
 * Counts available cloze items in O(N) without building/shuffling the full deck.
 */
export function countAvailableClozeItems(
  concepts: ConceptWithProgress[],
  folderName: string | "ALL"
): number {
  const seenKeys = new Set<string>();
  let total = 0;
  const addKey = (conceptId: string, hidden: string) => {
    const sig = `${conceptId}:${hidden.toLowerCase()}`;
    if (seenKeys.has(sig)) return;
    seenKeys.add(sig);
    total += 1;
  };

  for (let i = 0; i < concepts.length; i++) {
    const concept = concepts[i];
    if (folderName !== "ALL" && !matchesFolderScope(concept.category, folderName)) continue;
    const before = total;
    for (let b = 0; b < concept.blocks.length; b++) {
      const block = concept.blocks[b];
      if (block.type === "micro_cards") {
        for (let c = 0; c < block.cards.length; c++) {
          const card = block.cards[c];
          if (card.command && card.command.trim().length >= 2) {
            addKey(concept.id, card.command.trim());
            continue;
          }
          const marked = tryBlankMarkedTerm(card.summary);
          if (marked) {
            addKey(concept.id, marked.hidden);
          } else if (card.bullets) {
            for (let li = 0; li < card.bullets.length; li++) {
              const bMarked = tryBlankMarkedTerm(card.bullets[li]);
              if (bMarked) {
                addKey(concept.id, bMarked.hidden);
                break;
              }
            }
          }
        }
      } else if (block.type === "command_builder") {
        const fullCmd = block.expectedOrder.join(" ").trim();
        if (fullCmd.length >= 2) addKey(concept.id, fullCmd);
      }
    }
    if (total === before) {
      const markedTagline = tryBlankMarkedTerm(concept.tagline);
      if (markedTagline) {
        addKey(concept.id, markedTagline.hidden);
      } else {
        const words = concept.tagline.trim().split(/\s+/);
        const target = words.find((w) => w.replace(/[^a-zA-Z0-9]/g, "").length >= 6);
        if (target) addKey(concept.id, target);
      }
    }
  }
  return total;
}
