from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from config import Settings
from logger import get_logger
from relate_client import RelateStore
from schemas import (
    DecisionResponseOut,
    DecisionSynthesisLLMOutput,
    GapItemOut,
    GraphNodeOut,
    PastLearningMatchOut,
)
from services.llm import generate_structured_json

logger = get_logger("advisor")

_STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "your", "have", "should",
    "would", "could", "what", "when", "where", "which", "about", "into", "kya",
    "karoon", "ya", "pehle", "karke", "mera", "mere", "kaise", "hai", "hain",
}


def _tokenize(text: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-zA-Z0-9]+", text.lower())
        if len(tok) >= 3 and tok not in _STOPWORDS
    }


def _overlap_score(query_tokens: set[str], target_text: str) -> float:
    if not query_tokens:
        return 0.0
    target_tokens = _tokenize(target_text)
    if not target_tokens:
        return 0.0
    hits = len(query_tokens & target_tokens)
    # Also reward substring matches for multi-word concept names
    partial = sum(
        0.5
        for qt in query_tokens
        if any(qt in tt or tt in qt for tt in target_tokens) and qt not in target_tokens
    )
    return hits + partial


def compute_goal_gaps(store: RelateStore) -> list[GapItemOut]:
    """Compare user's goal & active mindsets with their current graph mastery to surface gaps."""
    onboarded, goal_text, selected_mindsets = store.get_onboarding_status()
    graph = store.get_full_graph()

    node_by_id: dict[str, GraphNodeOut] = {n.id: n for n in graph.nodes}
    neighbors: dict[str, list[GraphNodeOut]] = {n.id: [] for n in graph.nodes}
    for link in graph.links:
        if link.source in node_by_id and link.target in node_by_id:
            neighbors[link.source].append(node_by_id[link.target])
            neighbors[link.target].append(node_by_id[link.source])

    goal_tokens = _tokenize(goal_text or "")
    selected_names = {m.name.lower() for m in selected_mindsets}

    concept_nodes = [n for n in graph.nodes if n.type == "Concept"]
    scored_gaps: list[tuple[float, GapItemOut]] = []

    for c in concept_nodes:
        lvl = c.level if c.level is not None else 0
        linked = neighbors.get(c.id, [])
        has_learning = any(n.type == "Learning" for n in linked)
        linked_questions = [n for n in linked if n.type == "Question"]
        linked_mindsets = [n for n in linked if n.type == "Mindset"]

        # Only treat low-mastery or unlearned concepts as gaps
        if lvl >= 3 and has_learning:
            continue

        in_selected = any(m.label.lower() in selected_names for m in linked_mindsets)
        goal_match = _overlap_score(
            goal_tokens, f"{c.label} {c.description or ''}"
        )
        weight = c.interest_weight or 1.4

        raw_priority = 0.45
        if in_selected:
            raw_priority += 0.18
        if not has_learning:
            raw_priority += 0.15
        if lvl == 0:
            raw_priority += 0.12
        elif lvl == 1:
            raw_priority += 0.06
        raw_priority += min(0.15, goal_match * 0.05) + min(0.08, (weight - 1.0) * 0.03)
        priority = round(min(0.98, max(0.35, raw_priority)), 2)

        starter_q = (
            linked_questions[0].label
            if linked_questions
            else f"What first-principles trade-off defines {c.label} in your current context?"
        )

        if goal_text:
            why_now = (
                f"Directly supports your goal ({goal_text[:72]}{'…' if len(goal_text) > 72 else ''}) — "
                f"currently at Level {lvl}/3 with {'no written learnings yet' if not has_learning else 'room to deepen'}."
            )
        else:
            why_now = (
                f"Currently at Level {lvl}/3 in your Curiosity Graph with "
                f"{'no written learnings yet' if not has_learning else 'limited depth'}."
            )

        item = GapItemOut(
            gap=c.label,
            description=c.description or f"Core concept under your active lens.",
            priority=priority,
            current_level=lvl,
            why_now=why_now,
            starter_question=starter_q,
        )
        scored_gaps.append((priority + (0.2 if in_selected else 0.0), item))

    scored_gaps.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored_gaps[:5]]


