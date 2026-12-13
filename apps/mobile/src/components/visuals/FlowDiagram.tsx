import React, { useMemo } from "react";
import { NodeFlowCanvas } from "@/components/visuals/NodeFlowCanvas";
import type { FlowEdge, FlowNode } from "@/schemas/lesson";

interface FlowDiagramProps {
  heading: string;
  caption?: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export function FlowDiagram({
  heading,
  caption,
  nodes,
  edges,
}: FlowDiagramProps) {
  const canvasNodes = useMemo(
    () =>
      nodes.map((node) => ({
        id: node.id,
        title: node.label,
        subtitle: node.sublabel,
        icon: node.icon,
      })),
    [nodes]
  );

  return (
    <NodeFlowCanvas
      heading={heading}
      caption={caption}
      nodes={canvasNodes}
      edges={edges}
    />
  );
}
