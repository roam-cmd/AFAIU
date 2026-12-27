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
 * O(V + E) Kahn topological longest-path layering for arbitrary directed graphs
 * (linear chains, 1-to-N fan-out, N-to-1 fan-in, or cyclic graphs), chunked to <= 3 nodes per row.
 */
export function buildSmartLayers(
  nodes: CanvasNode[],
  edges: CanvasEdge[]
): CanvasNode[][] {
  if (nodes.length === 0) return [];

  const nodeMap = new Map<string, CanvasNode>();
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  const edgeSeen = new Set<string>();

  for (let i = 0; i < nodes.length; i++) {
    const id = nodes[i].id;
    nodeMap.set(id, nodes[i]);
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to) || edge.from === edge.to) {
      continue;
    }
    const edgeKey = `${edge.from}->${edge.to}`;
    if (edgeSeen.has(edgeKey)) continue;
    edgeSeen.add(edgeKey);
    adjacency.get(edge.from)!.push(edge.to);
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
  }

  const depth = new Map<string, number>();
  const visited = new Set<string>();
  const queue: string[] = [];
  let head = 0;

  for (let i = 0; i < nodes.length; i++) {
    const id = nodes[i].id;
    if ((inDegree.get(id) ?? 0) === 0) {
      depth.set(id, 0);
      queue.push(id);
    }
  }

  const drainKahn = () => {
    while (head < queue.length) {
      const currentId = queue[head++];
      visited.add(currentId);
      const currentDepth = depth.get(currentId) ?? 0;
      const nextIds = adjacency.get(currentId)!;

      for (let i = 0; i < nextIds.length; i++) {
        const nextId = nextIds[i];
        if (visited.has(nextId)) continue;
        const candidateDepth = currentDepth + 1;
        if ((depth.get(nextId) ?? -1) < candidateDepth) {
          depth.set(nextId, candidateDepth);
        }
        const remaining = (inDegree.get(nextId) ?? 0) - 1;
        inDegree.set(nextId, remaining);
        if (remaining <= 0) {
          queue.push(nextId);
        }
      }
    }
  };

  drainKahn();

  // Break any remaining cycles cleanly in O(V + E)
  if (visited.size < nodes.length) {
    for (let i = 0; i < nodes.length; i++) {
      const id = nodes[i].id;
      if (visited.has(id)) continue;
      if (!depth.has(id)) depth.set(id, 0);
      inDegree.set(id, 0);
      queue.push(id);
      drainKahn();
    }
  }

  const buckets = new Map<number, CanvasNode[]>();
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const d = depth.get(node.id) ?? 0;
    let list = buckets.get(d);
    if (!list) {
      list = [];
      buckets.set(d, list);
    }
    list.push(node);
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  const layers: CanvasNode[][] = [];

  for (let k = 0; k < sortedKeys.length; k++) {
    const rowNodes = buckets.get(sortedKeys[k])!;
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

export interface ViewportLayoutSlice {
  nodes: PositionedNode[];
  edges: ComputedLayout["edges"];
}

/**
 * Returns only nodes and edges intersecting the vertical [minY, maxY] window.
 * Since `layout.nodes` are ordered monotonically by `y`, scanning can stop early past `maxY`.
 */
export function filterLayoutViewport(
  layout: ComputedLayout,
  minY: number,
  maxY: number,
  pinnedNodeIds?: ReadonlySet<string>
): ViewportLayoutSlice {
  const visibleNodes: PositionedNode[] = [];
  for (let i = 0; i < layout.nodes.length; i++) {
    const node = layout.nodes[i];
    if (node.y > maxY) {
      if (!pinnedNodeIds || pinnedNodeIds.size === 0) break;
      if (pinnedNodeIds.has(node.id)) {
        visibleNodes.push(node);
      }
      continue;
    }
    if (node.y + node.height >= minY || pinnedNodeIds?.has(node.id)) {
      visibleNodes.push(node);
    }
  }

  const visibleEdges: ComputedLayout["edges"] = [];
  for (let i = 0; i < layout.edges.length; i++) {
    const edge = layout.edges[i];
    const y1 = edge.fromNode.y + edge.fromNode.height;
    const y2 = edge.toNode.y;
    const edgeTop = y1 < y2 ? y1 : y2;
    const edgeBottom = y1 > y2 ? y1 : y2;
    const touchesPinned =
      pinnedNodeIds !== undefined &&
      (pinnedNodeIds.has(edge.from) || pinnedNodeIds.has(edge.to));
    if (touchesPinned || (edgeBottom + 8 >= minY && edgeTop - 8 <= maxY)) {
      visibleEdges.push(edge);
    }
  }

  return { nodes: visibleNodes, edges: visibleEdges };
}
