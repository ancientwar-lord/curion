import json
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import relate

from config import Settings
from exceptions import GraphStoreError
from logger import get_logger
from schemas import (
    GraphLinkOut,
    GraphNodeOut,
    GraphResponse,
    MindsetOut,
    MindsetSeed,
)

logger = get_logger("relate_client")

DEFAULT_USER_ID = "default-user"


class RelateStore:
    """Thread-safe single-file Relate graph wrapper. All Cypher runs on one dedicated DB thread."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="relate-db")
        self._conn: Any = None
        try:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
            self._conn = self._executor.submit(relate.connect, str(self.db_path)).result()
            logger.info("Relate store opened | path=%s", self.db_path)
        except Exception as exc:
            self._executor.shutdown(wait=False)
            logger.exception("Failed to open Relate store | path=%s", self.db_path)
            raise GraphStoreError(f"Could not open Relate database: {exc}") from exc

    def _run_on_db_thread(
        self, query: str, params: dict[str, Any] | None = None, flush: bool = False
    ) -> list[dict[str, Any]]:
        cur = self._conn.execute(query, params or {})
        rows = [dict(r) for r in cur.fetchall()]
        if flush:
            self._conn.flush()
        return rows

    def _run(
        self, query: str, params: dict[str, Any] | None = None, *, flush: bool = False
    ) -> list[dict[str, Any]]:
        try:
            return self._executor.submit(
                self._run_on_db_thread, query, params, flush
            ).result()
        except Exception as exc:
            logger.exception("Cypher execution failed | err=%s", exc)
            raise GraphStoreError(f"Relate query failed: {exc}") from exc

    def close(self) -> None:
        def _close() -> None:
            if self._conn is not None:
                self._conn.flush()
                self._conn.close()
                self._conn = None

        try:
            self._executor.submit(_close).result()
            logger.info("Relate store closed | path=%s", self.db_path)
        except Exception:
            logger.warning("Error while closing Relate store")
        finally:
            self._executor.shutdown(wait=True)

    # --- Seeding & Mindsets ---
    def import_mindset(self, seed: MindsetSeed) -> MindsetOut:
        now = datetime.now(UTC).isoformat()
        self._run(
            """
            MERGE (m:Mindset {name: $name})
            SET m.description = $description,
                m.lens_style = $lens_style,
                m.is_preset = $is_preset,
                m.updated_at = $now
            """,
            {
                "name": seed.name,
                "description": seed.description,
                "lens_style": seed.lens_style,
                "is_preset": seed.is_preset,
                "now": now,
            },
        )

        for c in seed.concepts:
            self._run(
                """
                MATCH (m:Mindset {name: $mindset_name})
                MERGE (c:Concept {name: $concept_name})
                ON CREATE SET c.description = $description, c.interest_weight = 1.0
                ON MATCH SET c.description = COALESCE(c.description, $description)
                MERGE (m)-[p:PRIORITIZES]->(c)
                SET p.priority = $priority
                """,
                {
                    "mindset_name": seed.name,
                    "concept_name": c.name,
                    "description": c.description,
                    "priority": float(c.priority),
                },
            )

        for q in seed.seed_questions:
            qid = f"seed-{uuid.uuid5(uuid.NAMESPACE_DNS, f'{seed.name}:{q.text}')}"
            self._run(
                """
                MATCH (m:Mindset {name: $mindset_name})
                MERGE (c:Concept {name: $concept_name})
                ON CREATE SET c.description = $concept_name, c.interest_weight = 1.0
                MERGE (q:Question {id: $qid})
                SET q.text = $text,
                    q.kind = 'seed',
                    q.difficulty = $difficulty,
                    q.created_at = $now
                MERGE (m)-[:SEEDS]->(q)
                MERGE (q)-[:ABOUT]->(c)
                """,
                {
                    "mindset_name": seed.name,
                    "concept_name": q.concept,
                    "qid": qid,
                    "text": q.text,
                    "difficulty": int(q.difficulty),
                    "now": now,
                },
            )

        self._run("RETURN 1 AS ok", flush=True)
        return MindsetOut(
            name=seed.name,
            description=seed.description,
            lens_style=seed.lens_style,
            is_preset=seed.is_preset,
            top_concepts=[c.name for c in seed.concepts],
        )

    def seed_mindsets_from_dir(self, mindsets_dir: Path) -> int:
        active_preset_names: set[str] = set()
        count = 0
        for json_file in sorted(mindsets_dir.glob("*.json")):
            raw = json.loads(json_file.read_text(encoding="utf-8"))
            seed = MindsetSeed.model_validate(raw)
            self.import_mindset(seed)
            if seed.is_preset:
                active_preset_names.add(seed.name)
            count += 1

        # Remove stale preset mindsets (e.g., renamed from "* Brain" to "* Mindset")
        if active_preset_names:
            self._run(
                """
                MATCH (m:Mindset)
                WHERE m.is_preset = true AND NOT m.name IN $names
                DETACH DELETE m
                """,
                {"names": sorted(active_preset_names)},
                flush=True,
            )

        logger.info("Seeded mindsets into Relate | count=%d | dir=%s", count, mindsets_dir)
        return count

    def list_mindsets(self) -> list[MindsetOut]:
        rows = self._run(
            """
            MATCH (m:Mindset)
            OPTIONAL MATCH (m)-[p:PRIORITIZES]->(c:Concept)
            RETURN m.name AS name,
                   m.description AS description,
                   m.lens_style AS lens_style,
                   m.is_preset AS is_preset,
                   c.name AS concept_name,
                   p.priority AS priority
            ORDER BY m.is_preset DESC, m.name ASC, p.priority DESC
            """
        )
        grouped: dict[str, MindsetOut] = {}
        for r in rows:
            name = r["name"]
            if name not in grouped:
                grouped[name] = MindsetOut(
                    name=name,
                    description=r["description"] or "",
                    lens_style=r["lens_style"] or "",
                    is_preset=bool(r["is_preset"]),
                    top_concepts=[],
                )
            if r.get("concept_name") and r["concept_name"] not in grouped[name].top_concepts:
                grouped[name].top_concepts.append(r["concept_name"])
        return list(grouped.values())

    def get_onboarding_status(self) -> tuple[bool, str | None, list[MindsetOut]]:
        user_rows = self._run(
            """
            MATCH (u:User {id: $uid})
            RETURN u.onboarded AS onboarded, u.goal_text AS goal_text
            """,
            {"uid": DEFAULT_USER_ID},
        )
        if not user_rows or not user_rows[0].get("onboarded"):
            return False, None, []

        goal_text = user_rows[0].get("goal_text")
        rows = self._run(
            """
            MATCH (u:User {id: $uid})-[:STARTED_FROM]->(m:Mindset)
            OPTIONAL MATCH (m)-[p:PRIORITIZES]->(c:Concept)
            RETURN m.name AS name,
                   m.description AS description,
                   m.lens_style AS lens_style,
                   m.is_preset AS is_preset,
                   c.name AS concept_name,
                   p.priority AS priority
            ORDER BY m.name ASC, p.priority DESC
            """,
            {"uid": DEFAULT_USER_ID},
        )
        grouped: dict[str, MindsetOut] = {}
        for r in rows:
            name = r["name"]
            if name not in grouped:
                grouped[name] = MindsetOut(
                    name=name,
                    description=r["description"] or "",
                    lens_style=r["lens_style"] or "",
                    is_preset=bool(r["is_preset"]),
                    top_concepts=[],
                )
            if r.get("concept_name") and r["concept_name"] not in grouped[name].top_concepts:
                grouped[name].top_concepts.append(r["concept_name"])
        selected = list(grouped.values())
        return bool(selected), goal_text, selected

    def confirm_user_mindsets(
        self,
        *,
        goal_text: str,
        selected_mindset_names: list[str],
        user_name: str = "Curion User",
    ) -> list[MindsetOut]:
        now = datetime.now(UTC).isoformat()
        self._run(
            """
            MERGE (u:User {id: $uid})
            SET u.name = $user_name,
                u.goal_text = $goal_text,
                u.onboarded = true,
                u.onboarded_at = $now
            """,
            {
                "uid": DEFAULT_USER_ID,
                "user_name": user_name,
                "goal_text": goal_text,
                "now": now,
            },
        )
        # Clear previous STARTED_FROM selections and attach the confirmed ones
        self._run(
            """
            MATCH (u:User {id: $uid})-[r:STARTED_FROM]->(:Mindset)
            DELETE r
            """,
            {"uid": DEFAULT_USER_ID},
        )

        for name in selected_mindset_names:
            self._run(
                """
                MATCH (u:User {id: $uid}), (m:Mindset {name: $mindset_name})
                MERGE (u)-[:STARTED_FROM]->(m)
                """,
                {"uid": DEFAULT_USER_ID, "mindset_name": name},
            )
            self._run(
                """
                MATCH (u:User {id: $uid}), (m:Mindset {name: $mindset_name})-[:PRIORITIZES]->(c:Concept)
                MERGE (u)-[lv:AT_LEVEL]->(c)
                ON CREATE SET lv.level = 0, lv.updated_at = $now
                """,
                {"uid": DEFAULT_USER_ID, "mindset_name": name, "now": now},
            )

        self._run("RETURN 1 AS ok", flush=True)
        _, _, selected = self.get_onboarding_status()
        return selected

    def reset_user_space(self) -> int:
        """Wipe all user-space nodes/edges via Cypher while keeping preset Mindset library intact."""
        self._run("MATCH (u:User) DETACH DELETE u")
        self._run("MATCH (l:Learning) DETACH DELETE l")
        self._run("MATCH (a:Article) DETACH DELETE a")
        self._run("MATCH (d:DecisionRequest) DETACH DELETE d")
        self._run("MATCH (q:Question) WHERE q.kind <> 'seed' DETACH DELETE q")
        self._run("MATCH (m:Mindset) WHERE m.is_preset = false DETACH DELETE m")
        self._run(
            "MATCH (q:Question) WHERE q.kind = 'seed' AND NOT (()-[:SEEDS]->(q)) DETACH DELETE q"
        )
        self._run(
            "MATCH (c:Concept) WHERE NOT ((:Mindset)-[:PRIORITIZES]->(c)) DETACH DELETE c"
        )
        self._run("MATCH (c:Concept) SET c.interest_weight = 1.0", flush=True)

        remaining = self.list_mindsets()
        logger.info(
            "User-space reset complete | preset_mindsets_kept=%d", len(remaining)
        )
        return len(remaining)

    # --- Full Graph Export for UI ---
    def get_full_graph(self) -> GraphResponse:
        nodes: dict[str, GraphNodeOut] = {}
        links: list[GraphLinkOut] = []

        # Users
        for r in self._run("MATCH (u:User) RETURN u.id AS id, u.name AS name, u.goal_text AS goal"):
            nid = f"user:{r['id']}"
            nodes[nid] = GraphNodeOut(
                id=nid,
                label=r.get("name") or "You",
                type="User",
                interest_weight=2.4,
                description=r.get("goal"),
            )

        # Mindsets
        for r in self._run(
            "MATCH (m:Mindset) RETURN m.name AS name, m.description AS description"
        ):
            nid = f"mindset:{r['name']}"
            nodes[nid] = GraphNodeOut(
                id=nid,
                label=r["name"],
                type="Mindset",
                interest_weight=2.2,
                description=r.get("description"),
            )

        # Concepts (with user's AT_LEVEL if present)
        for r in self._run(
            """
            MATCH (c:Concept)
            OPTIONAL MATCH (:User {id: $uid})-[lv:AT_LEVEL]->(c)
            RETURN c.name AS name,
                   c.description AS description,
                   c.interest_weight AS weight,
                   lv.level AS level
            """,
            {"uid": DEFAULT_USER_ID},
        ):
            nid = f"concept:{r['name']}"
            nodes[nid] = GraphNodeOut(
                id=nid,
                label=r["name"],
                type="Concept",
                interest_weight=float(r.get("weight") or 1.2),
                level=int(r["level"]) if r.get("level") is not None else 0,
                description=r.get("description"),
            )

        # Questions
        for r in self._run(
            "MATCH (q:Question) RETURN q.id AS id, q.text AS text, q.difficulty AS difficulty"
        ):
            nid = f"question:{r['id']}"
            nodes[nid] = GraphNodeOut(
                id=nid,
                label=r["text"],
                type="Question",
                interest_weight=1.3,
                level=int(r["difficulty"]) if r.get("difficulty") is not None else 1,
            )

        # Learnings
        for r in self._run("MATCH (l:Learning) RETURN l.id AS id, l.text AS text"):
            nid = f"learning:{r['id']}"
            nodes[nid] = GraphNodeOut(
                id=nid,
                label=r["text"],
                type="Learning",
                interest_weight=2.0,
            )

        # Edges
        for r in self._run(
            "MATCH (u:User)-[:STARTED_FROM]->(m:Mindset) RETURN u.id AS uid, m.name AS mname"
        ):
            links.append(
                GraphLinkOut(
                    source=f"user:{r['uid']}",
                    target=f"mindset:{r['mname']}",
                    relation="STARTED_FROM",
                )
            )

        for r in self._run(
            "MATCH (m:Mindset)-[:PRIORITIZES]->(c:Concept) RETURN m.name AS mname, c.name AS cname"
        ):
            links.append(
                GraphLinkOut(
                    source=f"mindset:{r['mname']}",
                    target=f"concept:{r['cname']}",
                    relation="PRIORITIZES",
                )
            )

        for r in self._run(
            "MATCH (u:User)-[lv:AT_LEVEL]->(c:Concept) RETURN u.id AS uid, c.name AS cname, lv.level AS level"
        ):
            links.append(
                GraphLinkOut(
                    source=f"user:{r['uid']}",
                    target=f"concept:{r['cname']}",
                    relation=f"AT_LEVEL ({r.get('level', 0)})",
                )
            )

        for r in self._run(
            "MATCH (q:Question)-[:ABOUT]->(c:Concept) RETURN q.id AS qid, c.name AS cname"
        ):
            links.append(
                GraphLinkOut(
                    source=f"question:{r['qid']}",
                    target=f"concept:{r['cname']}",
                    relation="ABOUT",
                )
            )

        for r in self._run(
            "MATCH (l:Learning)-[:ANSWERS]->(q:Question) RETURN l.id AS lid, q.id AS qid"
        ):
            links.append(
                GraphLinkOut(
                    source=f"learning:{r['lid']}",
                    target=f"question:{r['qid']}",
                    relation="ANSWERS",
                )
            )

        return GraphResponse(
            nodes=list(nodes.values()),
            links=links,
            store_file=f"data/{self.db_path.name}",
            node_count=len(nodes),
            edge_count=len(links),
        )

    def save_article_analysis(
        self,
        *,
        title: str,
        concepts: list[str],
        questions: list[dict[str, object]],
    ) -> None:
        now = datetime.now(UTC).isoformat()
        article_id = f"art-{uuid.uuid4().hex[:10]}"
        self._run(
            """
            MERGE (u:User {id: 'primary'})
            CREATE (a:Article {id: $article_id, title: $title, created_at: $now})
            MERGE (u)-[:READ]->(a)
            """,
            {"article_id": article_id, "title": title, "now": now},
        )
        for cname in concepts:
            self._run(
                """
                MATCH (a:Article {id: $article_id})
                MERGE (c:Concept {name: $cname})
                ON CREATE SET c.description = $cname, c.interest_weight = 1.6
                ON MATCH SET c.interest_weight = COALESCE(c.interest_weight, 1.4) + 0.25
                MERGE (a)-[:MENTIONS]->(c)
                """,
                {"article_id": article_id, "cname": cname},
            )
        for q in questions:
            self._run(
                """
                MATCH (a:Article {id: $article_id})
                MERGE (c:Concept {name: $cname})
                ON CREATE SET c.description = $cname, c.interest_weight = 1.5
                MERGE (q:Question {id: $qid})
                SET q.text = $qtext, q.kind = $qkind, q.difficulty = $qdiff, q.created_at = $now
                MERGE (a)-[:GENERATED]->(q)
                MERGE (q)-[:ABOUT]->(c)
                """,
                {
                    "article_id": article_id,
                    "cname": str(q["concept"]),
                    "qid": str(q["id"]),
                    "qtext": str(q["text"]),
                    "qkind": str(q.get("kind", "article")),
                    "qdiff": int(q.get("difficulty", 1)),
                    "now": now,
                },
            )
        self._run("RETURN 1 AS ok", flush=True)

    def save_user_learning(
        self,
        *,
        learning_id: str,
        question_id: str,
        concept: str,
        learning_text: str,
        new_level: int,
        followups: list[dict[str, object]],
    ) -> None:
        now = datetime.now(UTC).isoformat()
        self._run(
            """
            MERGE (u:User {id: 'primary'})
            MERGE (c:Concept {name: $concept})
            ON CREATE SET c.description = $concept, c.interest_weight = 1.8
            ON MATCH SET c.interest_weight = COALESCE(c.interest_weight, 1.5) + 0.35
            MERGE (u)-[al:AT_LEVEL]->(c)
            SET al.level = $new_level, al.updated_at = $now
            CREATE (l:Learning {id: $lid, text: $ltext, created_at: $now})
            MERGE (u)-[:WROTE]->(l)
            MERGE (l)-[:ABOUT]->(c)
            """,
            {
                "concept": concept,
                "new_level": int(new_level),
                "lid": learning_id,
                "ltext": learning_text,
                "now": now,
            },
        )
        self._run(
            """
            MATCH (l:Learning {id: $lid})
            MATCH (q:Question {id: $qid})
            MERGE (l)-[:ANSWERS]->(q)
            """,
            {"lid": learning_id, "qid": question_id},
        )
        for fq in followups:
            self._run(
                """
                MATCH (l:Learning {id: $lid})
                MERGE (c:Concept {name: $cname})
                MERGE (q:Question {id: $qid})
                SET q.text = $qtext, q.kind = 'followup', q.difficulty = $qdiff, q.created_at = $now
                MERGE (q)-[:INSPIRED_BY]->(l)
                MERGE (q)-[:ABOUT]->(c)
                """,
                {
                    "lid": learning_id,
                    "cname": str(fq["concept"]),
                    "qid": str(fq["id"]),
                    "qtext": str(fq["text"]),
                    "qdiff": int(fq.get("difficulty", 2)),
                    "now": now,
                },
            )
        self._run("RETURN 1 AS ok", flush=True)

    def calibrate_concept_level(self, concept: str, delta: int) -> int:
        now = datetime.now(UTC).isoformat()
        rows = self._run(
            """
            MERGE (u:User {id: 'primary'})
            MERGE (c:Concept {name: $concept})
            ON CREATE SET c.description = $concept, c.interest_weight = 1.5
            MERGE (u)-[al:AT_LEVEL]->(c)
            SET al.level = CASE
                WHEN COALESCE(al.level, 1) + $delta < 0 THEN 0
                WHEN COALESCE(al.level, 1) + $delta > 3 THEN 3
                ELSE COALESCE(al.level, 1) + $delta
            END,
            al.updated_at = $now
            RETURN al.level AS level
            """,
            {"concept": concept, "delta": int(delta), "now": now},
            flush=True,
        )
        if rows and rows[0].get("level") is not None:
            return int(rows[0]["level"])
        return max(0, min(3, 1 + int(delta)))


_store_lock = threading.Lock()
_shared_store: RelateStore | None = None


def get_relate_store(settings: Settings) -> RelateStore:
    global _shared_store
    with _store_lock:
        if _shared_store is None:
            _shared_store = RelateStore(settings.resolved_db_path())
            _shared_store.seed_mindsets_from_dir(settings.resolved_mindsets_dir())
        return _shared_store


def close_relate_store() -> None:
    global _shared_store
    with _store_lock:
        if _shared_store is not None:
            _shared_store.close()
            _shared_store = None
