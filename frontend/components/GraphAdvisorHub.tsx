"use client";

import { useMemo, useRef, useState } from "react";
import {
  DecisionResponse,
  GapItem,
  GraphNode,
  GraphPayload,
} from "@/lib/types";
import { markLearningHelped, queryDecisionAdvisor } from "@/lib/api";
import { CuriosityGraphCanvas } from "@/components/CuriosityGraphCanvas";

interface GraphAdvisorHubProps {
  graph: GraphPayload;
  gaps: GapItem[];
  savedGoal: string;
  onRefresh: () => void;
  onExploreInStudio: () => void;
  onOpenOnboarding: () => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  decision?: DecisionResponse;
  gapCard?: GapItem | null;
  gapList?: GapItem[];
  goalSnapshot?: string;
}

const HELP_TEMPLATES: {
  kind: "gap" | "stuck";
  badge: string;
  title: string;
  prompt: string;
}[] = [
  {
    kind: "gap",
    badge: "GOAL GAP",
    title: "Compare my goal vs. what I've learned",
    prompt:
      "Compare my current goal with what I've actually learned — identify my biggest knowledge gaps and suggest the next step.",
  },
  {
    kind: "stuck",
    badge: "STUCK ON A DECISION",
    title: "Reason through a tough decision",
    prompt:
      "I'm stuck on a key decision — search my past learnings and help me to reason.",
  },
];

