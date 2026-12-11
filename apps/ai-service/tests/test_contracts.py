import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter, ValidationError

from app.main import app
from app.schemas import (
    MAX_SAFE_PAISE,
    PaiseString,
    SpeechSynthesizeResponse,
    SpeechTranscribeRequest,
)

client = TestClient(app)
INTERNAL_KEY = "test-internal-key"
AUTH_HEADERS = {"X-Internal-AI-Key": INTERNAL_KEY}

ROUTE_CASES = [
    ("/speech/transcribe", {"audio_base64": "YQ==", "mime_type": "audio/wav"}),
    ("/speech/synthesize", {"text": "Hello"}),
    ("/intents/extract", {"transcript": "spent 10 rupees"}),
    ("/expenses/classify", {"description": "tea"}),
    ("/income/analyze", {"observations": []}),
    (
        "/income/forecast",
        {"observations": [{"occurred_on": "2026-12-01", "amount_paise": "100"}]},
    ),
    (
        "/risk/evaluate",
        {
            "amount_paise": "100",
            "recipient_identifier": "recipient-1",
        },
    ),
    ("/recommendations/generate", {"context": {}}),
    (
        "/credit/analyze",
        {
            "monthly_income_paise": "1000",
            "monthly_expenses_paise": "500",
            "emergency_savings_paise": "250",
        },
    ),
    ("/assistant/respond", {"message": "What can I do?"}),
]


def test_health_and_readiness_are_available_when_configured(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    assert client.get("/healthz").json()["status"] == "ok"
    assert client.get("/readyz").json()["status"] == "ready"


@pytest.mark.parametrize(("path", "payload"), ROUTE_CASES)
def test_every_internal_route_rejects_missing_or_invalid_key(
    monkeypatch, path, payload
):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        f"/internal/v1{path}",
        json=payload,
        headers={"X-Internal-AI-Key": "wrong-key"},
    )
    assert response.status_code == 401


def test_authentication_fails_closed_when_key_is_unconfigured(monkeypatch):
    monkeypatch.delenv("INTERNAL_AI_KEY", raising=False)
    response = client.post(
        "/internal/v1/intents/extract",
        json={"transcript": "spent 10 rupees"},
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 503


@pytest.mark.parametrize("value", ["0", "150050", str(MAX_SAFE_PAISE)])
def test_paise_contract_accepts_integer_decimal_strings(value):
    assert TypeAdapter(PaiseString).validate_python(value) == value


@pytest.mark.parametrize(
    "value",
    ["-1", "1.2", 150050, str(MAX_SAFE_PAISE + 1), "x" * 33],
)
def test_paise_contract_rejects_invalid_or_unsafe_values(value):
    with pytest.raises(ValidationError):
        TypeAdapter(PaiseString).validate_python(value)


def test_audio_contracts_validate_base64():
    assert SpeechTranscribeRequest(
        audio_base64="YQ==", mime_type="audio/wav"
    ).audio_base64 == "YQ=="
    with pytest.raises(ValidationError):
        SpeechTranscribeRequest(audio_base64="not base64", mime_type="audio/wav")
    with pytest.raises(ValidationError):
        SpeechSynthesizeResponse(audio_base64="not base64", mime_type="audio/wav")


@pytest.mark.parametrize(("path", "payload"), ROUTE_CASES)
def test_every_internal_endpoint_validates_its_typed_request(
    monkeypatch, path, payload
):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        f"/internal/v1{path}",
        headers=AUTH_HEADERS,
        json={},
    )
    assert response.status_code == 422


def test_openapi_uses_31_and_lists_all_internal_contracts():
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert schema["openapi"].startswith("3.1.")
    for path, _ in ROUTE_CASES:
        assert f"/internal/v1{path}" in schema["paths"]
    intent_enum = schema["components"]["schemas"]["VoiceIntentType"]["enum"]
    assert intent_enum == [
        "LOG_EXPENSE",
        "LOG_INCOME",
        "TRANSFER_FUNDS",
        "CHECK_BALANCE",
        "CHECK_SAFE_TO_SPEND",
        "CREATE_GOAL",
        "ADD_TO_GOAL",
        "CHECK_CREDIT_PASSPORT",
        "SIMULATE_AFFORDABILITY",
        "CHECK_OBLIGATIONS",
        "UNKNOWN",
    ]
    paise_schema = schema["components"]["schemas"]["IncomeObservation"][
        "properties"
    ]["amount_paise"]
    assert paise_schema["pattern"] == r"^\d+$"
    assert paise_schema["x-max-safe-integer"] == MAX_SAFE_PAISE


