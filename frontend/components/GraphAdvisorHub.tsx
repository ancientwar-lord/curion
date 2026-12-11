"use client";

import { useMemo, useState } from "react";
import { GraphNode, GraphPayload } from "@/lib/types";
import { CuriosityGraphCanvas } from "@/components/CuriosityGraphCanvas";

interface GraphAdvisorHubProps {
  graph: GraphPayload;
  onRefresh: () => void;
  onExploreInStudio: () => void;
}

export function GraphAdvisorHub({
  graph,
  onRefresh,
  onExploreInStudio,
}: GraphAdvisorHubProps) {
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);

  // Find directly connected nodes (e.g., past learnings, questions, related concepts) for the floating drawer
  const connectedNodes = useMemo(() => {
    if (!selectedNode) return [];
    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    const related: { node: GraphNode; relation: string }[] = [];
    const seen = new Set<string>();

    for (const link of graph.links) {
      const s =
        typeof link.source === "string"
          ? link.source
          : (link.source as unknown as GraphNode)?.id;
      const t =
        typeof link.target === "string"
          ? link.target
          : (link.target as unknown as GraphNode)?.id;

      if (s === selectedNode.id && t && !seen.has(t)) {
        const targetNode = nodeById.get(t);
        if (targetNode) {
          seen.add(t);
          related.push({ node: targetNode, relation: link.relation });
        }
      } else if (t === selectedNode.id && s && !seen.has(s)) {
        const sourceNode = nodeById.get(s);
        if (sourceNode) {
          seen.add(s);
          related.push({ node: sourceNode, relation: link.relation });
        }
      }
    }

    return related;
  }, [selectedNode, graph]);

  const relatedLearnings = connectedNodes.filter(
    (c) => c.node.type === "Learning"
  );
  const otherConnections = connectedNodes.filter(
    (c) => c.node.type !== "Learning"
  );

  const levelPercent =
    selectedNode?.level !== undefined
      ? Math.min(100, Math.max(10, Math.round((selectedNode.level / 3) * 100)))
      : null;

  return (
    <div className="relative flex-1 h-screen w-full overflow-hidden bg-[#140e0a]">
      {/* Full-Bleed Glowing Curiosity Graph Canvas */}
      <CuriosityGraphCanvas
        graph={graph}
        selectedNodeId={selectedNode?.id ?? null}
        onSelectNode={setSelectedNode}
        onExploreInStudio={onExploreInStudio}
      />

      {/* Top-Left Floating Title & Refresh Controls */}
      <div className="absolute top-4 left-5 z-20 flex items-center gap-3 pointer-events-none">
        <div className="pointer-events-auto px-4 py-2.5 rounded-2xl bg-[#17110c]/80 border border-[#f3ae4b]/25 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-[18px] font-bold tracking-tight text-[#fff5e4] leading-none">
                Curiosity Graph
              </h1>
              <p className="mt-1 font-[family-name:var(--font-mono)] text-[10px] text-[#c7b093]">
                {graph.node_count} nodes · {graph.edge_count} edges · click any
                node to inspect
              </p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-lg bg-[#f3ae4b]/20 hover:bg-[#f3ae4b]/30 border border-[#f3ae4b]/40 text-[#fde8c4] text-[11.5px] font-medium transition-colors cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Right-Side Floating Node Drawer (hidden by default; opens on node click) */}
      {selectedNode && (
        <aside className="absolute top-4 right-4 bottom-4 z-30 w-[calc(100%-2rem)] sm:w-[360px] rounded-2xl bg-[#fdfbf7]/96 border border-[#e9e2d7] shadow-[0_24px_64px_rgba(0,0,0,0.45)] backdrop-blur-md flex flex-col overflow-hidden">
          {/* Drawer Header */}
          <div className="shrink-0 px-5 py-4 border-b border-[#efe9df] flex items-start justify-between gap-3 bg-white/80">
            <div className="min-w-0">
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#fef3df] border border-[#f5d5a3] text-[#b86b11] font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em]">
                {selectedNode.type}
              </span>
              <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-[18px] font-bold tracking-tight text-[#181715] leading-snug break-words">
                {selectedNode.label}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              title="Close drawer"
              className="w-7 h-7 rounded-lg hover:bg-[#f3ece0] text-[#5c564e] hover:text-[#181715] flex items-center justify-center text-[16px] cursor-pointer shrink-0"
            >
              ×
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {selectedNode.description && (
              <p className="text-[13px] text-[#4c463f] leading-relaxed">
                {selectedNode.description}
              </p>
            )}

            {/* Mastery & Weight Metrics */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-white border border-[#ebe4d9]">
                <p className="text-[9.5px] font-[family-name:var(--font-mono)] uppercase text-[#8c8479]">
                  INTEREST WEIGHT
                </p>
                <p className="mt-0.5 font-semibold text-[15px] text-[#181715]">
                  {(selectedNode.interest_weight ?? 1.0).toFixed(1)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#ebe4d9]">
                <p className="text-[9.5px] font-[family-name:var(--font-mono)] uppercase text-[#8c8479]">
                  MASTERY LEVEL
                </p>
                <p className="mt-0.5 font-semibold text-[15px] text-[#181715]">
                  {selectedNode.level !== undefined
                    ? `Level ${selectedNode.level} / 3`
                    : "—"}
                </p>
              </div>
            </div>

            {levelPercent !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10.5px] font-[family-name:var(--font-mono)] text-[#6e675e]">
                  <span>Calibration</span>
                  <span className="text-[#246b4b]">{levelPercent}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#efe8dc] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#f3ae4b] to-[#2f855a]"
                    style={{ width: `${levelPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Linked Past Learnings */}
            {relatedLearnings.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
                  PAST LEARNINGS ({relatedLearnings.length})
                </p>
                {relatedLearnings.map(({ node }) => (
                  <div
                    key={node.id}
                    className="p-3 rounded-xl bg-[#f4faf6] border border-[#cde8d7]"
                  >
                    <p className="text-[12.5px] text-[#181715] leading-relaxed">
                      &ldquo;{node.label}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Connected Nodes */}
            {otherConnections.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
                  CONNECTED NODES ({otherConnections.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {otherConnections.slice(0, 12).map(({ node, relation }) => (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedNode(node)}
                      title={`${node.type} · ${relation}`}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#fef3df] border border-[#e6dfd4] text-[11.5px] text-[#2b2824] transition-colors cursor-pointer text-left"
                    >
                      {node.label.length > 28
                        ? `${node.label.slice(0, 28)}…`
                        : node.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Drawer Footer CTA */}
          <div className="shrink-0 p-4 border-t border-[#efe9df] bg-white/80">
            <button
              type="button"
              onClick={onExploreInStudio}
              className="w-full py-2.5 px-4 rounded-xl bg-[#181715] hover:bg-[#2d2b28] text-[#fdfbf7] text-[12.5px] font-medium transition-colors cursor-pointer"
            >
              Deepen in Curiosity Studio →
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
