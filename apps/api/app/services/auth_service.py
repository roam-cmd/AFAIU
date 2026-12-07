from fastapi import HTTPException, status
from sqlmodel import Session

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.entities import User
from app.repositories.user_repo import create_user, get_user_by_email, get_user_by_id
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserPublic


def _to_token_response(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id),
        user=UserPublic(
            id=user.id,
            email=user.email,
            created_at=user.created_at,
        ),
    )


def register_user(session: Session, payload: RegisterRequest) -> TokenResponse:
    existing = get_user_by_email(session, payload.email)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )
    hashed = hash_password(payload.password)
    user = create_user(session, payload.email, hashed)
    return _to_token_response(user)


def authenticate_user(session: Session, payload: LoginRequest) -> TokenResponse:
    user = get_user_by_email(session, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    return _to_token_response(user)


def refresh_tokens(session: Session, refresh_token: str) -> TokenResponse:
    user_id = decode_token(refresh_token, expected_type="refresh")
    user = get_user_by_id(session, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account not found.",
        )
    return _to_token_response(user)
