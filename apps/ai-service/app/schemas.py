import base64
import binascii
from datetime import date
from enum import Enum
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)

MAX_SAFE_PAISE = 9_007_199_254_740_991


def validate_paise(value: str) -> str:
    if int(value) > MAX_SAFE_PAISE:
        raise ValueError("Amount exceeds safe limit")
    return value


PaiseString = Annotated[
    str,
    StringConstraints(pattern=r"^\d+$", max_length=32),
    Field(
        description="Non-negative integer paise serialized as a decimal string.",
        json_schema_extra={"x-max-safe-integer": MAX_SAFE_PAISE},
    ),
    AfterValidator(validate_paise),
]


class ContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class VoiceIntentType(str, Enum):
    LOG_EXPENSE = "LOG_EXPENSE"
    LOG_INCOME = "LOG_INCOME"
    TRANSFER_FUNDS = "TRANSFER_FUNDS"
    CHECK_BALANCE = "CHECK_BALANCE"
    CHECK_SAFE_TO_SPEND = "CHECK_SAFE_TO_SPEND"
    CREATE_GOAL = "CREATE_GOAL"
    ADD_TO_GOAL = "ADD_TO_GOAL"
    CHECK_CREDIT_PASSPORT = "CHECK_CREDIT_PASSPORT"
    SIMULATE_AFFORDABILITY = "SIMULATE_AFFORDABILITY"
    CHECK_OBLIGATIONS = "CHECK_OBLIGATIONS"
    UNKNOWN = "UNKNOWN"


class AdaptiveMode(str, Enum):
    STANDARD = "STANDARD"
    MERCHANT = "MERCHANT"
    WORKER = "WORKER"
    SENIOR_SHIELD = "SENIOR_SHIELD"


class Language(str, Enum):
    EN_IN = "en-IN"
    HI_IN = "hi-IN"
    OR_IN = "or-IN"
    BN_IN = "bn-IN"


class RiskDecision(str, Enum):
    ALLOW = "ALLOW"
    WARN = "WARN"
    VERIFY = "VERIFY"
    REVIEW = "REVIEW"


class ProposalResponse(ContractModel):
    proposal_only: Literal[True] = True