def advise_on_decision(
    decision_text: str,
    *,
    store: RelateStore,
    settings: Settings,
) -> DecisionResponseOut:
    """Search the user's Relate graph for relevant concepts & past learnings and synthesize advice."""
    _, goal_text, _ = store.get_onboarding_status()
    graph = store.get_full_graph()
    query_tokens = _tokenize(decision_text)

    node_by_id: dict[str, GraphNodeOut] = {n.id: n for n in graph.nodes}
    neighbors: dict[str, list[GraphNodeOut]] = {n.id: [] for n in graph.nodes}
    for link in graph.links:
        if link.source in node_by_id and link.target in node_by_id:
            neighbors[link.source].append(node_by_id[link.target])
            neighbors[link.target].append(node_by_id[link.source])

    # Rank concepts by relevance to the decision question
    concept_nodes = [n for n in graph.nodes if n.type == "Concept"]
    ranked_concepts = sorted(
        concept_nodes,
        key=lambda c: (
            _overlap_score(query_tokens, f"{c.label} {c.description or ''}"),
            c.interest_weight or 1.0,
        ),
        reverse=True,
    )
    top_concepts = [
        c
        for c in ranked_concepts
        if _overlap_score(query_tokens, f"{c.label} {c.description or ''}") > 0
    ][:5]
    if not top_concepts:
        top_concepts = ranked_concepts[:4]

    # Collect Learning nodes (prioritizing those matching the decision or top concepts)
    top_concept_ids = {c.id for c in top_concepts}
    learning_nodes = [n for n in graph.nodes if n.type == "Learning"]
    scored_learnings: list[tuple[float, PastLearningMatchOut]] = []
    today_label = datetime.now(timezone.utc).strftime("%b %d")

    for ln in learning_nodes:
        linked = neighbors.get(ln.id, [])
        linked_concepts = [n for n in linked if n.type == "Concept"]
        linked_questions = [n for n in linked if n.type == "Question"]
        linked_articles = [n for n in linked if n.type == "Article"]

        concept_label = linked_concepts[0].label if linked_concepts else "General"
        question_label = (
            linked_questions[0].label
            if linked_questions
            else f"First-principles reflection on {concept_label}"
        )
        article_label = linked_articles[0].label if linked_articles else None

        score = _overlap_score(
            query_tokens, f"{ln.label} {concept_label} {question_label}"
        )
        if any(c.id in top_concept_ids for c in linked_concepts):
            score += 1.5

        match = PastLearningMatchOut(
            id=ln.id,
            your_learning=ln.label,
            the_question=question_label,
            it_came_from=article_label,
            concept=concept_label,
            when=today_label,
            helped=False,
        )
        scored_learnings.append((score, match))

    scored_learnings.sort(key=lambda pair: pair[0], reverse=True)
    matches = [m for _, m in scored_learnings[:4]]

    extracted_names = [c.label for c in top_concepts]
    decision_id = f"dec_{uuid.uuid4().hex[:10]}"

    # Synthesize grounded advice using LLM (with safe fallback)
    used_fallback = False
    try:
        concept_context = "\n".join(
            f"- {c.label} (Level {c.level or 0}/3): {c.description or ''}"
            for c in top_concepts
        )
        learning_context = (
            "\n".join(
                f"- [{m.concept}] \"{m.your_learning}\" (from Q: {m.the_question})"
                for m in matches
            )
            if matches
            else "(No written learnings stored yet for these concepts.)"
        )
        system_prompt = (
            "You are Curion, a first-principles curiosity & decision advisor. "
            "Respond in the same language/style as the user (if Hinglish, reply naturally in crisp Hinglish; if English, reply in crisp English). "
            "Ground your synthesis strictly in the user's goal, their knowledge graph concepts, and their own past learnings. "
            "Keep the synthesis concise (3-4 sentences), actionable, and point out any knowledge gap if relevant. "
            "Return valid JSON matching the schema."
        )
        user_prompt = (
            f"User Goal: {goal_text or 'Not specified yet'}\n"
            f"Decision / Stuck Point: {decision_text}\n\n"
            f"Relevant Graph Concepts:\n{concept_context or '(none)'}\n\n"
            f"User's Past Learnings:\n{learning_context}"
        )
        llm_out = generate_structured_json(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_model=DecisionSynthesisLLMOutput,
            settings=settings,
        )
        synthesis = llm_out.synthesis.strip()
        if llm_out.extracted_concepts:
            extracted_names = llm_out.extracted_concepts[:5]
    except Exception as exc:
        logger.warning("Decision advisor LLM fallback triggered: %s", exc)
        used_fallback = True
        if matches:
            synthesis = (
                f"Based on {len(matches)} past learning(s) in your Curiosity Graph "
                f"(especially around {', '.join(extracted_names[:3])}), revisit your own reasoning below "
                f"and validate the highest-risk assumption before committing."
            )
        else:
            synthesis = (
                f"Your Curiosity Graph links this decision to {', '.join(extracted_names[:3]) or 'your core mindset concepts'}. "
                f"You haven't written learnings on these concepts yet — write 1-2 first-principles learnings in Curiosity Studio to sharpen this call."
            )

    return DecisionResponseOut(
        decision_id=decision_id,
        extracted_concepts=extracted_names,
        synthesis=synthesis,
        matches=matches,
        used_fallback=used_fallback,
    )
