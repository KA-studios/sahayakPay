from fastapi import APIRouter

from app.providers.speech import synthesize, transcribe
from app.schemas import (
    SpeechSynthesizeRequest,
    SpeechSynthesizeResponse,
    SpeechTranscribeRequest,
    SpeechTranscribeResponse,
)

router = APIRouter()


@router.post("/speech/transcribe", response_model=SpeechTranscribeResponse)
async def transcribe_speech(
    payload: SpeechTranscribeRequest,
) -> SpeechTranscribeResponse:
    return await transcribe(payload)


@router.post("/speech/synthesize", response_model=SpeechSynthesizeResponse)
async def synthesize_speech(
    payload: SpeechSynthesizeRequest,
) -> SpeechSynthesizeResponse:
    return await synthesize(payload)
