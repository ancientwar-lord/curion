"use client";

import { useState } from "react";
import { StudioSection } from "@/lib/types";
import { resetUserData } from "@/lib/api";

interface StudioSidebarProps {
  activeSection: StudioSection;
  onSelectSection: (section: StudioSection) => void;
  onGoHome: () => void;
  onOpenOnboarding: () => void;
  onResetComplete: () => void;
}

export function StudioSidebar({
  activeSection,
  onSelectSection,
  onGoHome,
  onOpenOnboarding,
  onResetComplete,
}: StudioSidebarProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleConfirmReset = async () => {
    setResetting(true);
    setResetError(null);
    try {
      await resetUserData();
      setConfirmOpen(false);
      onResetComplete();
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "Failed to reset user data."
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <aside className="w-full md:w-[244px] shrink-0 bg-[#fdfbf7] border-b md:border-b-0 md:border-r border-[#e9e2d7] flex flex-col justify-between">
        <div>
          {/* Typographic Brand Header */}
          <div className="px-5 py-5 border-b border-[#e9e2d7]">
            <button
              type="button"
              onClick={onGoHome}
              className="text-left cursor-pointer"
            >
              <span className="block font-[family-name:var(--font-display)] text-[26px] font-bold leading-none tracking-[-0.045em] text-[#181715]">
                Curion
              </span>
              <span className="block mt-1 text-[10.5px] font-medium text-[#7a736a]">
                Stay curious forever
              </span>
            </button>
          </div>

          {/* Sidebar Navigation Items */}
          <nav className="p-3 flex md:flex-col gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={onGoHome}
              className="text-left px-4 py-2.5 rounded-xl text-[13px] text-[#5c564e] hover:text-[#181715] hover:bg-[#faf4ea] transition-colors cursor-pointer whitespace-nowrap"
            >
              Home
            </button>

            <button
              type="button"
              onClick={() => onSelectSection("studio")}
              className={`text-left px-4 py-2.5 rounded-xl text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === "studio"
                  ? "bg-[#f9dfb5] text-[#181715] border border-[#f2cc92]"
                  : "text-[#5c564e] hover:text-[#181715] hover:bg-[#faf4ea]"
              }`}
            >
              Curiosity Studio
            </button>

            <button
              type="button"
              onClick={() => onSelectSection("graph")}
              className={`text-left px-4 py-2.5 rounded-xl text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === "graph"
                  ? "bg-[#f9dfb5] text-[#181715] border border-[#f2cc92]"
                  : "text-[#5c564e] hover:text-[#181715] hover:bg-[#faf4ea]"
              }`}
            >
              Curiosity Graph
            </button>
          </nav>
        </div>

        {/* Bottom Onboarding & Reset Controls */}
        <div className="hidden md:block p-4 border-t border-[#e9e2d7] space-y-2.5">
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="w-full text-left px-3 py-2 rounded-xl bg-white hover:bg-[#faf4ea] border border-[#ebe4d9] text-[12px] font-medium text-[#5c564e] hover:text-[#181715] transition-colors cursor-pointer"
          >
            Update Goal &amp; Mindsets →
          </button>

          <button
            type="button"
            onClick={() => {
              setResetError(null);
              setConfirmOpen(true);
            }}
            className="w-full text-center px-3 py-2 rounded-xl bg-[#fef3f2] hover:bg-[#fee4e2] border border-[#fecdca] text-[12px] font-medium text-[#b42318] transition-colors cursor-pointer"
          >
            Reset My Data
          </button>
        </div>
      </aside>

      {/* Confirmation Popup Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#181715]/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#fdfbf7] border border-[#e9e2d7] shadow-[0_24px_60px_rgba(24,23,21,0.2)] p-6">
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#b42318]">
              CONFIRM RESET
            </p>
            <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-[22px] font-bold tracking-tight text-[#181715]">
              Reset your Curiosity Graph?
            </h2>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#45403a]">
              It will clear every data about you — including your goal,
              learnings, articles, follow-up questions, and custom mindsets.
            </p>
            <p className="mt-2 text-[12px] text-[#7a736a]">
              Your preset mindset library (JSON seeds) will stay completely
              safe.
            </p>

            {resetError && (
              <p className="mt-3 text-[12.5px] text-[#b42318]">{resetError}</p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#e3dacd] bg-white hover:bg-[#faf4ea] text-[12.5px] font-medium text-[#5c564e] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-xl bg-[#b42318] hover:bg-[#912018] text-white text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
              >
                {resetting ? "Clearing..." : "Yes, Clear My Data"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
