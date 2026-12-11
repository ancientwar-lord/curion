import re

from config import Settings
from exceptions import InvalidRequestError
from logger import get_logger
from prompts import build_onboarding_plan_prompts
from relate_client import RelateStore
from schemas import (
    GeneratedMindsetOutput,
    MindsetOut,
    MindsetSeed,
    OnboardingConfirmRequest,
    OnboardingPlanOutput,
    OnboardingRecommendResponse,
    OnboardingRequest,
    OnboardingStatusResponse,
    RecommendedMindsetOut,
)
from services.llm import generate_structured_json

logger = get_logger("onboarding")

COVERAGE_SUFFICIENT_THRESHOLD = 0.75

_STOP_WORDS = frozenset(
    {
        "brain",
        "mindset",
        "lens",
        "thinker",
        "visionary",
        "builder",
        "explorer",
        "strategist",
        "specialist",
        "expert",
        "the",
        "and",
        "for",
        "of",
        "in",
        "to",
        "a",
    }
)


def _normalize_text(text: str) -> str:
    """Lowercase, strip punctuation, and collapse whitespace for substring evidence checks."""
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", text.lower())
    return " ".join(cleaned.split())


def _has_textual_evidence(evidence: str, goal_text: str) -> bool:
    norm_evidence = _normalize_text(evidence)
    norm_goal = _normalize_text(goal_text)
    if not norm_evidence:
        return False
    return norm_evidence in norm_goal


def _domain_tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {w for w in words if len(w) >= 2 and w not in _STOP_WORDS}


def _trim_reason(reason: str, limit: int = 200) -> str:
    cleaned = " ".join(reason.split()).strip()
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 1].rstrip(" ,;:") + "…"


def _is_redundant_mashup(
    custom: GeneratedMindsetOutput, matched_library: list[MindsetOut]
) -> bool:
    """Deterministically reject custom mindsets that just recombine already-matched library mindsets."""
    if not matched_library:
        return False

    matched_corpus = set()
    for m in matched_library:
        matched_corpus |= _domain_tokens(m.name)
        matched_corpus |= _domain_tokens(m.lens_style)
        matched_corpus |= _domain_tokens(m.description)
        for c in m.top_concepts:
            matched_corpus |= _domain_tokens(c)

    custom_name_tokens = _domain_tokens(custom.name)
    if custom_name_tokens and custom_name_tokens.issubset(matched_corpus):
        return True

    overlap = len(custom_name_tokens & matched_corpus)
    if custom_name_tokens and (overlap / len(custom_name_tokens)) >= 0.6:
        return True

    return False


