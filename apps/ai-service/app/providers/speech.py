import base64
import mimetypes

from fastapi import HTTPException, status

from app.providers.http_json import (
    post_json,
    post_multipart,
    validate_provider_response,
)
from app.schemas import (
    SpeechSynthesizeRequest,
    SpeechSynthesizeResponse,
    SpeechTranscribeRequest,
    SpeechTranscribeResponse,
)
from app.settings import get_settings


async def transcribe(
    request: SpeechTranscribeRequest,
) -> SpeechTranscribeResponse:
    settings = get_settings()
    if not settings.speech_transcribe_model:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The speech transcription model is not configured",
        )
    extension = mimetypes.guess_extension(request.mime_type) or ".audio"
    response = await post_multipart(
        settings.speech_transcribe_url,
        f"speech{extension}",
        base64.b64decode(request.audio_base64),
        request.mime_type,
        {
            "model": settings.speech_transcribe_model,
            "language": request.language.value.split("-", maxsplit=1)[0],
            "response_format": "json",
        },
        settings.provider_api_key,
    )
    return validate_provider_response(
        SpeechTranscribeResponse,
        {
            "transcript": response.get("text"),
            "language": request.language.value,
            "confidence": response.get("confidence"),
        },
    )


async def synthesize(
    request: SpeechSynthesizeRequest,
) -> SpeechSynthesizeResponse:
    settings = get_settings()
    response = await post_json(
        settings.speech_synthesize_url,
        request.model_dump(mode="json"),
        settings.provider_api_key,
    )
    return validate_provider_response(SpeechSynthesizeResponse, response)
