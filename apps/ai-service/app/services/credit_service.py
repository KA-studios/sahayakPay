from app.schemas import (
    CreditAnalyzeRequest,
    CreditAnalyzeResponse,
    CreditFactor,
)


def analyze_credit(request: CreditAnalyzeRequest) -> CreditAnalyzeResponse:
    monthly_income = int(request.monthly_income_paise)
    monthly_expenses = int(request.monthly_expenses_paise)
    savings = int(request.emergency_savings_paise)
    obligations = int(request.unpaid_obligations_paise)
    surplus = max(monthly_income - monthly_expenses - obligations, 0)
    deficit = max(monthly_expenses + obligations - monthly_income, 0)
    coverage_days = (
        (savings * 30) // monthly_expenses if monthly_expenses else None
    )
    return CreditAnalyzeResponse(
        factors=[
            CreditFactor(code="INCOME_PROVIDED", observed=monthly_income > 0),
            CreditFactor(code="EXPENSES_PROVIDED", observed=monthly_expenses > 0),
            CreditFactor(code="SAVINGS_PROVIDED", observed=savings > 0),
            CreditFactor(code="OBLIGATIONS_PROVIDED", observed=obligations > 0),
        ],
        monthly_surplus_paise=str(surplus) if deficit == 0 else None,
        monthly_deficit_paise=str(deficit) if deficit else None,
        savings_coverage_days=coverage_days,
        disclaimer=(
            "This is a summary of supplied figures, not a credit score, lending "
            "decision, or guarantee of credit."
        ),
    )
