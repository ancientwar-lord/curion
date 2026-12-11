"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GraphNode, GraphPayload } from "@/lib/types";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center text-xs text-[#d6bfa0]/70 font-[family-name:var(--font-mono)]">
      Illuminating Curiosity Graph...
    </div>
  ),
});

interface CuriosityGraphCanvasProps {
  graph: GraphPayload;
  highlightedConcepts?: string[];
  selectedNodeId?: string | null;
  onSelectNode?: (node: GraphNode) => void;
  compact?: boolean;
  onExpand?: () => void;
  onExploreInStudio?: () => void;
  className?: string;
}

interface PositionedNode extends GraphNode {
  x?: number;
  y?: number;
}

interface ForceGraphMethodsLike {
  zoom: (k?: number, ms?: number) => number;
  zoomToFit: (ms?: number, padding?: number) => void;
  d3Force?: (name: string) => { strength?: (s: number) => void; distance?: (d: number) => void } | undefined;
}

export function CuriosityGraphCanvas({
  graph,
  highlightedConcepts = [],
  selectedNodeId = null,
  onSelectNode,
  compact = false,
  onExpand,
  onExploreInStudio,
  className = "",
}: CuriosityGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethodsLike | null>(null);
  const [size, setSize] = useState({ width: 420, height: 340 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const highlightSet = useMemo(() => {
    return new Set(highlightedConcepts.map((c) => c.trim().toLowerCase()));
  }, [highlightedConcepts]);

  // Observe container size so mini-graph, expanded modal, and full-screen all stay crisp
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const graphData = useMemo(
    () => ({
      nodes: graph.nodes.map((n) => ({ ...n })),
      links: graph.links.map((l) => ({ ...l })),
    }),
    [graph]
  );

  // Auto zoom-to-fit when graph data changes
  useEffect(() => {
    if (graph.nodes.length === 0) return;
    const timer = setTimeout(() => {
      fgRef.current?.zoomToFit(450, compact ? 32 : 56);
    }, 350);
    return () => clearTimeout(timer);
  }, [graph.node_count, graph.edge_count, compact]);

  const handleZoomIn = useCallback(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const current = fg.zoom();
    fg.zoom(current * 1.35, 250);
  }, []);

  const handleZoomOut = useCallback(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const current = fg.zoom();
    fg.zoom(Math.max(0.3, current / 1.35), 250);
  }, []);

  const handleFit = useCallback(() => {
    fgRef.current?.zoomToFit(350, compact ? 32 : 56);
  }, [compact]);

  const storeLabel = useMemo(() => {
    const raw = graph.store_file || "curion.rl";
    const file = raw.split(/[/\\]/).pop() || "curion.rl";
    return file === "curion.rl" ? "curion.relate" : file;
  }, [graph.store_file]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none ${className}`}
      style={{
        background:
          "radial-gradient(ellipse 72% 68% at 50% 48%, #342518 0%, #20160f 56%, #140e0a 100%)",
      }}
    >
      {/* Subtle ambient warm glow overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "radial-gradient(circle at 24% 28%, rgba(243, 174, 75, 0.16), transparent 42%), radial-gradient(circle at 78% 72%, rgba(232, 157, 53, 0.12), transparent 46%)",
        }}
      />

      {graph.nodes.length === 0 ? (
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 text-center">
          <div className="w-10 h-10 rounded-full bg-[#f3ae4b]/15 border border-[#f3ae4b]/35 flex items-center justify-center mb-3 shadow-[0_0_24px_rgba(243,174,75,0.28)]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffd48a] shadow-[0_0_10px_#f3ae4b]" />
          </div>
          <p className="text-[13px] font-medium text-[#f7ebd9]">
            Curiosity Graph is waiting
          </p>
          <p className="mt-1 text-[11.5px] text-[#baa68e] max-w-[260px] leading-relaxed">
            Paste an article and click <strong>Ask Questions</strong> to watch
            concepts bloom live.
          </p>
          {onExploreInStudio && (
            <button
              type="button"
              onClick={onExploreInStudio}
              className="mt-3.5 px-3.5 py-1.5 rounded-lg bg-[#f3ae4b]/20 hover:bg-[#f3ae4b]/30 border border-[#f3ae4b]/45 text-[#fde8c4] text-[12px] font-medium transition-colors cursor-pointer"
            >
              Open Curiosity Studio →
            </button>
          )}
        </div>
      ) : (
        <ForceGraph2D
          // @ts-expect-error dynamic wrapper ref typing
          ref={fgRef}
          width={size.width}
          height={size.height}
          graphData={graphData}
          backgroundColor="rgba(0,0,0,0)"
          cooldownTicks={90}
          d3VelocityDecay={0.35}
          linkColor={(linkObj) => {
            const link = linkObj as unknown as {
              source: string | PositionedNode;
              target: string | PositionedNode;
            };
            const sId =
              typeof link.source === "string" ? link.source : link.source?.id;
            const tId =
              typeof link.target === "string" ? link.target : link.target?.id;
            const isActive =
              (selectedNodeId &&
                (sId === selectedNodeId || tId === selectedNodeId)) ||
              (hoveredNodeId &&
                (sId === hoveredNodeId || tId === hoveredNodeId));
            return isActive
              ? "rgba(255, 214, 140, 0.72)"
              : "rgba(240, 193, 126, 0.28)";
          }}
          linkWidth={(linkObj) => {
            const link = linkObj as unknown as {
              source: string | PositionedNode;
              target: string | PositionedNode;
            };
            const sId =
              typeof link.source === "string" ? link.source : link.source?.id;
            const tId =
              typeof link.target === "string" ? link.target : link.target?.id;
            const isActive =
              (selectedNodeId &&
                (sId === selectedNodeId || tId === selectedNodeId)) ||
              (hoveredNodeId &&
                (sId === hoveredNodeId || tId === hoveredNodeId));
            return isActive ? 1.6 : 0.85;
          }}
          linkDirectionalParticles={1}
          linkDirectionalParticleWidth={1.6}
          linkDirectionalParticleSpeed={0.004}
          linkDirectionalParticleColor={() => "rgba(255, 221, 158, 0.65)"}
          onNodeHover={(node) => {
            setHoveredNodeId(
              node ? (node as unknown as GraphNode).id : null
            );
          }}
          onNodeClick={(node) => {
            if (onSelectNode && node) {
              onSelectNode(node as unknown as GraphNode);
            }
          }}
          nodeCanvasObject={(nodeObj, ctx, globalScale) => {
            const node = nodeObj as unknown as PositionedNode;
            if (node.x === undefined || node.y === undefined) return;

            const weight = node.interest_weight ?? 1.4;
            const isConcept = node.type === "Concept";
            const isMindset = node.type === "Mindset";
            const isUser = node.type === "User";
            const isLearning = node.type === "Learning";
            const isHighlighted = highlightSet.has(
              node.label.trim().toLowerCase()
            );
            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;

            // Radius scaled by type & interest weight
            let baseRadius = 3.2;
            if (isUser) baseRadius = 8.5;
            else if (isMindset) baseRadius = 6.8;
            else if (isConcept) baseRadius = Math.min(10.5, 4.2 + weight * 1.45);
            else if (isLearning) baseRadius = 4.4;
            else baseRadius = 3.2;

            const radius =
              baseRadius * (isSelected || isHovered ? 1.18 : isHighlighted ? 1.15 : 1);

            // Outer warm halo glow
            const haloRadius = radius * (isSelected || isHighlighted ? 3.4 : 2.5);
            const grad = ctx.createRadialGradient(
              node.x,
              node.y,
              radius * 0.25,
              node.x,
              node.y,
              haloRadius
            );

            if (isLearning) {
              grad.addColorStop(0, "rgba(134, 239, 172, 0.85)");
              grad.addColorStop(0.42, "rgba(74, 222, 128, 0.26)");
              grad.addColorStop(1, "rgba(74, 222, 128, 0)");
            } else if (isHighlighted || isSelected) {
              grad.addColorStop(0, "rgba(255, 245, 220, 0.95)");
              grad.addColorStop(0.38, "rgba(247, 185, 85, 0.55)");
              grad.addColorStop(1, "rgba(243, 174, 75, 0)");
            } else {
              grad.addColorStop(0, "rgba(255, 232, 184, 0.82)");
              grad.addColorStop(0.4, "rgba(243, 174, 75, 0.28)");
              grad.addColorStop(1, "rgba(243, 174, 75, 0)");
            }

            ctx.beginPath();
            ctx.arc(node.x, node.y, haloRadius, 0, 2 * Math.PI, false);
            ctx.fillStyle = grad;
            ctx.fill();

            // Bright core orb
            ctx.beginPath();
            ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI, false);
            if (isLearning) {
              ctx.fillStyle = "#a7f3d0";
            } else if (isUser || isHighlighted || isSelected) {
              ctx.fillStyle = "#fff6e5";
            } else if (isConcept && (node.level ?? 0) >= 2) {
              ctx.fillStyle = "#ffd996";
            } else if (isMindset) {
              ctx.fillStyle = "#f7be65";
            } else {
              ctx.fillStyle = "#e6b877";
            }
            ctx.fill();

            // Crisp luminous ring around core
            ctx.lineWidth = (isSelected || isHighlighted ? 1.5 : 0.8) / globalScale;
            ctx.strokeStyle =
              isSelected || isHighlighted
                ? "#ffffff"
                : "rgba(255, 232, 190, 0.72)";
            ctx.stroke();

            // Label pill for important / highlighted / hovered / selected nodes
            const showLabel =
              isSelected ||
              isHovered ||
              isHighlighted ||
              isUser ||
              isMindset ||
              (isConcept && (!compact || weight >= 1.6 || globalScale >= 1.25)) ||
              (!compact && globalScale >= 1.55);

            if (showLabel) {
              const fontSize = Math.max(
                compact ? 8 : 9,
                (isSelected || isHighlighted ? 11.5 : 10.5) / globalScale
              );
              ctx.font = `${
                isConcept || isUser || isMindset || isHighlighted ? "600" : "400"
              } ${fontSize}px Inter, system-ui, sans-serif`;

              const maxLen = compact ? 20 : 26;
              const shortLabel =
                node.label.length > maxLen
                  ? `${node.label.slice(0, maxLen)}…`
                  : node.label;

              const textW = ctx.measureText(shortLabel).width;
              const padX = 4.5 / globalScale;
              const padY = 2.2 / globalScale;
              const boxW = textW + padX * 2;
              const boxH = fontSize + padY * 2;
              const boxX = node.x - boxW / 2;
              const boxY = node.y + radius + 3.5 / globalScale;

              // Pill background
              ctx.fillStyle =
                isSelected || isHighlighted
                  ? "rgba(24, 18, 13, 0.92)"
                  : "rgba(18, 13, 9, 0.78)";
              ctx.strokeStyle =
                isSelected || isHighlighted
                  ? "rgba(243, 174, 75, 0.75)"
                  : "rgba(243, 196, 128, 0.25)";
              ctx.lineWidth = 0.8 / globalScale;

              const r = 3.5 / globalScale;
              ctx.beginPath();
              ctx.roundRect(boxX, boxY, boxW, boxH, r);
              ctx.fill();
              ctx.stroke();

              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle =
                isSelected || isHighlighted ? "#fff5e0" : "#ebd8bc";
              ctx.fillText(shortLabel, node.x, boxY + boxH / 2);
            }
          }}
        />
      )}

      {/* Top-right Expand Button (for mini graph in Studio) */}
      {onExpand && (
        <button
          type="button"
          onClick={onExpand}
          title="Expand Curiosity Graph"
          className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-lg bg-[#1a130d]/80 hover:bg-[#2a1e14] border border-[#f3ae4b]/30 text-[#f7e2be] text-[11px] font-medium backdrop-blur-sm transition-colors cursor-pointer flex items-center gap-1"
        >
          <span>Expand</span>
          <span aria-hidden="true">↗</span>
        </button>
      )}

      {/* Bottom-left local file status pill */}
      <div className="absolute bottom-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full bg-[#17110c]/85 border border-[#f3ae4b]/25 backdrop-blur-sm flex items-center gap-2 font-[family-name:var(--font-mono)] text-[10px] text-[#dfc9a8]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f3ae4b] shadow-[0_0_8px_#f3ae4b]" />
        <span>{storeLabel}</span>
        <span className="text-[#8e7a62]">•</span>
        <span className="text-[#b8a287]">local file</span>
        {!compact && (
          <>
            <span className="text-[#8e7a62]">•</span>
            <span className="text-[#b8a287]">
              {graph.node_count}n · {graph.edge_count}e
            </span>
          </>
        )}
      </div>

      {/* Bottom-right Zoom / Fit Controls */}
      {graph.nodes.length > 0 && (
        <div className="absolute bottom-2.5 right-2.5 z-20 flex flex-col gap-1 bg-[#17110c]/80 border border-[#f3ae4b]/20 rounded-xl p-1 backdrop-blur-sm">
          <button
            type="button"
            onClick={handleFit}
            title="Fit graph to view"
            className="w-6 h-6 rounded-lg hover:bg-[#f3ae4b]/20 text-[#ebd4b2] text-[11px] flex items-center justify-center transition-colors cursor-pointer"
          >
            ⤢
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            className="w-6 h-6 rounded-lg hover:bg-[#f3ae4b]/20 text-[#ebd4b2] text-[13px] leading-none flex items-center justify-center transition-colors cursor-pointer"
          >
            +
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            className="w-6 h-6 rounded-lg hover:bg-[#f3ae4b]/20 text-[#ebd4b2] text-[13px] leading-none flex items-center justify-center transition-colors cursor-pointer"
          >
            −
          </button>
        </div>
      )}
    </div>
  );
}
