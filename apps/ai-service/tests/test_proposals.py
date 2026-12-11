import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
INTERNAL_KEY = "test-internal-key"
AUTH_HEADERS = {"X-Internal-AI-Key": INTERNAL_KEY}


def test_intent_extraction_matches_api_contract(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        "/internal/v1/intents/extract",
        headers=AUTH_HEADERS,
        json={
            "transcript": "I spent ₹12.50 at chai shop",
            "language": "en-IN",
            "adaptive_mode": "STANDARD",
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["intent_type"] == "LOG_EXPENSE"
    assert result["amount_paise"] == "1250"
    assert result["proposal_only"] is True


def test_intent_extracts_indian_grouped_amount_as_integer_paise(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        "/internal/v1/intents/extract",
        headers=AUTH_HEADERS,
        json={"transcript": "I spent ₹1,25,000.00"},
    )

    assert response.status_code == 200
    assert response.json()["amount_paise"] == "12500000"


@pytest.mark.parametrize("transcript", ["I spent -100", "I spent 100.001"])
def test_intent_does_not_misread_invalid_amounts_as_positive(transcript, monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        "/internal/v1/intents/extract",
        headers=AUTH_HEADERS,
        json={"transcript": transcript},
    )

    assert response.status_code == 200
    assert response.json()["amount_paise"] is None
    assert response.json()["requires_clarification"] is True


def test_income_forecast_uses_integer_paise(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        "/internal/v1/income/forecast",
        headers=AUTH_HEADERS,
        json={
            "observations": [
                {"occurred_on": "2026-12-01", "amount_paise": "300"},
                {"occurred_on": "2026-12-02", "amount_paise": "600"},
            ],
            "forecast_horizon_days": 2,
        },
    )

    assert response.status_code == 200
    assert [point["amount_paise"] for point in response.json()["points"]] == [
        "450",
        "450",
    ]


def test_credit_analysis_represents_zero_surplus_as_paise_string(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    response = client.post(
        "/internal/v1/credit/analyze",
        headers=AUTH_HEADERS,
        json={
            "monthly_income_paise": "500",
            "monthly_expenses_paise": "400",
            "unpaid_obligations_paise": "100",
            "emergency_savings_paise": "0",
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["monthly_surplus_paise"] == "0"
    assert result["monthly_deficit_paise"] is None


def test_speech_route_fails_explicitly_without_provider(monkeypatch):
    monkeypatch.setenv("INTERNAL_AI_KEY", INTERNAL_KEY)
    monkeypatch.delenv("SPEECH_TRANSCRIBE_URL", raising=False)
    response = client.post(
        "/internal/v1/speech/transcribe",
        headers=AUTH_HEADERS,
        json={
            "audio_base64": "YXVkaW8=",
            "mime_type": "audio/wav",
            "language": "en-IN",
        },
    )

    assert response.status_code == 503
