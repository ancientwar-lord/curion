from typing import Literal

from pydantic import BaseModel, Field


# --- Mindset JSON Seed Validation Models ---
class MindsetConceptSeed(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    priority: float = Field(default=0.7, ge=0.0, le=1.0)


class MindsetQuestionSeed(BaseModel):
    concept: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)
    difficulty: int = Field(default=1, ge=0, le=3)


class MindsetSeed(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    lens_style: str = Field(..., min_length=1)
    is_preset: bool = True
    concepts: list[MindsetConceptSeed] = Field(..., min_length=1)
    seed_questions: list[MindsetQuestionSeed] = Field(default_factory=list)


# --- LLM Structured Output Models ---
class MatchedMindsetReason(BaseModel):
    name: str = Field(..., min_length=1)
    evidence: str = Field(..., min_length=2, max_length=120)
    reason: str = Field(..., min_length=1, max_length=200)


class GeneratedMindsetOutput(BaseModel):
    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    lens_style: str = Field(..., min_length=1)
    reason: str = Field(..., min_length=1, max_length=200)
    concepts: list[MindsetConceptSeed] = Field(..., min_length=3, max_length=10)
    seed_questions: list[MindsetQuestionSeed] = Field(..., min_length=2, max_length=10)


class OnboardingPlanOutput(BaseModel):
    summary: str = Field(..., min_length=1)
    matched_mindsets: list[MatchedMindsetReason] = Field(default_factory=list)
    coverage_score: float = Field(default=1.0, ge=0.0, le=1.0)
    uncovered_domains: list[str] = Field(default_factory=list)
    custom_mindsets: list[GeneratedMindsetOutput] = Field(default_factory=list)


# --- API Request / Response Models ---
class MindsetOut(BaseModel):
    name: str
    description: str
    lens_style: str
    is_preset: bool
    top_concepts: list[str] = Field(default_factory=list)


class RecommendedMindsetOut(MindsetOut):
    source: Literal["library", "generated"]
    fit_reason: str = Field(default="")
    evidence: str | None = None
    selected_by_default: bool = True
    draft_seed: MindsetSeed | None = None


class OnboardingRequest(BaseModel):
    goal_text: str = Field(..., min_length=3, max_length=1500)
    user_name: str = Field(default="Curion User", min_length=1, max_length=100)


class OnboardingRecommendResponse(BaseModel):
    goal_text: str
    summary: str
    recommended_mindsets: list[RecommendedMindsetOut]


class OnboardingConfirmRequest(BaseModel):
    goal_text: str = Field(..., min_length=3, max_length=1500)
    selected_mindsets: list[str] = Field(..., min_length=1)
    custom_mindsets: list[MindsetSeed] = Field(default_factory=list)
    user_name: str = Field(default="Curion User", min_length=1, max_length=100)


class OnboardingStatusResponse(BaseModel):
    onboarded: bool
    goal_text: str | None = None
    selected_mindsets: list[MindsetOut] = Field(default_factory=list)


class GraphNodeOut(BaseModel):
    id: str
    label: str
    type: Literal["User", "Mindset", "Concept", "Question", "Learning", "Article"]
    interest_weight: float = 1.5
    level: int | None = None
    description: str | None = None


class GraphLinkOut(BaseModel):
    source: str
    target: str
    relation: str


class GraphResponse(BaseModel):
    nodes: list[GraphNodeOut]
    links: list[GraphLinkOut]
    store_file: str
    node_count: int
    edge_count: int
