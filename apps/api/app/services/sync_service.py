from sqlmodel import Session
from app.models.entities import utc_now_iso
from app.repositories.sync_repo import (
    list_user_clock_sessions,
    list_user_concept_links,
    list_user_concepts,
    list_user_feynman_attempts,
    list_user_journey_graphs,
    list_user_progress,
    list_user_sections,
    merge_clock_sessions,
    merge_concept_links,
    merge_concepts,
    merge_feynman_attempts,
    merge_journey_graphs,
    merge_progress,
    merge_sections,
)
from app.schemas.sync import SyncRequest, SyncResponse, SyncStats


def run_delta_sync(
    session: Session,
    user_id: str,
    payload: SyncRequest,
) -> SyncResponse:
    sections_merged = merge_sections(session, user_id, payload.sections)
    concepts_merged = merge_concepts(session, user_id, payload.concepts)
    progress_merged = merge_progress(session, user_id, payload.progress)
    graphs_merged = merge_journey_graphs(session, user_id, payload.journey_graphs)
    attempts_merged = merge_feynman_attempts(
        session, user_id, payload.feynman_attempts
    )
    links_merged = merge_concept_links(session, user_id, payload.concept_links)
    clock_sessions_merged = merge_clock_sessions(
        session, user_id, payload.clock_sessions
    )
    session.commit()

    return SyncResponse(
        server_time=utc_now_iso(),
        sections=list_user_sections(session, user_id),
        concepts=list_user_concepts(session, user_id),
        progress=list_user_progress(session, user_id),
        journey_graphs=list_user_journey_graphs(session, user_id),
        feynman_attempts=list_user_feynman_attempts(session, user_id),
        concept_links=list_user_concept_links(session, user_id),
        clock_sessions=list_user_clock_sessions(session, user_id),
        stats=SyncStats(
            sections_merged=sections_merged,
            concepts_merged=concepts_merged,
            progress_merged=progress_merged,
            graphs_merged=graphs_merged,
            attempts_merged=attempts_merged,
            links_merged=links_merged,
            clock_sessions_merged=clock_sessions_merged,
        ),
    )
