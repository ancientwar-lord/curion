import type {
  Mindset,
  DecisionResponse,
  GapItem,
  GraphPayload,
  LearningResult,
  OnboardingRecommendResult,
  OnboardingStatus,
  QuestionItem,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export const EMPTY_GRAPH: GraphPayload = {
  store_file: "data/curion.rl",
  node_count: 0,
  edge_count: 0,
  nodes: [],
  links: [],
};

async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 60000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
      signal: controller.signal,
      ...init,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(
        "Request timed out. Check if the backend server is running and not locked."
      );
    }
    throw new Error(
      "Could not reach the backend server. Make sure FastAPI is running on port 8000."
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = String(err.detail);
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function checkBackendHealth(): Promise<{
  live: boolean;
  store?: string;
}> {
  try {
    const data = await apiRequest<{ status: string; relate_store?: string }>(
      "/health"
    );
    return { live: data.status === "ok", store: data.relate_store };
  } catch {
    return { live: false };
  }
}

export async function fetchGraph(): Promise<GraphPayload> {
  try {
    return await apiRequest<GraphPayload>("/api/graph");
  } catch {
    return EMPTY_GRAPH;
  }
}

export async function fetchMindsets(): Promise<Mindset[]> {
  try {
    return await apiRequest<Mindset[]>("/api/mindsets");
  } catch {
    return [];
  }
}

export async function fetchOnboardingStatus(): Promise<OnboardingStatus> {
  try {
    return await apiRequest<OnboardingStatus>("/api/onboarding/status");
  } catch {
    return { onboarded: false, goal_text: null, selected_mindsets: [] };
  }
}

export async function recommendOnboardingMindsets(
  goalText: string
): Promise<OnboardingRecommendResult> {
  return apiRequest<OnboardingRecommendResult>("/api/onboarding/recommend", {
    method: "POST",
    body: JSON.stringify({ goal_text: goalText }),
  });
}

export async function confirmOnboardingMindsets(
  goalText: string,
  selectedMindsets: string[],
  customMindsets: Record<string, unknown>[] = []
): Promise<OnboardingStatus> {
  return apiRequest<OnboardingStatus>("/api/onboarding/confirm", {
    method: "POST",
    body: JSON.stringify({
      goal_text: goalText,
      selected_mindsets: selectedMindsets,
      custom_mindsets: customMindsets,
    }),
  });
}

export async function analyzeArticle(
  title: string,
  content: string,
  lens: string
): Promise<{
  structured_markdown: string;
  concepts: string[];
  questions: QuestionItem[];
}> {
  return apiRequest("/api/articles", {
    method: "POST",
    body: JSON.stringify({ title, content, lens }),
  });
}

export async function saveLearning(payload: {
  question_id: string;
  concept: string;
  learning_text: string;
}): Promise<LearningResult> {
  return apiRequest("/api/learnings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function calibrateConcept(
  concept: string,
  delta: 1 | -1
): Promise<{ concept: string; new_level: number }> {
  return apiRequest("/api/calibrate", {
    method: "POST",
    body: JSON.stringify({ concept, delta }),
  });
}

export async function queryDecisionAdvisor(
  decisionText: string
): Promise<DecisionResponse> {
  return apiRequest("/api/decisions", {
    method: "POST",
    body: JSON.stringify({ text: decisionText }),
  });
}

export async function markLearningHelped(
  decisionId: string,
  learningId: string
): Promise<{ ok: boolean }> {
  return apiRequest(`/api/decisions/${encodeURIComponent(decisionId)}/helped`, {
    method: "POST",
    body: JSON.stringify({ learning_id: learningId }),
  });
}

export async function resetUserData(): Promise<{
  status: string;
  preset_mindsets_kept: number;
}> {
  return apiRequest("/api/reset", { method: "POST" });
}

export async function fetchGaps(): Promise<GapItem[]> {
  try {
    return await apiRequest<GapItem[]>("/api/advisor/gaps");
  } catch {
    return [];
  }
}
