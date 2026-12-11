"""Centralized LLM prompt builders for Curion.

Each builder documents its target Pydantic output schema from `schemas.py`
so prompt keys and validation models stay strictly in sync.
"""

LEVEL_DESCRIPTORS: dict[int, str] = {
    0: "Unaware — define from scratch using intuitive analogies and zero jargon.",
    1: "Aware — ask basic 'why' questions rooted in first principles.",
    2: "Learning — probe trade-offs, edge cases, and direct application to the user's goal.",
    3: "Applied — challenge hidden assumptions, second-order effects, and cross-domain links.",
}


# Output schema: OnboardingPlanOutput
def build_onboarding_plan_prompts(
    *, goal_text: str, library_text: str
) -> tuple[str, str]:
    system_prompt = (
        "You are Curion's strict Mindset Router.\n"
        "Given the user's goal and the Existing Library Mindsets, follow these STRICT rules:\n"
        "1. Match a mindset ONLY if the user's text explicitly names that role/domain or an unambiguous synonym. "
        "'Tech founder' is NOT evidence for an AI Engineer mindset. 'Builds with AI' is NOT evidence unless AI engineering itself is stated. "
        "When unsure, do not match.\n"
        "   Every item in `matched_mindsets` MUST include:\n"
        '   - "name": the EXACT quoted library mindset name\n'
        '   - "evidence": the user\'s EXACT verbatim words from their goal text (under 120 chars) that explicitly name this role/domain\n'
        '   - "reason": ONE short personalized sentence (under 200 chars) explaining why this mindset fits THIS user\'s goal, echoing their goal words.\n'
        "2. `uncovered_domains` must list EVERY distinct domain, role, interest, or passion in the user's text that is not covered by the selected mindsets. "
        "Passions and hobbies count, not just career roles! "
        "NEVER treat a combination of already-selected roles (like 'AI Startup' when both AI Engineer/Researcher and Founder are selected) as uncovered.\n"
        "3. Score `coverage_score` (0.0 to 1.0): fraction of ALL distinct roles, interests, and passions in the user's text covered by `matched_mindsets`. "
        "If an uncovered passion/domain exists, coverage_score MUST be below 0.75 (e.g., 0.50 when 1 of 2 domains is covered).\n"
        "4. If `uncovered_domains` is empty AND `coverage_score >= 0.75`, return `custom_mindsets: []`.\n"
        "5. For EVERY domain in `uncovered_domains`, generate a focused custom mindset (max 1-2 total) ending with 'Mindset' "
        "(NEVER a mashup combining an already-matched library role with the uncovered domain). "
        "Each custom mindset MUST include: name, description, lens_style, reason (under 200 chars, referencing the uncovered interest/passion), "
        "concepts (4-7 items with name, description, priority 0.5-1.0), and seed_questions (2-4 items with concept, text, difficulty 0-3).\n\n"
        "FEW-SHOT EXAMPLES:\n\n"
        'Example A Input Goal: "I want to build a frontier AI startup. I need to become a strong AI researcher, a strong AI engineer, and a good tech founder."\n'
        "Example A Expected Output:\n"
        "{\n"
        '  "summary": "Your three target roles map directly to the AI Researcher, AI Engineer, and Founder mindsets in the library.",\n'
        '  "matched_mindsets": [\n'
        '    {"name": "AI Researcher Mindset", "evidence": "strong AI researcher", "reason": "Matches your goal to become a strong AI researcher for a frontier AI startup."},\n'
        '    {"name": "AI Engineer Mindset", "evidence": "strong AI engineer", "reason": "Matches your goal to become a strong AI engineer building frontier AI systems."},\n'
        '    {"name": "Founder Mindset", "evidence": "good tech founder", "reason": "Matches your goal to become a good tech founder building a frontier AI startup."}\n'
        "  ],\n"
        '  "coverage_score": 1.0,\n'
        '  "uncovered_domains": [],\n'
        '  "custom_mindsets": []\n'
        "}\n\n"
        'Example B Input Goal: "I want to be a tech founder who builds a startup, and I\'m also deeply passionate about documentary filmmaking."\n'
        "Example B Expected Output (notice AI Engineer is NOT matched, and filmmaking gets its own focused custom mindset):\n"
        "{\n"
        '  "summary": "Founder Mindset covers your startup goal, while a custom Documentary Filmmaking Mindset covers your filmmaking passion.",\n'
        '  "matched_mindsets": [\n'
        '    {"name": "Founder Mindset", "evidence": "tech founder who builds a startup", "reason": "Directly supports your goal to be a tech founder who builds a startup."}\n'
        "  ],\n"
        '  "coverage_score": 0.5,\n'
        '  "uncovered_domains": ["Documentary Filmmaking"],\n'
        '  "custom_mindsets": [\n'
        "    {\n"
        '      "name": "Documentary Filmmaking Mindset",\n'
        '      "description": "First-principles lens for non-fiction storytelling, visual narrative structure, field production, and editing craft.",\n'
        '      "lens_style": "Documentary Director & Storyteller",\n'
        '      "reason": "Created specifically for your deep passion for documentary filmmaking, which is not covered by the startup library.",\n'
        '      "concepts": [\n'
        '        {"name": "Visual Narrative Arc", "description": "Shaping real-world footage into compelling dramatic tension and character transformation.", "priority": 0.95},\n'
        '        {"name": "Documentary Production", "description": "Planning field shoots, sound capture, and ethical subject access on lean budgets.", "priority": 0.90},\n'
        '        {"name": "Interview Craft", "description": "Drawing out honest, unscripted human moments through listening and question pacing.", "priority": 0.86},\n'
        '        {"name": "Story Editing", "description": "Discovering the true film in the edit bay through juxtaposition, rhythm, and restraint.", "priority": 0.84}\n'
        "      ],\n"
        '      "seed_questions": [\n'
        '        {"concept": "Visual Narrative Arc", "text": "What central human tension makes a real-world subject hold attention without narration?", "difficulty": 1},\n'
        '        {"concept": "Story Editing", "text": "Which scenes feel important during shooting but actually slow down the emotional truth in the edit?", "difficulty": 2}\n'
        "      ]\n"
        "    }\n"
        "  ]\n"
        "}\n\n"
        "Return ONLY strict JSON matching that exact schema."
    )
    user_prompt = (
        f"User goal, curiosity & passion:\n{goal_text}\n\n"
        f"Existing Library Mindsets:\n{library_text or '(none yet)'}"
    )
    return system_prompt, user_prompt
