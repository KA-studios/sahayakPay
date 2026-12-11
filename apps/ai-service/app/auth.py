import secrets

from fastapi import Header, HTTPException, status

from app.settings import get_settings


def verify_internal_key(
    x_internal_ai_key: str | None = Header(default=None),
) -> None:
    expected = get_settings().internal_ai_key
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Internal service authentication is not configured",
        )
    if x_internal_ai_key is None or not secrets.compare_digest(
        x_internal_ai_key, expected
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service credential",
        )
