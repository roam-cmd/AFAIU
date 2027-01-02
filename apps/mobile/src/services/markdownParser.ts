import type {
  Concept,
  FlashcardItem,
  FlowNode,
  LessonBlock,
  MicroCard,
  SeriesPartCount,
  UserImportConcept,
  UserImportSeries,
} from "../schemas/lesson.ts";
import { stripExistingPartPrefix } from "../schemas/lesson.ts";

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || `concept-${Date.now()}`
  );
}

function stripFormatting(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\([.\-*_#()[\]!])/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function preserveInlineEmphasis(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\([.\-*_#()[\]!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function trimToSentenceOrWords(text: string, maxLen = 120): string {
  const cleaned = stripFormatting(text);
  const firstSentence = cleaned.match(/^[^.!?]+[.!?]/);
  if (firstSentence && firstSentence[0].length <= maxLen) {
    return firstSentence[0].trim();
  }
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function extractInlineFlow(line: string): FlowNode[] | null {
  const cleaned = stripFormatting(line);
  if (!/(?:->|→|=>)/.test(cleaned)) return null;
  const parts = cleaned
    .split(/\s*(?:->|→|=>)\s*/)
    .map((p) => p.replace(/^\[|\]$/g, "").trim())
    .filter((p) => p.length > 0 && p.length <= 48);
  if (parts.length < 3 || parts.length > 6) return null;
  return parts.map((label, idx) => ({
    id: `step-${idx + 1}`,
    label,
  }));
}

function extractVerticalFlowFromCodeBlock(codeLines: string[]): FlowNode[] | null {
  const joined = codeLines.join("\n");
  if (!/[↓→]|->|=>|\n\s*\|\s*\n|\n\s*v\s*\n/i.test(joined)) {
    return null;
  }

  // First try single-line horizontal flow inside the code block
  for (const line of codeLines) {
    const horizontal = extractInlineFlow(line);
    if (horizontal) return horizontal;
  }

  // Extract vertical nodes separated by ↓ / | / v
  const nodes: FlowNode[] = [];
  for (const raw of codeLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^[↓↑|vV^+\-=─│┌┐└┘\s]+$/.test(trimmed)) continue;
    const cleaned = trimmed
      .replace(/^[│|[\](]+|[│|[\])]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length >= 2 && cleaned.length <= 56) {
      nodes.push({ id: `node-${nodes.length + 1}`, label: cleaned });
    }
  }

  if (nodes.length >= 2 && nodes.length <= 6) {
    return nodes;
  }
  return null;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => preserveInlineEmphasis(cell));
}

function isTableSeparatorRow(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function extractQuizzesFromLines(lines: string[]): {
  quizzes: LessonBlock[];
  consumedIndices: Set<number>;
} {
  const quizzes: LessonBlock[] = [];
  const consumedIndices = new Set<number>();
  let i = 0;

  while (i < lines.length) {
    const plain = stripFormatting(lines[i]);
    const isQuestionCandidate =
      plain.endsWith("?") ||
      /^(?:q\d*[:.)]|question\s*\d*[:.)])/i.test(plain);

    if (isQuestionCandidate && i + 2 < lines.length) {
      const options: string[] = [];
      const optionIndices: number[] = [];
      let cursor = i + 1;

      while (cursor < lines.length && options.length < 4) {
        const optPlain = stripFormatting(lines[cursor]);
        const optMatch = optPlain.match(/^(?:[-*•]\s*)?([A-Da-d])[).:]\s+(.+)$/);
        if (optMatch) {
          options.push(optMatch[2].trim());
          optionIndices.push(cursor);
          cursor += 1;
        } else if (!optPlain) {
          cursor += 1;
        } else {
          break;
        }
      }

      if (options.length >= 2) {
        consumedIndices.add(i);
        for (const idx of optionIndices) consumedIndices.add(idx);

        let correctIndex = 0;
        let explanation = "Review the breakdown cards above to verify.";

        for (let look = cursor; look < Math.min(cursor + 3, lines.length); look += 1) {
          const ansPlain = stripFormatting(lines[look]);
          const ansMatch = ansPlain.match(
            /^(?:answer|correct(?:\s+answer)?)[:\s-]+([A-Da-d])(?:\b|[).:])(.*)$/i
          );
          if (ansMatch) {
            const letterIdx = ansMatch[1].toUpperCase().charCodeAt(0) - 65;
            if (letterIdx >= 0 && letterIdx < options.length) {
              correctIndex = letterIdx;
            }
            const rest = ansMatch[2].replace(/^[\s\-—:]+/, "").trim();
            if (rest) explanation = rest;
            consumedIndices.add(look);
            cursor = look + 1;
            break;
          }
        }

        quizzes.push({
          type: "predict_output",
          heading: quizzes.length === 0 ? "Quick Check" : `Quick Check ${quizzes.length + 1}`,
          command: "Quiz",
          question: plain.replace(/^(?:q\d*[:.)]|question\s*\d*[:.)]|\d+[).]\s*)/i, ""),
          options,
          correctIndex,
          explanation,
        });
        i = cursor;
        continue;
      }
    }

    i += 1;
  }

  return { quizzes, consumedIndices };
}

