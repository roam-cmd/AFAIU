from sqlmodel import Session, select
from app.models.entities import User


def get_user_by_email(session: Session, email: str) -> User | None:
    stmt = select(User).where(User.email == email.strip().lower())
    return session.exec(stmt).first()


def get_user_by_id(session: Session, user_id: str) -> User | None:
    return session.get(User, user_id)


def create_user(
    session: Session,
    email: str,
    password_hash: str,
    *,
    email_verified: bool = False,
) -> User:
    user = User(
        email=email.strip().lower(),
        password_hash=password_hash,
        email_verified=email_verified,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def save_user(session: Session, user: User) -> User:
    session.add(user)
    session.commit()
    session.refresh(user)
    return user
