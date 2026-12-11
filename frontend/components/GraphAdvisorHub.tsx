"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  DecisionResponse,
  GapItem,
  GraphNode,
  GraphPayload,
} from "@/lib/types";
import { markLearningHelped, queryDecisionAdvisor } from "@/lib/api";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center text-sm text-[#7a736a]">
      Loading Curiosity Graph...
    </div>
  ),
});

interface GraphAdvisorHubProps {
  graph: GraphPayload;
  gaps: GapItem[];
  onRefresh: () => void;
  onExploreInStudio: () => void;
}

const LEVEL_COLORS: Record<number, string> = {
  0: "#d6cdc0",
  1: "#f3c77c",
  2: "#e89d35",
  3: "#181715",
};

const TYPE_COLORS: Record<string, string> = {
  User: "#181715",
  Mindset: "#b86b11",
  Learning: "#2f7a5a",
  Question: "#7c5cbf",
  Article: "#5c564e",
};

export function GraphAdvisorHub({
  graph,
  gaps,
  onRefresh,
  onExploreInStudio,
}: GraphAdvisorHubProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 720, height: 520 });
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [panelTab, setPanelTab] = useState<"stuck" | "gaps" | "node">("stuck");

  const [decisionText, setDecisionText] = useState("");
  const [loadingDecision, setLoadingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionResult, setDecisionResult] = useState<DecisionResponse | null>(
    null
  );
  const [helpedIds, setHelpedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setSize({
          width: containerRef.current.clientWidth,
          height: Math.max(460, containerRef.current.clientHeight),
        });
      }
    };
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const handleDecisionSearch = async () => {
    if (!decisionText.trim()) return;
    setLoadingDecision(true);
    setDecisionError(null);
    try {
      const res = await queryDecisionAdvisor(decisionText);
      setDecisionResult(res);
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : "Failed to query graph."
      );
    } finally {
      setLoadingDecision(false);
    }
  };

  const handleMarkHelped = async (learningId: string) => {
    if (!decisionResult) return;
    try {
      await markLearningHelped(decisionResult.decision_id, learningId);
      setHelpedIds((prev) => ({ ...prev, [learningId]: true }));
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : "Failed to save feedback."
      );
    }
  };

  const graphData = {
    nodes: graph.nodes.map((n) => ({ ...n })),
    links: graph.links.map((l) => ({ ...l })),
  };

  return (
    <div className="flex-1 curion-ambient-bg px-6 sm:px-8 py-6 flex flex-col gap-5 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#e9e2d7] pb-4">
        <div>
          <p className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#8c8479]">
            CURIOSITY GRAPH · DECISION RETRIEVAL &amp; GAP ADVISOR
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#181715] mt-1">
            Your living graph — ask when stuck, spot your next step.
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3 py-1.5 rounded-lg bg-white/90 border border-[#e9e2d7] font-[family-name:var(--font-mono)] text-[11px] text-[#5c564e] flex items-center gap-2">
            <span>{graph.store_file}</span>
            <span className="text-[#c4baa9]">|</span>
            <span>{graph.node_count} nodes</span>
            <span>·</span>
            <span>{graph.edge_count} edges</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3.5 py-1.5 rounded-lg bg-[#181715] text-[#fdfbf7] text-[12px] font-medium hover:bg-[#2d2b28] cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Split Workspace: Live Force Graph (Left) + Stuck / Gaps / Node Inspector (Right) */}
      <div className="flex-1 grid grid-cols-1 xl:grid-cols-[1.25fr_0.95fr] gap-5 min-h-[520px]">
        {/* Live 2D Force Graph Canvas */}
        <div
          ref={containerRef}
          className="relative rounded-2xl bg-white/90 border border-[#e9e2d7] shadow-[0_12px_40px_rgba(164,126,74,0.08)] overflow-hidden min-h-[480px]"
        >
          {graph.nodes.length === 0 ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
              <p className="text-[14px] font-medium text-[#181715]">
                Your Curiosity Graph is empty
              </p>
              <p className="mt-1.5 text-[12.5px] text-[#6e675e] max-w-sm">
                Start in <strong>Curiosity Studio</strong> by setting a goal or
                pasting an article to grow your Relate graph.
              </p>
              <button
                type="button"
                onClick={onExploreInStudio}
                className="mt-4 px-4 py-2 rounded-lg bg-[#f9dfb5] hover:bg-[#f4d098] border border-[#f2cc92] text-[#181715] text-[12.5px] font-medium cursor-pointer"
              >
                Go to Curiosity Studio →
              </button>
            </div>
          ) : (
            <ForceGraph2D
              width={size.width}
              height={size.height}
              graphData={graphData}
              backgroundColor="#fdfbf7"
              linkColor={() => "rgba(184, 173, 160, 0.55)"}
              linkWidth={1.3}
              linkDirectionalArrowLength={4}
              linkDirectionalArrowRelPos={1}
              onNodeClick={(node) => {
                setSelectedNode(node as unknown as GraphNode);
                setPanelTab("node");
              }}
              nodeCanvasObject={(nodeObj, ctx, globalScale) => {
                const node = nodeObj as unknown as GraphNode & {
                  x: number;
                  y: number;
                };
                const weight = node.interest_weight ?? 1.5;
                const radius = Math.min(13, 4 + weight * 1.7);
                const color =
                  node.type === "Concept"
                    ? LEVEL_COLORS[node.level ?? 1]
                    : TYPE_COLORS[node.type] ?? "#5c564e";

                ctx.beginPath();
                ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
                ctx.fillStyle = color;
                ctx.fill();
                ctx.lineWidth = 1.2 / globalScale;
                ctx.strokeStyle = "#fdfbf7";
                ctx.stroke();

                const fontSize = Math.max(9, 11 / globalScale);
                ctx.font = `${node.type === "Concept" ? "600" : "400"} ${fontSize}px Inter, sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "top";
                ctx.fillStyle = "#2b2824";
                const shortLabel =
                  node.label.length > 26
                    ? `${node.label.slice(0, 26)}…`
                    : node.label;
                ctx.fillText(shortLabel, node.x, node.y + radius + 3);
              }}
            />
          )}

          {/* Legend */}
          <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-[#fdfbf7]/95 border border-[#e9e2d7] flex flex-wrap items-center gap-3 text-[10.5px] text-[#5c564e]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#d6cdc0]" /> L0
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#f3c77c]" /> L1
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#e89d35]" /> L2
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#181715]" /> L3
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#2f7a5a]" /> Learning
            </span>
          </div>
        </div>

        {/* Right Intelligence Panel: Stuck Retrieval + Gap Advisor + Node Inspector */}
        <div className="rounded-2xl bg-white/95 border border-[#e9e2d7] shadow-[0_12px_36px_rgba(164,126,74,0.08)] flex flex-col overflow-hidden">
          <div className="grid grid-cols-3 border-b border-[#e9e2d7] bg-[#faf6ef]/70 text-[12px]">
            <button
              type="button"
              onClick={() => setPanelTab("stuck")}
              className={`py-3 px-2 font-medium transition-colors cursor-pointer border-r border-[#e9e2d7] ${
                panelTab === "stuck"
                  ? "bg-white text-[#181715]"
                  : "text-[#6e675e] hover:text-[#181715]"
              }`}
            >
              Ask Graph
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("gaps")}
              className={`py-3 px-2 font-medium transition-colors cursor-pointer border-r border-[#e9e2d7] ${
                panelTab === "gaps"
                  ? "bg-white text-[#181715]"
                  : "text-[#6e675e] hover:text-[#181715]"
              }`}
            >
              Next Step &amp; Gaps
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("node")}
              className={`py-3 px-2 font-medium transition-colors cursor-pointer ${
                panelTab === "node"
                  ? "bg-white text-[#181715]"
                  : "text-[#6e675e] hover:text-[#181715]"
              }`}
            >
              Inspector
            </button>
          </div>

          <div className="p-5 flex-1 overflow-y-auto space-y-4">
            {panelTab === "stuck" && (
              <>
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479] mb-2">
                    STUCK ON A DECISION? SEARCH PAST LEARNINGS
                  </p>
                  <textarea
                    rows={3}
                    value={decisionText}
                    onChange={(e) => setDecisionText(e.target.value)}
                    placeholder="e.g. Should I raise pre-seed or bootstrap my startup?"
                    className="w-full rounded-xl border border-[#e6dfd4] bg-[#fdfbf7] px-3.5 py-2.5 text-[13px] text-[#181715] focus:outline-none focus:border-[#f3ae4b] resize-none"
                  />
                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="button"
                      disabled={loadingDecision}
                      onClick={handleDecisionSearch}
                      className="px-4 py-2 rounded-lg bg-[#f9dfb5] hover:bg-[#f4d098] border border-[#f2cc92] text-[#181715] text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
                    >
                      {loadingDecision
                        ? "Traversing Graph..."
                        : "Surface Past Learnings"}
                    </button>
                  </div>
                </div>

                {decisionError && (
                  <p className="text-[12.5px] text-[#b42318]">
                    {decisionError}
                  </p>
                )}

                {decisionResult && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-[#fef8ee] border border-[#f2d2a0]">
                      <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#b86b11]">
                        SYNTHESIS FROM YOUR GRAPH
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#181715]">
                        {decisionResult.synthesis}
                      </p>
                    </div>

                    {decisionResult.matches.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl bg-[#fdfbf7] border border-[#e9e2d7]"
                      >
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="px-2 py-0.5 rounded bg-[#181715] text-[#fdfbf7] font-[family-name:var(--font-mono)]">
                            {m.concept}
                          </span>
                          <span className="text-[#8c8479]">{m.when}</span>
                        </div>
                        <p className="mt-2 text-[13px] font-medium text-[#181715]">
                          &ldquo;{m.your_learning}&rdquo;
                        </p>
                        <p className="mt-1.5 text-[11.5px] text-[#5c564e]">
                          <strong>Q:</strong> {m.the_question}
                        </p>
                        {m.it_came_from && (
                          <p className="mt-0.5 text-[11.5px] text-[#5c564e]">
                            <strong>From:</strong> {m.it_came_from}
                          </p>
                        )}
                        <div className="mt-2.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleMarkHelped(m.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                              helpedIds[m.id]
                                ? "bg-[#e7f6ed] border-[#a9dbb9] text-[#226445]"
                                : "bg-white border-[#e5ddd0] text-[#5c564e] hover:bg-[#faf6ef]"
                            }`}
                          >
                            {helpedIds[m.id] ? "HELPED saved" : "This helped"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {panelTab === "gaps" && (
              <div className="space-y-3.5">
                <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479]">
                  NEXT STEPS FROM YOUR GOAL GAPS
                </p>

                {gaps.length === 0 ? (
                  <div className="rounded-xl bg-[#fdfbf7] border border-dashed border-[#dfd5c5] p-6 text-center text-[12.5px] text-[#6e675e]">
                    No knowledge gaps detected yet. Set your goal in{" "}
                    <strong>Curiosity Studio</strong> to surface missing
                    concepts and next steps.
                  </div>
                ) : (
                  gaps.map((g) => (
                    <div
                      key={g.gap}
                      className="rounded-xl bg-[#fdfbf7] border border-[#e9e2d7] p-4"
                    >
                      <span className="px-2 py-0.5 rounded-full bg-[#fef3df] text-[#b86b11] font-[family-name:var(--font-mono)] text-[9.5px] uppercase">
                        LEVEL {g.current_level} · PRIORITY{" "}
                        {Math.round(g.priority * 100)}%
                      </span>
                      <h3 className="mt-2 text-[15px] font-semibold text-[#181715]">
                        Next Step: {g.gap}
                      </h3>
                      <p className="mt-1 text-[12px] text-[#5c564e] leading-relaxed">
                        {g.why_now}
                      </p>
                      <div className="mt-2.5 p-2.5 rounded-lg bg-white border border-[#efe9df] text-[12px] text-[#2b2824]">
                        {g.starter_question}
                      </div>
                      <button
                        type="button"
                        onClick={onExploreInStudio}
                        className="mt-3 text-[12px] font-medium text-[#181715] hover:text-[#b86b11] cursor-pointer"
                      >
                        Explore in Curiosity Studio →
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {panelTab === "node" && (
              <div>
                <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479]">
                  SELECTED NODE DETAILS
                </p>
                {selectedNode ? (
                  <div className="mt-3 space-y-3">
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#fef3df] text-[#b86b11] font-[family-name:var(--font-mono)] text-[10px] uppercase">
                      {selectedNode.type}
                    </span>
                    <h3 className="text-[16px] font-semibold text-[#181715]">
                      {selectedNode.label}
                    </h3>
                    {selectedNode.description && (
                      <p className="text-[12.5px] text-[#5c564e] leading-relaxed">
                        {selectedNode.description}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2.5 pt-2">
                      <div className="p-2.5 rounded-lg bg-[#fdfbf7] border border-[#efe9df]">
                        <p className="text-[9.5px] font-[family-name:var(--font-mono)] text-[#8c8479]">
                          WEIGHT
                        </p>
                        <p className="font-semibold text-[13px] text-[#181715]">
                          {(selectedNode.interest_weight ?? 1.0).toFixed(1)}
                        </p>
                      </div>
                      {selectedNode.level !== undefined && (
                        <div className="p-2.5 rounded-lg bg-[#fdfbf7] border border-[#efe9df]">
                          <p className="text-[9.5px] font-[family-name:var(--font-mono)] text-[#8c8479]">
                            AT_LEVEL
                          </p>
                          <p className="font-semibold text-[13px] text-[#181715]">
                            Level {selectedNode.level} / 3
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-[12.5px] text-[#6e675e]">
                    Click any node in your Curiosity Graph to inspect its weight,
                    mastery level, and details.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
