"""HireShield-AI Backend — FastAPI application entry point.

Run locally with::

    cd backend
    uvicorn app.main:app --reload
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as assessment_router
from app.config import get_settings
from app.database import _redact_uri, connect, disconnect, is_database_connected
from app.services.model_loader import is_model_loaded, load_job_content_model

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
settings = get_settings()
logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Lifespan (startup / shutdown)
# ---------------------------------------------------------------------------

async def _startup_background_init() -> None:
    """Initialize MongoDB connection, indexes, and ML artifacts without blocking /health."""
    try:
        logger.info("Connecting to MongoDB at %s ...", _redact_uri(settings.database_url))
        await connect()
        if is_database_connected():
            from app.database import get_database
            db = get_database()
            await asyncio.wait_for(db.command("ping"), timeout=4.0)
            await asyncio.wait_for(db.users.create_index("email", unique=True), timeout=6.0)
            await asyncio.wait_for(
                db.user_history.create_index([("user_email", 1), ("created_at", -1)]),
                timeout=6.0,
            )
            await asyncio.wait_for(db.user_history.create_index("id"), timeout=6.0)
            await asyncio.wait_for(db.scam_reports.create_index("indicator_value"), timeout=6.0)
            logger.info("MongoDB connected and indexes initialized (users, user_history, scam_reports).")
    except Exception as exc:
        logger.warning("MongoDB connect/index init failed or cluster unreachable: %s", exc)

    try:
        await asyncio.to_thread(load_job_content_model)
    except Exception as exc:
        logger.warning("Background ML model preload failed: %s", exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifecycle: bind immediately, init DB/ML in background, close on shutdown."""
    init_task = asyncio.create_task(_startup_background_init())
    try:
        yield
    finally:
        if not init_task.done():
            init_task.cancel()
        logger.info("Shutting down — closing MongoDB connection …")
        await disconnect()
        logger.info("Goodbye.")


# ---------------------------------------------------------------------------
# Application factory
# ---------------------------------------------------------------------------

app = FastAPI(
    title="HireShield-AI",
    description=(
        "Opportunity-credibility assessment API. Evaluates job and internship "
        "listings using hybrid AI/ML, NLP, rule-based risk detection, "
        "document inspection, and independent verification."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

cors_origins = settings.cors_origin_list
allow_all = "*" in cors_origins

# CORS — allow the frontend origins specified in configuration.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[] if allow_all else cors_origins,
    allow_origin_regex=".*" if allow_all else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(assessment_router)


# ---------------------------------------------------------------------------
# Health check
# ---------------------------------------------------------------------------

@app.get(
    "/health",
    tags=["system"],
    summary="Health check",
    description="Returns a simple status object to confirm the API is running.",
)
async def health_check():
    """Liveness probe — confirms the API process is up."""
    return {
        "status": "ok",
        "service": "hireshield-ai",
        "database_connected": is_database_connected(),
        "model_ready": is_model_loaded(),
    }
