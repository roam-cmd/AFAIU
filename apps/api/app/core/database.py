from collections.abc import Generator
from sqlalchemy import inspect, text
from sqlmodel import Session, SQLModel, create_engine
from app.core.config import get_settings


def _build_engine():
    settings = get_settings()
    url = settings.normalized_database_url
    if url.startswith("sqlite"):
        return create_engine(
            url,
            echo=False,
            pool_pre_ping=True,
            connect_args={"check_same_thread": False},
        )
    return create_engine(
        url,
        echo=False,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        pool_recycle=300,
    )


engine = _build_engine()


def init_db() -> None:
    # Ensure models are imported before metadata creation
    import app.models.entities  # noqa: F401

    SQLModel.metadata.create_all(engine)

    # Safe idempotent migration for existing databases (Neon Postgres & local SQLite)
    inspector = inspect(engine)
    if inspector.has_table("users"):
        user_cols = {c["name"] for c in inspector.get_columns("users")}
        with engine.begin() as conn:
            if "email_verified" not in user_cols:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT TRUE"
                    )
                )
            if "verification_code_hash" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN verification_code_hash TEXT")
                )
            if "verification_expires_at" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN verification_expires_at TEXT")
                )
            if "verification_attempts" not in user_cols:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN verification_attempts INTEGER NOT NULL DEFAULT 0"
                    )
                )
            if "reset_code_hash" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN reset_code_hash TEXT")
                )
            if "reset_expires_at" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN reset_expires_at TEXT")
                )
            if "reset_attempts" not in user_cols:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN reset_attempts INTEGER NOT NULL DEFAULT 0"
                    )
                )

    if inspector.has_table("synced_concepts"):
        col_names = {c["name"] for c in inspector.get_columns("synced_concepts")}
        if "sort_order" not in col_names:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "ALTER TABLE synced_concepts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0"
                    )
                )

    # Idempotent composite indexes for fast user-scoped delta sync queries
    with engine.begin() as conn:
        if inspector.has_table("synced_sections"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_sections_user_deleted "
                    "ON synced_sections (user_id, deleted_at)"
                )
            )
        if inspector.has_table("synced_concepts"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_concepts_user_deleted "
                    "ON synced_concepts (user_id, deleted_at)"
                )
            )
        if inspector.has_table("synced_feynman_attempts"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_feynman_attempts_user_concept "
                    "ON synced_feynman_attempts (user_id, concept_id)"
                )
            )
        if inspector.has_table("synced_concept_links"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_concept_links_user_deleted "
                    "ON synced_concept_links (user_id, deleted_at)"
                )
            )
        if inspector.has_table("synced_progress"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_progress_user_concept "
                    "ON synced_progress (user_id, concept_id)"
                )
            )
        if inspector.has_table("synced_journey_graphs"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_journey_graphs_user_scope "
                    "ON synced_journey_graphs (user_id, scope)"
                )
            )
        if inspector.has_table("synced_clock_sessions"):
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS idx_synced_clock_sessions_user_deleted "
                    "ON synced_clock_sessions (user_id, deleted_at)"
                )
            )


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
