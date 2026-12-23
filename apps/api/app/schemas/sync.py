from typing import Any
from pydantic import BaseModel, Field


class SyncSectionPayload(BaseModel):
    id: str
    name: str
    description: str = ""
    sort_order: int = 0
    updated_at: str
    deleted_at: str | None = None


class SyncConceptPayload(BaseModel):
    id: str
    slug: str
    title: str
    category: str
    tagline: str = ""
    source_hash: str = ""
    sort_order: int = 0
    is_custom_override: bool = False
    blocks: list[dict[str, Any]] = Field(default_factory=list)
    updated_at: str
    deleted_at: str | None = None


class SyncProgressPayload(BaseModel):
    concept_id: str
    completed_at: str | None = None
    next_review_at: str | None = None
    interval_days: int = 0
    ease_factor: float = 2.5
    repetitions: int = 0
    feynman_note: str | None = None
    updated_at: str


class SyncJourneyGraphPayload(BaseModel):
    scope: str
    signature: str
    edges: list[dict[str, Any]] = Field(default_factory=list)
    provider_label: str = ""
    updated_at: str


class SyncFeynmanAttemptPayload(BaseModel):
    id: str
    concept_id: str
    explanation: str = ""
    self_rating: str = "shaky"
    ai_clarity_score: int | None = None
    offline_coverage_score: int = 3
    ai_provider: str = ""
    what_clicked: str = ""
    missing_gap: str = ""
    gap_closed: bool = False
    is_custom_override: bool = True
    created_at: str
    updated_at: str
    deleted_at: str | None = None


class SyncConceptLinkPayload(BaseModel):
    id: str
    source_id: str
    target_id: str
    relation: str = "prerequisite"
    is_custom_override: bool = True
    updated_at: str
    deleted_at: str | None = None


class SyncClockSessionPayload(BaseModel):
    id: str
    title: str
    mode: str = "stopwatch"
    duration_seconds: int = 0
    started_at: str
    ended_at: str
    section_name: str | None = None
    concept_id: str | None = None
    is_custom_override: bool = True
    updated_at: str
    deleted_at: str | None = None


class SyncRequest(BaseModel):
    sections: list[SyncSectionPayload] = Field(default_factory=list)
    concepts: list[SyncConceptPayload] = Field(default_factory=list)
    progress: list[SyncProgressPayload] = Field(default_factory=list)
    journey_graphs: list[SyncJourneyGraphPayload] = Field(default_factory=list)
    feynman_attempts: list[SyncFeynmanAttemptPayload] = Field(default_factory=list)
    concept_links: list[SyncConceptLinkPayload] = Field(default_factory=list)
    clock_sessions: list[SyncClockSessionPayload] = Field(default_factory=list)


class SyncStats(BaseModel):
    sections_merged: int
    concepts_merged: int
    progress_merged: int
    graphs_merged: int
    attempts_merged: int = 0
    links_merged: int = 0
    clock_sessions_merged: int = 0


class SyncResponse(BaseModel):
    server_time: str
    sections: list[SyncSectionPayload]
    concepts: list[SyncConceptPayload]
    progress: list[SyncProgressPayload]
    journey_graphs: list[SyncJourneyGraphPayload]
    feynman_attempts: list[SyncFeynmanAttemptPayload] = Field(default_factory=list)
    concept_links: list[SyncConceptLinkPayload] = Field(default_factory=list)
    clock_sessions: list[SyncClockSessionPayload] = Field(default_factory=list)
    stats: SyncStats
