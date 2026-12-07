from fastapi import APIRouter, Depends, Request
from sqlmodel import Session

from app.core.database import get_session
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.entities import User
from app.schemas.sync import SyncRequest, SyncResponse
from app.services.sync_service import run_delta_sync

router = APIRouter(prefix="/sync", tags=["sync"])


@router.post("", response_model=SyncResponse)
@limiter.limit("30/minute")
def sync_library(
    request: Request,
    payload: SyncRequest,
    current_user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> SyncResponse:
    return run_delta_sync(session, current_user.id, payload)
