import os
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import relate
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from config import load_settings
from exceptions import register_exception_handlers
from logger import get_logger, request_id_var, setup_logging
from relate_client import close_relate_store, get_relate_store
from routes.mindsets import router as mindsets_router
from services.llm import close_openai_client

APP_START_TIME = time.monotonic()

logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    try:
        settings = load_settings()
        setup_logging(
            level=settings.log_level,
            log_format=settings.log_format,
            log_dir=settings.logs_dir,
        )
        db_path = settings.resolved_db_path()
        store = get_relate_store(settings)
        logger.info(
            "Curion backend started | model=%s | log_format=%s | relate_db=%s | mindsets=%d",
            settings.llm_model,
            settings.log_format,
            db_path,
            len(store.list_mindsets()),
            extra={
                "model": settings.llm_model,
                "log_format": settings.log_format,
                "relate_db": str(db_path),
            },
        )
    except (ValueError, OSError):
        setup_logging()
        logger.warning("Curion backend started with incomplete settings")

    yield

    close_relate_store()
    close_openai_client()
    logger.info("Curion backend shutdown complete")


app = FastAPI(
    title="Curion — First-Principles Curiosity Engine",
    version="0.1.0",
    lifespan=lifespan,
)
register_exception_handlers(app)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]




@app.middleware("http")
async def log_requests(request: Request, call_next):
    incoming_id = request.headers.get("X-Request-ID", "").strip()
    request_id = incoming_id[:64] if incoming_id else str(uuid.uuid4())[:8]
    request.state.request_id = request_id
    token = request_id_var.set(request_id)
    start = time.perf_counter()
    logger.info(
        "HTTP %s %s | started",
        request.method,
        request.url.path,
        extra={"http_method": request.method, "http_path": request.url.path},
    )
    try:
        response = await call_next(request)
    except Exception:
        duration_ms = round((time.perf_counter() - start) * 1000, 1)
        logger.error(
            "HTTP %s %s | status=500 | duration_ms=%.1f",
            request.method,
            request.url.path,
            duration_ms,
            extra={
                "http_method": request.method,
                "http_path": request.url.path,
                "status_code": 500,
                "duration_ms": duration_ms,
            },
        )
        raise
    else:
        duration_ms = round((time.perf_counter() - start) * 1000, 1)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "HTTP %s %s | status=%d | duration_ms=%.1f",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
            extra={
                "http_method": request.method,
                "http_path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response
    finally:
        request_id_var.reset(token)


app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(mindsets_router, prefix="/api")


@app.get("/api/health")
@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "curion", "version": "0.1.0"}


@app.get("/api/ready")
def readiness_check() -> dict[str, Any]:
    uptime_sec = round(time.monotonic() - APP_START_TIME, 1)
    try:
        settings = load_settings()
        db_path = settings.resolved_db_path()
        store_writable = os.access(db_path.parent, os.W_OK)
        return {
            "status": "ready" if store_writable else "degraded",
            "version": "0.1.0",
            "settings_loaded": True,
            "relate_version": getattr(relate, "__version__", "installed"),
            "store_dir_writable": store_writable,
            "relate_store": str(db_path.name),
            "store_exists": db_path.exists(),
            "model": settings.llm_model,
            "uptime_sec": uptime_sec,
        }
    except (ValueError, OSError):
        return {
            "status": "not_ready",
            "version": "0.1.0",
            "settings_loaded": False,
            "relate_version": getattr(relate, "__version__", "installed"),
            "store_dir_writable": False,
            "relate_store": None,
            "store_exists": False,
            "model": None,
            "uptime_sec": uptime_sec,
        }
