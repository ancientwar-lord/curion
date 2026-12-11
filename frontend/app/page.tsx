"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Mindset,
  GapItem,
  GraphPayload,
  PageMode,
  StudioSection,
} from "@/lib/types";
import {
  EMPTY_GRAPH,
  fetchGaps,
  fetchGraph,
  fetchMindsets,
  fetchOnboardingStatus,
} from "@/lib/api";
import { HomeHero } from "@/components/HomeHero";
import { OnboardingFlow } from "@/components/OnboardingFlow";
import { StudioSidebar } from "@/components/StudioSidebar";
import { StudioWorkspaceView } from "@/components/StudioWorkspaceView";
import { AdvisorView } from "@/components/AdvisorView";
import { GraphAdvisorHub } from "@/components/GraphAdvisorHub";

export default function CurionAppPage() {
  const [page, setPage] = useState<PageMode>("home");
  const [studioSection, setStudioSection] = useState<StudioSection>("studio");
  const [isOnboarded, setIsOnboarded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [savedGoal, setSavedGoal] = useState("");
  const [mindsets, setMindsets] = useState<Mindset[]>([]);
  const [activeLens, setActiveLens] = useState<string>("");
  const [graph, setGraph] = useState<GraphPayload>(EMPTY_GRAPH);
  const [gaps, setGaps] = useState<GapItem[]>([]);

  const refreshData = useCallback(async () => {
    const [status, g, ms, gapItems] = await Promise.all([
      fetchOnboardingStatus(),
      fetchGraph(),
      fetchMindsets(),
      fetchGaps(),
    ]);
    setGraph(g);
    setGaps(gapItems);

    if (status.onboarded && status.selected_mindsets.length > 0) {
      setIsOnboarded(true);
      setSavedGoal(status.goal_text || "");
      setMindsets(status.selected_mindsets);
      setActiveLens((prev) => prev || status.selected_mindsets[0].name);
    } else {
      setIsOnboarded(false);
      setMindsets(ms);
      if (ms.length > 0) {
        setActiveLens((prev) => prev || ms[0].name);
      }
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleEnterStudio = () => {
    setPage("studio");
    setStudioSection("studio");
    if (!isOnboarded) {
      setShowOnboarding(true);
    }
  };

  if (page === "home") {
    return <HomeHero onOpenStudio={handleEnterStudio} />;
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#fdfbf7] text-[#181715]">
      <StudioSidebar
        activeSection={studioSection}
        onSelectSection={setStudioSection}
        onGoHome={() => setPage("home")}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onResetComplete={() => {
          setSavedGoal("");
          setIsOnboarded(false);
          setActiveLens("");
          setShowOnboarding(true);
          refreshData();
        }}
      />

      <main className="flex-1 flex flex-col min-w-0 min-h-screen md:h-screen md:overflow-hidden">
        {studioSection === "advisor" ? (
          <AdvisorView
            savedGoal={savedGoal}
            gaps={gaps}
            onExploreInStudio={() => setStudioSection("studio")}
            onOpenOnboarding={() => setShowOnboarding(true)}
          />
        ) : studioSection === "studio" ? (
          <StudioWorkspaceView
            mindsets={mindsets}
            activeLens={activeLens}
            onSelectLens={setActiveLens}
            graph={graph}
            onGraphMutated={refreshData}
            onOpenFullGraph={() => setStudioSection("graph")}
          />
        ) : (
          <GraphAdvisorHub
            graph={graph}
            onRefresh={refreshData}
            onExploreInStudio={() => setStudioSection("studio")}
          />
        )}
      </main>

      {showOnboarding && (
        <OnboardingFlow
          initialGoal={savedGoal}
          canClose={isOnboarded}
          onDismiss={() => {
            setShowOnboarding(false);
            if (!isOnboarded) {
              setPage("home");
            }
          }}
          onComplete={(goalText, selectedMindsets) => {
            setSavedGoal(goalText);
            setIsOnboarded(true);
            setShowOnboarding(false);
            if (selectedMindsets.length > 0) {
              setMindsets(selectedMindsets);
              setActiveLens(selectedMindsets[0].name);
            }
            refreshData();
          }}
        />
      )}
    </div>
  );
}
