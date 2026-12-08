from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import get_db
from app.main import app


@pytest.fixture(autouse=True)
def isolate_migration_connection(monkeypatch):
    monkeypatch.delenv("DATABASE_URL_UNPOOLED", raising=False)


@pytest.fixture()
def client(monkeypatch, tmp_path) -> Generator[TestClient, None, None]:
    monkeypatch.setenv("SEED_DEMO", "false")
    # Run the real startup migrations against the same disposable DB used by requests.
    url = f"sqlite:///{(tmp_path / 'api.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    app.state.rate_limiter.clear_memory()
    engine = create_engine(url, connect_args={"check_same_thread": False})
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


@pytest.fixture()
def account(client: TestClient):
    response = client.post("/api/auth/register", json={"name": "Taylor Owner", "email": "taylor@example.com", "password": "strong-password-123", "business_name": "Taylor Workshop", "currency": "INR"})
    assert response.status_code == 200, response.text
    result = response.json()
    return {"token": result["access_token"], "business": result["business"]}


def auth(account, business_id=None):
    headers = {"Authorization": f"Bearer {account['token']}"}
    if business_id:
        headers["X-Business-Id"] = str(business_id)
    return headers
