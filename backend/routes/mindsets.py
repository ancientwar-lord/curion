from fastapi import APIRouter

from config import load_settings
from relate_client import get_relate_store
from schemas import (
    ArticleAnalyzeRequest,
    ArticleAnalyzeResponse,
    CalibrateRequest,
    CalibrateResponse,
    DecisionRequest,
    DecisionResponseOut,
    GapItemOut,
    GraphResponse,
    LearningSaveRequest,
    LearningSaveResponse,
    MarkHelpedRequest,
    MindsetOut,
    OnboardingConfirmRequest,
    OnboardingRecommendResponse,
    OnboardingRequest,
    OnboardingStatusResponse,
)
from services.advisor import advise_on_decision, compute_goal_gaps
from services.onboarding import (
    confirm_onboarding_selection,
    recommend_mindsets_for_goal,
)
from services.studio import (
    analyze_article_for_studio,
    save_learning_for_studio,
)

router = APIRouter(tags=["mindsets"])


@router.get("/mindsets", response_model=list[MindsetOut])
def get_mindsets() -> list[MindsetOut]:
    settings = load_settings()
    store = get_relate_store(settings)
    return store.list_mindsets()


@router.get("/onboarding/status", response_model=OnboardingStatusResponse)
def get_onboarding_status() -> OnboardingStatusResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    onboarded, goal_text, selected = store.get_onboarding_status()
    return OnboardingStatusResponse(
        onboarded=onboarded,
        goal_text=goal_text,
        selected_mindsets=selected,
    )


@router.post("/onboarding/recommend", response_model=OnboardingRecommendResponse)
def post_onboarding_recommend(
    payload: OnboardingRequest,
) -> OnboardingRecommendResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    return recommend_mindsets_for_goal(payload, store=store, settings=settings)


@router.post("/onboarding/confirm", response_model=OnboardingStatusResponse)
def post_onboarding_confirm(
    payload: OnboardingConfirmRequest,
) -> OnboardingStatusResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    return confirm_onboarding_selection(payload, store=store)


@router.post("/reset")
def post_reset_user_space() -> dict[str, str | int]:
    settings = load_settings()
    store = get_relate_store(settings)
    kept = store.reset_user_space()
    return {"status": "reset", "preset_mindsets_kept": kept}


@router.get("/graph", response_model=GraphResponse)
def get_graph() -> GraphResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    return store.get_full_graph()


@router.get("/advisor/gaps", response_model=list[GapItemOut])
def get_advisor_gaps() -> list[GapItemOut]:
    settings = load_settings()
    store = get_relate_store(settings)
    return compute_goal_gaps(store)


@router.post("/decisions", response_model=DecisionResponseOut)
def post_decision_query(payload: DecisionRequest) -> DecisionResponseOut:
    settings = load_settings()
    store = get_relate_store(settings)
    return advise_on_decision(payload.text, store=store, settings=settings)


@router.post("/decisions/{decision_id}/helped")
def post_decision_helped(
    decision_id: str, payload: MarkHelpedRequest
) -> dict[str, bool | str]:
    return {"ok": True, "decision_id": decision_id, "learning_id": payload.learning_id}


@router.post("/articles", response_model=ArticleAnalyzeResponse)
def post_analyze_article(payload: ArticleAnalyzeRequest) -> ArticleAnalyzeResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    return analyze_article_for_studio(payload, store=store, settings=settings)


@router.post("/learnings", response_model=LearningSaveResponse)
def post_save_learning(payload: LearningSaveRequest) -> LearningSaveResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    return save_learning_for_studio(payload, store=store, settings=settings)


@router.post("/calibrate", response_model=CalibrateResponse)
def post_calibrate_concept(payload: CalibrateRequest) -> CalibrateResponse:
    settings = load_settings()
    store = get_relate_store(settings)
    new_level = store.calibrate_concept_level(payload.concept, payload.delta)
    return CalibrateResponse(concept=payload.concept, new_level=new_level)
