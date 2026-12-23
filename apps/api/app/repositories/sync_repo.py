from collections.abc import Callable
from datetime import datetime, timezone
from typing import TypeVar
from sqlmodel import Session, select

T = TypeVar("T")


def _dedupe_by_key(
    items: list[T],
    key_fn: Callable[[T], str],
    updated_at_fn: Callable[[T], str],
) -> list[T]:
    """Keep only the newest record per key within a single sync batch."""
    by_key: dict[str, T] = {}
    for item in items:
        key = key_fn(item)
        existing = by_key.get(key)
        if existing is None or _is_newer_or_equal(updated_at_fn(item), updated_at_fn(existing)):
            by_key[key] = item
    return list(by_key.values())
from app.models.entities import (
    SyncedClockSession,
    SyncedConcept,
    SyncedConceptLink,
    SyncedFeynmanAttempt,
    SyncedJourneyGraph,
    SyncedProgress,
    SyncedSection,
)
from app.schemas.sync import (
    SyncClockSessionPayload,
    SyncConceptLinkPayload,
    SyncConceptPayload,
    SyncFeynmanAttemptPayload,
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
    deduped = _dedupe_by_key(incoming, lambda x: x.id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.id for item in deduped]
    existing_map = {
        row.id: row
        for row in session.exec(
            select(SyncedSection).where(
                SyncedSection.user_id == user_id,
                SyncedSection.id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.id)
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
    deduped = _dedupe_by_key(incoming, lambda x: x.id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.id for item in deduped]
    existing_map = {
        row.id: row
        for row in session.exec(
            select(SyncedConcept).where(
                SyncedConcept.user_id == user_id,
                SyncedConcept.id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.id)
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
                    sort_order=item.sort_order,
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
            existing.sort_order = item.sort_order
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
    deduped = _dedupe_by_key(incoming, lambda x: x.concept_id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.concept_id for item in deduped]
    existing_map = {
        row.concept_id: row
        for row in session.exec(
            select(SyncedProgress).where(
                SyncedProgress.user_id == user_id,
                SyncedProgress.concept_id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.concept_id)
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
    deduped = _dedupe_by_key(incoming, lambda x: x.scope, lambda x: x.updated_at)
    if not deduped:
        return 0
    scopes = [item.scope for item in deduped]
    existing_map = {
        row.scope: row
        for row in session.exec(
            select(SyncedJourneyGraph).where(
                SyncedJourneyGraph.user_id == user_id,
                SyncedJourneyGraph.scope.in_(scopes),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.scope)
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
            sort_order=r.sort_order,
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


def merge_feynman_attempts(
    session: Session, user_id: str, incoming: list[SyncFeynmanAttemptPayload]
) -> int:
    deduped = _dedupe_by_key(incoming, lambda x: x.id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.id for item in deduped]
    existing_map = {
        row.id: row
        for row in session.exec(
            select(SyncedFeynmanAttempt).where(
                SyncedFeynmanAttempt.user_id == user_id,
                SyncedFeynmanAttempt.id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.id)
        if existing is None:
            session.add(
                SyncedFeynmanAttempt(
                    user_id=user_id,
                    id=item.id,
                    concept_id=item.concept_id,
                    explanation=item.explanation,
                    self_rating=item.self_rating,
                    ai_clarity_score=item.ai_clarity_score,
                    offline_coverage_score=item.offline_coverage_score,
                    ai_provider=item.ai_provider,
                    what_clicked=item.what_clicked,
                    missing_gap=item.missing_gap,
                    gap_closed=item.gap_closed,
                    is_custom_override=item.is_custom_override,
                    created_at=item.created_at,
                    updated_at=item.updated_at,
                    deleted_at=item.deleted_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.concept_id = item.concept_id
            existing.explanation = item.explanation
            existing.self_rating = item.self_rating
            existing.ai_clarity_score = item.ai_clarity_score
            existing.offline_coverage_score = item.offline_coverage_score
            existing.ai_provider = item.ai_provider
            existing.what_clicked = item.what_clicked
            existing.missing_gap = item.missing_gap
            existing.gap_closed = item.gap_closed
            existing.is_custom_override = item.is_custom_override
            existing.created_at = item.created_at
            existing.updated_at = item.updated_at
            existing.deleted_at = item.deleted_at
            session.add(existing)
            merged += 1
    return merged


def merge_concept_links(
    session: Session, user_id: str, incoming: list[SyncConceptLinkPayload]
) -> int:
    deduped = _dedupe_by_key(incoming, lambda x: x.id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.id for item in deduped]
    existing_map = {
        row.id: row
        for row in session.exec(
            select(SyncedConceptLink).where(
                SyncedConceptLink.user_id == user_id,
                SyncedConceptLink.id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.id)
        if existing is None:
            session.add(
                SyncedConceptLink(
                    user_id=user_id,
                    id=item.id,
                    source_id=item.source_id,
                    target_id=item.target_id,
                    relation=item.relation,
                    is_custom_override=item.is_custom_override,
                    updated_at=item.updated_at,
                    deleted_at=item.deleted_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.source_id = item.source_id
            existing.target_id = item.target_id
            existing.relation = item.relation
            existing.is_custom_override = item.is_custom_override
            existing.updated_at = item.updated_at
            existing.deleted_at = item.deleted_at
            session.add(existing)
            merged += 1
    return merged


def list_user_feynman_attempts(
    session: Session, user_id: str
) -> list[SyncFeynmanAttemptPayload]:
    rows = session.exec(
        select(SyncedFeynmanAttempt).where(SyncedFeynmanAttempt.user_id == user_id)
    ).all()
    return [
        SyncFeynmanAttemptPayload(
            id=r.id,
            concept_id=r.concept_id,
            explanation=r.explanation,
            self_rating=r.self_rating,
            ai_clarity_score=r.ai_clarity_score,
            offline_coverage_score=r.offline_coverage_score,
            ai_provider=r.ai_provider,
            what_clicked=r.what_clicked,
            missing_gap=r.missing_gap,
            gap_closed=r.gap_closed,
            is_custom_override=r.is_custom_override,
            created_at=r.created_at,
            updated_at=r.updated_at,
            deleted_at=r.deleted_at,
        )
        for r in rows
    ]


def list_user_concept_links(
    session: Session, user_id: str
) -> list[SyncConceptLinkPayload]:
    rows = session.exec(
        select(SyncedConceptLink).where(SyncedConceptLink.user_id == user_id)
    ).all()
    return [
        SyncConceptLinkPayload(
            id=r.id,
            source_id=r.source_id,
            target_id=r.target_id,
            relation=r.relation,
            is_custom_override=r.is_custom_override,
            updated_at=r.updated_at,
            deleted_at=r.deleted_at,
        )
        for r in rows
    ]


def merge_clock_sessions(
    session: Session, user_id: str, incoming: list[SyncClockSessionPayload]
) -> int:
    deduped = _dedupe_by_key(incoming, lambda x: x.id, lambda x: x.updated_at)
    if not deduped:
        return 0
    ids = [item.id for item in deduped]
    existing_map = {
        row.id: row
        for row in session.exec(
            select(SyncedClockSession).where(
                SyncedClockSession.user_id == user_id,
                SyncedClockSession.id.in_(ids),  # type: ignore[attr-defined]
            )
        ).all()
    }
    merged = 0
    for item in deduped:
        existing = existing_map.get(item.id)
        if existing is None:
            session.add(
                SyncedClockSession(
                    user_id=user_id,
                    id=item.id,
                    title=item.title,
                    mode=item.mode,
                    duration_seconds=item.duration_seconds,
                    started_at=item.started_at,
                    ended_at=item.ended_at,
                    section_name=item.section_name,
                    concept_id=item.concept_id,
                    is_custom_override=item.is_custom_override,
                    updated_at=item.updated_at,
                    deleted_at=item.deleted_at,
                )
            )
            merged += 1
        elif _is_newer_or_equal(item.updated_at, existing.updated_at):
            existing.title = item.title
            existing.mode = item.mode
            existing.duration_seconds = item.duration_seconds
            existing.started_at = item.started_at
            existing.ended_at = item.ended_at
            existing.section_name = item.section_name
            existing.concept_id = item.concept_id
            existing.is_custom_override = item.is_custom_override
            existing.updated_at = item.updated_at
            existing.deleted_at = item.deleted_at
            session.add(existing)
            merged += 1
    return merged


def list_user_clock_sessions(
    session: Session, user_id: str
) -> list[SyncClockSessionPayload]:
    rows = session.exec(
        select(SyncedClockSession).where(SyncedClockSession.user_id == user_id)
    ).all()
    return [
        SyncClockSessionPayload(
            id=r.id,
            title=r.title,
            mode=r.mode,
            duration_seconds=r.duration_seconds,
            started_at=r.started_at,
            ended_at=r.ended_at,
            section_name=r.section_name,
            concept_id=r.concept_id,
            is_custom_override=r.is_custom_override,
            updated_at=r.updated_at,
            deleted_at=r.deleted_at,
        )
        for r in rows
    ]
