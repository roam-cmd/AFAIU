import json
import logging
import urllib.error
import urllib.request
from fastapi import HTTPException, status
from app.core.config import get_settings

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def _send_brevo_email(
    *,
    to_email: str,
    subject: str,
    text_content: str,
    html_content: str,
) -> None:
    """Send a transactional email over Brevo's HTTPS API."""
    settings = get_settings()
    api_key = settings.brevo_api_key.strip()
    sender_email = settings.email_sender_address.strip()

    if not api_key or not sender_email:
        if settings.app_env.strip().lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Email service is not configured on the server.",
            )
        logger.info("Brevo not configured (non-production); skipping email send to %s.", to_email)
        return

    payload = {
        "sender": {
            "name": settings.email_sender_name.strip() or "AFAIU",
            "email": sender_email,
        },
        "to": [{"email": to_email}],
        "subject": subject,
        "textContent": text_content,
        "htmlContent": html_content,
    }

    req = urllib.request.Request(
        BREVO_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": api_key,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            if resp.status >= 400:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Failed to deliver email.",
                )
    except urllib.error.HTTPError as exc:
        logger.error("Brevo HTTP error %s while sending to %s", exc.code, to_email)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not send email. Please try again shortly.",
        ) from exc
    except urllib.error.URLError as exc:
        logger.error("Brevo connection error while sending to %s: %s", to_email, exc.reason)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach email provider. Please try again shortly.",
        ) from exc


def _build_code_email_html(title: str, intro: str, code: str, expire_minutes: int) -> str:
    return (
        "<div style=\"font-family:sans-serif;max-width:440px;margin:0 auto;padding:24px;"
        "background:#09090B;color:#FFFFFF;border-radius:12px;border:1px solid #27272A;\">"
        f"<h2 style=\"margin:0 0 8px;font-size:18px;\">{title}</h2>"
        f"<p style=\"margin:0 0 20px;color:#A1A1AA;font-size:14px;\">{intro}</p>"
        f"<div style=\"font-family:monospace;font-size:28px;font-weight:700;"
        f"letter-spacing:6px;text-align:center;padding:16px;background:#18181B;"
        f"border-radius:8px;border:1px solid #27272A;\">{code}</div>"
        f"<p style=\"margin:16px 0 0;color:#71717A;font-size:12px;\">"
        f"This code expires in {expire_minutes} minutes.</p>"
        "</div>"
    )


def send_verification_email(to_email: str, code: str) -> None:
    """Send a 6-digit email verification code."""
    expire_minutes = get_settings().verification_code_expire_minutes
    _send_brevo_email(
        to_email=to_email,
        subject=f"Your AFAIU verification code: {code}",
        text_content=(
            f"Your AFAIU verification code is {code}.\n\n"
            f"It expires in {expire_minutes} minutes.\n"
            "If you did not request this, you can safely ignore this email."
        ),
        html_content=_build_code_email_html(
            "Verify your AFAIU account",
            "Enter this 6-digit code in the app to finish creating your account:",
            code,
            expire_minutes,
        ),
    )


def send_password_reset_email(to_email: str, code: str) -> None:
    """Send a 6-digit password reset code."""
    expire_minutes = get_settings().verification_code_expire_minutes
    _send_brevo_email(
        to_email=to_email,
        subject=f"Your AFAIU password reset code: {code}",
        text_content=(
            f"Your AFAIU password reset code is {code}.\n\n"
            f"It expires in {expire_minutes} minutes.\n"
            "If you did not request a password reset, you can safely ignore this email."
        ),
        html_content=_build_code_email_html(
            "Reset your AFAIU password",
            "Enter this 6-digit code in the app to choose a new password:",
            code,
            expire_minutes,
        ),
    )
