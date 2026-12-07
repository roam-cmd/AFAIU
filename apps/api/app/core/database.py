from collections.abc import Generator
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


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