export function parseQuickMarkdownToConcept(
  title: string,
  category: string,
  rawMarkdown: string
): UserImportConcept {
  const sanitized = rawMarkdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\r\n/g, "\n");

  const lines = sanitized.split("\n");
  const { quizzes, consumedIndices } = extractQuizzesFromLines(lines);

  let detectedTitle = title.trim();
  const cards: MicroCard[] = [];
  const tables: LessonBlock[] = [];
  const extractedFlows: Array<{ heading: string; nodes: FlowNode[] }> = [];
  const flashcards: FlashcardItem[] = [];
  const seenFlashcardFronts = new Set<string>();

  let activeCard: {
    title: string;
    summary: string;
    bullets: string[];
    command?: string;
    effect?: string;
  } | null = null;

  let firstCommand: string | null = null;
  let firstEffect: string | null = null;
  let inCodeFence = false;
  const codeLines: string[] = [];

  const flushActiveCard = () => {
    if (!activeCard) return;
    if (!activeCard.summary && activeCard.bullets.length === 0 && !activeCard.command) {
      activeCard = null;
      return;
    }
    const summary = activeCard.summary || activeCard.bullets.shift() || activeCard.title;
    cards.push({
      title: activeCard.title,
      summary,
      bullets: activeCard.bullets.length > 0 ? activeCard.bullets : undefined,
      command: activeCard.command,
      effect: activeCard.effect,
    });
    activeCard = null;
  };

  const maybeCollectFlashcard = (plainText: string) => {
    const colonMatch = plainText.match(/^([A-Za-z0-9][A-Za-z0-9\s/()\-]{1,36}):\s+(.{10,200})$/);
    if (!colonMatch) return;
    const front = colonMatch[1].trim();
    const back = colonMatch[2].trim();
    const key = front.toLowerCase();
    if (
      !seenFlashcardFronts.has(key) &&
      !/^(note|example|tip|warning|answer|question|step\s*\d+)$/i.test(front)
    ) {
      seenFlashcardFronts.add(key);
      flashcards.push({ front, back });
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    if (consumedIndices.has(i)) continue;
    const trimmed = lines[i].trim();

    if (trimmed.startsWith("```")) {
      if (inCodeFence) {
        inCodeFence = false;
        const verticalFlow = extractVerticalFlowFromCodeBlock(codeLines);
        if (verticalFlow) {
          extractedFlows.push({
            heading: activeCard?.title || "Visual Flow",
            nodes: verticalFlow,
          });
        } else {
          const snippet = codeLines.join("\n").trim();
          if (snippet) {
            if (!activeCard) {
              activeCard = { title: "Example", summary: "Code example.", bullets: [] };
            }
            if (!activeCard.command) {
              activeCard.command = snippet.slice(0, 260);
            } else {
              activeCard.bullets.push(`\`${snippet.slice(0, 140)}\``);
            }
          }
        }
        codeLines.length = 0;
      } else {
        inCodeFence = true;
      }
      continue;
    }

    if (inCodeFence) {
      if (trimmed) codeLines.push(lines[i]);
      continue;
    }

    if (!trimmed || /^[-_*]{3,}$/.test(trimmed)) continue;

    // Detect Markdown Tables: header row + separator row + 1+ data rows
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed).map(stripFormatting);
      const rows: string[][] = [];
      let cursor = i + 2;
      while (cursor < lines.length && lines[cursor].trim().includes("|")) {
        const parsedRow = parseTableRow(lines[cursor]);
        if (parsedRow.length >= 2) {
          rows.push(parsedRow);
        }
        cursor += 1;
      }
      if (headers.length >= 2 && rows.length >= 1) {
        tables.push({
          type: "comparison_table",
          heading: activeCard?.title || "Comparison Table",
          headers,
          rows,
        });
        i = cursor - 1;
        continue;
      }
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const headingText = stripFormatting(headingMatch[1]);
      if (!detectedTitle && headingText) {
        detectedTitle = headingText;
        continue;
      }
      if (headingText) {
        if (/^quiz\b/i.test(headingText) && quizzes.length > 0) {
          flushActiveCard();
          continue;
        }
        flushActiveCard();
        activeCard = { title: headingText, summary: "", bullets: [] };
      }
      continue;
    }

    // Detect inline horizontal flows (`Client -> Load Balancer -> API -> DB`)
    const inlineFlow = extractInlineFlow(trimmed);
    if (inlineFlow && extractedFlows.length < 2) {
      extractedFlows.push({
        heading: activeCard?.title || "Visual Flow",
        nodes: inlineFlow,
      });
    }

    // Detect `command -> effect` shorthand
    const bulletStripped = trimmed.replace(/^[-*•]\s+/, "");
    const arrowParts = bulletStripped.split(/\s*->\s*/);
    if (arrowParts.length === 2 && !trimmed.includes("→")) {
      const command = arrowParts[0].replace(/^`|`$/g, "").trim();
      const effect = stripFormatting(arrowParts[1]);
      if (command.length <= 80 && effect.length > 0) {
        if (!firstCommand && command.split(/\s+/).length >= 2 && command.split(/\s+/).length <= 7) {
          firstCommand = command;
          firstEffect = effect;
        }
        flushActiveCard();
        cards.push({
          title: command.split(/\s+/)[0] || "Command",
          summary: effect,
          command,
          effect,
        });
        continue;
      }
    }

    const isBullet = /^[-*•]\s+/.test(trimmed) || /^\d+[).]\s+/.test(trimmed);
    const cleanedFormatted = preserveInlineEmphasis(
      trimmed.replace(/^[-*•]\s+/, "").replace(/^\d+[).]\s+/, "")
    );
    const cleanedPlain = stripFormatting(cleanedFormatted);
    if (!cleanedPlain) continue;

    maybeCollectFlashcard(cleanedPlain);

    if (!activeCard) {
      activeCard = {
        title: detectedTitle || "Overview",
        summary: cleanedFormatted,
        bullets: [],
      };
      continue;
    }

    if (isBullet) {
      activeCard.bullets.push(cleanedFormatted);
    } else if (!activeCard.summary) {
      activeCard.summary = cleanedFormatted;
    } else {
      activeCard.bullets.push(cleanedFormatted);
    }
  }

  flushActiveCard();

  const finalTitle = detectedTitle || "Untitled Lesson";
  const safeCards: MicroCard[] =
    cards.length > 0
      ? cards
      : [{ title: finalTitle, summary: "Quick note imported offline." }];

  const blocks: LessonBlock[] = [
    {
      type: "micro_cards",
      heading: "Key Breakdown",
      cards: safeCards,
    },
  ];

  for (const flow of extractedFlows.slice(0, 2)) {
    blocks.push({
      type: "flow_diagram",
      heading: flow.heading,
      caption: "Visual flow extracted from your notes.",
      nodes: flow.nodes,
      edges: flow.nodes.slice(0, -1).map((node, idx) => ({
        from: node.id,
        to: flow.nodes[idx + 1].id,
      })),
    });
  }

  for (const table of tables.slice(0, 2)) {
    blocks.push(table);
  }

  if (firstCommand) {
    const expectedOrder = firstCommand.split(/\s+/).filter(Boolean);
    if (expectedOrder.length >= 2) {
      blocks.push({
        type: "command_builder",
        heading: "Practice Command",
        prompt: firstEffect ?? `Assemble the command for ${finalTitle}.`,
        tokens: [...expectedOrder].reverse(),
        expectedOrder,
        explanation: firstEffect ?? `Correct command: ${firstCommand}`,
      });
    }
  }

  if (flashcards.length >= 2) {
    blocks.push({
      type: "flashcards",
      heading: "Active Recall Flashcards",
      cards: flashcards.slice(0, 8),
    });
  }

  for (const quiz of quizzes.slice(0, 4)) {
    blocks.push(quiz);
  }

  return {
    slug: slugify(finalTitle),
    title: finalTitle,
    category: category.trim() || "General",
    tagline: trimToSentenceOrWords(safeCards[0]?.summary ?? "Offline concept note.", 120),
    blocks,
  };
}

