"use client";

import { useState } from "react";
import { Mindset, LearningResult, QuestionItem } from "@/lib/types";
import {
  analyzeArticle,
  calibrateConcept,
  saveLearning,
} from "@/lib/api";

interface StudioWorkspaceViewProps {
  mindsets: Mindset[];
  activeLens: string;
  onSelectLens: (lens: string) => void;
  onGraphMutated: () => void;
}

export function StudioWorkspaceView({
  mindsets,
  activeLens,
  onSelectLens,
  onGraphMutated,
}: StudioWorkspaceViewProps) {
  const [title, setTitle] = useState("");
  const [articleText, setArticleText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedLearnings, setSavedLearnings] = useState<
    Record<string, LearningResult>
  >({});
  const [calibrationMsg, setCalibrationMsg] = useState<Record<string, string>>(
    {}
  );

  const handleAnalyze = async (lensOverride?: string) => {
    const lensToUse = lensOverride ?? activeLens;
    if (!articleText.trim()) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeArticle(
        title || "Untitled Article",
        articleText,
        lensToUse
      );
      setConcepts(res.concepts);
      setQuestions(res.questions);
      onGraphMutated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to analyze article."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveLearning = async (q: QuestionItem) => {
    const text = (drafts[q.id] || "").trim();
    if (!text) return;
    setSavingId(q.id);
    setError(null);
    try {
      const res = await saveLearning({
        question_id: q.id,
        concept: q.concept,
        learning_text: text,
      });
      setSavedLearnings((prev) => ({ ...prev, [q.id]: res }));
      if (res.followups.length > 0) {
        setQuestions((prev) => [...prev, ...res.followups]);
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
      setCalibrationMsg((prev) => ({
        ...prev,
        [q.id]: `AT_LEVEL updated to Level ${res.new_level} for ${res.concept}`,
      }));
      onGraphMutated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to calibrate level."
      );
    }
  };

  return (
    <div className="flex-1 curion-ambient-bg px-6 sm:px-9 py-7 overflow-y-auto">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e9e2d7] pb-4">
          <div>
            <p className="font-[family-name:var(--font-mono)] text-[10.5px] uppercase tracking-[0.08em] text-[#8c8479]">
              CURIOSITY STUDIO
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[#181715] mt-1">
              Paste an article, write your own learning.
            </h1>
          </div>

          {mindsets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.06em] text-[#8c8479] mr-1">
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
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer ${
                    activeLens === m.name
                      ? "bg-[#181715] text-[#fdfbf7] border-[#181715]"
                      : "bg-white/90 text-[#5c564e] border-[#e5ddd0] hover:border-[#c9b99f]"
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-[#fef3f2] border border-[#fecdca] px-4 py-3 text-[12.5px] text-[#b42318]">
            {error}
          </div>
        )}

        {/* Core Loop Grid: Article Paste (Left) + Questions & Learnings (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-6 items-start">
          {/* Article Paste Card */}
          <div className="rounded-2xl bg-white/95 border border-[#e9e2d7] shadow-[0_12px_36px_rgba(164,126,74,0.08)] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479]">
                SOURCE ARTICLE (PASTE TEXT)
              </span>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#9b9387]">
                {articleText.length} chars
              </span>
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Article title"
              className="w-full mb-3 rounded-lg border border-[#e6dfd4] bg-[#fdfbf7] px-3.5 py-2 text-[13.5px] font-medium text-[#181715] focus:outline-none focus:border-[#f3ae4b]"
            />

            <textarea
              value={articleText}
              onChange={(e) => setArticleText(e.target.value)}
              rows={9}
              placeholder="Paste article text or notes here..."
              className="w-full rounded-xl border border-[#e6dfd4] bg-[#fdfbf7] px-3.5 py-3 text-[13.5px] leading-relaxed text-[#2b2824] focus:outline-none focus:border-[#f3ae4b] resize-y"
            />

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-[11.5px] text-[#7a736a]">
                Tuned to your active lens &amp; mastery level
              </p>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => handleAnalyze()}
                className="shrink-0 px-4 py-2.5 rounded-lg bg-[#f9dfb5] hover:bg-[#f4d098] border border-[#f2cc92] text-[#181715] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {analyzing ? "Extracting..." : "Ask Questions"}
              </button>
            </div>

            {concepts.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#efe9df]">
                <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#8c8479] mb-2">
                  EXTRACTED CONCEPTS MERGED INTO GRAPH
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {concepts.map((c) => (
                    <span
                      key={c}
                      className="px-2.5 py-1 rounded-full bg-[#fef3df] border border-[#f5d5a3] text-[11.5px] font-medium text-[#9e5b0e]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* First-Principles Questions + User Learnings */}
          <div className="space-y-4">
            {questions.length === 0 ? (
              <div className="rounded-2xl bg-white/80 border border-dashed border-[#dfd5c5] p-10 text-center">
                <p className="text-[14px] font-medium text-[#181715]">
                  Ready for Socratic inquiry
                </p>
                <p className="mt-1.5 text-[13px] text-[#6e675e]">
                  Paste an article and click <strong>Ask Questions</strong> to
                  generate first-principles prompts and write your own
                  learnings.
                </p>
              </div>
            ) : (
              questions.map((q) => {
                const saved = savedLearnings[q.id];
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl bg-white/95 border p-5 shadow-[0_8px_28px_rgba(164,126,74,0.06)] ${
                      q.kind === "followup"
                        ? "border-[#f3ae4b] ml-4"
                        : "border-[#e9e2d7]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[#fef3df] text-[#b86b11] font-[family-name:var(--font-mono)] text-[10px] uppercase">
                          {q.concept}
                        </span>
                        <span className="font-[family-name:var(--font-mono)] text-[10px] text-[#8c8479]">
                          {q.kind === "followup"
                            ? "INSPIRED_BY FOLLOW-UP"
                            : `LEVEL ${q.difficulty}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleExplicitCalibrate(q, 1)}
                          className="px-2.5 py-1 rounded-md border border-[#e6dfd4] text-[11px] text-[#5c564e] hover:bg-[#faf6ef] cursor-pointer"
                        >
                          Too basic (+1)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExplicitCalibrate(q, -1)}
                          className="px-2.5 py-1 rounded-md border border-[#e6dfd4] text-[11px] text-[#5c564e] hover:bg-[#faf6ef] cursor-pointer"
                        >
                          Too hard (-1)
                        </button>
                      </div>
                    </div>

                    {calibrationMsg[q.id] && (
                      <p className="mb-2 text-[11px] font-[family-name:var(--font-mono)] text-[#b86b11]">
                        {calibrationMsg[q.id]}
                      </p>
                    )}

                    <p className="text-[15px] font-semibold text-[#181715] leading-snug">
                      {q.text}
                    </p>

                    {!saved ? (
                      <div className="mt-3.5">
                        <textarea
                          rows={2}
                          value={drafts[q.id] || ""}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Write YOUR OWN learning here (1–3 lines)..."
                          className="w-full rounded-xl border border-[#e6dfd4] bg-[#fdfbf7] px-3.5 py-2.5 text-[13px] text-[#181715] focus:outline-none focus:border-[#f3ae4b] resize-none"
                        />
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-[11px] text-[#8c8479]">
                            Author of record: <strong>You</strong>
                          </span>
                          <button
                            type="button"
                            disabled={savingId === q.id}
                            onClick={() => handleSaveLearning(q)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#181715] hover:bg-[#2d2b28] text-[#fdfbf7] text-[12px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {savingId === q.id
                              ? "Calibrating..."
                              : "Save Learning & Generate Follow-up"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3.5 p-3.5 rounded-xl bg-[#f5fbf7] border border-[#cde8d7]">
                        <div className="flex items-center justify-between text-[11px] font-[family-name:var(--font-mono)] text-[#246b4b]">
                          <span>SAVED TO CURION.RL · AUTHOR: YOU</span>
                          <span>
                            DEPTH {Math.round(saved.depth_score * 100)}% → LEVEL{" "}
                            {saved.new_level}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13.5px] text-[#181715] italic">
                          &ldquo;{saved.text}&rdquo;
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#456b58]">
                          {saved.reason}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
