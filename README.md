# Curion

A First-Principles Curiosity Engine that turns what you read into adaptive Socratic questions, user-authored learnings, and a living Curiosity Graph — built on **Relate by Neo4j**.

---

## Use case

We read articles and technical material every day, yet retain very little. Traditional AI tools hand out passive summaries that replace thinking instead of sharpening it.

**Curion** solves this by putting the user in the driver's seat:
- You set your goal and Curion matches (or generates) tailored **Mindsets** (e.g., Founder Mindset, AI Engineer Mindset, AI Researcher Mindset).
- When you paste an article, Curion extracts concepts and asks **first-principles questions** tuned to your active Mindset and current mastery level (`AT_LEVEL` `0..3`).
- **You write the learning yourself.** Every learning calibrates your mastery level, increases concept weight (`interest_weight`), and sparks deeper `INSPIRED_BY` follow-up questions.
- When you are stuck on a decision (e.g., *"Should I raise pre-seed or bootstrap my startup?"*), Curion traverses your graph to surface what you previously learned, the question that prompted it, and the reasoning lineage behind it — while comparing your goal's prioritized concepts against your current `AT_LEVEL` to expose **Knowledge Gaps**.

**Which relationships matter most:**

---

## How it uses Relate

- **Mode:** `single file` (`data/curion.rl`)
- **Why this mode:** Curion is a local-first personal thinking engine — your entire "living brain" lives in **one portable `.rl` file** running embedded in-process inside FastAPI via `relate-db` (no external Neo4j server, no Docker, no separate vector DB). Committing `data/curion.rl` directly to this repo also lets judges inspect the persistent graph immediately after cloning.
- **What the graph models:**
  - **Nodes:** `User`, `Mindset` (presets from `mindsets/*.json` + AI-generated custom mindsets), `Concept` (with `interest_weight`), `Article`, `Question` (`seed` / `article` / `followup`), `Learning` (`author: user`, `depth_score`), and `DecisionRequest`.
  - **Edges:**
    - `(:User)-[:STARTED_FROM]->(:Mindset)`
    - `(:Mindset)-[:PRIORITIZES {priority}]->(:Concept)`
    - `(:Mindset)-[:SEEDS]->(:Question)`
    - `(:User)-[:AT_LEVEL {level, updated_at}]->(:Concept)`
    - `(:Article)-[:CONTAINS]->(:Concept)`
    - `(:Question)-[:ABOUT]->(:Concept)` & `(:Question)-[:INSPIRED_BY]->(:Question)`
    - `(:Learning)-[:ANSWERS]->(:Question)` & `(:Learning)-[:DERIVED_FROM]->(:Article)`
    - `(:DecisionRequest)-[:ABOUT]->(:Concept)` & `(:Learning)-[:HELPED]->(:DecisionRequest)`
  - **Graph as Single Source of Truth:** The LLM generates structured JSON validated by Pydantic, but stores nothing — Relate is the only state.

---

## Setup and run

### Prerequisites
- **Python 3.11+** and **uv**
- **Node.js 20+** and **npm**
- **OpenAI API Key** (`OPENAI_API_KEY`)

### 1. Configure environment variables
Copy `.env.example` to `backend/.env` and add your OpenAI key:
```bash
cp .env.example backend/.env
```
Required key in `backend/.env`:
```env
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
RELATE_DB_PATH=data/curion.rl
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

### 2. Install dependencies
```bash
# Backend (FastAPI + relate-db + OpenAI)
cd backend && uv sync && cd ..

# Frontend (Next.js + react-force-graph-2d)
cd frontend && npm install && cd ..
```

### 3. Run the app (one command)
- **Windows (PowerShell):**
  ```powershell
  .\start.ps1
  ```
- **macOS / Linux:**
  ```bash
  chmod +x start.sh && ./start.sh
  ```


### 4. Reach your first result
1. Open **http://localhost:3000** and click **Explore Your Curiosity →**.
2. Describe your goal (e.g., *"I want to build a frontier AI startup as a strong AI researcher, AI engineer, and tech founder"*) → review & confirm your selected **Mindsets**.
3. Open **Curiosity Studio** to paste an article, switch lenses, write your own learnings, and view your live **Curiosity Graph** in the left sidebar.

---

## Where the data lives

- **Persistent Relate Store (single file):** [`data/curion.rl`](data/curion.rl)
- **Preset Mindset JSON Seeds:**
  - [`mindsets/founder_brain.json`](mindsets/founder_brain.json)
  - [`mindsets/ai_engineer_brain.json`](mindsets/ai_engineer_brain.json)
  - [`mindsets/ai_researcher_brain.json`](mindsets/ai_researcher_brain.json)

---
