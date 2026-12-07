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


class SyncRequest(BaseModel):
    sections: list[SyncSectionPayload] = Field(default_factory=list)
    concepts: list[SyncConceptPayload] = Field(default_factory=list)
    progress: list[SyncProgressPayload] = Field(default_factory=list)
    journey_graphs: list[SyncJourneyGraphPayload] = Field(default_factory=list)


class SyncStats(BaseModel):
    sections_merged: int
    concepts_merged: int
    progress_merged: int
    graphs_merged: int


class SyncResponse(BaseModel):
    server_time: str
    sections: list[SyncSectionPayload]
    concepts: list[SyncConceptPayload]
    progress: list[SyncProgressPayload]
    journey_graphs: list[SyncJourneyGraphPayload]
    stats: SyncStats
