from fastapi import APIRouter, Depends, Request, status
from sqlmodel import Session

from app.core.database import get_session
from app.core.rate_limit import limiter
from app.core.security import get_current_user
from app.models.entities import User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    RegisterResponse,
    ResendCodeRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserPublic,
    VerifyEmailRequest,
)
from app.services.auth_service import (
    authenticate_user,
    refresh_tokens,
    register_user,
    request_password_reset,
    resend_verification_code,
    reset_user_password,
    verify_user_email,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register(
    request: Request,
    payload: RegisterRequest,
    session: Session = Depends(get_session),
) -> RegisterResponse:
    return register_user(session, payload)


@router.post("/verify-email", response_model=TokenResponse)
@limiter.limit("10/minute")
def verify_email(
    request: Request,
    payload: VerifyEmailRequest,
    session: Session = Depends(get_session),
) -> TokenResponse:
    return verify_user_email(session, payload)


@router.post("/resend-code", response_model=MessageResponse)
@limiter.limit("5/minute")
def resend_code(
    request: Request,
    payload: ResendCodeRequest,
    session: Session = Depends(get_session),
) -> MessageResponse:
    return resend_verification_code(session, payload.email)


@router.post("/forgot-password", response_model=MessageResponse)
@limiter.limit("5/minute")
def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    session: Session = Depends(get_session),
) -> MessageResponse:
    return request_password_reset(session, payload.email)


@router.post("/reset-password", response_model=TokenResponse)
@limiter.limit("10/minute")
def reset_password(
    request: Request,
    payload: ResetPasswordRequest,
    session: Session = Depends(get_session),
) -> TokenResponse:
    return reset_user_password(session, payload)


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
