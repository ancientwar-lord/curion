export type PageMode = "home" | "studio";
export type StudioSection = "advisor" | "studio" | "graph";

export interface Mindset {
  name: string;
  description: string;
  lens_style: string;
  is_preset: boolean;
  top_concepts: string[];
}

export interface RecommendedMindset extends Mindset {
  source: "library" | "generated";
  fit_reason: string;
  selected_by_default: boolean;
  draft_seed?: Record<string, unknown> | null;
}

export interface OnboardingRecommendResult {
  goal_text: string;
  summary: string;
  recommended_mindsets: RecommendedMindset[];
}

export interface OnboardingStatus {
  onboarded: boolean;
  goal_text?: string | null;
  selected_mindsets: Mindset[];
}

export interface QuestionItem {
  id: string;
  text: string;
  concept: string;
  kind: "seed" | "article" | "followup";
  difficulty: number; // 0..3
  inspired_by?: string;
}

export interface LearningResult {
  id: string;
  text: string;
  depth_score: number;
  reason: string;
  concept: string;
  new_level: number;
  followups: QuestionItem[];
}

export interface PastLearningMatch {
  id: string;
  your_learning: string;
  the_question: string;
  it_came_from?: string | null;
  concept: string;
  when: string;
  helped?: boolean;
}

export interface DecisionResponse {
  decision_id: string;
  extracted_concepts: string[];
  synthesis: string;
  matches: PastLearningMatch[];
  used_fallback: boolean;
}

export interface GapItem {
  gap: string;
  description: string;
  priority: number;
  current_level: number;
  why_now: string;
  starter_question: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: "User" | "Mindset" | "Concept" | "Question" | "Learning" | "Article";
  interest_weight?: number;
  level?: number; // 0..3
  description?: string;
}

export interface GraphLink {
  source: string;
  target: string;
  relation: string;
}

export interface GraphPayload {
  nodes: GraphNode[];
  links: GraphLink[];
  store_file: string;
  node_count: number;
  edge_count: number;
}
