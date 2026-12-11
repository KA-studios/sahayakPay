from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_healthz(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", "test-internal-key")
    res = client.get("/healthz")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    ready = client.get("/readyz")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_readyz_fails_when_internal_auth_is_unconfigured(monkeypatch):
    monkeypatch.delenv("INTERNAL_AI_KEY", raising=False)
    res = client.get("/readyz")
    assert res.status_code == 503


def test_internal_endpoint_requires_key(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", "test-internal-key")
    res = client.post("/internal/v1/intents/extract", json={"transcript": "100 rupees"})
    assert res.status_code == 401
