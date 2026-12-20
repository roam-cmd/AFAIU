from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from fastapi import HTTPException, status
from sqlmodel import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.entities import User, utc_now_iso
from app.repositories.user_repo import create_user, get_user_by_email, get_user_by_id, save_user
from app.schemas.auth import (
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    RegisterResponse,
    ResetPasswordRequest,
    TokenResponse,
    UserPublic,
    VerifyEmailRequest,
)
from app.services.email_service import (
    send_password_reset_email,
    send_verification_email,
)

MAX_VERIFICATION_ATTEMPTS = 5


def _parse_iso_utc(value: str) -> datetime | None:
    try:
        cleaned = value.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except (ValueError, AttributeError):
        return None


def _hash_verification_code(user_id: str, code: str) -> str:
    secret = get_settings().jwt_secret
    return hashlib.sha256(f"{user_id}:{code}:{secret}".encode("utf-8")).hexdigest()


def _issue_and_send_verification_code(session: Session, user: User) -> None:
    settings = get_settings()
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = (
        datetime.now(timezone.utc)
        + timedelta(minutes=settings.verification_code_expire_minutes)
    ).isoformat()
    user.verification_code_hash = _hash_verification_code(user.id, code)
    user.verification_expires_at = expires_at
    user.verification_attempts = 0
    user.updated_at = utc_now_iso()
    save_user(session, user)
    send_verification_email(user.email, code)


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


def register_user(session: Session, payload: RegisterRequest) -> RegisterResponse:
    existing = get_user_by_email(session, payload.email)
    if existing is not None:
        if existing.email_verified:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        # Re-registering an unverified email updates the password and sends a fresh code
        existing.password_hash = hash_password(payload.password)
        _issue_and_send_verification_code(session, existing)
        return RegisterResponse(
            verification_required=True,
            email=existing.email,
            message="Verification code sent to your email.",
        )

    hashed = hash_password(payload.password)
    user = create_user(session, payload.email, hashed, email_verified=False)
    _issue_and_send_verification_code(session, user)
    return RegisterResponse(
        verification_required=True,
        email=user.email,
        message="Verification code sent to your email.",
    )


def verify_user_email(session: Session, payload: VerifyEmailRequest) -> TokenResponse:
    user = get_user_by_email(session, payload.email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    if user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email is already verified. Please sign in with your password.",
        )
    if not user.verification_code_hash or not user.verification_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification code. Tap Resend Code.",
        )

    expires_at = _parse_iso_utc(user.verification_expires_at)
    if expires_at is None or datetime.now(timezone.utc) > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code expired. Tap Resend Code.",
        )

    expected_hash = _hash_verification_code(user.id, payload.code)
    if not hmac.compare_digest(expected_hash, user.verification_code_hash):
        user.verification_attempts += 1
        if user.verification_attempts >= MAX_VERIFICATION_ATTEMPTS:
            user.verification_code_hash = None
            user.verification_expires_at = None
            save_user(session, user)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Too many wrong codes. Tap Resend Code for a new one.",
            )
        save_user(session, user)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification code.",
        )

    user.email_verified = True
    user.verification_code_hash = None
    user.verification_expires_at = None
    user.verification_attempts = 0
    user.updated_at = utc_now_iso()
    save_user(session, user)
    return _to_token_response(user)


def resend_verification_code(session: Session, email: str) -> MessageResponse:
    user = get_user_by_email(session, email)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account not found.",
        )
    if user.email_verified:
        return MessageResponse(
            email=user.email,
            message="Email is already verified. You can sign in now.",
        )
    _issue_and_send_verification_code(session, user)
    return MessageResponse(
        email=user.email,
        message="A new 6-digit verification code has been sent.",
    )


def authenticate_user(session: Session, payload: LoginRequest) -> TokenResponse:
    user = get_user_by_email(session, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.email_verified:
        _issue_and_send_verification_code(session, user)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="EMAIL_NOT_VERIFIED: Enter the 6-digit verification code sent to your email.",
        )
    return _to_token_response(user)


def request_password_reset(session: Session, email: str) -> MessageResponse:
    normalized = email.strip().lower()
    generic = MessageResponse(
        email=normalized,
        message="If an account exists for that email, a 6-digit reset code has been sent.",
    )
    user = get_user_by_email(session, normalized)
    if user is None:
        return generic

    settings = get_settings()
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = (
        datetime.now(timezone.utc)
        + timedelta(minutes=settings.verification_code_expire_minutes)
    ).isoformat()
    user.reset_code_hash = _hash_verification_code(user.id, f"reset:{code}")
    user.reset_expires_at = expires_at
    user.reset_attempts = 0
    user.updated_at = utc_now_iso()
    save_user(session, user)
    send_password_reset_email(user.email, code)
    return generic


def reset_user_password(
    session: Session, payload: ResetPasswordRequest
) -> TokenResponse:
    user = get_user_by_email(session, payload.email)
    if user is None or not user.reset_code_hash or not user.reset_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset code. Request a new code.",
        )

    expires_at = _parse_iso_utc(user.reset_expires_at)
    if expires_at is None or datetime.now(timezone.utc) > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset code expired. Request a new code.",
        )

    expected_hash = _hash_verification_code(user.id, f"reset:{payload.code}")
    if not hmac.compare_digest(expected_hash, user.reset_code_hash):
        user.reset_attempts += 1
        if user.reset_attempts >= MAX_VERIFICATION_ATTEMPTS:
            user.reset_code_hash = None
            user.reset_expires_at = None
            save_user(session, user)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Too many wrong codes. Request a new reset code.",
            )
        save_user(session, user)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset code.",
        )

    user.password_hash = hash_password(payload.new_password)
    user.email_verified = True
    user.reset_code_hash = None
    user.reset_expires_at = None
    user.reset_attempts = 0
    user.verification_code_hash = None
    user.verification_expires_at = None
    user.verification_attempts = 0
    user.updated_at = utc_now_iso()
    save_user(session, user)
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