export function GraphAdvisorHub({
  graph,
  gaps,
  savedGoal,
  onRefresh,
  onExploreInStudio,
  onOpenOnboarding,
}: GraphAdvisorHubProps) {
  const [panelOpen, setPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<"chat" | "node">("chat");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [highlightedConcepts, setHighlightedConcepts] = useState<string[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [pendingTemplateKind, setPendingTemplateKind] = useState<
    "gap" | "stuck" | null
  >(null);
  const [sending, setSending] = useState(false);
  const [helpedIds, setHelpedIds] = useState<Record<string, boolean>>({});
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Derive fallback gaps from low-mastery Concept nodes if backend gaps list is empty
  const effectiveGaps: GapItem[] = useMemo(() => {
    if (gaps.length > 0) return gaps;
    const conceptNodes = graph.nodes
      .filter((n) => n.type === "Concept" && (n.level ?? 0) <= 1)
      .sort((a, b) => (b.interest_weight ?? 1) - (a.interest_weight ?? 1))
      .slice(0, 4);

    return conceptNodes.map((c) => ({
      gap: c.label,
      description: c.description || "Core concept in your active mindset.",
      priority: Math.min(0.95, Math.max(0.55, (c.interest_weight ?? 1.5) / 2.5)),
      current_level: c.level ?? 0,
      why_now: savedGoal
        ? `Key gap for your goal (${savedGoal.slice(0, 64)}${savedGoal.length > 64 ? "…" : ""}) — currently Level ${c.level ?? 0}/3.`
        : `Currently at Level ${c.level ?? 0}/3 in your Curiosity Graph.`,
      starter_question: `What first-principles trade-off defines ${c.label} right now?`,
    }));
  }, [gaps, graph.nodes, savedGoal]);

  // Connected nodes for the Inspector tab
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

  // Local graph search fallback (if backend /api/decisions isn't reachable yet)
  const buildLocalFallback = (prompt: string): DecisionResponse => {
    const words = prompt
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3);

    const matchedConcepts = graph.nodes
      .filter((n) => n.type === "Concept")
      .map((n) => {
        const hay = `${n.label} ${n.description || ""}`.toLowerCase();
        const score = words.reduce(
          (acc, w) => acc + (hay.includes(w) ? 1 : 0),
          0
        );
        return { node: n, score };
      })
      .sort((a, b) => b.score - a.score || (b.node.interest_weight ?? 1) - (a.node.interest_weight ?? 1))
      .slice(0, 4)
      .map((x) => x.node.label);

    const learningNodes = graph.nodes.filter((n) => n.type === "Learning");
    const matches = learningNodes.slice(0, 3).map((ln) => ({
      id: ln.id,
      your_learning: ln.label,
      the_question: "From your Curiosity Graph",
      concept: matchedConcepts[0] || "Concept",
      when: "Saved",
    }));

    return {
      decision_id: `local_${Date.now()}`,
      extracted_concepts: matchedConcepts,
      synthesis:
        matches.length > 0
          ? `Found ${matches.length} past learning(s) in your Curiosity Graph linked to ${matchedConcepts.slice(0, 3).join(", ")}. Review your past reasoning below before deciding.`
          : `Your Curiosity Graph maps this decision to ${matchedConcepts.slice(0, 3).join(", ") || "your core concepts"}. Write a learning on these concepts in Curiosity Studio to build deeper recall.`,
      matches,
      used_fallback: true,
    };
  };

  const handleSelectTemplate = (prompt: string, kind: "gap" | "stuck") => {
    setChatInput(prompt);
    setPendingTemplateKind(kind);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  };

  const handleSendChat = async (
    overrideText?: string,
    templateKind?: "gap" | "stuck"
  ) => {
    const prompt = (overrideText ?? chatInput).trim();
    if (!prompt || sending) return;

    const effectiveKind = templateKind ?? pendingTemplateKind ?? undefined;
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: prompt,
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setPendingTemplateKind(null);
    setSending(true);
    setActiveTab("chat");
    setPanelOpen(true);

    try {
      // If user used the Goal Gap template (or explicitly asks about goal gaps)
      const isGapQuery =
        effectiveKind === "gap" ||
        /\b(gap|gaps|missing concept|next step)\b/i.test(prompt);

      if (isGapQuery && effectiveGaps.length > 0) {
        const gapNames = effectiveGaps.map((g) => g.gap);
        setHighlightedConcepts(gapNames);
        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: savedGoal
            ? `I compared your goal with your Curiosity Graph and found ${effectiveGaps.length} high-priority knowledge gaps holding you back.`
            : `Here are the top ${effectiveGaps.length} low-mastery knowledge gaps in your Curiosity Graph right now.`,
          gapList: effectiveGaps,
          goalSnapshot: savedGoal,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        return;
      }

      let res: DecisionResponse;
      try {
        res = await queryDecisionAdvisor(prompt);
      } catch {
        res = buildLocalFallback(prompt);
      }

      if (res.extracted_concepts.length > 0) {
        setHighlightedConcepts(res.extracted_concepts);
      }

      // Pick the most relevant gap card to display alongside past learnings
      const lowerConcepts = new Set(
        res.extracted_concepts.map((c) => c.toLowerCase())
      );
      const matchedGap =
        effectiveGaps.find((g) => lowerConcepts.has(g.gap.toLowerCase())) ??
        effectiveGaps[0] ??
        null;

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        text: res.synthesis,
        decision: res,
        gapCard: matchedGap,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } finally {
      setSending(false);
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    }
  };

  const handleMarkHelped = async (decisionId: string, learningId: string) => {
    try {
      if (!decisionId.startsWith("local_")) {
        await markLearningHelped(decisionId, learningId);
      }
      setHelpedIds((prev) => ({ ...prev, [learningId]: true }));
    } catch {
      setHelpedIds((prev) => ({ ...prev, [learningId]: true }));
    }
  };

  const handleSelectNode = (node: GraphNode) => {
    setSelectedNode(node);
    setPanelOpen(true);
    setActiveTab("node");
  };

  const levelPercent =
    selectedNode?.level !== undefined
      ? Math.min(100, Math.max(10, Math.round((selectedNode.level / 3) * 100)))
      : null;

  return (
    <div className="relative flex-1 h-screen w-full overflow-hidden bg-[#1f1711] flex flex-col lg:flex-row">
      {/* Left: Full-Height Glowing Curiosity Graph */}
      <div className="relative flex-1 min-w-0 min-h-[340px] h-full">
        <CuriosityGraphCanvas
          graph={graph}
          highlightedConcepts={highlightedConcepts}
          selectedNodeId={selectedNode?.id ?? null}
          onSelectNode={handleSelectNode}
          onExpand={() => setPanelOpen((prev) => !prev)}
          onExploreInStudio={onExploreInStudio}
        />

        {/* Top-Left Floating Title & Refresh */}
        <div className="absolute top-4 left-4 z-20 pointer-events-none">
          <div className="pointer-events-auto px-3.5 py-2 rounded-2xl bg-[#17110c]/85 border border-[#f3ae4b]/25 backdrop-blur-md flex items-center gap-3">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-[17px] font-bold tracking-tight text-[#fff5e4] leading-none">
                Curiosity Graph
              </h1>
              <p className="mt-1 font-[family-name:var(--font-mono)] text-[10px] text-[#c7b093]">
                {graph.node_count} nodes · {graph.edge_count} edges · click any
                node
              </p>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded-lg bg-[#f3ae4b]/20 hover:bg-[#f3ae4b]/30 border border-[#f3ae4b]/40 text-[#fde8c4] text-[11px] font-medium transition-colors cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Re-open Chat Panel Pill when collapsed */}
        {!panelOpen && (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="absolute top-3 right-14 z-20 px-3.5 py-1.5 rounded-xl bg-[#1a130e]/90 hover:bg-[#271c14] border border-[#f3ae4b]/40 text-[#fde8c4] text-[12px] font-medium backdrop-blur-md shadow-lg cursor-pointer flex items-center gap-2"
          >
            <span className="text-[#f3ae4b]">✦</span>
            <span>Ask Graph</span>
          </button>
        )}
      </div>

      {/* Right: Docked Warm Dark Ask Graph Chat + Node Inspector */}
      {panelOpen && (
        <aside className="w-full lg:w-[420px] xl:w-[440px] shrink-0 h-[55vh] lg:h-full bg-[#241c16] border-t lg:border-t-0 lg:border-l border-[#3b2f24] flex flex-col text-[#f5ece0]">
          {/* Panel Header + Tabs */}
          <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-[#382c22] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#2c231b] p-1 rounded-xl border border-[#3f3226]">
              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                  activeTab === "chat"
                    ? "bg-[#f3ae4b] text-[#18130e]"
                    : "text-[#cbbba6] hover:text-[#fff5e4]"
                }`}
              >
                ✦ Ask Graph
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("node")}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                  activeTab === "node"
                    ? "bg-[#f3ae4b] text-[#18130e]"
                    : "text-[#cbbba6] hover:text-[#fff5e4]"
                }`}
              >
                Node
              </button>
            </div>

            <div className="flex items-center gap-1">
              {activeTab === "chat" && messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setHighlightedConcepts([]);
                  }}
                  title="Clear chat"
                  className="px-2 py-1 rounded-lg hover:bg-[#292018] text-[11px] text-[#a79580] hover:text-[#fff5e4] cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                title="Hide side panel"
                className="w-7 h-7 rounded-lg hover:bg-[#292018] text-[#a79580] hover:text-[#fff5e4] flex items-center justify-center text-[16px] cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>

          {/* TAB 1: ASK GRAPH CHAT (Retrieval + Gap Advisor) */}
          {activeTab === "chat" && (
            <>
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col justify-between py-4">
                    <div className="my-auto text-center px-3">
                      <div className="w-10 h-10 mx-auto rounded-2xl bg-[#f3ae4b]/15 border border-[#f3ae4b]/35 flex items-center justify-center text-[#f7c36f] text-[18px] shadow-[0_0_24px_rgba(243,174,75,0.2)]">
                        ✦
                      </div>
                      <h2 className="mt-3.5 font-[family-name:var(--font-display)] text-[20px] font-bold tracking-tight text-[#fff5e4]">
                        Talk to your Curiosity Graph
                      </h2>
                      <p className="mt-1.5 text-[12.5px] text-[#b4a28d] leading-relaxed">
                        Ask when stuck on a decision. Curion searches your past
                        learnings, compares them with your goal, and surfaces
                        your next gap.
                      </p>
                    </div>

                    {/* Help Templates (fill input so user can edit before sending) */}
                    <div className="space-y-2.5 pt-4">
                      <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#9f8d79] px-1">
                        HELP TEMPLATES · CLICK TO EDIT
                      </p>
                      {HELP_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.kind}
                          type="button"
                          onClick={() =>
                            handleSelectTemplate(tpl.prompt, tpl.kind)
                          }
                          className="w-full text-left px-3.5 py-3 rounded-xl bg-[#2d241c] hover:bg-[#382d23] border border-[#443629] hover:border-[#f3ae4b]/55 transition-colors cursor-pointer space-y-1"
                        >
                          <span className="inline-block px-2 py-0.5 rounded-full bg-[#f3ae4b]/20 text-[#fde0ac] font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.06em]">
                            {tpl.badge}
                          </span>
                          <p className="text-[12.5px] font-medium text-[#fff4e3] leading-snug">
                            {tpl.prompt}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg) =>
                      msg.role === "user" ? (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[#f3ae4b] text-[#18130e] px-3.5 py-2.5 text-[13px] font-medium leading-snug shadow-sm">
                            {msg.text}
                          </div>
                        </div>
                      ) : (
                        <div key={msg.id} className="space-y-2.5">
                          {/* Synthesis Bubble */}
                          <div className="rounded-2xl rounded-bl-md bg-[#211a14] border border-[#35281d] p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                                ✦ GRAPH SYNTHESIS
                              </span>
                              {msg.decision?.extracted_concepts &&
                                msg.decision.extracted_concepts.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setHighlightedConcepts(
                                        msg.decision!.extracted_concepts
                                      )
                                    }
                                    className="text-[10px] font-[family-name:var(--font-mono)] text-[#b8a38b] hover:text-[#f7c87c] cursor-pointer"
                                  >
                                    Highlight on graph
                                  </button>
                                )}
                            </div>

                            <p className="text-[13px] text-[#f4eadb] leading-relaxed">
                              {msg.text}
                            </p>

                            {msg.decision?.extracted_concepts &&
                              msg.decision.extracted_concepts.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {msg.decision.extracted_concepts.map((c) => (
                                    <button
                                      key={c}
                                      type="button"
                                      onClick={() => setHighlightedConcepts([c])}
                                      className="px-2 py-0.5 rounded-full bg-[#f3ae4b]/15 border border-[#f3ae4b]/35 text-[10.5px] text-[#fbdba5] hover:bg-[#f3ae4b]/25 cursor-pointer"
                                    >
                                      {c}
                                    </button>
                                  ))}
                                </div>
                              )}
                          </div>

                          {/* Past Learnings Surfaced Cards */}
                          {msg.decision && msg.decision.matches.length > 0 && (
                            <div className="space-y-2">
                              <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#9b8974] px-1">
                                PAST LEARNINGS SURFACED (
                                {msg.decision.matches.length})
                              </p>
                              {msg.decision.matches.map((m) => (
                                <div
                                  key={m.id}
                                  className="rounded-xl bg-[#1c1611] border border-[#2f241b] p-3 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="px-2 py-0.5 rounded bg-[#f3ae4b]/20 text-[#fbdba5] font-[family-name:var(--font-mono)]">
                                      {m.concept}
                                    </span>
                                    <span className="text-[#8e7c68]">
                                      {m.when}
                                    </span>
                                  </div>
                                  <p className="text-[12.5px] text-[#fff4e3] leading-relaxed">
                                    &ldquo;{m.your_learning}&rdquo;
                                  </p>
                                  <p className="text-[11px] text-[#a99681]">
                                    <strong className="text-[#cbb9a3]">Q:</strong>{" "}
                                    {m.the_question}
                                  </p>
                                  <div className="pt-1 flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleMarkHelped(
                                          msg.decision!.decision_id,
                                          m.id
                                        )
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-medium border cursor-pointer transition-colors ${
                                        helpedIds[m.id]
                                          ? "bg-[#1f3b2c] border-[#387a56] text-[#9de6bd]"
                                          : "bg-[#251d17] border-[#3a2c20] text-[#cbb9a3] hover:border-[#f3ae4b]/50"
                                      }`}
                                    >
                                      {helpedIds[m.id]
                                        ? "✓ Helped saved"
                                        : "This helped"}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Full Goal Gap Comparison List (when Goal Gap template is used) */}
                          {msg.gapList && msg.gapList.length > 0 && (
                            <div className="space-y-2.5">
                              {msg.goalSnapshot && (
                                <div className="p-3 rounded-xl bg-[#1c1611] border border-[#2f241b]">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                                      YOUR GOAL
                                    </span>
                                    <button
                                      type="button"
                                      onClick={onOpenOnboarding}
                                      className="text-[10.5px] text-[#f7c87c] hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                  <p className="mt-1 text-[12.5px] text-[#fff4e3] leading-relaxed">
                                    {msg.goalSnapshot}
                                  </p>
                                </div>
                              )}

                              {msg.gapList.map((g) => (
                                <div
                                  key={g.gap}
                                  onMouseEnter={() =>
                                    setHighlightedConcepts([g.gap])
                                  }
                                  className="rounded-xl bg-gradient-to-br from-[#271d14] to-[#1b140e] border border-[#f3ae4b]/30 hover:border-[#f3ae4b]/55 p-3.5 space-y-1.5 transition-colors"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                                      GOAL GAP
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-[#f3ae4b]/15 text-[#fbdba5] font-[family-name:var(--font-mono)] text-[9.5px]">
                                      L{g.current_level} ·{" "}
                                      {Math.round(g.priority * 100)}% priority
                                    </span>
                                  </div>
                                  <p className="text-[13.5px] font-semibold text-[#fff5e4]">
                                    Next Step: {g.gap}
                                  </p>
                                  <p className="text-[11.5px] text-[#c7b59e] leading-relaxed">
                                    {g.why_now}
                                  </p>
                                  <div className="p-2 rounded-lg bg-[#15100c] border border-[#2d2219] text-[11px] text-[#e5d4be]">
                                    {g.starter_question}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={onExploreInStudio}
                                    className="w-full mt-1 py-2 px-3 rounded-lg bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] text-[12px] font-semibold transition-colors cursor-pointer flex items-center justify-between"
                                  >
                                    <span>Explore in Curiosity Studio</span>
                                    <span>→</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Inline Goal vs. Reality Gap Card */}
                          {msg.gapCard && (
                            <div className="rounded-xl bg-gradient-to-br from-[#271d14] to-[#1b140e] border border-[#f3ae4b]/35 p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                                  GOAL GAP IDENTIFIED
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-[#f3ae4b]/15 text-[#fbdba5] font-[family-name:var(--font-mono)] text-[9.5px]">
                                  L{msg.gapCard.current_level} ·{" "}
                                  {Math.round(msg.gapCard.priority * 100)}%
                                  priority
                                </span>
                              </div>
                              <p className="text-[13.5px] font-semibold text-[#fff5e4]">
                                Next Step: {msg.gapCard.gap}
                              </p>
                              <p className="text-[11.5px] text-[#c7b59e] leading-relaxed">
                                {msg.gapCard.why_now}
                              </p>
                              <button
                                type="button"
                                onClick={onExploreInStudio}
                                className="w-full mt-1 py-2 px-3 rounded-lg bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] text-[12px] font-semibold transition-colors cursor-pointer flex items-center justify-between"
                              >
                                <span>Explore in Curiosity Studio</span>
                                <span>→</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {sending && (
                      <div className="rounded-2xl bg-[#211a14] border border-[#35281d] px-3.5 py-2.5 text-[12px] text-[#cbb9a3] flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#f3ae4b] animate-pulse" />
                        <span>Traversing your Curiosity Graph...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </>
                )}
              </div>

              {/* Fixed Bottom Chat Input (Multi-line so user can comfortably edit templates) */}
              <div className="shrink-0 p-3.5 border-t border-[#382c22] bg-[#1f1813]">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="flex items-end gap-2 rounded-2xl bg-[#2c231b] border border-[#45372a] focus-within:border-[#f3ae4b]/65 px-3.5 py-2.5 transition-colors"
                >
                  <textarea
                    ref={inputRef}
                    rows={3}
                    value={chatInput}
                    onChange={(e) => {
                      setChatInput(e.target.value);
                      if (!e.target.value.trim()) setPendingTemplateKind(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendChat();
                      }
                    }}
                    disabled={sending}
                    placeholder="Ask your graph a decision or stuck point... (Enter to send, Shift+Enter for new line)"
                    className="flex-1 bg-transparent text-[13px] leading-relaxed text-[#fff5e4] placeholder:text-[#9c8a77] focus:outline-none resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !chatInput.trim()}
                    title="Ask Curiosity Graph"
                    className="w-9 h-9 rounded-xl bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </button>
                </form>
              </div>
            </>
          )}

          {/* TAB 2: NODE INSPECTOR */}
          {activeTab === "node" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {!selectedNode ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <p className="text-[13.5px] font-medium text-[#f4eadb]">
                    No node selected
                  </p>
                  <p className="mt-1 text-[12px] text-[#a79580]">
                    Click any glowing node on the Curiosity Graph to inspect its
                    mastery level, weight, and past learnings.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full bg-[#f3ae4b]/15 border border-[#f3ae4b]/35 text-[#fbdba5] font-[family-name:var(--font-mono)] text-[9.5px] uppercase">
                      {selectedNode.type}
                    </span>
                    <h2 className="mt-2 font-[family-name:var(--font-display)] text-[18px] font-bold text-[#fff5e4] leading-snug break-words">
                      {selectedNode.label}
                    </h2>
                    {selectedNode.description && (
                      <p className="mt-1.5 text-[12.5px] text-[#c4b19b] leading-relaxed">
                        {selectedNode.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-[#211a14] border border-[#35281d]">
                      <p className="text-[9.5px] font-[family-name:var(--font-mono)] uppercase text-[#9b8974]">
                        WEIGHT
                      </p>
                      <p className="mt-0.5 font-semibold text-[15px] text-[#fff5e4]">
                        {(selectedNode.interest_weight ?? 1.0).toFixed(1)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-[#211a14] border border-[#35281d]">
                      <p className="text-[9.5px] font-[family-name:var(--font-mono)] uppercase text-[#9b8974]">
                        MASTERY
                      </p>
                      <p className="mt-0.5 font-semibold text-[15px] text-[#fff5e4]">
                        {selectedNode.level !== undefined
                          ? `Level ${selectedNode.level} / 3`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {levelPercent !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10.5px] font-[family-name:var(--font-mono)] text-[#b4a28d]">
                        <span>Calibration</span>
                        <span className="text-[#86efac]">{levelPercent}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#2c2219] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#f3ae4b] to-[#4ade80]"
                          style={{ width: `${levelPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {relatedLearnings.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#9b8974]">
                        PAST LEARNINGS ({relatedLearnings.length})
                      </p>
                      {relatedLearnings.map(({ node }) => (
                        <div
                          key={node.id}
                          className="p-3 rounded-xl bg-[#18281f] border border-[#2b4d3a] text-[12.5px] text-[#e8f8ee] leading-relaxed"
                        >
                          &ldquo;{node.label}&rdquo;
                        </div>
                      ))}
                    </div>
                  )}

                  {otherConnections.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#9b8974]">
                        CONNECTED NODES ({otherConnections.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {otherConnections.slice(0, 12).map(({ node, relation }) => (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => setSelectedNode(node)}
                            title={`${node.type} · ${relation}`}
                            className="px-2.5 py-1 rounded-lg bg-[#211a14] hover:bg-[#2d231a] border border-[#35281d] text-[11.5px] text-[#ecdcc6] cursor-pointer text-left"
                          >
                            {node.label.length > 28
                              ? `${node.label.slice(0, 28)}…`
                              : node.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onExploreInStudio}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] text-[12.5px] font-semibold cursor-pointer"
                  >
                    Deepen in Curiosity Studio →
                  </button>
                </>
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
