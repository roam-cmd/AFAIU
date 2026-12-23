import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from app.core.database import get_session
from app.main import app as fastapi_app
import app.models.entities  # noqa: F401


@pytest.fixture(name="client")
def client_fixture():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(test_engine)

    def get_test_session():
        with Session(test_engine) as session:
            yield session

    fastapi_app.dependency_overrides[get_session] = get_test_session
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()


@pytest.fixture(name="sent_codes")
def sent_codes_fixture(monkeypatch):
    codes: dict[str, str] = {}

    def _capture(to_email: str, code: str) -> None:
        codes[to_email] = code

    monkeypatch.setattr("app.services.auth_service.send_verification_email", _capture)
    return codes


@pytest.fixture(name="sent_reset_codes")
def sent_reset_codes_fixture(monkeypatch):
    codes: dict[str, str] = {}

    def _capture(to_email: str, code: str) -> None:
        codes[to_email] = code

    monkeypatch.setattr("app.services.auth_service.send_password_reset_email", _capture)
    return codes


def test_health_check(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_register_password_constraints_and_auth_flow(
    client: TestClient, sent_codes: dict[str, str]
):
    # Weak passwords rejected
    weak_passwords = [
        "short1!",
        "alllowercase1!",
        "ALLUPPERCASE1!",
        "NoNumbersHere!",
        "NoSpecial1234",
    ]
    for pwd in weak_passwords:
        res = client.post(
            "/auth/register",
            json={"email": "learner@example.com", "password": pwd},
        )
        assert res.status_code == 422, f"Expected 422 for weak password {pwd}"

    # Strong password creates unverified account and sends 6-digit code
    reg = client.post(
        "/auth/register",
        json={"email": "Learner@Example.com", "password": "StrongPass1!"},
    )
    assert reg.status_code == 201
    body = reg.json()
    assert body["verification_required"] is True
    assert body["email"] == "learner@example.com"
    code = sent_codes["learner@example.com"]
    assert len(code) == 6 and code.isdigit()

    # Unverified login returns 403 and issues a fresh code
    unverified_login = client.post(
        "/auth/login",
        json={"email": "learner@example.com", "password": "StrongPass1!"},
    )
    assert unverified_login.status_code == 403
    assert "EMAIL_NOT_VERIFIED" in unverified_login.json()["detail"]
    code = sent_codes["learner@example.com"]

    # Wrong code is rejected
    bad_verify = client.post(
        "/auth/verify-email",
        json={"email": "learner@example.com", "code": "000000" if code != "000000" else "999999"},
    )
    assert bad_verify.status_code == 400

    # Resend issues a new code
    resend = client.post(
        "/auth/resend-code",
        json={"email": "learner@example.com"},
    )
    assert resend.status_code == 200
    code = sent_codes["learner@example.com"]

    # Valid code verifies account and returns tokens
    verified = client.post(
        "/auth/verify-email",
        json={"email": "learner@example.com", "code": code},
    )
    assert verified.status_code == 200
    assert verified.json()["access_token"]
    assert verified.json()["refresh_token"]

    # Duplicate verified email returns 409
    dup = client.post(
        "/auth/register",
        json={"email": "learner@example.com", "password": "StrongPass1!"},
    )
    assert dup.status_code == 409

    # Calling /auth/verify-email on an already-verified account must NOT hand out tokens
    reverify = client.post(
        "/auth/verify-email",
        json={"email": "learner@example.com", "code": "000000"},
    )
    assert reverify.status_code == 400
    assert "access_token" not in reverify.json()

    # Login succeeds once verified
    login = client.post(
        "/auth/login",
        json={"email": "learner@example.com", "password": "StrongPass1!"},
    )
    assert login.status_code == 200
    tokens = login.json()

    # /auth/me requires Bearer token
    me = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["email"] == "learner@example.com"

    # Refresh rotates tokens
    ref = client.post(
        "/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert ref.status_code == 200
    assert ref.json()["access_token"]


def test_delta_sync_last_write_wins(client: TestClient, sent_codes: dict[str, str]):
    reg = client.post(
        "/auth/register",
        json={"email": "syncuser@example.com", "password": "SyncUser1!"},
    )
    assert reg.status_code == 201
    verified = client.post(
        "/auth/verify-email",
        json={"email": "syncuser@example.com", "code": sent_codes["syncuser@example.com"]},
    )
    assert verified.status_code == 200
    token = verified.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Device A pushes initial section, concept, progress, and journey graph
    device_a_payload = {
        "sections": [
            {
                "id": "sec-1",
                "name": "Cloud Computing",
                "description": "AWS & Docker",
                "sort_order": 0,
                "updated_at": "2026-12-07T10:00:00Z",
                "deleted_at": None,
            }
        ],
        "concepts": [
            {
                "id": "con-1",
                "slug": "docker-basics",
                "title": "Docker Basics",
                "category": "Cloud Computing",
                "tagline": "Containers package apps.",
                "source_hash": "hash1",
                "is_custom_override": True,
                "blocks": [
                    {
                        "type": "micro_cards",
                        "heading": "Core",
                        "cards": [{"title": "Image", "summary": "Read-only template."}],
                    }
                ],
                "updated_at": "2026-12-07T10:00:00Z",
                "deleted_at": None,
            }
        ],
        "progress": [
            {
                "concept_id": "con-1",
                "completed_at": "2026-12-07T10:00:00Z",
                "next_review_at": "2026-12-11T10:00:00Z",
                "interval_days": 4,
                "ease_factor": 2.5,
                "repetitions": 1,
                "feynman_note": "Containers isolate dependencies.",
                "updated_at": "2026-12-07T10:00:00Z",
            }
        ],
        "journey_graphs": [
            {
                "scope": "Cloud Computing",
                "signature": "con-1:Cloud Computing",
                "edges": [],
                "provider_label": "Gemini",
                "updated_at": "2026-12-07T10:00:00Z",
            }
        ],
    }

    res_a = client.post("/sync", json=device_a_payload, headers=headers)
    assert res_a.status_code == 200
    assert res_a.json()["stats"]["concepts_merged"] == 1

    # Device B pulls and updates concept title with newer timestamp
    device_b_payload = {
        "sections": [],
        "concepts": [
            {
                **device_a_payload["concepts"][0],
                "title": "Docker Containers 101",
                "updated_at": "2026-12-07T11:00:00Z",
            }
        ],
        "progress": [],
        "journey_graphs": [],
    }
    res_b = client.post("/sync", json=device_b_payload, headers=headers)
    assert res_b.status_code == 200
    assert res_b.json()["concepts"][0]["title"] == "Docker Containers 101"

    # Stale update from Device A must NOT overwrite Device B's newer title
    res_stale = client.post("/sync", json=device_a_payload, headers=headers)
    assert res_stale.status_code == 200
    assert res_stale.json()["concepts"][0]["title"] == "Docker Containers 101"

    # Device B syncs Feynman attempts, manual connected lessons, and custom sort_order
    extended_payload = {
        "sections": [],
        "concepts": [
            {
                **device_a_payload["concepts"][0],
                "title": "Docker Containers 101",
                "sort_order": 3,
                "updated_at": "2026-12-07T12:00:00Z",
            }
        ],
        "progress": [],
        "journey_graphs": [],
        "feynman_attempts": [
            {
                "id": "att-1",
                "concept_id": "con-1",
                "explanation": "Containers share the host Linux kernel while isolating processes.",
                "self_rating": "nailed",
                "ai_clarity_score": 5,
                "offline_coverage_score": 5,
                "ai_provider": "Gemini",
                "what_clicked": "Clear kernel vs VM distinction.",
                "missingGap": "",
                "missing_gap": "",
                "gap_closed": True,
                "is_custom_override": True,
                "created_at": "2026-12-07T12:00:00Z",
                "updated_at": "2026-12-07T12:00:00Z",
                "deleted_at": None,
            }
        ],
        "concept_links": [
            {
                "id": "lnk-1",
                "source_id": "con-1",
                "target_id": "con-2",
                "relation": "prerequisite",
                "is_custom_override": True,
                "updated_at": "2026-12-07T12:00:00Z",
                "deleted_at": None,
            }
        ],
    }
    res_ext = client.post("/sync", json=extended_payload, headers=headers)
    assert res_ext.status_code == 200
    ext_body = res_ext.json()
    assert ext_body["stats"]["attempts_merged"] == 1
    assert ext_body["stats"]["links_merged"] == 1
    assert ext_body["concepts"][0]["sort_order"] == 3
    assert len(ext_body["feynman_attempts"]) == 1
    assert ext_body["feynman_attempts"][0]["ai_clarity_score"] == 5
    assert len(ext_body["concept_links"]) == 1
    assert ext_body["concept_links"][0]["relation"] == "prerequisite"


def test_forgot_and_reset_password_flow(
    client: TestClient,
    sent_codes: dict[str, str],
    sent_reset_codes: dict[str, str],
):
    # Register & verify account
    client.post(
        "/auth/register",
        json={"email": "resetme@example.com", "password": "OldPassword1!"},
    )
    client.post(
        "/auth/verify-email",
        json={"email": "resetme@example.com", "code": sent_codes["resetme@example.com"]},
    )

    # Unknown email returns generic 200 without sending a code
    unknown = client.post(
        "/auth/forgot-password",
        json={"email": "nobody@example.com"},
    )
    assert unknown.status_code == 200
    assert "nobody@example.com" not in sent_reset_codes

    # Known email sends a 6-digit reset code
    req = client.post(
        "/auth/forgot-password",
        json={"email": "ResetMe@Example.com"},
    )
    assert req.status_code == 200
    reset_code = sent_reset_codes["resetme@example.com"]
    assert len(reset_code) == 6 and reset_code.isdigit()

    # Weak new password rejected
    weak = client.post(
        "/auth/reset-password",
        json={
            "email": "resetme@example.com",
            "code": reset_code,
            "new_password": "weak",
        },
    )
    assert weak.status_code == 422

    # Wrong code rejected
    wrong = client.post(
        "/auth/reset-password",
        json={
            "email": "resetme@example.com",
            "code": "000000" if reset_code != "000000" else "999999",
            "new_password": "NewPassword1!",
        },
    )
    assert wrong.status_code == 400

    # Valid code resets password and returns fresh tokens
    ok = client.post(
        "/auth/reset-password",
        json={
            "email": "resetme@example.com",
            "code": reset_code,
            "new_password": "NewPassword1!",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["access_token"]

    # Old password fails, new password succeeds
    old_login = client.post(
        "/auth/login",
        json={"email": "resetme@example.com", "password": "OldPassword1!"},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/auth/login",
        json={"email": "resetme@example.com", "password": "NewPassword1!"},
    )
    assert new_login.status_code == 200


def test_clock_sessions_delta_sync(client: TestClient, sent_codes: dict[str, str]):
    reg = client.post(
        "/auth/register",
        json={"email": "clockuser@example.com", "password": "ClockUser1!"},
    )
    assert reg.status_code == 201
    verified = client.post(
        "/auth/verify-email",
        json={"email": "clockuser@example.com", "code": sent_codes["clockuser@example.com"]},
    )
    assert verified.status_code == 200
    headers = {"Authorization": f"Bearer {verified.json()['access_token']}"}

    # Initial push
    r1 = client.post(
        "/sync",
        headers=headers,
        json={
            "clock_sessions": [
                {
                    "id": "cs-1",
                    "title": "Study SQL",
                    "mode": "pomodoro",
                    "duration_seconds": 1500,
                    "started_at": "2026-12-23T08:00:00Z",
                    "ended_at": "2026-12-23T08:25:00Z",
                    "section_name": "Databases",
                    "concept_id": "c-1",
                    "is_custom_override": True,
                    "updated_at": "2026-12-23T08:25:00Z",
                    "deleted_at": None,
                }
            ]
        },
    )
    assert r1.status_code == 200
    assert r1.json()["stats"]["clock_sessions_merged"] == 1
    assert r1.json()["clock_sessions"][0]["title"] == "Study SQL"

    # Newer edit wins, stale payload ignored
    r2 = client.post(
        "/sync",
        headers=headers,
        json={
            "clock_sessions": [
                {
                    "id": "cs-1",
                    "title": "Study SQL Indexing",
                    "mode": "pomodoro",
                    "duration_seconds": 1500,
                    "started_at": "2026-12-23T08:00:00Z",
                    "ended_at": "2026-12-23T08:25:00Z",
                    "section_name": "Databases",
                    "concept_id": "c-1",
                    "is_custom_override": True,
                    "updated_at": "2026-12-23T09:00:00Z",
                    "deleted_at": None,
                }
            ]
        },
    )
    assert r2.status_code == 200
    assert r2.json()["clock_sessions"][0]["title"] == "Study SQL Indexing"
