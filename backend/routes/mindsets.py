from fastapi import APIRouter

from config import load_settings
from relate_client import get_relate_store
from schemas import (
    GraphResponse,
    MindsetOut,
    OnboardingConfirmRequest,
    OnboardingRecommendResponse,
    OnboardingRequest,
    OnboardingStatusResponse,
)
from services.onboarding import (
    confirm_onboarding_selection,
    recommend_mindsets_for_goal,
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
