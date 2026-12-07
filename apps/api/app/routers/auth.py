from fastapi import APIRouter, Depends, Request, status
from sqlmodel import Session

from app.core.database import get_session
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.entities import User
from app.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserPublic,
)
from app.services.auth_service import (
    authenticate_user,
    refresh_tokens,
    register_user,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register(
    request: Request,
    payload: RegisterRequest,
    session: Session = Depends(get_session),
) -> TokenResponse:
    return register_user(session, payload)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("15/minute")
def login(
    request: Request,
    payload: LoginRequest,
    session: Session = Depends(get_session),
) -> TokenResponse:
    return authenticate_user(session, payload)


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("30/minute")
def refresh(
    request: Request,
    payload: RefreshRequest,
    session: Session = Depends(get_session),
) -> TokenResponse:
    return refresh_tokens(session, payload.refresh_token)


@router.get("/me", response_model=UserPublic)
def me(current_user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic(
        id=current_user.id,
        email=current_user.email,
        created_at=current_user.created_at,
    )
