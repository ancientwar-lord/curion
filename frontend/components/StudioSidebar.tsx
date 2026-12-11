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
  const [collapsed, setCollapsed] = useState(true);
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

  const navItems: {
    id: StudioSection;
    label: string;
    shortTitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "studio",
      label: "Curiosity Studio",
      shortTitle: "Curiosity Studio",
      icon: (
        <svg
          className="w-4 h-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      ),
    },
    {
      id: "graph",
      label: "Curiosity Graph",
      shortTitle: "Curiosity Graph",
      icon: (
        <svg
          className="w-4 h-4 shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="7" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <line x1="8.2" y1="7.2" x2="15.6" y2="7" />
          <line x1="7.3" y1="8.2" x2="10.8" y2="15.8" />
          <line x1="16.8" y1="9.2" x2="13.2" y2="15.8" />
        </svg>
      ),
    },
  ];

  return (
    <>
      <aside
        className={`w-full shrink-0 bg-[#241c16] border-b md:border-b-0 md:border-r border-[#3b2f24] flex flex-col justify-between transition-[width] duration-200 ${
          collapsed ? "md:w-[68px]" : "md:w-[228px]"
        }`}
      >
        <div>
          {/* Typographic Brand Header + Collapse Toggle */}
          <div
            className={`px-4 py-4 border-b border-[#382c22] flex items-center ${
              collapsed ? "md:justify-center" : "justify-between"
            }`}
          >
            {!collapsed ? (
              <button
                type="button"
                onClick={onGoHome}
                className="text-left cursor-pointer group"
                title="Back to landing page"
              >
                <span className="block font-[family-name:var(--font-display)] text-[24px] font-bold leading-none tracking-[-0.045em] text-[#fff4e3] group-hover:text-[#f3ae4b] transition-colors">
                  Curion
                </span>
                <span className="block mt-1 text-[10px] font-medium text-[#a99681]">
                  Stay curious forever
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoHome}
                title="Curion — Home"
                className="hidden md:flex w-9 h-9 rounded-xl bg-[#f3ae4b] hover:bg-[#e89d35] text-[#18130e] shadow-[0_4px_14px_rgba(243,174,75,0.45)] font-[family-name:var(--font-display)] text-[17px] font-bold items-center justify-center cursor-pointer transition-colors"
              >
                C
              </button>
            )}

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={`hidden md:flex items-center justify-center w-7 h-7 rounded-lg border border-[#45372a] bg-[#2e241c] hover:bg-[#3a2e24] text-[#cbb9a3] hover:text-[#fff4e3] transition-colors cursor-pointer ${
                collapsed ? "mt-0 ml-0 absolute left-[54px] top-4 z-30 shadow-sm" : ""
              }`}
            >
              <svg
                className={`w-3.5 h-3.5 transition-transform ${
                  collapsed ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          </div>

          {/* Sidebar Navigation Items */}
          <nav className="p-2.5 flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.shortTitle}
                  onClick={() => onSelectSection(item.id)}
                  className={`flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    collapsed
                      ? "md:justify-center md:px-0 md:py-2.5 px-3.5 py-2"
                      : "px-3.5 py-2.5 text-left"
                  } ${
                    isActive
                      ? "bg-[#f3ae4b]/20 text-[#fde0ac] border border-[#f3ae4b]/45"
                      : "text-[#bfa98f] hover:text-[#fff4e3] hover:bg-[#2f251d] border border-transparent"
                  }`}
                >
                  {item.icon}
                  <span className={collapsed ? "md:hidden" : ""}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Onboarding & Reset Controls */}
        <div
          className={`hidden md:flex flex-col border-t border-[#382c22] ${
            collapsed ? "p-2.5 items-center gap-2" : "p-3.5 gap-2"
          }`}
        >
          <button
            type="button"
            onClick={onOpenOnboarding}
            title="Update Goal & Mindsets"
            className={`rounded-xl bg-[#2d241c] hover:bg-[#382d23] border border-[#443629] text-[12px] font-medium text-[#d8c6b0] hover:text-[#fff4e3] transition-colors cursor-pointer flex items-center ${
              collapsed
                ? "w-10 h-10 justify-center"
                : "w-full justify-between px-3 py-2 text-left"
            }`}
          >
            {collapsed ? (
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            ) : (
              <>
                <span className="truncate">Goal &amp; Mindsets</span>
                <span>→</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setResetError(null);
              setConfirmOpen(true);
            }}
            title="Reset My Data"
            className={`rounded-xl bg-[#361d1c] hover:bg-[#472422] border border-[#5e312e] text-[12px] font-medium text-[#f8a59e] transition-colors cursor-pointer flex items-center justify-center ${
              collapsed ? "w-10 h-10" : "w-full px-3 py-2"
            }`}
          >
            {collapsed ? (
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            ) : (
              "Reset My Data"
            )}
          </button>
        </div>
      </aside>

      {/* Confirmation Popup Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#0d0a07]/65 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#261e17] border border-[#443629] shadow-[0_24px_60px_rgba(0,0,0,0.5)] p-6">
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.08em] text-[#f8a59e]">
              CONFIRM RESET
            </p>
            <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-[22px] font-bold tracking-tight text-[#fff4e3]">
              Reset your Curiosity Graph?
            </h2>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#cbb9a3]">
              It will clear every data about you — including your goal,
              learnings, articles, follow-up questions, and custom mindsets.
            </p>
            <p className="mt-2 text-[12px] text-[#9e8c78]">
              Your preset mindset library (JSON seeds) will stay completely
              safe.
            </p>

            {resetError && (
              <p className="mt-3 text-[12.5px] text-[#f8a59e]">{resetError}</p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#443629] bg-[#30261e] hover:bg-[#3b2f25] text-[12.5px] font-medium text-[#e5d4be] cursor-pointer"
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
