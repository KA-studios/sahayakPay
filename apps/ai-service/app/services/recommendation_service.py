from app.schemas import (
    RecommendationProposal,
    RecommendationsGenerateRequest,
    RecommendationsGenerateResponse,
)


def generate_recommendations(
    request: RecommendationsGenerateRequest,
) -> RecommendationsGenerateResponse:
    context = request.context
    recommendations: list[RecommendationProposal] = []

    if (
        context.monthly_income_paise is not None
        and context.monthly_expenses_paise is not None
        and int(context.monthly_expenses_paise) > int(context.monthly_income_paise)
    ):
        recommendations.append(
            RecommendationProposal(
                code="REVIEW_SPENDING",
                title="Review monthly spending",
                description="Reported monthly expenses exceed reported monthly income.",
            )
        )

    if context.emergency_savings_paise in {None, "0"}:
        recommendations.append(
            RecommendationProposal(
                code="BUILD_EMERGENCY_SAVINGS",
                title="Review emergency savings",
                description="Consider setting a savings goal that fits your circumstances.",
            )
        )

    if context.unpaid_obligations_paise not in {None, "0"}:
        recommendations.append(
            RecommendationProposal(
                code="REVIEW_OBLIGATIONS",
                title="Review upcoming obligations",
                description="Check the due dates and amounts of your reported obligations.",
                amount_paise=context.unpaid_obligations_paise,
            )
        )

    if not recommendations:
        recommendations.append(
            RecommendationProposal(
                code="NO_ACTION",
                title="No recommendation from the supplied data",
                description="Review your records regularly; this proposal is not financial advice.",
            )
        )

    return RecommendationsGenerateResponse(recommendations=recommendations)
