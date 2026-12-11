from fastapi import APIRouter

from app.schemas import AssistantRespondRequest, AssistantRespondResponse
from app.services.assistant_service import respond

router = APIRouter()


@router.post("/assistant/respond", response_model=AssistantRespondResponse)
async def assistant_respond(
    payload: AssistantRespondRequest,
) -> AssistantRespondResponse:
    return await respond(payload)
