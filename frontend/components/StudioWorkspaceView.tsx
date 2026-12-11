"use client";

import { useMemo, useState } from "react";
import {
  GraphNode,
  GraphPayload,
  LearningResult,
  Mindset,
  QuestionItem,
} from "@/lib/types";
import { analyzeArticle, saveLearning } from "@/lib/api";
import { CuriosityGraphCanvas } from "@/components/CuriosityGraphCanvas";

interface StudioWorkspaceViewProps {
  mindsets: Mindset[];
  activeLens: string;
  onSelectLens: (lens: string) => void;
  graph: GraphPayload;
  onGraphMutated: () => void;
  onOpenFullGraph: () => void;
}

function formatLensPill(name: string): string {
  return name.replace(/\s+mindset$/i, "").trim();
}

/** Lightweight inline Markdown formatter for **bold** and `code` */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-[#fff7ea]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#1b1510] border border-[#3d3025] font-[family-name:var(--font-mono)] text-[11.5px] text-[#fde0ac]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/** Clean block-level Markdown renderer for AI-structured article notes */
function StructuredMarkdownView({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${keyCounter++}`}
        className="space-y-1.5 pl-4 list-disc marker:text-[#f3ae4b] text-[13px] text-[#e5d5c0] leading-relaxed"
      >
        {listItems.map((item, i) => (
          <li key={i}>{renderInlineMarkdown(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith("### ")) {
      flushList();
      blocks.push(
        <h3
          key={`h3-${keyCounter++}`}
          className="pt-2 font-[family-name:var(--font-display)] text-[14.5px] font-semibold text-[#fde0ac] tracking-tight"
        >
          {renderInlineMarkdown(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith("## ")) {
      flushList();
      blocks.push(
        <h2
          key={`h2-${keyCounter++}`}
          className="pt-1 font-[family-name:var(--font-display)] text-[16.5px] font-bold text-[#fff5e4] tracking-tight border-b border-[#3a2e23] pb-1"
        >
          {renderInlineMarkdown(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith("# ")) {
      flushList();
      blocks.push(
        <h1
          key={`h1-${keyCounter++}`}
          className="font-[family-name:var(--font-display)] text-[18px] font-bold text-[#fff5e4] tracking-tight"
        >
          {renderInlineMarkdown(line.slice(2))}
        </h1>
      );
    } else if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ""));
    } else if (/^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s+/, ""));
    } else {
      flushList();
      blocks.push(
        <p
          key={`p-${keyCounter++}`}
          className="text-[13px] text-[#e5d5c0] leading-relaxed"
        >
          {renderInlineMarkdown(line)}
        </p>
      );
    }
  }
  flushList();

  return <div className="space-y-2.5">{blocks}</div>;
}

export function StudioWorkspaceView({
  mindsets,
  activeLens,
  onSelectLens,
  graph,
  onGraphMutated,
}: StudioWorkspaceViewProps) {
  const [articleText, setArticleText] = useState("");
  const [structuredMarkdown, setStructuredMarkdown] = useState<string | null>(
    null
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [learningInput, setLearningInput] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedLearnings, setSavedLearnings] = useState<
    Record<string, LearningResult>
  >({});
  const [graphExpanded, setGraphExpanded] = useState(false);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(
    null
  );

  // Active first-principles question for the bottom learning box
  const activeQuestion = useMemo(() => {
    if (questions.length === 0) return null;
    if (activeQuestionId) {
      const found = questions.find((q) => q.id === activeQuestionId);
      if (found) return found;
    }
    const firstUnanswered = questions.find((q) => !savedLearnings[q.id]);
    return firstUnanswered ?? questions[questions.length - 1];
  }, [questions, activeQuestionId, savedLearnings]);

  const derivedTitle = useMemo(() => {
    const firstLine = articleText.trim().split(/\r?\n/)[0]?.trim() ?? "";
    if (!firstLine) return "Untitled Article";
    return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
  }, [articleText]);

  const handleNewArticle = () => {
    setStructuredMarkdown(null);
    setQuestions([]);
    setConcepts([]);
    setSavedLearnings({});
    setActiveQuestionId(null);
    setLearningInput("");
    setError(null);
  };

  const handleAnalyze = async (lensOverride?: string) => {
    const lensToUse = lensOverride ?? activeLens;
    if (!articleText.trim()) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeArticle(derivedTitle, articleText, lensToUse);
      setStructuredMarkdown(res.structured_markdown);
      setConcepts(res.concepts);
      setQuestions(res.questions);
      setActiveQuestionId(res.questions[0]?.id ?? null);
      onGraphMutated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze article."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveLearning = async () => {
    if (!activeQuestion) return;
    const text = learningInput.trim();
    if (!text) return;
    setSavingId(activeQuestion.id);
    setError(null);
    try {
      const res = await saveLearning({
        question_id: activeQuestion.id,
        concept: activeQuestion.concept,
        learning_text: text,
      });
      setSavedLearnings((prev) => ({ ...prev, [activeQuestion.id]: res }));
      setLearningInput("");
      if (res.followups.length > 0) {
        setQuestions((prev) => [...prev, ...res.followups]);
        setActiveQuestionId(res.followups[0].id);
      }
      onGraphMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save learning.");
    } finally {
      setSavingId(null);
    }
  };

  const savedLearningList = Object.values(savedLearnings);

  return (
    <div className="flex-1 md:h-screen md:overflow-hidden curion-dashboard-bg flex flex-col px-5 sm:px-7 py-4 gap-3.5">
      {/* 1. Single-Line Compact Top Header */}
      <header className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-[#3a2e23] pb-3">
        <div className="min-w-0">
          <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#a99681]">
            CURIOSITY STUDIO
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-[19px] sm:text-[22px] font-bold tracking-tight text-[#fff4e3] leading-tight truncate">
            Paste an article, write your own learning.
          </h1>
        </div>

        {mindsets.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto">
            <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em] text-[#a99681] mr-0.5 shrink-0">
              LENS:
            </span>
            {mindsets.slice(0, 4).map((m) => (
              <button
                key={m.name}
                type="button"
                onClick={() => {
                  onSelectLens(m.name);
                  if (structuredMarkdown) handleAnalyze(m.name);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeLens === m.name
                    ? "bg-[#f3ae4b] text-[#18130e] border-[#f3ae4b]"
                    : "bg-[#2a211a] text-[#d5c3ad] border-[#423428] hover:border-[#f3ae4b]/50 hover:text-[#fff4e3]"
                }`}
              >
                {formatLensPill(m.name)}
              </button>
            ))}
          </div>
        )}
      </header>

      {error && (
        <div className="shrink-0 rounded-xl bg-[#361d1c] border border-[#5e312e] px-4 py-2 text-[12px] text-[#f8a59e]">
          {error}
        </div>
      )}

      {/* 2. 50/50 Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* LEFT COLUMN: Live Curiosity Graph (Top) + Compact First-Principles Questions (Bottom) */}
        <div className="flex flex-col gap-3 min-h-[420px] lg:min-h-0">
          {/* Top: Live Curiosity Graph */}
          <div className="flex-1 min-h-[240px] rounded-2xl overflow-hidden border border-[#3f3226] shadow-[0_14px_38px_rgba(0,0,0,0.3)] relative">
            <div className="absolute top-2.5 left-3 z-20 pointer-events-none flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f3ae4b] animate-pulse" />
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#f4dec0]/90">
                LIVE CURIOSITY GRAPH
              </span>
            </div>
            <CuriosityGraphCanvas
              graph={graph}
              highlightedConcepts={concepts}
              selectedNodeId={selectedGraphNode?.id ?? null}
              onSelectNode={setSelectedGraphNode}
              compact
              onExpand={() => setGraphExpanded(true)}
            />
          </div>

          {/* Bottom: Compact First-Principles Questions Strip right under the graph */}
          <div className="shrink-0 h-[176px] rounded-2xl bg-[#282019] border border-[#3f3226] flex flex-col overflow-hidden">
            <div className="shrink-0 px-4 py-2 border-b border-[#3a2e23] bg-[#231b15] flex items-center justify-between">
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                FIRST-PRINCIPLES QUESTIONS
              </span>
              {questions.length > 0 && (
                <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#a99681]">
                  {savedLearningList.length}/{questions.length} answered
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-2">
              {questions.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center px-4">
                  <p className="text-[12px] text-[#9c8a77]">
                    First-principles questions will appear here once you submit
                    your article text.
                  </p>
                </div>
              ) : (
                questions.map((q, idx) => {
                  const isAnswered = Boolean(savedLearnings[q.id]);
                  const isActive = activeQuestion?.id === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveQuestionId(q.id)}
                      className={`w-full text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#33281e] border-[#f3ae4b]/70"
                          : "bg-[#221b15] border-[#3a2e23] hover:border-[#524132]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-[family-name:var(--font-mono)] text-[9px] uppercase text-[#a99681]">
                            {q.kind === "followup" ? "FOLLOW-UP" : `Q${idx + 1}`}
                          </span>
                          <span className="px-1.5 py-0.2 rounded bg-[#f3ae4b]/15 text-[#fde0ac] font-[family-name:var(--font-mono)] text-[9px]">
                            {q.concept}
                          </span>
                        </div>
                        {isAnswered && (
                          <span className="font-[family-name:var(--font-mono)] text-[9.5px] text-[#86efac]">
                            ✓ Saved
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#fff4e3] leading-snug line-clamp-2">
                        {q.text}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Paste Article -> AI Structured Markdown + Compact Learning Box (only after LLM output) */}
        <div className="min-h-[420px] lg:min-h-0 flex flex-col gap-3">
          {!structuredMarkdown ? (
            /* Before Submit: Pure Paste Article Text Space (no Socratic header, no Mastery bar, no Learning box) */
            <div className="flex-1 rounded-2xl bg-[#282019] border border-[#3f3226] shadow-[0_12px_36px_rgba(0,0,0,0.28)] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#a99681]">
                  SOURCE ARTICLE
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#9a8874]">
                  {articleText.length} chars
                </span>
              </div>

              <textarea
                value={articleText}
                onChange={(e) => setArticleText(e.target.value)}
                placeholder="Paste article text or notes here..."
                className="flex-1 w-full rounded-xl border border-[#443629] bg-[#1f1812] px-4 py-3 text-[13.5px] leading-relaxed text-[#f5eadc] placeholder:text-[#8f7d6a] focus:outline-none focus:border-[#f3ae4b] resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11.5px] text-[#a99681] truncate">
                  Tuned to {formatLensPill(activeLens || "active lens")} · AI
                  will structure this &amp; light up the graph
                </p>
                <button
                  type="button"
                  disabled={analyzing || !articleText.trim()}
                  onClick={() => handleAnalyze()}
                  className="shrink-0 px-4 py-2 rounded-lg bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-45"
                >
                  {analyzing ? "Structuring..." : "Ask Questions"}
                </button>
              </div>
            </div>
          ) : (
            /* After Submit: AI-Structured Markdown Output (Top) + Compact Write Your Learning Box (Bottom) */
            <>
              <div className="flex-1 min-h-0 rounded-2xl bg-[#282019] border border-[#3f3226] shadow-[0_12px_36px_rgba(0,0,0,0.28)] flex flex-col overflow-hidden">
                {/* Top Strip: Structured Notes header + Concepts + New Article */}
                <div className="shrink-0 px-5 py-3 border-b border-[#3a2e23] bg-[#231b15] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                      ✦ STRUCTURED NOTES
                    </span>
                    {concepts.map((c) => (
                      <span
                        key={c}
                        className="px-2 py-0.5 rounded-full bg-[#f3ae4b]/15 border border-[#f3ae4b]/35 text-[10.5px] text-[#fde0ac]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleNewArticle}
                    className="px-2.5 py-1 rounded-lg border border-[#45372a] bg-[#2d241c] hover:bg-[#3a2e24] text-[11px] font-medium text-[#e5d4be] cursor-pointer"
                  >
                    New Article
                  </button>
                </div>

                {/* Scrollable Markdown Content + Saved Learnings */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <StructuredMarkdownView markdown={structuredMarkdown} />

                  {savedLearningList.length > 0 && (
                    <div className="pt-3 border-t border-[#3a2e23] space-y-2">
                      <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#86efac]">
                        YOUR SAVED LEARNINGS ({savedLearningList.length})
                      </p>
                      {savedLearningList.map((sl) => (
                        <div
                          key={sl.id}
                          className="p-3 rounded-xl bg-[#1b2e23] border border-[#2f573f] space-y-1"
                        >
                          <div className="flex items-center justify-between text-[10px] font-[family-name:var(--font-mono)] text-[#86efac]">
                            <span>{sl.concept}</span>
                            <span>
                              DEPTH {Math.round(sl.depth_score * 100)}% → L
                              {sl.new_level}
                            </span>
                          </div>
                          <p className="text-[12.5px] text-[#effbf3] leading-relaxed">
                            &ldquo;{sl.text}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Compact Bottom Box: Write Your Learning (ONLY shown after LLM structured output arrives) */}
              <div className="shrink-0 rounded-2xl bg-[#282019] border border-[#3f3226] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#f3ae4b]">
                    WRITE YOUR LEARNING
                  </span>
                  {activeQuestion && (
                    <span className="text-[#a99681] truncate max-w-[65%]">
                      For:{" "}
                      <strong className="text-[#fde0ac]">
                        {activeQuestion.concept}
                      </strong>
                    </span>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveLearning();
                  }}
                  className="flex items-end gap-2"
                >
                  <textarea
                    rows={2}
                    value={learningInput}
                    onChange={(e) => setLearningInput(e.target.value)}
                    disabled={savingId !== null || !activeQuestion}
                    placeholder="Write your own learning or takeaway here..."
                    className="flex-1 rounded-xl border border-[#443629] bg-[#1f1812] px-3.5 py-2 text-[12.5px] text-[#fff4e3] placeholder:text-[#8f7d6a] focus:outline-none focus:border-[#f3ae4b] resize-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      savingId !== null ||
                      !activeQuestion ||
                      !learningInput.trim()
                    }
                    className="shrink-0 px-4 py-2.5 rounded-xl bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {savingId ? "Saving..." : "Save"}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Expanded Full-Screen Graph Modal */}
      {graphExpanded && (
        <div className="fixed inset-0 z-50 bg-[#120d09]/85 backdrop-blur-sm p-4 sm:p-6 flex items-center justify-center">
          <div className="w-full h-full max-w-[1440px] rounded-2xl overflow-hidden border border-[#4a3a2c] shadow-[0_28px_80px_rgba(0,0,0,0.65)] relative bg-[#1f1711]">
            <div className="absolute top-4 left-5 z-20 pointer-events-none">
              <h2 className="font-[family-name:var(--font-display)] text-[20px] font-bold tracking-tight text-[#fff4e2]">
                Curiosity Graph
              </h2>
              <p className="text-[11px] font-[family-name:var(--font-mono)] text-[#cbb596]">
                Live constellation · {graph.node_count} nodes ·{" "}
                {graph.edge_count} edges
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGraphExpanded(false)}
              title="Close expanded graph"
              className="absolute top-4 right-4 z-30 px-3 py-1.5 rounded-lg bg-[#282019]/90 hover:bg-[#382d23] border border-[#4a3a2c] text-[#fde0ac] text-[12px] font-medium cursor-pointer"
            >
              Close ×
            </button>
            <CuriosityGraphCanvas
              graph={graph}
              highlightedConcepts={concepts}
              selectedNodeId={selectedGraphNode?.id ?? null}
              onSelectNode={setSelectedGraphNode}
            />
          </div>
        </div>
      )}
    </div>
  );
}
