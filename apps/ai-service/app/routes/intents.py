from fastapi import APIRouter

from app.schemas import IntentExtractRequest, IntentExtractResponse
from app.services.intent_service import extract_intent_proposal

router = APIRouter()


@router.post("/intents/extract", response_model=IntentExtractResponse)
async def extract_voice_intent(
    payload: IntentExtractRequest,
) -> IntentExtractResponse:
    return await extract_intent_proposal(payload)