def test_risk_response_is_provider_validated_proposal(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)

    async def fake_post_json(url, payload, api_key):
        assert payload["operation"] == "risk.evaluate"
        return {
            "risk_score": 65,
            "decision": "VERIFY",
            "reasons": ["Provider flagged a verification signal"],
        }

    monkeypatch.setenv("STRUCTURED_AI_URL", "https://provider.test/structured")
    monkeypatch.setattr("app.providers.structured.post_json", fake_post_json)
    response = client.post(
        "/internal/v1/risk/evaluate",
        headers=AUTH_HEADERS,
        json={
            "amount_paise": "100",
            "recipient_identifier": "recipient-1",
            "is_first_time_recipient": True,
        },
    )
    assert response.status_code == 200
    assert response.json()["decision"] == "VERIFY"
    assert response.json()["proposal_only"] is True


def test_invalid_risk_provider_response_is_rejected(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)

    async def fake_post_json(url, payload, api_key):
        return {
            "risk_score": 101,
            "decision": "ALLOW",
            "reasons": [],
        }

    monkeypatch.setenv("STRUCTURED_AI_URL", "https://provider.test/structured")
    monkeypatch.setattr("app.providers.structured.post_json", fake_post_json)
    response = client.post(
        "/internal/v1/risk/evaluate",
        headers=AUTH_HEADERS,
        json={"amount_paise": "100", "recipient_identifier": "recipient-1"},
    )
    assert response.status_code == 502


def test_speech_provider_routes_return_typed_proposals(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    monkeypatch.setenv("SPEECH_TRANSCRIBE_URL", "https://provider.test/transcriptions")
    monkeypatch.setenv("SPEECH_TRANSCRIBE_MODEL", "whisper-compatible-model")
    monkeypatch.setenv("SPEECH_SYNTHESIZE_URL", "https://provider.test/synthesis")

    async def fake_post_multipart(
        url, file_name, file_content, mime_type, data, api_key
    ):
        assert data["model"] == "whisper-compatible-model"
        assert data["language"] == "en"
        assert file_content == b"a"
        return {"text": "hello"}

    async def fake_post_json(url, payload, api_key):
        return {"audio_base64": "YQ==", "mime_type": "audio/wav"}

    monkeypatch.setattr("app.providers.speech.post_json", fake_post_json)
    monkeypatch.setattr("app.providers.speech.post_multipart", fake_post_multipart)
    transcribed = client.post(
        "/internal/v1/speech/transcribe",
        headers=AUTH_HEADERS,
        json={
            "audio_base64": "YQ==",
            "mime_type": "audio/wav",
            "language": "en-IN",
        },
    )
    synthesized = client.post(
        "/internal/v1/speech/synthesize",
        headers=AUTH_HEADERS,
        json={"text": "hello", "language": "en-IN"},
    )
    assert transcribed.status_code == 200
    assert transcribed.json()["transcript"] == "hello"
    assert transcribed.json()["proposal_only"] is True
    assert synthesized.status_code == 200
    assert synthesized.json()["audio_base64"] == "YQ=="
    assert synthesized.json()["proposal_only"] is True


def test_configured_intent_provider_is_validated(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    monkeypatch.setenv("STRUCTURED_AI_URL", "https://provider.test/structured")

    async def fake_post_json(url, payload, api_key):
        assert payload["operation"] == "intents.extract"
        return {
            "intent_type": "LOG_INCOME",
            "amount_paise": "250000",
            "confidence": 0.94,
            "requires_clarification": False,
        }

    monkeypatch.setattr("app.providers.structured.post_json", fake_post_json)
    response = client.post(
        "/internal/v1/intents/extract",
        headers=AUTH_HEADERS,
        json={"transcript": "salary came", "language": "en-IN"},
    )
    assert response.status_code == 200
    assert response.json()["intent_type"] == "LOG_INCOME"
    assert response.json()["amount_paise"] == "250000"
    assert response.json()["proposal_only"] is True


def test_all_deterministic_responses_are_proposals(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    cases = [
        ("/intents/extract", {"transcript": "spent 10 rupees"}),
        (
            "/expenses/classify",
            {"description": "tea", "category_options": ["Food & Dining"]},
        ),
        (
            "/income/analyze",
            {
                "observations": [
                    {"occurred_on": "2026-12-01", "amount_paise": "100"}
                ]
            },
        ),
        (
            "/recommendations/generate",
            {"context": {"monthly_income_paise": "100", "monthly_expenses_paise": "200"}},
        ),
        (
            "/credit/analyze",
            {
                "monthly_income_paise": "100",
                "monthly_expenses_paise": "200",
                "emergency_savings_paise": "50",
            },
        ),
        ("/assistant/respond", {"message": "spent 10 rupees"}),
    ]
    for path, payload in cases:
        response = client.post(
            f"/internal/v1{path}", headers=AUTH_HEADERS, json=payload
        )
        assert response.status_code == 200, (path, response.text)
        assert response.json()["proposal_only"] is True
