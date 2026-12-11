"use client";

import { useState } from "react";

interface ConstellationNode {
  id: string;
  x: number;
  y: number;
  r: number;
  label: string;
}

const NODES: ConstellationNode[] = [
  { id: "curiosity", x: 295, y: 176, r: 5.2, label: "Curiosity" },
  { id: "first_principles", x: 178, y: 108, r: 4.3, label: "First Principles" },
  { id: "ideas", x: 64, y: 74, r: 3.4, label: "Ideas" },
  { id: "knowledge", x: 378, y: 88, r: 4.2, label: "Knowledge" },
  { id: "mental_models", x: 492, y: 46, r: 3.4, label: "Mindsets" },
  { id: "questions", x: 292, y: 34, r: 3.3, label: "Questions" },
  { id: "decisions", x: 514, y: 146, r: 4.2, label: "Decisions" },
  { id: "patterns", x: 602, y: 196, r: 3.3, label: "Patterns" },
  { id: "learnings", x: 408, y: 248, r: 4.5, label: "Learnings" },
  { id: "insights", x: 504, y: 312, r: 3.4, label: "Insights" },
  { id: "goal", x: 218, y: 286, r: 4.4, label: "Goal" },
  { id: "perspectives", x: 74, y: 214, r: 4.0, label: "Perspectives" },
  { id: "gaps", x: 96, y: 322, r: 3.3, label: "Gaps" },
];

const EDGES: [string, string][] = [
  ["curiosity", "first_principles"],
  ["first_principles", "ideas"],
  ["curiosity", "knowledge"],
  ["knowledge", "mental_models"],
  ["knowledge", "questions"],
  ["first_principles", "questions"],
  ["curiosity", "decisions"],
  ["decisions", "patterns"],
  ["decisions", "mental_models"],
  ["curiosity", "learnings"],
  ["learnings", "insights"],
  ["learnings", "decisions"],
  ["curiosity", "goal"],
  ["goal", "learnings"],
  ["goal", "gaps"],
  ["goal", "perspectives"],
  ["perspectives", "first_principles"],
  ["perspectives", "ideas"],
];

export function AmbientGraphCanvas() {
  const [hovered, setHovered] = useState<string | null>(null);

  const isNeighbor = (id: string) => {
    if (!hovered) return false;
    if (hovered === id) return true;
    return EDGES.some(
      ([a, b]) => (a === hovered && b === id) || (b === hovered && a === id)
    );
  };

  return (
    <div className="relative w-full max-w-[780px] mr-auto select-none">
      <svg
        viewBox="24 14 610 332"
        className="w-full h-auto overflow-visible"
        aria-label="Curiosity Graph"
      >
        {/* Crisp Straight Edges */}
        {EDGES.map(([aId, bId], idx) => {
          const a = NODES.find((n) => n.id === aId)!;
          const b = NODES.find((n) => n.id === bId)!;
          const active = hovered === aId || hovered === bId;
          const dimmed = hovered !== null && !active;

          return (
            <line
              key={idx}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={active ? "#df922b" : "#b8aa98"}
              strokeOpacity={active ? 0.8 : dimmed ? 0.12 : 0.34}
              strokeWidth={active ? 1.35 : 0.9}
              className="transition-all duration-200"
            />
          );
        })}

        {/* Smaller Delicate Nodes + Smaller Subtle Labels */}
        {NODES.map((node) => {
          const isDirect = hovered === node.id;
          const isLinked = isNeighbor(node.id);
          const dimmed = hovered !== null && !isLinked;

          return (
            <g
              key={node.id}
              className="cursor-pointer transition-opacity duration-200"
              style={{ opacity: dimmed ? 0.3 : 1 }}
              onMouseEnter={() => setHovered(node.id)}
              onMouseLeave={() => setHovered(null)}
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={isDirect ? node.r + 1.8 : node.r}
                fill={
                  isDirect ? "#e69a2e" : isLinked ? "#d4a15e" : "#cbbca8"
                }
                fillOpacity={isDirect ? 0.95 : isLinked ? 0.85 : 0.65}
                className="transition-all duration-200"
              />
              <text
                x={node.x}
                y={node.y + node.r + 12}
                textAnchor="middle"
                fontSize={node.id === "curiosity" ? "9.5" : "8.5"}
                fontWeight={isDirect ? "600" : "400"}
                fill={isDirect ? "#181715" : isLinked ? "#4a433a" : "#968a7b"}
                fillOpacity={isDirect ? 1 : isLinked ? 0.9 : 0.72}
                className="font-[family-name:var(--font-mono)] transition-all duration-200"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
