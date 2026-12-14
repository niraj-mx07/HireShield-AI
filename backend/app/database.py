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


async def _try_connect_uri(uri: str, db_name: str) -> tuple[AsyncIOMotorClient, AsyncIOMotorDatabase]:
    """Create a Motor client and verify connectivity with a ping."""
    import certifi

    client_kwargs = {
        "serverSelectionTimeoutMS": 4000,
        "connectTimeoutMS": 4000,
        "socketTimeoutMS": 5000,
    }
    # Enable certifi CA bundle for Atlas SRV / TLS connections on Windows / Linux
    if (
        "mongodb+srv" in uri
        or "ssl=true" in uri.lower()
        or "tls=true" in uri.lower()
    ):
        client_kwargs["tlsCAFile"] = certifi.where()

    client = AsyncIOMotorClient(uri, **client_kwargs)
    try:
        database = client[db_name]
        await database.command("ping")
        return client, database
    except Exception:
        client.close()
        raise


async def connect() -> None:
    """Create the Motor client, verify connectivity, and select the database.

    Call this during FastAPI's lifespan *startup* phase. Falls back to local
    MongoDB if a remote URI is unreachable, and otherwise degrades gracefully
    so the ML assessment pipeline can still serve.
    """
    global _client, _database
    settings = get_settings()

    try:
        _client, _database = await _try_connect_uri(
            settings.database_url,
            settings.database_name,
        )
        return
    except Exception as exc:
        logger.warning(
            "Failed to connect to MongoDB at %s: %s.",
            _redact_uri(settings.database_url),
            exc,
        )

    # Fallback to local MongoDB if configured URI was remote and failed
    if "localhost" not in settings.database_url and "127.0.0.1" not in settings.database_url:
        local_uri = "mongodb://localhost:27017"
        try:
            _client, _database = await _try_connect_uri(
                local_uri,
                settings.database_name,
            )
            logger.info("Connected to local MongoDB fallback at %s.", local_uri)
            return
        except Exception as local_exc:
            logger.warning("Local MongoDB fallback also unavailable: %s", local_exc)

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
