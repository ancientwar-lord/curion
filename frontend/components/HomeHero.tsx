"use client";

import { AmbientGraphCanvas } from "./AmbientGraphCanvas";
import { Navbar } from "./Navbar";

interface HomeHeroProps {
  onOpenStudio: () => void;
}

const FEATURES = [
  {
    index: "01",
    title: "Adaptive Thinking Lenses",
    desc: "Switch between Founder, AI Engineer, or custom mindsets — the same article sparks different first-principles questions.",
  },
  {
    index: "02",
    title: "User-Authored Learnings",
    desc: "Write insights in your own words. Every answer calibrates mastery and triggers deeper Socratic follow-ups.",
  },
  {
    index: "03",
    title: "Decision & Gap Advisor",
    desc: "Stuck on a decision? Surface how you reasoned before, spot gaps against your goal, and see your next step.",
  },
  {
    index: "04",
    title: "Single-File Relate Graph",
    desc: "Powered by embedded Relate by Neo4j in one portable file (data/curion.rl) — no external database server required.",
  },
];

export function HomeHero({ onOpenStudio }: HomeHeroProps) {
  return (
    <section className="relative min-h-screen lg:h-screen lg:overflow-hidden curion-ambient-bg flex flex-col justify-between">
      {/* Embedded Top Bar */}
      <Navbar
        activePage="home"
        onSelectPage={(next) => {
          if (next === "studio") onOpenStudio();
        }}
      />

      {/* Main Viewport Content */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-6 sm:px-12 lg:px-16 pt-2 pb-6 sm:pb-7">
        {/* Split Hero matching exact diagonal staggered composition */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[0.95fr_1.15fr] gap-4 lg:gap-6 items-center">
          {/* Left: Organic Curiosity Graph */}
          <div className="order-2 lg:order-1 flex items-center justify-start">
            <AmbientGraphCanvas />
          </div>

          {/* Right: Diagonal Staggered Headline + Balanced Right-Column Copy, CTA & Powered By */}
          <div className="order-1 lg:order-2 flex flex-col justify-center gap-7 lg:gap-8 py-2">
            {/* Diagonal Staggered Headline */}
            <h1 className="w-full font-[family-name:var(--font-display)] text-[48px] sm:text-[62px] xl:text-[74px] font-bold leading-[0.96] tracking-[-0.045em] text-[#181715]">
              <span className="block text-left">BUILD YOUR</span>
              <span className="block text-right mt-3 sm:mt-4">
                LIVING BRAIN
              </span>
            </h1>

            {/* Description + Button + Powered By centered cleanly under LIVING BRAIN */}
            <div className="w-full flex flex-col items-center lg:items-end">
              <div className="w-full max-w-[440px] flex flex-col items-center text-center">
                <p className="text-[14px] sm:text-[15px] leading-[1.65] text-[#45403a]">
                  Traditional AI tools hand you passive summaries. Curion turns
                  what you read into first-principles questions, personal
                  learnings, and a growing Curiosity Graph.
                </p>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="px-7 py-3 rounded-full bg-[#181715] hover:bg-[#2c2a26] text-[#fdfbf7] text-[13.5px] sm:text-[14px] font-medium tracking-tight shadow-[0_10px_24px_rgba(24,23,21,0.16)] transition-all cursor-pointer"
                  >
                    Explore Your Curiosity →
                  </button>
                </div>

                <p className="mt-4 font-[family-name:var(--font-mono)] text-[11px] sm:text-[11.5px] tracking-[0.03em] text-[#7a6b58]">
                  Powered by{" "}
                  <span className="font-semibold text-[#181715]">
                    Neo4j Relate local Graph DB
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Feature Cards */}
        <div className="pt-4 border-t border-[#e5dccf]/85">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.index}
                className="rounded-2xl bg-white/80 backdrop-blur-sm border border-[#ebe3d6] p-5 min-h-[140px] flex flex-col justify-between hover:bg-white/95 hover:border-[#e7c998] transition-all"
              >
                <div>
                  <span className="block font-[family-name:var(--font-mono)] text-[11px] font-medium text-[#b86b11]">
                    {f.index}
                  </span>
                  <h3 className="mt-2 font-[family-name:var(--font-display)] text-[15.5px] font-bold tracking-tight text-[#181715]">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-[12px] leading-[1.6] text-[#5c564e]">
                    {f.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