class SpeechTranscribeRequest(ContractModel):
    audio_base64: str = Field(min_length=1, max_length=12_000_000)
    mime_type: str = Field(pattern=r"^audio/[A-Za-z0-9.+-]+$")
    language: Language = Language.HI_IN

    @field_validator("audio_base64")
    @classmethod
    def validate_audio_base64(cls, value: str) -> str:
        try:
            base64.b64decode(value, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("Audio must be valid base64") from exc
        return value


class SpeechTranscribeResponse(ProposalResponse):
    transcript: str = Field(min_length=1, max_length=2000)
    language: Language
    confidence: float | None = Field(default=None, ge=0, le=1)


class SpeechSynthesizeRequest(ContractModel):
    text: str = Field(min_length=1, max_length=2000)
    language: Language = Language.HI_IN


class SpeechSynthesizeResponse(ProposalResponse):
    audio_base64: str = Field(min_length=1, max_length=12_000_000)
    mime_type: str = Field(pattern=r"^audio/[A-Za-z0-9.+-]+$")

    @field_validator("audio_base64")
    @classmethod
    def validate_audio_base64(cls, value: str) -> str:
        try:
            base64.b64decode(value, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("Audio must be valid base64") from exc
        return value


class IntentExtractRequest(ContractModel):
    transcript: str = Field(min_length=1, max_length=2000)
    language: Language = Language.HI_IN
    adaptive_mode: AdaptiveMode = AdaptiveMode.STANDARD


class IntentExtractResponse(ProposalResponse):
    intent_type: VoiceIntentType
    amount_paise: PaiseString | None = None
    category_hint: str | None = Field(default=None, max_length=80)
    merchant_hint: str | None = Field(default=None, max_length=120)
    confidence: float = Field(ge=0, le=1)
    requires_clarification: bool = False
    clarification_prompt: str | None = Field(default=None, max_length=300)


class ExpenseClassifyRequest(ContractModel):
    description: str = Field(min_length=1, max_length=500)
    merchant_name: str | None = Field(default=None, max_length=120)
    category_options: list[Annotated[str, Field(min_length=1, max_length=80)]] = (
        Field(default_factory=list, max_length=100)
    )


class ExpenseClassifyResponse(ProposalResponse):
    category_hint: str | None = Field(default=None, max_length=80)
    confidence: float = Field(ge=0, le=1)
    requires_clarification: bool


class IncomeObservation(ContractModel):
    occurred_on: date
    amount_paise: PaiseString


class IncomeAnalyzeRequest(ContractModel):
    observations: list[IncomeObservation] = Field(max_length=365)


class IncomeAnalyzeResponse(ProposalResponse):
    observation_count: int = Field(ge=0)
    total_paise: PaiseString
    median_paise: PaiseString | None = None
    pattern: Literal["INSUFFICIENT_DATA", "CONSISTENT", "VARIABLE"]


class IncomeForecastRequest(IncomeAnalyzeRequest):
    observations: list[IncomeObservation] = Field(min_length=1, max_length=365)
    forecast_horizon_days: int = Field(default=30, ge=1, le=90)


class IncomeForecastPoint(ContractModel):
    forecast_date: date
    amount_paise: PaiseString


class IncomeForecastResponse(ProposalResponse):
    forecast_horizon_days: int = Field(ge=1, le=90)
    points: list[IncomeForecastPoint]


class RiskEvaluateRequest(ContractModel):
    amount_paise: PaiseString
    recipient_identifier: str = Field(min_length=1, max_length=160)
    is_first_time_recipient: bool = False
    is_active_unknown_call: bool = False
    usual_daily_spend_paise: PaiseString = "184000"


class RiskEvaluateResponse(ProposalResponse):
    risk_score: int = Field(ge=0, le=100)
    decision: RiskDecision
    reasons: list[str] = Field(max_length=20)


class RecommendationContext(ContractModel):
    monthly_income_paise: PaiseString | None = None
    monthly_expenses_paise: PaiseString | None = None
    emergency_savings_paise: PaiseString | None = None
    unpaid_obligations_paise: PaiseString | None = None


class RecommendationsGenerateRequest(ContractModel):
    language: Language = Language.HI_IN
    context: RecommendationContext


class RecommendationProposal(ContractModel):
    code: Literal[
        "REVIEW_SPENDING",
        "BUILD_EMERGENCY_SAVINGS",
        "REVIEW_OBLIGATIONS",
        "NO_ACTION",
    ]
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=300)
    amount_paise: PaiseString | None = None


class RecommendationsGenerateResponse(ProposalResponse):
    recommendations: list[RecommendationProposal] = Field(max_length=10)


class CreditAnalyzeRequest(ContractModel):
    monthly_income_paise: PaiseString
    monthly_expenses_paise: PaiseString
    emergency_savings_paise: PaiseString
    unpaid_obligations_paise: PaiseString = "0"


class CreditFactor(ContractModel):
    code: Literal[
        "INCOME_PROVIDED",
        "EXPENSES_PROVIDED",
        "SAVINGS_PROVIDED",
        "OBLIGATIONS_PROVIDED",
    ]
    observed: bool


class CreditAnalyzeResponse(ProposalResponse):
    factors: list[CreditFactor] = Field(max_length=10)
    monthly_surplus_paise: PaiseString | None = None
    monthly_deficit_paise: PaiseString | None = None
    savings_coverage_days: int | None = Field(default=None, ge=0)
    disclaimer: str = Field(max_length=300)


class AssistantRespondRequest(ContractModel):
    message: str = Field(min_length=1, max_length=2000)
    language: Language = Language.HI_IN


class AssistantRespondResponse(ProposalResponse):
    reply: str = Field(min_length=1, max_length=2000)
    citations: list[str] = Field(max_length=20)
    proposed_intent: IntentExtractResponse | None = None
