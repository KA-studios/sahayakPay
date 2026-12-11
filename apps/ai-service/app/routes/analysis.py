from fastapi import APIRouter

from app.schemas import (
    CreditAnalyzeRequest,
    CreditAnalyzeResponse,
    ExpenseClassifyRequest,
    ExpenseClassifyResponse,
    IncomeAnalyzeRequest,
    IncomeAnalyzeResponse,
    IncomeForecastRequest,
    IncomeForecastResponse,
    RecommendationsGenerateRequest,
    RecommendationsGenerateResponse,
    RiskEvaluateRequest,
    RiskEvaluateResponse,
)
from app.services.credit_service import analyze_credit
from app.services.expense_service import classify_expense
from app.services.income_service import analyze_income, forecast_income
from app.services.recommendation_service import generate_recommendations
from app.services.risk_service import evaluate_risk

router = APIRouter()


@router.post("/expenses/classify", response_model=ExpenseClassifyResponse)
def classify_expense_route(
    payload: ExpenseClassifyRequest,
) -> ExpenseClassifyResponse:
    return classify_expense(payload)


@router.post("/income/analyze", response_model=IncomeAnalyzeResponse)
def analyze_income_route(payload: IncomeAnalyzeRequest) -> IncomeAnalyzeResponse:
    return analyze_income(payload)


@router.post("/income/forecast", response_model=IncomeForecastResponse)
def forecast_income_route(
    payload: IncomeForecastRequest,
) -> IncomeForecastResponse:
    return forecast_income(payload)


@router.post("/risk/evaluate", response_model=RiskEvaluateResponse)
async def evaluate_risk_route(
    payload: RiskEvaluateRequest,
) -> RiskEvaluateResponse:
    return await evaluate_risk(payload)


@router.post(
    "/recommendations/generate",
    response_model=RecommendationsGenerateResponse,
)
def generate_recommendations_route(
    payload: RecommendationsGenerateRequest,
) -> RecommendationsGenerateResponse:
    return generate_recommendations(payload)


@router.post("/credit/analyze", response_model=CreditAnalyzeResponse)
def analyze_credit_route(payload: CreditAnalyzeRequest) -> CreditAnalyzeResponse:
    return analyze_credit(payload)
