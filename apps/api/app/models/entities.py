from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from sqlalchemy import Column, JSON
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel

JSONBVariant = JSON().with_variant(JSONB(), "postgresql")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: str = Field(default_factory=lambda: str(uuid4()), primary_key=True)
    email: str = Field(index=True, unique=True, max_length=255)
    password_hash: str
    email_verified: bool = Field(default=True)
    verification_code_hash: str | None = Field(default=None)
    verification_expires_at: str | None = Field(default=None)
    verification_attempts: int = Field(default=0)
    reset_code_hash: str | None = Field(default=None)
    reset_expires_at: str | None = Field(default=None)
    reset_attempts: int = Field(default=0)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class SyncedSection(SQLModel, table=True):
    __tablename__ = "synced_sections"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True, max_length=128)
    name: str = Field(max_length=255)
    description: str = Field(default="")
    sort_order: int = Field(default=0)
    updated_at: str = Field(index=True)
    deleted_at: str | None = Field(default=None)


class SyncedConcept(SQLModel, table=True):
    __tablename__ = "synced_concepts"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True, max_length=128)
    slug: str = Field(max_length=255)
    title: str = Field(max_length=512)
    category: str = Field(max_length=255)
    tagline: str = Field(default="")
    source_hash: str = Field(default="")
    sort_order: int = Field(default=0)
    is_custom_override: bool = Field(default=False)
    blocks_json: list[dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(JSONBVariant, nullable=False),
    )
    updated_at: str = Field(index=True)
    deleted_at: str | None = Field(default=None)


class SyncedProgress(SQLModel, table=True):
    __tablename__ = "synced_progress"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    concept_id: str = Field(primary_key=True, max_length=128)
    completed_at: str | None = Field(default=None)
    next_review_at: str | None = Field(default=None)
    interval_days: int = Field(default=0)
    ease_factor: float = Field(default=2.5)
    repetitions: int = Field(default=0)
    feynman_note: str | None = Field(default=None)
    updated_at: str = Field(index=True)


class SyncedJourneyGraph(SQLModel, table=True):
    __tablename__ = "synced_journey_graphs"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    scope: str = Field(primary_key=True, max_length=255)
    signature: str
    edges_json: list[dict[str, Any]] = Field(
        default_factory=list,
        sa_column=Column(JSONBVariant, nullable=False),
    )
    provider_label: str = Field(default="")
    updated_at: str = Field(index=True)


class SyncedFeynmanAttempt(SQLModel, table=True):
    __tablename__ = "synced_feynman_attempts"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True, max_length=128)
    concept_id: str = Field(index=True, max_length=128)
    explanation: str = Field(default="")
    self_rating: str = Field(default="shaky", max_length=32)
    ai_clarity_score: int | None = Field(default=None)
    offline_coverage_score: int = Field(default=3)
    ai_provider: str = Field(default="", max_length=128)
    what_clicked: str = Field(default="")
    missing_gap: str = Field(default="")
    gap_closed: bool = Field(default=False)
    is_custom_override: bool = Field(default=True)
    created_at: str = Field(index=True)
    updated_at: str = Field(index=True)
    deleted_at: str | None = Field(default=None)


class SyncedConceptLink(SQLModel, table=True):
    __tablename__ = "synced_concept_links"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True, max_length=128)
    source_id: str = Field(index=True, max_length=128)
    target_id: str = Field(index=True, max_length=128)
    relation: str = Field(default="prerequisite", max_length=32)
    is_custom_override: bool = Field(default=True)
    updated_at: str = Field(index=True)
    deleted_at: str | None = Field(default=None)


class SyncedClockSession(SQLModel, table=True):
    __tablename__ = "synced_clock_sessions"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    id: str = Field(primary_key=True, max_length=128)
    title: str = Field(max_length=255)
    mode: str = Field(default="stopwatch", max_length=32)
    duration_seconds: int = Field(default=0)
    started_at: str = Field(index=True)
    ended_at: str
    section_name: str | None = Field(default=None, max_length=255)
    concept_id: str | None = Field(default=None, max_length=128)
    is_custom_override: bool = Field(default=True)
    updated_at: str = Field(index=True)
    deleted_at: str | None = Field(default=None)
