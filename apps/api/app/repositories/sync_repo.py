from datetime import datetime, timezone
from sqlmodel import Session, select
from app.models.entities import (
    SyncedConcept,
    SyncedJourneyGraph,
    SyncedProgress,
    SyncedSection,
)
from app.schemas.sync import (
    SyncConceptPayload,
    SyncJourneyGraphPayload,
    SyncProgressPayload,
    SyncSectionPayload,
)


def _parse_iso(ts: str) -> datetime:
    try:
        cleaned = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)


def _is_newer_or_equal(incoming: str, existing: str) -> bool:
    return _parse_iso(incoming) >= _parse_iso(existing)


def merge_sections(
    session: Session, user_id: str, incoming: list[SyncSectionPayload]
) -> int:
    merged = 0
    for item in incoming:
        existing = session.get(SyncedSection, (user_id, item.id))
        if existing is None:
            session.add(
                SyncedSection(
                    user_id=user_id,
                    id=item.id,
                    name=item.name,
                    description=item.description,
                    sort_order=item.sort_order,
                    updated_at=item.updated_at,
                    deleted_at=item.deleted_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.name = item.name
            existing.description = item.description
            existing.sort_order = item.sort_order
            existing.updated_at = item.updated_at
            existing.deleted_at = item.deleted_at
            session.add(existing)
            merged += 1
    return merged


def merge_concepts(
    session: Session, user_id: str, incoming: list[SyncConceptPayload]
) -> int:
    merged = 0
    for item in incoming:
        existing = session.get(SyncedConcept, (user_id, item.id))
        if existing is None:
            session.add(
                SyncedConcept(
                    user_id=user_id,
                    id=item.id,
                    slug=item.slug,
                    title=item.title,
                    category=item.category,
                    tagline=item.tagline,
                    source_hash=item.source_hash,
                    is_custom_override=item.is_custom_override,
                    blocks_json=item.blocks,
                    updated_at=item.updated_at,
                    deleted_at=item.deleted_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.slug = item.slug
            existing.title = item.title
            existing.category = item.category
            existing.tagline = item.tagline
            existing.source_hash = item.source_hash
            existing.is_custom_override = item.is_custom_override
            existing.blocks_json = item.blocks
            existing.updated_at = item.updated_at
            existing.deleted_at = item.deleted_at
            session.add(existing)
            merged += 1
    return merged


def merge_progress(
    session: Session, user_id: str, incoming: list[SyncProgressPayload]
) -> int:
    merged = 0
    for item in incoming:
        existing = session.get(SyncedProgress, (user_id, item.concept_id))
        if existing is None:
            session.add(
                SyncedProgress(
                    user_id=user_id,
                    concept_id=item.concept_id,
                    completed_at=item.completed_at,
                    next_review_at=item.next_review_at,
                    interval_days=item.interval_days,
                    ease_factor=item.ease_factor,
                    repetitions=item.repetitions,
                    feynman_note=item.feynman_note,
                    updated_at=item.updated_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.completed_at = item.completed_at
            existing.next_review_at = item.next_review_at
            existing.interval_days = item.interval_days
            existing.ease_factor = item.ease_factor
            existing.repetitions = item.repetitions
            existing.feynman_note = item.feynman_note
            existing.updated_at = item.updated_at
            session.add(existing)
            merged += 1
    return merged


def merge_journey_graphs(
    session: Session, user_id: str, incoming: list[SyncJourneyGraphPayload]
) -> int:
    merged = 0
    for item in incoming:
        existing = session.get(SyncedJourneyGraph, (user_id, item.scope))
        if existing is None:
            session.add(
                SyncedJourneyGraph(
                    user_id=user_id,
                    scope=item.scope,
                    signature=item.signature,
                    edges_json=item.edges,
                    provider_label=item.provider_label,
                    updated_at=item.updated_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.signature = item.signature
            existing.edges_json = item.edges
            existing.provider_label = item.provider_label
            existing.updated_at = item.updated_at
            session.add(existing)
            merged += 1
    return merged


def list_user_sections(session: Session, user_id: str) -> list[SyncSectionPayload]:
    rows = session.exec(
        select(SyncedSection).where(SyncedSection.user_id == user_id)
    ).all()
    return [
        SyncSectionPayload(
            id=r.id,
            name=r.name,
            description=r.description,
            sort_order=r.sort_order,
            updated_at=r.updated_at,
            deleted_at=r.deleted_at,
        )
        for r in rows
    ]


def list_user_concepts(session: Session, user_id: str) -> list[SyncConceptPayload]:
    rows = session.exec(
        select(SyncedConcept).where(SyncedConcept.user_id == user_id)
    ).all()
    return [
        SyncConceptPayload(
            id=r.id,
            slug=r.slug,
            title=r.title,
            category=r.category,
            tagline=r.tagline,
            source_hash=r.source_hash,
            is_custom_override=r.is_custom_override,
            blocks=r.blocks_json,
            updated_at=r.updated_at,
            deleted_at=r.deleted_at,
        )
        for r in rows
    ]


def list_user_progress(session: Session, user_id: str) -> list[SyncProgressPayload]:
    rows = session.exec(
        select(SyncedProgress).where(SyncedProgress.user_id == user_id)
    ).all()
    return [
        SyncProgressPayload(
            concept_id=r.concept_id,
            completed_at=r.completed_at,
            next_review_at=r.next_review_at,
            interval_days=r.interval_days,
            ease_factor=r.ease_factor,
            repetitions=r.repetitions,
            feynman_note=r.feynman_note,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


def list_user_journey_graphs(
    session: Session, user_id: str
) -> list[SyncJourneyGraphPayload]:
    rows = session.exec(
        select(SyncedJourneyGraph).where(SyncedJourneyGraph.user_id == user_id)
    ).all()
    return [
        SyncJourneyGraphPayload(
            scope=r.scope,
            signature=r.signature,
            edges=r.edges_json,
            provider_label=r.provider_label,
            updated_at=r.updated_at,
        )
        for r in rows
    ]
