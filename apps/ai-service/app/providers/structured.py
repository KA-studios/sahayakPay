from typing import TypeVar

from pydantic import BaseModel

from app.providers.http_json import post_json, validate_provider_response
from app.settings import get_settings

ResponseModel = TypeVar("ResponseModel", bound=BaseModel)


async def request_structured(
    operation: str,
    payload: dict[str, object],
    response_model: type[ResponseModel],
) -> ResponseModel:
    settings = get_settings()
    result = await post_json(
        settings.structured_ai_url,
        {"operation": operation, "input": payload},
        settings.provider_api_key,
    )
    return validate_provider_response(response_model, result)
