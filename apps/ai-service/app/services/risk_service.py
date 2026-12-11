from app.providers.structured import request_structured
from app.schemas import RiskEvaluateRequest, RiskEvaluateResponse


async def evaluate_risk(request: RiskEvaluateRequest) -> RiskEvaluateResponse:
    return await request_structured(
        "risk.evaluate",
        request.model_dump(mode="json"),
        RiskEvaluateResponse,
    )
