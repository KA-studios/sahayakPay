from fastapi import Depends, FastAPI, HTTPException, status

from app.auth import verify_internal_key
from app.routes import analysis, assistant, intents, speech
from app.settings import get_settings

app = FastAPI(title="SahayakPay AI Service", version="0.2.0")


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok", "service": "sahayakpay-ai-service"}


@app.get("/readyz")
def readyz() -> dict[str, str]:
    if not get_settings().internal_ai_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Internal service authentication is not configured",
        )
    return {"status": "ready"}


for router in (speech.router, intents.router, analysis.router, assistant.router):
    app.include_router(
        router,
        prefix="/internal/v1",
        dependencies=[Depends(verify_internal_key)],
    )
