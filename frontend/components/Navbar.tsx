"use client";

import { PageMode } from "@/lib/types";

interface NavbarProps {
  activePage: PageMode;
  onSelectPage: (page: PageMode) => void;
}

export function Navbar({ activePage, onSelectPage }: NavbarProps) {
  return (
    <header className="relative z-20 w-full px-6 sm:px-12 lg:px-16 pt-5 pb-2">
      <div className="w-full grid grid-cols-3 items-center">
        {/* Left: Bigger Typographic Brand (no dot, no icon) */}
        <button
          type="button"
          onClick={() => onSelectPage("home")}
          className="text-left cursor-pointer group justify-self-start"
        >
          <span className="block font-[family-name:var(--font-display)] text-[34px] sm:text-[42px] font-bold leading-[0.95] tracking-[-0.045em] text-[#181715]">
            Curion
          </span>
          <span className="block mt-1 text-[11px] sm:text-[12px] font-medium tracking-[0.02em] text-[#6e675e]">
            Stay curious forever
          </span>
        </button>

        {/* Center: Larger Home & Curiosity Studio links */}
        <nav className="flex items-center justify-center gap-8 sm:gap-12">
          <button
            type="button"
            onClick={() => onSelectPage("home")}
            className={`text-[15px] sm:text-[17px] tracking-tight transition-colors cursor-pointer pb-1 whitespace-nowrap ${
              activePage === "home"
                ? "text-[#181715] font-semibold border-b-2 border-[#181715]"
                : "text-[#5c564e] font-medium hover:text-[#181715]"
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onSelectPage("studio")}
            className={`text-[15px] sm:text-[17px] tracking-tight transition-colors cursor-pointer pb-1 whitespace-nowrap ${
              activePage === "studio"
                ? "text-[#181715] font-semibold border-b-2 border-[#181715]"
                : "text-[#5c564e] font-medium hover:text-[#181715]"
            }`}
          >
            Curiosity Studio
          </button>
        </nav>

        {/* Right spacer to keep nav dead-center */}
        <div />
      </div>
    </header>
  );
}
