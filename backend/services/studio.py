from __future__ import annotations

import uuid

from config import Settings
from logger import get_logger
from relate_client import RelateStore
from schemas import (
    ArticleAnalyzeLLMOutput,
    ArticleAnalyzeRequest,
    ArticleAnalyzeResponse,
    LearningEvalLLMOutput,
    LearningSaveRequest,
    LearningSaveResponse,
    QuestionItemOut,
)
from services.llm import generate_structured_json

logger = get_logger("studio")


def analyze_article_for_studio(
    payload: ArticleAnalyzeRequest,
    *,
    store: RelateStore,
    settings: Settings,
) -> ArticleAnalyzeResponse:
    """Structure pasted article into clean Markdown, extract concepts, and generate first-principles questions."""
    system_prompt = (
        "You are Curion, a first-principles curiosity engine. "
        "Given an article or notes and an active thinking lens, return valid JSON with:\n"
        "1. `structured_markdown`: Clean, well-structured Markdown summarizing the pasted text "
        "(use `## Core Idea`, `### Key Takeaways` with concise bullets, and `### First-Principles Breakdown` tailored to the lens).\n"
        "2. `concepts`: 3 to 5 concise concept names (2-4 words each) extracted from the text.\n"
        "3. `questions`: 2 to 3 sharp first-principles Socratic questions (each mapped to one of the extracted concepts, difficulty 1-3)."
    )
    user_prompt = (
        f"Active Lens: {payload.lens}\n"
        f"Title: {payload.title}\n\n"
        f"Source Text:\n{payload.content[:12000]}"
    )

    try:
        llm_out = generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_model=ArticleAnalyzeLLMOutput,
            settings=settings,
        )
        concepts = [c.strip() for c in llm_out.concepts if c.strip()][:5]
        if not concepts:
            concepts = [payload.lens or "First Principles"]

        questions: list[QuestionItemOut] = []
        for q in llm_out.questions[:3]:
            questions.append(
                QuestionItemOut(
                    id=f"q-{uuid.uuid4().hex[:10]}",
                    text=q.text.strip(),
                    concept=q.concept.strip() or concepts[0],
                    kind="article",
                    difficulty=max(0, min(3, int(q.difficulty))),
                )
            )
        structured_md = llm_out.structured_markdown.strip()
    except Exception as exc:
        logger.warning("Article analyze LLM fallback triggered: %s", exc)
        concepts = [payload.lens.replace(" Mindset", "").strip() or "First Principles"]
        snippet = payload.content.strip()[:600]
        structured_md = (
            f"## Core Idea\n\n{snippet}{'…' if len(payload.content.strip()) > 600 else ''}\n\n"
            f"### First-Principles Breakdown ({payload.lens})\n"
            f"- Identify the core assumption the author relies on.\n"
            f"- Test where that assumption breaks under real-world constraints."
        )
        questions = [
            QuestionItemOut(
                id=f"q-{uuid.uuid4().hex[:10]}",
                text=f"What underlying assumption in this text would break first under real-world {payload.lens} constraints?",
                concept=concepts[0],
                kind="article",
                difficulty=1,
            ),
            QuestionItemOut(
                id=f"q-{uuid.uuid4().hex[:10]}",
                text="If you had to apply one principle from this text tomorrow, what trade-off would you accept?",
                concept=concepts[0],
                kind="article",
                difficulty=2,
            ),
        ]

    # Persist into Relate graph so Live Curiosity Graph updates immediately
    try:
        store.save_article_analysis(
            title=payload.title,
            concepts=concepts,
            questions=[q.model_dump() for q in questions],
        )
    except Exception as exc:
        logger.warning("Failed to persist article to Relate graph: %s", exc)

    return ArticleAnalyzeResponse(
        structured_markdown=structured_md,
        concepts=concepts,
        questions=questions,
    )


def save_learning_for_studio(
    payload: LearningSaveRequest,
    *,
    store: RelateStore,
    settings: Settings,
) -> LearningSaveResponse:
    """Evaluate user's written learning, persist to Relate graph, and generate a deeper follow-up question."""
    learning_id = f"learn-{uuid.uuid4().hex[:10]}"
    system_prompt = (
        "You are Curion, a first-principles learning evaluator. "
        "Evaluate the user's written learning on depth (0.0 to 1.0), give a 1-sentence reason, "
        "suggest a mastery level (0 to 3), and craft 1 sharper follow-up question. Return valid JSON."
    )
    user_prompt = (
        f"Concept: {payload.concept}\n"
        f"User's Written Learning: {payload.learning_text}"
    )

    try:
        eval_out = generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_model=LearningEvalLLMOutput,
            settings=settings,
        )
        depth_score = round(max(0.1, min(1.0, float(eval_out.depth_score))), 2)
        reason = eval_out.reason.strip()
        new_level = max(0, min(3, int(eval_out.new_level)))
        followup_text = eval_out.followup_question.strip()
    except Exception as exc:
        logger.warning("Learning eval LLM fallback triggered: %s", exc)
        word_count = len(payload.learning_text.split())
        depth_score = 0.78 if word_count >= 15 else 0.62
        new_level = 2 if word_count >= 15 else 1
        reason = "Saved your first-principles reflection to your Curiosity Graph."
        followup_text = f"What edge case or counter-example could challenge your takeaway on {payload.concept}?"

    followups = [
        QuestionItemOut(
            id=f"fq-{uuid.uuid4().hex[:10]}",
            text=followup_text,
            concept=payload.concept,
            kind="followup",
            difficulty=min(3, new_level + 1),
            inspired_by=learning_id,
        )
    ]

    try:
        store.save_user_learning(
            learning_id=learning_id,
            question_id=payload.question_id,
            concept=payload.concept,
            learning_text=payload.learning_text,
            new_level=new_level,
            followups=[f.model_dump() for f in followups],
        )
    except Exception as exc:
        logger.warning("Failed to persist learning to Relate graph: %s", exc)

    return LearningSaveResponse(
        id=learning_id,
        text=payload.learning_text,
        depth_score=depth_score,
        reason=reason,
        concept=payload.concept,
        new_level=new_level,
        followups=followups,
    )
