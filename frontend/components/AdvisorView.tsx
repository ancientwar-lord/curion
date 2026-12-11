"use client";

import { useState } from "react";
import { DecisionResponse, GapItem } from "@/lib/types";
import { markLearningHelped, queryDecisionAdvisor } from "@/lib/api";

interface AdvisorViewProps {
  savedGoal: string;
  gaps: GapItem[];
  onExploreInStudio: () => void;
  onOpenOnboarding: () => void;
}

export function AdvisorView({
  savedGoal,
  gaps,
  onExploreInStudio,
  onOpenOnboarding,
}: AdvisorViewProps) {
  const [decisionText, setDecisionText] = useState("");
  const [loadingDecision, setLoadingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionResult, setDecisionResult] = useState<DecisionResponse | null>(
    null
  );
  const [helpedIds, setHelpedIds] = useState<Record<string, boolean>>({});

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

  const topGap = gaps[0] ?? null;

  return (
    <div className="flex-1 md:h-screen md:overflow-hidden curion-ambient-bg flex flex-col px-5 sm:px-7 py-4 gap-4">
      {/* Compact Single-Line Header */}
      <header className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e9e2d7] pb-3">
        <div>
          <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
            DECISIONS &amp; GAPS ADVISOR
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-[19px] sm:text-[22px] font-bold tracking-tight text-[#181715] leading-tight">
            Ask when stuck, reason from your own past learnings.
          </h1>
        </div>
      </header>

      {/* Top Full-Width Decision Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleDecisionSearch();
        }}
        className="shrink-0 rounded-2xl bg-white/95 border border-[#e9e2d7] shadow-[0_8px_28px_rgba(164,126,74,0.07)] p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <input
          type="text"
          value={decisionText}
          onChange={(e) => setDecisionText(e.target.value)}
          placeholder="Ask a decision or stuck point... (e.g. Should I raise pre-seed or bootstrap my startup?)"
          className="flex-1 bg-[#fdfbf7] rounded-xl border border-[#e6dfd4] px-4 py-2.5 text-[13.5px] text-[#181715] placeholder:text-[#8c8479] focus:outline-none focus:border-[#f3ae4b]"
        />
        <button
          type="submit"
          disabled={loadingDecision || !decisionText.trim()}
          className="shrink-0 px-5 py-2.5 rounded-xl bg-[#f9dfb5] hover:bg-[#f4d098] border border-[#f2cc92] text-[#181715] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
        >
          {loadingDecision ? "Traversing Graph..." : "Surface Past Learnings"}
        </button>
      </form>

      {decisionError && (
        <div className="shrink-0 rounded-xl bg-[#fef3f2] border border-[#fecdca] px-4 py-2 text-[12px] text-[#b42318]">
          {decisionError}
        </div>
      )}

      {/* 2-Column Layout: Left 60% Past Learnings Surfaced | Right 40% Goal vs. Reality Gap Card */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4">
        {/* Left Column (60%): Past Learnings Surfaced */}
        <section className="rounded-2xl bg-white/95 border border-[#e9e2d7] shadow-[0_12px_36px_rgba(164,126,74,0.08)] flex flex-col min-h-[320px] overflow-hidden">
          <div className="shrink-0 px-5 py-3.5 border-b border-[#efe9df] bg-[#fdfbf7]/80 flex items-center justify-between">
            <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479]">
              PAST LEARNINGS SURFACED
            </span>
            {decisionResult && (
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#246b4b]">
                {decisionResult.matches.length} matches from graph
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
            {!decisionResult ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6">
                <div className="w-10 h-10 rounded-2xl bg-[#fef3df] border border-[#f5d5a3] flex items-center justify-center mb-3 text-[#b86b11] text-[16px]">
                  ⌖
                </div>
                <p className="text-[14px] font-semibold text-[#181715]">
                  Surface what you already reasoned before
                </p>
                <p className="mt-1.5 text-[12.5px] text-[#6e675e] max-w-md leading-relaxed">
                  Type a tough decision above. Curion will traverse your local
                  Relate knowledge graph and bring back your own past learnings
                  and reasoning on those concepts.
                </p>
              </div>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-[#fef8ee] border border-[#f2d2a0]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#b86b11]">
                      SYNTHESIS FROM YOUR GRAPH
                    </p>
                    {decisionResult.extracted_concepts.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {decisionResult.extracted_concepts
                          .slice(0, 3)
                          .map((c) => (
                            <span
                              key={c}
                              className="px-2 py-0.5 rounded-full bg-white/80 border border-[#f2d2a0] text-[10px] text-[#9e5b0e]"
                            >
                              {c}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#181715]">
                    {decisionResult.synthesis}
                  </p>
                </div>

                {decisionResult.matches.length === 0 ? (
                  <div className="rounded-xl bg-[#fdfbf7] border border-dashed border-[#dfd5c5] p-6 text-center text-[12.5px] text-[#6e675e]">
                    No past learnings matched yet for these concepts. Write a
                    few learnings in <strong>Curiosity Studio</strong> first!
                  </div>
                ) : (
                  decisionResult.matches.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl bg-[#fdfbf7] border border-[#e9e2d7]"
                    >
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="px-2 py-0.5 rounded bg-[#181715] text-[#fdfbf7] font-[family-name:var(--font-mono)]">
                          {m.concept}
                        </span>
                        <span className="text-[#8c8479]">{m.when}</span>
                      </div>
                      <p className="mt-2 text-[13.5px] font-medium text-[#181715] leading-relaxed">
                        &ldquo;{m.your_learning}&rdquo;
                      </p>
                      <p className="mt-1.5 text-[12px] text-[#5c564e]">
                        <strong>Q:</strong> {m.the_question}
                      </p>
                      {m.it_came_from && (
                        <p className="mt-0.5 text-[11.5px] text-[#6e675e]">
                          <strong>From:</strong> {m.it_came_from}
                        </p>
                      )}
                      <div className="mt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleMarkHelped(m.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                            helpedIds[m.id]
                              ? "bg-[#e7f6ed] border-[#a9dbb9] text-[#226445]"
                              : "bg-white border-[#e5ddd0] text-[#5c564e] hover:bg-[#faf6ef]"
                          }`}
                        >
                          {helpedIds[m.id] ? "✓ HELPED saved" : "This helped"}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </section>

        {/* Right Column (40%): Goal vs. Reality Gap Card */}
        <section className="rounded-2xl bg-white/95 border border-[#e9e2d7] shadow-[0_12px_36px_rgba(164,126,74,0.08)] flex flex-col min-h-[320px] overflow-hidden">
          <div className="shrink-0 px-5 py-3.5 border-b border-[#efe9df] bg-[#fdfbf7]/80 flex items-center justify-between">
            <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479]">
              GOAL VS. REALITY GAPS
            </span>
            <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#b86b11]">
              {gaps.length} open
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Current Goal Box */}
            <div className="p-3.5 rounded-xl bg-[#fdfbf7] border border-[#ebe4d9]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-[family-name:var(--font-mono)] text-[9.5px] uppercase tracking-[0.08em] text-[#8c8479]">
                  YOUR CURRENT GOAL
                </span>
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="text-[11px] font-medium text-[#b86b11] hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <p className="mt-1 text-[13px] font-medium text-[#181715] leading-relaxed">
                {savedGoal || "No goal set yet. Set your goal to detect gaps."}
              </p>
            </div>

            {/* Missing Concepts / Gaps */}
            {gaps.length === 0 ? (
              <div className="rounded-xl bg-[#fdfbf7] border border-dashed border-[#dfd5c5] p-6 text-center text-[12.5px] text-[#6e675e]">
                No knowledge gaps detected yet. Set your goal or analyze an
                article in <strong>Curiosity Studio</strong> to surface missing
                concepts.
              </div>
            ) : (
              <div className="space-y-3">
                {gaps.map((g) => (
                  <div
                    key={g.gap}
                    className="rounded-xl bg-[#fdfbf7] border border-[#e9e2d7] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#fef3df] text-[#b86b11] font-[family-name:var(--font-mono)] text-[9.5px] uppercase">
                        L{g.current_level} · PRIORITY{" "}
                        {Math.round(g.priority * 100)}%
                      </span>
                    </div>
                    <h3 className="mt-2 text-[14px] font-semibold text-[#181715]">
                      {g.gap}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#5c564e] leading-relaxed">
                      {g.why_now}
                    </p>
                    <div className="mt-2 p-2.5 rounded-lg bg-white border border-[#efe9df] text-[11.5px] text-[#2b2824]">
                      {g.starter_question}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Clear "Suggested Next Step" CTA */}
          <div className="shrink-0 p-4 border-t border-[#efe9df] bg-[#fdfbf7]">
            <button
              type="button"
              onClick={onExploreInStudio}
              className="w-full py-2.5 px-4 rounded-xl bg-[#181715] hover:bg-[#2d2b28] text-[#fdfbf7] text-[13px] font-medium transition-colors cursor-pointer flex items-center justify-between"
            >
              <span className="truncate">
                {topGap
                  ? `Suggested Next Step: ${topGap.gap}`
                  : "Suggested Next Step: Open Curiosity Studio"}
              </span>
              <span className="ml-2 shrink-0">→</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
