import hashlib
import time
from uuid import uuid4

import jwt
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import RevokedSession


def issue(user_id: int, secret: str) -> str:
    return jwt.encode({"sub": str(user_id), "jti": uuid4().hex, "exp": int(time.time()) + 86400},
                      secret, algorithm="HS256")


def claims(token: str, secret: str) -> dict:
    return jwt.decode(token, secret, algorithms=["HS256"], options={"require": ["sub", "exp"]})


def digest(token: str) -> str:
    # The verified signing input identifies the issued session independently of signature encoding.
    signed_input, _, _ = token.rpartition(".")
    return hashlib.sha256(signed_input.encode("ascii")).hexdigest()


def revoke(db: Session, token: str, expires_at: int) -> None:
    key = digest(token)
    db.execute(delete(RevokedSession).where(RevokedSession.expires_at <= int(time.time())))
    try:
        with db.begin_nested():
            db.add(RevokedSession(token_digest=key, expires_at=expires_at))
            db.flush()
    except IntegrityError:
        if db.get(RevokedSession, key) is None:
            raise
    db.commit()