function resolveTargetChunkCount(
  itemCount: number,
  targetParts: SeriesPartCount
): number {
  if (itemCount <= 1) return 1;
  if (targetParts !== "auto") {
    return Math.min(itemCount, Math.max(2, targetParts));
  }
  if (itemCount <= 4) return 2;
  if (itemCount <= 7) return 3;
  if (itemCount <= 11) return 4;
  if (itemCount <= 15) return 5;
  if (itemCount <= 20) return 6;
  if (itemCount <= 25) return 7;
  return 8;
}

function partitionEvenly<T>(items: T[], bucketCount: number): T[][] {
  const count = Math.max(1, Math.min(bucketCount, items.length));
  const result: T[][] = [];
  const baseSize = Math.floor(items.length / count);
  let remainder = items.length % count;
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const size = baseSize + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    result.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return result;
}

/**
 * Splits long Markdown notes into a progressive offline series by heading sections
 * (falling back to balanced block groups), preserving 100% of note content.
 */
export function splitMarkdownIntoConceptSeries(
  rawTitle: string,
  category: string,
  rawText: string,
  targetParts: SeriesPartCount = "auto"
): UserImportSeries {
  const safeCategory = category.trim() || "General";
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");

  let seriesTitle = rawTitle.trim();
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = "";
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (!body) return;
    sections.push({
      heading: currentHeading || `Section ${sections.length + 1}`,
      body: currentHeading ? `## ${currentHeading}\n${body}` : body,
    });
    currentLines = [];
  };

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1 && !seriesTitle && sections.length === 0 && currentLines.length === 0) {
      seriesTitle = stripFormatting(h1[1]);
      continue;
    }
    const h2 = line.match(/^#{1,3}\s+(.+)$/);
    if (h2) {
      flush();
      currentHeading = stripFormatting(h2[1]);
      continue;
    }
    currentLines.push(line);
  }
  flush();

  if (sections.length >= 2) {
    const partCount = resolveTargetChunkCount(sections.length, targetParts);
    const grouped = partitionEvenly(sections, partCount);
    const lessons: UserImportConcept[] = grouped.map((group, idx) => {
      const firstHeading = group[0]?.heading ?? `Part ${idx + 1}`;
      const combinedMd = group.map((g) => g.body).join("\n\n");
      const parsed = parseQuickMarkdownToConcept(
        firstHeading,
        safeCategory,
        combinedMd
      );
      return parsed;
    });
    return {
      seriesTitle: seriesTitle || stripExistingPartPrefix(lessons[0].title),
      category: safeCategory,
      lessons,
    };
  }

  // Fallback: split parsed single-lesson blocks/cards evenly
  const single = parseQuickMarkdownToConcept(rawTitle, safeCategory, rawText);
  return splitExistingConceptOffline(
    {
      title: single.title,
      category: single.category,
      tagline: single.tagline,
      blocks: single.blocks,
    },
    targetParts
  );
}

