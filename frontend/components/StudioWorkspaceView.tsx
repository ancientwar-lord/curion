"use client";

import { useMemo, useState } from "react";
import {
  GraphNode,
  GraphPayload,
  LearningResult,
  Mindset,
  QuestionItem,
} from "@/lib/types";
import { analyzeArticle, calibrateConcept, saveLearning } from "@/lib/api";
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

export function StudioWorkspaceView({
  mindsets,
  activeLens,
  onSelectLens,
  graph,
  onGraphMutated,
}: StudioWorkspaceViewProps) {
  const [articleText, setArticleText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [dockInput, setDockInput] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedLearnings, setSavedLearnings] = useState<
    Record<string, LearningResult>
  >({});
  const [calibrationMsg, setCalibrationMsg] = useState<string | null>(null);
  const [masteryOverride, setMasteryOverride] = useState<number | null>(null);
  const [graphExpanded, setGraphExpanded] = useState(false);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(
    null
  );

  // Determine the currently active question for the fixed bottom dock
  const activeQuestion = useMemo(() => {
    if (questions.length === 0) return null;
    if (activeQuestionId) {
      const found = questions.find((q) => q.id === activeQuestionId);
      if (found && !savedLearnings[found.id]) return found;
    }
    const firstUnanswered = questions.find((q) => !savedLearnings[q.id]);
    return firstUnanswered ?? questions[questions.length - 1];
  }, [questions, activeQuestionId, savedLearnings]);

  // Compute current mastery percentage (0-100%) from latest saved learning, graph concept level, or question difficulty
  const masteryPercent = useMemo(() => {
    if (masteryOverride !== null) {
      return Math.min(100, Math.max(8, Math.round((masteryOverride / 3) * 100)));
    }
    const savedList = Object.values(savedLearnings);
    if (savedList.length > 0) {
      const latest = savedList[savedList.length - 1];
      return Math.min(100, Math.max(15, Math.round((latest.new_level / 3) * 100)));
    }
    if (activeQuestion) {
      const conceptNode = graph.nodes.find(
        (n) =>
          n.type === "Concept" &&
          n.label.toLowerCase() === activeQuestion.concept.toLowerCase()
      );
      const lvl = conceptNode?.level ?? activeQuestion.difficulty ?? 1;
      return Math.min(100, Math.max(15, Math.round((lvl / 3) * 100)));
    }
    return 33;
  }, [masteryOverride, savedLearnings, activeQuestion, graph.nodes]);

  // Auto-derive a short title from the first line of pasted text (no separate title input)
  const derivedTitle = useMemo(() => {
    const firstLine = articleText.trim().split(/\r?\n/)[0]?.trim() ?? "";
    if (!firstLine) return "Untitled Article";
    return firstLine.length > 80 ? `${firstLine.slice(0, 80)}…` : firstLine;
  }, [articleText]);

  const handleNewArticle = () => {
    setQuestions([]);
    setConcepts([]);
    setSavedLearnings({});
    setActiveQuestionId(null);
    setMasteryOverride(null);
    setCalibrationMsg(null);
    setDockInput("");
  };

  const handleAnalyze = async (lensOverride?: string) => {
    const lensToUse = lensOverride ?? activeLens;
    if (!articleText.trim()) return;
    setAnalyzing(true);
    setError(null);
    setCalibrationMsg(null);
    try {
      const res = await analyzeArticle(derivedTitle, articleText, lensToUse);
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

  const handleSubmitDockLearning = async () => {
    if (!activeQuestion) return;
    const text = dockInput.trim();
    if (!text) return;
    setSavingId(activeQuestion.id);
    setError(null);
    setCalibrationMsg(null);
    try {
      const res = await saveLearning({
        question_id: activeQuestion.id,
        concept: activeQuestion.concept,
        learning_text: text,
      });
      setSavedLearnings((prev) => ({ ...prev, [activeQuestion.id]: res }));
      setMasteryOverride(res.new_level);
      setDockInput("");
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

  const handleExplicitCalibrate = async (q: QuestionItem, delta: 1 | -1) => {
    try {
      const res = await calibrateConcept(q.concept, delta);
      setMasteryOverride(res.new_level);
      setCalibrationMsg(
        `Calibrated ${res.concept} → Level ${res.new_level} / 3`
      );
      onGraphMutated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to calibrate level."
      );
    }
  };

  // Reusable Socratic Inquiry Canvas (used both in Studio right pane & Expanded Graph overlay)
  const renderSocraticCanvas = (isOverlay = false) => (
    <div
      className={`flex flex-col bg-white/95 border border-[#e9e2d7] overflow-hidden ${
        isOverlay
          ? "h-full rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
          : "h-full rounded-2xl shadow-[0_12px_36px_rgba(164,126,74,0.08)]"
      }`}
    >
      {/* 1. Top Strip: Title + Extracted Concepts + Mastery Level */}
      <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-[#efe9df] bg-[#fdfbf7]/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-[16px] font-bold tracking-tight text-[#181715]">
              Socratic Inquiry
            </h2>
            {questions.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#fef3df] border border-[#f5d5a3] font-[family-name:var(--font-mono)] text-[10px] text-[#9e5b0e]">
                {Object.keys(savedLearnings).length}/{questions.length} answered
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {activeQuestion && (
              <>
                <button
                  type="button"
                  onClick={() => handleExplicitCalibrate(activeQuestion, 1)}
                  title="Mark question too basic (+1 mastery)"
                  className="px-2 py-0.5 rounded-md border border-[#e6dfd4] bg-white text-[10.5px] text-[#5c564e] hover:bg-[#faf4ea] cursor-pointer"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => handleExplicitCalibrate(activeQuestion, -1)}
                  title="Mark question too hard (-1 mastery)"
                  className="px-2 py-0.5 rounded-md border border-[#e6dfd4] bg-white text-[10.5px] text-[#5c564e] hover:bg-[#faf4ea] cursor-pointer"
                >
                  -1
                </button>
              </>
            )}
            {isOverlay && (
              <button
                type="button"
                onClick={() => setGraphExpanded(false)}
                title="Close expanded view"
                className="ml-1 w-7 h-7 rounded-lg hover:bg-[#f3ece0] text-[#5c564e] hover:text-[#181715] flex items-center justify-center text-[15px] cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Compact Source Article bar (after questions are generated) */}
        {questions.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#ebe4d9] px-3 py-1.5">
            <p className="min-w-0 text-[11.5px] text-[#5c564e] truncate">
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em] text-[#8c8479] mr-1.5">
                Source:
              </span>
              {derivedTitle}
            </p>
            <button
              type="button"
              onClick={handleNewArticle}
              className="shrink-0 px-2 py-0.5 rounded-md border border-[#e6dfd4] bg-[#fdfbf7] hover:bg-[#faf4ea] text-[10.5px] font-medium text-[#5c564e] cursor-pointer"
            >
              New article
            </button>
          </div>
        )}

        {/* Extracted Concepts Pills */}
        {concepts.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em] text-[#8c8479] mr-0.5">
              Concepts:
            </span>
            {concepts.map((c) => (
              <span
                key={c}
                className="px-2 py-0.5 rounded-full bg-[#fef3df] border border-[#f5d5a3] text-[11px] font-medium text-[#9e5b0e]"
              >
                {c}
              </span>
            ))}
          </div>
        )}

        {/* Current Mastery Level Indicator */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.06em] text-[#7a736a]">
              Mastery Level
            </span>
            <span className="font-[family-name:var(--font-mono)] text-[10.5px] font-medium text-[#246b4b]">
              {masteryPercent}% ·{" "}
              {savingId
                ? "Calibrating..."
                : calibrationMsg || "Auto-calibrating"}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#efe8dc] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f3ae4b] to-[#2f855a] transition-all duration-500"
              style={{ width: `${masteryPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Middle Feed: First-Principles Questions + Written Learnings Thread */}
      <div
        className={`flex-1 overflow-y-auto px-5 py-4 ${
          questions.length === 0 ? "flex flex-col" : "space-y-3.5"
        }`}
      >
        {questions.length === 0 ? (
          /* Source Article paste box lives inside the Socratic panel */
          <div className="flex-1 min-h-[240px] flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
                SOURCE ARTICLE
              </span>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#9b9387]">
                {articleText.length} chars
              </span>
            </div>

            <textarea
              value={articleText}
              onChange={(e) => setArticleText(e.target.value)}
              placeholder="Paste article text or notes here..."
              className="flex-1 min-h-[180px] w-full rounded-xl border border-[#e6dfd4] bg-[#fdfbf7] px-3.5 py-3 text-[13px] leading-relaxed text-[#2b2824] focus:outline-none focus:border-[#f3ae4b] resize-none"
            />

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-[#7a736a] truncate">
                Tuned to {formatLensPill(activeLens || "active lens")} · concepts
                will light up the live graph
              </p>
              <button
                type="button"
                disabled={analyzing || !articleText.trim()}
                onClick={() => handleAnalyze()}
                className="shrink-0 px-4 py-2 rounded-lg bg-[#f9dfb5] hover:bg-[#f4d098] border border-[#f2cc92] text-[#181715] text-[12.5px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {analyzing ? "Extracting..." : "Ask Questions"}
              </button>
            </div>
          </div>
        ) : (
          questions.map((q, idx) => {
            const saved = savedLearnings[q.id];
            const isSelected = activeQuestion?.id === q.id && !saved;
            return (
              <div
                key={q.id}
                onClick={() => {
                  if (!saved) setActiveQuestionId(q.id);
                }}
                className={`rounded-xl border p-4 transition-all ${
                  q.kind === "followup" ? "ml-3" : ""
                } ${
                  isSelected
                    ? "bg-[#fffdf9] border-[#f3ae4b] ring-2 ring-[#f3ae4b]/20 cursor-pointer"
                    : saved
                    ? "bg-white border-[#e9e2d7]"
                    : "bg-white/90 border-[#ece5d9] hover:border-[#d8cbb8] cursor-pointer"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em] text-[#8c8479]">
                      {q.kind === "followup"
                        ? "FOLLOW-UP PROMPT"
                        : `QUESTION ${idx + 1}`}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#fef3df] text-[#b86b11] font-[family-name:var(--font-mono)] text-[9.5px] uppercase">
                      {q.concept}
                    </span>
                  </div>
                  <span className="font-[family-name:var(--font-mono)] text-[9.5px] text-[#8c8479]">
                    L{q.difficulty}
                  </span>
                </div>

                <p className="text-[14px] font-semibold text-[#181715] leading-snug">
                  {q.text}
                </p>

                {saved ? (
                  <div className="mt-3 p-3 rounded-xl bg-[#f4faf6] border border-[#cde8d7]">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-[family-name:var(--font-mono)] text-[#246b4b]">
                      <span className="px-1.5 py-0.5 rounded bg-[#e2f3e8] font-semibold">
                        Your Written Learning
                      </span>
                      <span>
                        DEPTH {Math.round(saved.depth_score * 100)}% → L
                        {saved.new_level}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-[#181715] leading-relaxed">
                      &ldquo;{saved.text}&rdquo;
                    </p>
                    <p className="mt-1 text-[11px] text-[#456b58]">
                      {saved.reason}
                    </p>
                  </div>
                ) : (
                  isSelected && (
                    <p className="mt-2 text-[11px] font-[family-name:var(--font-mono)] text-[#b86b11]">
                      ● Active prompt — type your learning below
                    </p>
                  )
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 3. Bottom Dock: Fixed Learning Input (only once questions exist) */}
      {questions.length > 0 && (
      <div className="shrink-0 px-4 py-3 border-t border-[#efe9df] bg-[#fdfbf7]">
        {activeQuestion && !savedLearnings[activeQuestion.id] ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10.5px] text-[#7a736a]">
              <span className="truncate">
                Answering:{" "}
                <strong className="text-[#181715]">
                  {activeQuestion.concept}
                </strong>
              </span>
              <span className="shrink-0 font-[family-name:var(--font-mono)] text-[9.5px] text-[#8c8479]">
                Author: You
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitDockLearning();
              }}
              className="flex items-center gap-2 rounded-full bg-[#211d1a] px-3.5 py-1.5 shadow-[0_6px_20px_rgba(24,23,21,0.16)]"
            >
              <input
                type="text"
                value={dockInput}
                onChange={(e) => setDockInput(e.target.value)}
                disabled={savingId !== null}
                placeholder="Type your learning here..."
                className="flex-1 bg-transparent text-[13px] text-[#fdfbf7] placeholder:text-[#9c9184] focus:outline-none py-1.5 px-1"
              />
              <button
                type="submit"
                disabled={savingId !== null || !dockInput.trim()}
                title="Save learning & trigger follow-up"
                className="w-8 h-8 rounded-full bg-[#fdfbf7] hover:bg-[#f9dfb5] text-[#181715] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 shrink-0"
              >
                {savingId ? (
                  <span className="w-3 h-3 rounded-full border-2 border-[#181715] border-t-transparent animate-spin" />
                ) : (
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
                )}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-full bg-[#211d1a]/70 px-4 py-2.5 text-[12.5px] text-[#b8aca0]">
            <span>
              All current prompts answered! Click New article or switch lens.
            </span>
          </div>
        )}
      </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 md:h-screen md:overflow-hidden curion-ambient-bg flex flex-col px-5 sm:px-7 py-4 gap-3.5">
      {/* 1. Single-Line Compact Top Header */}
      <header className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-[#e9e2d7] pb-3">
        <div className="min-w-0">
          <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
            CURIOSITY STUDIO
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-[19px] sm:text-[22px] font-bold tracking-tight text-[#181715] leading-tight truncate">
            Paste an article, write your own learning.
          </h1>
        </div>

        {mindsets.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto">
            <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.06em] text-[#8c8479] mr-0.5 shrink-0">
              LENS:
            </span>
            {mindsets.slice(0, 4).map((m) => (
              <button
                key={m.name}
                type="button"
                onClick={() => {
                  onSelectLens(m.name);
                  if (questions.length > 0) handleAnalyze(m.name);
                }}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeLens === m.name
                    ? "bg-[#181715] text-[#fdfbf7] border-[#181715]"
                    : "bg-white/90 text-[#5c564e] border-[#e5ddd0] hover:border-[#c9b99f]"
                }`}
              >
                {formatLensPill(m.name)}
              </button>
            ))}
          </div>
        )}
      </header>

      {error && (
        <div className="shrink-0 rounded-xl bg-[#fef3f2] border border-[#fecdca] px-4 py-2 text-[12px] text-[#b42318]">
          {error}
        </div>
      )}

      {/* 2. Full-Height 50/50 Split Workspace: Left (Live Curiosity Graph) | Right (Socratic Canvas with article paste) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Full-Height Live Curiosity Graph */}
        <div className="min-h-[320px] lg:min-h-0 rounded-2xl overflow-hidden border border-[#3a2a1c] shadow-[0_14px_38px_rgba(24,18,12,0.22)] relative">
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

        {/* Right Column: Full-Height Socratic Inquiry Canvas */}
        <div className="min-h-[420px] lg:min-h-0">{renderSocraticCanvas(false)}</div>
      </div>

      {/* Expanded Full-Screen Graph + Docked Socratic Inquiry Overlay (matching Screenshots 2 & 3) */}
      {graphExpanded && (
        <div className="fixed inset-0 z-50 bg-[#0f0a07]/85 backdrop-blur-sm p-4 sm:p-6 flex items-center justify-center">
          <div className="w-full h-full max-w-[1440px] rounded-2xl overflow-hidden border border-[#4a3624] shadow-[0_28px_80px_rgba(0,0,0,0.6)] relative grid grid-cols-1 lg:grid-cols-[1fr_400px] bg-[#140e0a]">
            {/* Left Full-Bleed Glowing Graph */}
            <div className="relative h-full min-h-[360px]">
              <div className="absolute top-4 left-5 z-20 pointer-events-none">
                <h2 className="font-[family-name:var(--font-display)] text-[20px] font-bold tracking-tight text-[#fff4e2]">
                  Curiosity Graph
                </h2>
                <p className="text-[11px] font-[family-name:var(--font-mono)] text-[#cbb596]">
                  Live constellation · {graph.node_count} nodes ·{" "}
                  {graph.edge_count} edges
                </p>
              </div>
              <CuriosityGraphCanvas
                graph={graph}
                highlightedConcepts={concepts}
                selectedNodeId={selectedGraphNode?.id ?? null}
                onSelectNode={setSelectedGraphNode}
              />
            </div>

            {/* Right Docked Socratic Inquiry Panel */}
            <div className="h-full p-3 bg-[#140e0a]/90 border-l border-[#3a2a1c]">
              {renderSocraticCanvas(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
