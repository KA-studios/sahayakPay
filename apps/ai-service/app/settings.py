import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    internal_ai_key: str | None
    speech_transcribe_url: str | None
    speech_transcribe_model: str | None
    speech_synthesize_url: str | None
    structured_ai_url: str | None
    provider_api_key: str | None


def get_settings() -> Settings:
    return Settings(
        internal_ai_key=os.getenv("INTERNAL_AI_KEY"),
        speech_transcribe_url=os.getenv("SPEECH_TRANSCRIBE_URL"),
        speech_transcribe_model=os.getenv("SPEECH_TRANSCRIBE_MODEL"),
        speech_synthesize_url=os.getenv("SPEECH_SYNTHESIZE_URL"),
        structured_ai_url=os.getenv("STRUCTURED_AI_URL"),
        provider_api_key=os.getenv("LLM_API_KEY"),
    )