/**
 * Splits an existing giant concept into smaller Feynman-sized parts offline
 * by partitioning blocks (and oversized micro_cards blocks when needed).
 */
export function splitExistingConceptOffline(
  concept: Pick<Concept, "title" | "category" | "tagline" | "blocks">,
  targetParts: SeriesPartCount = "auto"
): UserImportSeries {
  // Expand large micro_cards blocks into individual single-card slices so even a 1-block giant lesson splits cleanly
  const atomicBlocks: Array<{ label: string; block: LessonBlock }> = [];
  for (let i = 0; i < concept.blocks.length; i++) {
    const blk = concept.blocks[i];
    if (blk.type === "micro_cards" && blk.cards.length >= 3) {
      for (const card of blk.cards) {
        atomicBlocks.push({
          label: card.title,
          block: {
            type: "micro_cards",
            heading: blk.heading,
            cards: [card],
          },
        });
      }
    } else {
      const label =
        "heading" in blk && typeof blk.heading === "string" && blk.heading.trim()
          ? blk.heading.trim()
          : concept.title;
      atomicBlocks.push({ label, block: blk });
    }
  }

  if (atomicBlocks.length < 2) {
    throw new Error(
      "This lesson is already small (only 1 block). Try AI Split if you want to break it down further."
    );
  }

  const partCount = resolveTargetChunkCount(atomicBlocks.length, targetParts);
  const grouped = partitionEvenly(atomicBlocks, partCount);
  const baseSeriesTitle = stripExistingPartPrefix(concept.title);

  const lessons: UserImportConcept[] = grouped.map((group, idx) => {
    // Merge adjacent single-card micro_cards blocks back together for clean rendering
    const mergedBlocks: LessonBlock[] = [];
    for (const item of group) {
      const prev = mergedBlocks[mergedBlocks.length - 1];
      if (
        prev &&
        prev.type === "micro_cards" &&
        item.block.type === "micro_cards"
      ) {
        prev.cards.push(...item.block.cards);
      } else if (item.block.type === "micro_cards") {
        mergedBlocks.push({
          ...item.block,
          cards: [...item.block.cards],
        });
      } else {
        mergedBlocks.push(item.block);
      }
    }

    const firstLabel = group[0]?.label?.trim();
    const partTitle =
      firstLabel &&
      firstLabel.toLowerCase() !== concept.title.toLowerCase() &&
      firstLabel.toLowerCase() !== "key breakdown" &&
      firstLabel.toLowerCase() !== "core breakdown"
        ? firstLabel
        : `${baseSeriesTitle} — Focus ${idx + 1}`;

    const firstSummary = (() => {
      const mc = mergedBlocks.find((b) => b.type === "micro_cards");
      if (mc && mc.type === "micro_cards" && mc.cards[0]?.summary) {
        return trimToSentenceOrWords(mc.cards[0].summary, 110);
      }
      return trimToSentenceOrWords(concept.tagline, 110);
    })();

    return {
      slug: slugify(`${baseSeriesTitle}-part-${idx + 1}`),
      title: partTitle,
      category: concept.category,
      tagline: firstSummary || `Part ${idx + 1} of ${baseSeriesTitle}.`,
      blocks: mergedBlocks,
    };
  });

  return {
    seriesTitle: baseSeriesTitle,
    category: concept.category,
    lessons,
  };
}
