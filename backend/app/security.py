import os

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import get_db
from .models import Business, BusinessMember, RevokedSession, User
from . import sessions

SECRET_KEY = os.getenv("JWT_SECRET", "local-development-secret-change-before-deploy")
password_hash = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)


def is_production() -> bool:
    return os.getenv("APP_ENV", "development").lower() == "production" or os.getenv("RENDER", "").lower() == "true"


def validate_security_settings() -> None:
    if is_production() and (SECRET_KEY.strip() in {"local-development-secret-change-before-deploy", "replace-with-a-long-random-secret-before-deploy", "local-development-only-change-me"} or len(SECRET_KEY.strip().encode()) < 32):
        raise RuntimeError("Production requires a private JWT_SECRET of at least 32 bytes")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def create_token(user_id: int) -> str:
    return sessions.issue(user_id, SECRET_KEY)


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if not credentials:
        raise HTTPException(401, "Sign in to continue")
    try:
        payload = sessions.claims(credentials.credentials, SECRET_KEY)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        raise HTTPException(401, "Invalid or expired session") from None
    if db.get(RevokedSession, sessions.digest(credentials.credentials)):
        raise HTTPException(401, "This session has been signed out")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(401, "User not found")
    return user


def sign_out(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)):
    if credentials:
        try:
            payload = sessions.claims(credentials.credentials, SECRET_KEY)
        except jwt.PyJWTError:
            return
        sessions.revoke(db, credentials.credentials, int(payload["exp"]))


def user_business(user: User, db: Session, business_id: int | None) -> Business:
    stmt = select(Business).join(BusinessMember).where(BusinessMember.user_id == user.id)
    if business_id is not None:
        stmt = stmt.where(Business.id == business_id)
    business = db.scalar(stmt.order_by(Business.id).limit(1))
    if not business:
        raise HTTPException(404, "No business workspace found")
    return business
