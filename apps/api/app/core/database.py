from collections.abc import Generator
from sqlalchemy import inspect, text
from sqlmodel import Session, SQLModel, create_engine
from app.core.config import get_settings


def _build_engine():
    settings = get_settings()
    url = settings.normalized_database_url
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(
        url,
        echo=False,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


engine = _build_engine()


def init_db() -> None:
    # Ensure models are imported before metadata creation
    import app.models.entities  # noqa: F401

    SQLModel.metadata.create_all(engine)

    # Safe idempotent migration for existing databases (Neon Postgres & local SQLite)
    inspector = inspect(engine)
    if inspector.has_table("synced_concepts"):
        col_names = {c["name"] for c in inspector.get_columns("synced_concepts")}
        if "sort_order" not in col_names:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "ALTER TABLE synced_concepts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0"
                    )
                )


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
