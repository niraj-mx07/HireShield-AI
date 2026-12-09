"""MongoDB async connection management via Motor.

Provides a singleton ``AsyncIOMotorClient`` and a ``get_database`` helper
that can be used as a FastAPI dependency.
"""

from __future__ import annotations

import logging

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.config import get_settings

logger = logging.getLogger(__name__)

# Module-level references — initialised by ``connect()`` at app startup.
_client: AsyncIOMotorClient | None = None
_database: AsyncIOMotorDatabase | None = None


def _redact_uri(uri: str) -> str:
    """Mask user:password credentials in a MongoDB connection URI for safe logging."""
    if "@" in uri and "://" in uri:
        scheme, rest = uri.split("://", 1)
        _, host_part = rest.split("@", 1)
        return f"{scheme}://***:***@{host_part}"
    return uri


async def connect() -> None:
    """Create the Motor client and select the database.

    Call this during FastAPI's lifespan *startup* phase. Fails gracefully on
    DNS / configuration errors so the API and ML assessment pipeline can still serve.
    """
    global _client, _database
    settings = get_settings()
    import certifi

    client_kwargs = {
        "serverSelectionTimeoutMS": 5000,
        "connectTimeoutMS": 5000,
        "socketTimeoutMS": 5000,
    }
    # Enable certifi CA bundle for Atlas SRV / TLS connections on Windows / Linux
    if (
        "mongodb+srv" in settings.database_url
        or "ssl=true" in settings.database_url.lower()
        or "tls=true" in settings.database_url.lower()
    ):
        client_kwargs["tlsCAFile"] = certifi.where()

    try:
        _client = AsyncIOMotorClient(
            settings.database_url,
            **client_kwargs,
        )
        _database = _client[settings.database_name]
    except Exception as exc:
        logger.error(
            "Failed to initialize MongoDB client for %s: %s. "
            "Continuing without database persistence.",
            _redact_uri(settings.database_url),
            exc,
        )
        _client = None
        _database = None


def is_database_connected() -> bool:
    """Return True when a Motor database handle has been initialized."""
    return _database is not None


async def disconnect() -> None:
    """Close the Motor client.

    Call this during FastAPI's lifespan *shutdown* phase.
    """
    global _client, _database
    if _client is not None:
        _client.close()
    _client = None
    _database = None


def get_database() -> AsyncIOMotorDatabase:
    """Return the current database handle.

    Raises:
        RuntimeError: If called before ``connect()`` has been awaited.
    """
    if _database is None:
        raise RuntimeError(
            "Database not initialised. Ensure connect() is called at startup."
        )
    return _database
