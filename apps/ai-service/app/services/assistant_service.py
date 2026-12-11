from app.providers.structured import request_structured
from app.schemas import (
    AssistantRespondRequest,
    AssistantRespondResponse,
    IntentExtractRequest,
    VoiceIntentType,
)
from app.services.intent_service import extract_intent
from app.settings import get_settings


async def respond(request: AssistantRespondRequest) -> AssistantRespondResponse:
    if get_settings().structured_ai_url:
        return await request_structured(
            "assistant.respond",
            request.model_dump(mode="json"),
            AssistantRespondResponse,
        )
    intent = extract_intent(
        IntentExtractRequest(transcript=request.message, language=request.language)
    )
    if intent.intent_type == VoiceIntentType.UNKNOWN:
        reply = (
            "कृपया अपने सवाल को थोड़ा और स्पष्ट करके पूछें।"
            if request.language.value == "hi-IN"
            else "Please rephrase your question with a little more detail."
        )
    else:
        reply = (
            "यह एक सुझाव है। आगे बढ़ने से पहले कृपया विवरण की समीक्षा और पुष्टि करें।"
            if request.language.value == "hi-IN"
            else "This is a proposal. Review and confirm the details before proceeding."
        )
    return AssistantRespondResponse(
        reply=reply,
        citations=[],
        proposed_intent=intent,
    )
