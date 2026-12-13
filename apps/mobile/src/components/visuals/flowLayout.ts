export interface CanvasNode {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  icon?: string;
}

export interface CanvasEdge {
  from: string;
  to: string;
  label?: string;
}

export interface PositionedNode extends CanvasNode {
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  hasIncoming: boolean;
  hasOutgoing: boolean;
}

export interface ComputedLayout {
  nodes: PositionedNode[];
  edges: Array<CanvasEdge & { fromNode: PositionedNode; toNode: PositionedNode }>;
  totalHeight: number;
}

/**
 * Automatically groups arbitrary directed graphs (linear chains, 1-to-N fan-out,
 * N-to-1 fan-in, or cyclic graphs) into clean vertical layers (max 3 nodes per row).
 */
export function buildSmartLayers(
  nodes: CanvasNode[],
  edges: CanvasEdge[]
): CanvasNode[][] {
  if (nodes.length === 0) return [];

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    inDegree.set(node.id, 0);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to) || edge.from === edge.to) {
      continue;
    }
    adjacency.get(edge.from)!.push(edge.to);
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
  }

  const depth = new Map<string, number>();
  const queue: string[] = [];

  for (const node of nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) {
      depth.set(node.id, 0);
      queue.push(node.id);
    }
  }

  if (queue.length === 0) {
    depth.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  const visits = new Map<string, number>();
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentDepth = depth.get(currentId) ?? 0;
    const nextIds = adjacency.get(currentId) ?? [];

    for (const nextId of nextIds) {
      const seenCount = (visits.get(nextId) ?? 0) + 1;
      if (seenCount > nodes.length) continue; // Cycle guard
      visits.set(nextId, seenCount);

      const candidateDepth = currentDepth + 1;
      if ((depth.get(nextId) ?? -1) < candidateDepth) {
        depth.set(nextId, candidateDepth);
        queue.push(nextId);
      }
    }
  }

  // Assign any disconnected nodes cleanly at the end
  let maxDepth = 0;
  for (const d of depth.values()) {
    if (d > maxDepth) maxDepth = d;
  }
  for (const node of nodes) {
    if (!depth.has(node.id)) {
      maxDepth += 1;
      depth.set(node.id, maxDepth);
    }
  }

  const buckets = new Map<number, CanvasNode[]>();
  for (const node of nodes) {
    const d = depth.get(node.id) ?? 0;
    const list = buckets.get(d) ?? [];
    list.push(node);
    buckets.set(d, list);
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  const layers: CanvasNode[][] = [];

  for (const key of sortedKeys) {
    const rowNodes = buckets.get(key) ?? [];
    // Chunk rows to max 3 columns for phone readability
    for (let i = 0; i < rowNodes.length; i += 3) {
      layers.push(rowNodes.slice(i, i + 3));
    }
  }

  return layers;
}

export function computeCanvasLayout(
  layers: CanvasNode[][],
  edges: CanvasEdge[],
  canvasWidth: number
): ComputedLayout {
  const paddingX = 14;
  const paddingY = 18;
  const colGap = 10;
  const rowGap = 48;
  const usableWidth = Math.max(240, canvasWidth - paddingX * 2);

  const incomingSet = new Set(edges.map((e) => e.to));
  const outgoingSet = new Set(edges.map((e) => e.from));

  const positioned: PositionedNode[] = [];
  const positionedById = new Map<string, PositionedNode>();
  let currentY = paddingY;

  layers.forEach((rowNodes, rowIdx) => {
    const count = Math.max(1, rowNodes.length);
    const nodeWidth =
      count === 1
        ? Math.min(usableWidth, 290)
        : (usableWidth - colGap * (count - 1)) / count;

    const rowHeight = rowNodes.some((n) => n.meta)
      ? 78
      : rowNodes.some((n) => n.subtitle)
        ? 64
        : 48;

    const totalRowWidth = nodeWidth * count + colGap * (count - 1);
    const startX = (canvasWidth - totalRowWidth) / 2;

    rowNodes.forEach((node, colIdx) => {
      const pNode: PositionedNode = {
        ...node,
        row: rowIdx,
        col: colIdx,
        x: startX + colIdx * (nodeWidth + colGap),
        y: currentY,
        width: nodeWidth,
        height: rowHeight,
        hasIncoming: incomingSet.has(node.id),
        hasOutgoing: outgoingSet.has(node.id),
      };
      positioned.push(pNode);
      positionedById.set(node.id, pNode);
    });

    currentY += rowHeight + rowGap;
  });

  const resolvedEdges: Array<
    CanvasEdge & { fromNode: PositionedNode; toNode: PositionedNode }
  > = [];
  for (const edge of edges) {
    const fromNode = positionedById.get(edge.from);
    const toNode = positionedById.get(edge.to);
    if (fromNode && toNode) {
      resolvedEdges.push({ ...edge, fromNode, toNode });
    }
  }

  return {
    nodes: positioned,
    edges: resolvedEdges,
    totalHeight: Math.max(120, currentY - rowGap + paddingY),
  };
}
