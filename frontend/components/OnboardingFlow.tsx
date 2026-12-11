"use client";

import { useState } from "react";
import { Mindset, RecommendedMindset } from "@/lib/types";
import {
  confirmOnboardingMindsets,
  recommendOnboardingMindsets,
} from "@/lib/api";

interface OnboardingFlowProps {
  initialGoal?: string;
  canClose?: boolean;
  onComplete: (goalText: string, selectedMindsets: Mindset[]) => void;
  onDismiss: () => void;
}

export function OnboardingFlow({
  initialGoal = "",
  canClose = false,
  onComplete,
  onDismiss,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [goalText, setGoalText] = useState(initialGoal);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [recommended, setRecommended] = useState<RecommendedMindset[]>([]);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);

  const handleAnalyzeGoal = async () => {
    if (!goalText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await recommendOnboardingMindsets(goalText.trim());
      setRecommended(res.recommended_mindsets);
      setSelectedNames(
        res.recommended_mindsets
          .filter((m) => m.selected_by_default)
          .map((m) => m.name)
      );
      setStep(2);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate mindsets. Make sure backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleMindset = (name: string) => {
    setSelectedNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleConfirm = async () => {
    if (selectedNames.length === 0) return;
    setConfirming(true);
    setError(null);
    try {
      const selectedCustomDrafts = recommended
        .filter(
          (m) =>
            m.source === "generated" &&
            m.draft_seed &&
            selectedNames.includes(m.name)
        )
        .map((m) => m.draft_seed as Record<string, unknown>);

      const status = await confirmOnboardingMindsets(
        goalText.trim(),
        selectedNames,
        selectedCustomDrafts
      );
      onComplete(goalText.trim(), status.selected_mindsets);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save your mindsets."
      );
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-screen curion-ambient-bg overflow-hidden flex flex-col justify-between px-6 sm:px-14 lg:px-20 py-5 sm:py-6">
      {/* Top Bar */}
      <header className="shrink-0 w-full max-w-6xl mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onDismiss}
          className="text-left cursor-pointer"
        >
          <span className="block font-[family-name:var(--font-display)] text-[32px] font-bold leading-none tracking-[-0.045em] text-[#181715]">
            Curion
          </span>
          <span className="block mt-1 text-[11px] font-medium text-[#6e675e]">
            Stay curious forever
          </span>
        </button>
      </header>

      {/* Main Viewport-Locked Card Container (Inner Scroll + Sticky Footer) */}
      <div className="w-full max-w-6xl mx-auto flex-1 min-h-0 flex items-center py-4">
        <div className="w-full max-h-full rounded-3xl bg-white/90 backdrop-blur-md border border-[#e9e2d7] shadow-[0_24px_70px_rgba(164,126,74,0.12)] flex flex-col overflow-hidden">
          {/* Pinned Card Top Bar */}
          <div className="shrink-0 flex items-center justify-between gap-4 px-8 sm:px-12 pt-6 pb-5 border-b border-[#ebe3d6]">
            <span className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.1em] text-[#b86b11]">
              STEP {step} OF 2 ·{" "}
              {step === 1 ? "SET YOUR GOAL" : "CHOOSE YOUR MINDSETS"}
            </span>
            <button
              type="button"
              onClick={onDismiss}
              className="text-[13px] font-medium text-[#b86b11] hover:text-[#96550c] transition-colors cursor-pointer"
            >
              {canClose ? "Close" : "← Back to Home"}
            </button>
          </div>

          {/* Scrollable Inner Content Area */}
          <div className="flex-1 min-h-0 overflow-y-auto px-8 sm:px-12 py-6">
            {step === 1 ? (
              <div>
                <h1 className="font-[family-name:var(--font-display)] text-[32px] sm:text-[42px] font-bold leading-[1.04] tracking-[-0.045em] text-[#181715]">
                  What do you want to become, build, or master?
                </h1>

                <div className="mt-6">
                  <textarea
                    rows={6}
                    value={goalText}
                    onChange={(e) => setGoalText(e.target.value)}
                    placeholder="e.g. I want to build an AI B2B startup as a technical founder, sharpen my capital efficiency and distribution moats, and also explore cognitive science..."
                    className="w-full rounded-2xl border border-[#e3dacd] bg-[#fdfbf7] px-5 py-4 text-[15px] leading-relaxed text-[#181715] focus:outline-none focus:border-[#e6b368] resize-none"
                  />
                </div>

                {error && (
                  <p className="mt-3 text-[13px] text-[#b42318]">{error}</p>
                )}
              </div>
            ) : (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <h1 className="font-[family-name:var(--font-display)] text-[28px] sm:text-[38px] font-bold leading-[1.06] tracking-[-0.04em] text-[#181715]">
                    Select your mindsets and become unstoppable
                  </h1>
                  <span className="font-[family-name:var(--font-mono)] text-[11.5px] text-[#5c564e]">
                    {selectedNames.length} of {recommended.length} selected
                  </span>
                </div>

                <p className="mt-2.5 text-[14px] leading-[1.6] text-[#5c564e]">
                  These mindsets help you achieve your goals through the path of
                  curiosity.
                </p>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-2">
                  {recommended.map((m) => {
                    const isSelected = selectedNames.includes(m.name);
                    return (
                      <button
                        key={m.name}
                        type="button"
                        onClick={() => toggleMindset(m.name)}
                        className={`text-left rounded-2xl p-6 border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? "bg-[#fef9f0] border-[#e8b464] shadow-[0_8px_24px_rgba(232,180,100,0.16)]"
                            : "bg-white/80 border-[#e7dfd3] opacity-65 hover:opacity-100 hover:border-[#cfc3b0]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-[family-name:var(--font-display)] text-[18px] font-bold tracking-tight text-[#181715] leading-snug">
                            {m.name}
                          </h3>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-full font-[family-name:var(--font-mono)] text-[9.5px] uppercase ${
                              isSelected
                                ? "bg-[#181715] text-[#fdfbf7]"
                                : "bg-[#ede7dc] text-[#6e675e]"
                            }`}
                          >
                            {isSelected ? "Selected" : "Unselected"}
                          </span>
                        </div>

                        <p className="mt-3.5 text-[13.5px] leading-[1.6] text-[#45403a]">
                          {m.fit_reason || m.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {selectedNames.length === 0 && (
                  <p className="mt-3 text-[13px] font-medium text-[#b42318]">
                    Please select at least 1 mindset to continue.
                  </p>
                )}

                {error && (
                  <p className="mt-3 text-[13px] text-[#b42318]">{error}</p>
                )}
              </div>
            )}
          </div>

          {/* Sticky / Pinned Bottom Action Bar Inside Container */}
          <div className="shrink-0 px-8 sm:px-12 py-4 sm:py-5 border-t border-[#ebe3d6] bg-white/95 backdrop-blur-sm">
            {step === 1 ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loading || !goalText.trim()}
                  onClick={handleAnalyzeGoal}
                  className="px-8 py-3.5 rounded-full bg-[#181715] hover:bg-[#2c2a26] text-[#fdfbf7] text-[14.5px] font-medium tracking-tight shadow-[0_10px_24px_rgba(24,23,21,0.14)] transition-all cursor-pointer disabled:opacity-45"
                >
                  {loading
                    ? "Understanding Your Goal..."
                    : "Generate My Mindsets →"}
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-[13px] font-medium text-[#b86b11] hover:text-[#96550c] transition-colors cursor-pointer text-left"
                >
                  ← Edit Goal
                </button>

                <button
                  type="button"
                  disabled={confirming || selectedNames.length === 0}
                  onClick={handleConfirm}
                  className="px-7 py-3 rounded-full bg-[#181715] hover:bg-[#2c2a26] text-[#fdfbf7] text-[14px] font-medium tracking-tight shadow-[0_10px_24px_rgba(24,23,21,0.14)] transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {confirming
                    ? "Saving Your Brain..."
                    : `Continue with ${selectedNames.length} ${
                        selectedNames.length === 1 ? "Mindset" : "Mindsets"
                      } →`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="shrink-0 w-full max-w-6xl mx-auto text-center font-[family-name:var(--font-mono)] text-[10.5px] text-[#8c8479]">
        Powered by Neo4j Relate local Graph DB
      </footer>
    </div>
  );
}