def recommend_mindsets_for_goal(
    req: OnboardingRequest,
    store: RelateStore,
    settings: Settings,
) -> OnboardingRecommendResponse:
    existing = store.list_mindsets()
    existing_by_name = {m.name: m for m in existing}
    existing_lower = {m.name.lower(): m.name for m in existing}

    library_text = "\n".join(
        f'- "{m.name}" ({m.lens_style}): {m.description} | concepts: {", ".join(m.top_concepts)}'
        for m in existing
    )

    system_prompt, user_prompt = build_onboarding_plan_prompts(
        goal_text=req.goal_text,
        library_text=library_text,
    )
    plan = generate_structured_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        response_model=OnboardingPlanOutput,
        settings=settings,
        temperature=0.0,
    )

    recommended: list[RecommendedMindsetOut] = []
    matched_objects: list[MindsetOut] = []
    seen_names: set[str] = set()

    # 1. Resolve matched library mindsets with deterministic textual evidence guard
    proposed_matches = len(plan.matched_mindsets)
    dropped_matches = 0
    for item in plan.matched_mindsets:
        cleaned = item.name.split("(")[0].strip()
        resolved = existing_lower.get(cleaned.lower())
        if not resolved or resolved in seen_names:
            continue

        if not _has_textual_evidence(item.evidence, req.goal_text):
            dropped_matches += 1
            logger.info(
                "Match rejected: no textual evidence | name=%s | evidence=%r",
                resolved,
                item.evidence,
            )
            continue

        m = existing_by_name[resolved]
        matched_objects.append(m)
        recommended.append(
            RecommendedMindsetOut(
                name=m.name,
                description=m.description,
                lens_style=m.lens_style,
                is_preset=m.is_preset,
                top_concepts=m.top_concepts,
                source="library",
                fit_reason=_trim_reason(item.reason),
                evidence=item.evidence.strip(),
                selected_by_default=True,
                draft_seed=None,
            )
        )
        seen_names.add(resolved)

    # Adjust coverage_score so dropped matches never inflate coverage
    if proposed_matches > 0 and dropped_matches > 0:
        kept_ratio = len(matched_objects) / proposed_matches
        effective_coverage = round(plan.coverage_score * kept_ratio, 3)
    else:
        effective_coverage = plan.coverage_score

    # 2. Deterministic Gate: allow custom mindsets when any uncovered domain exists OR coverage is low
    allow_custom = (
        not matched_objects
        or len(plan.uncovered_domains) > 0
        or effective_coverage < COVERAGE_SUFFICIENT_THRESHOLD
    )

    if allow_custom:
        for custom in plan.custom_mindsets:
            if custom.name.lower() in existing_lower:
                continue
            if _is_redundant_mashup(custom, matched_objects):
                logger.info(
                    "Deterministically rejected redundant custom mindset | name=%s",
                    custom.name,
                )
                continue

            seed = MindsetSeed(
                name=custom.name,
                description=custom.description,
                lens_style=custom.lens_style,
                is_preset=False,
                concepts=custom.concepts,
                seed_questions=custom.seed_questions,
            )
            recommended.append(
                RecommendedMindsetOut(
                    name=seed.name,
                    description=seed.description,
                    lens_style=seed.lens_style,
                    is_preset=False,
                    top_concepts=[c.name for c in seed.concepts],
                    source="generated",
                    fit_reason=_trim_reason(custom.reason),
                    evidence=None,
                    selected_by_default=True,
                    draft_seed=seed,
                )
            )
            seen_names.add(seed.name)
    elif plan.custom_mindsets:
        logger.info(
            "Coverage gate skipped %d custom mindset(s) | effective_coverage=%.2f | uncovered=%s",
            len(plan.custom_mindsets),
            effective_coverage,
            plan.uncovered_domains,
        )

    # Safety net: if nothing matched or generated, surface first library preset
    if not recommended and existing:
        first = existing[0]
        recommended.append(
            RecommendedMindsetOut(
                name=first.name,
                description=first.description,
                lens_style=first.lens_style,
                is_preset=first.is_preset,
                top_concepts=first.top_concepts,
                source="library",
                fit_reason=_trim_reason(
                    f"Starting lens selected as a foundation for your goal: {req.goal_text[:120]}"
                ),
                evidence=None,
                selected_by_default=True,
                draft_seed=None,
            )
        )

    logger.info(
        "Onboarding recommendations ready | total=%d | library=%d | generated_drafts=%d | dropped=%d | effective_coverage=%.2f",
        len(recommended),
        sum(1 for r in recommended if r.source == "library"),
        sum(1 for r in recommended if r.source == "generated"),
        dropped_matches,
        effective_coverage,
    )
    return OnboardingRecommendResponse(
        goal_text=req.goal_text,
        summary=plan.summary,
        recommended_mindsets=recommended,
    )


def confirm_onboarding_selection(
    req: OnboardingConfirmRequest,
    store: RelateStore,
) -> OnboardingStatusResponse:
    # Persist ONLY custom mindsets that the user explicitly kept selected!
    selected_set = set(req.selected_mindsets)
    for draft in req.custom_mindsets:
        if draft.name in selected_set:
            store.import_mindset(draft)

    available = {m.name for m in store.list_mindsets()}
    valid_names = [n for n in req.selected_mindsets if n in available]
    if not valid_names:
        raise InvalidRequestError("Select at least one valid mindset to continue.")

    selected = store.confirm_user_mindsets(
        goal_text=req.goal_text,
        selected_mindset_names=valid_names,
        user_name=req.user_name,
    )
    return OnboardingStatusResponse(
        onboarded=True,
        goal_text=req.goal_text,
        selected_mindsets=selected,
    )
