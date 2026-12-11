import re
from decimal import Decimal, InvalidOperation

from app.schemas import (
    IntentExtractRequest,
    IntentExtractResponse,
    MAX_SAFE_PAISE,
    VoiceIntentType,
)
from app.providers.structured import request_structured
from app.settings import get_settings

AMOUNT_PATTERN = re.compile(
    r"(?<![\w.-])(?:₹\s*|rs\.?\s*)?((?:\d{1,3}(?:,\d{2})*,\d{3}|\d+)(?:\.\d{1,2})?)(?![\d,]|\.\d)",
    re.IGNORECASE,
)
MERCHANT_PATTERN = re.compile(r"\b(?:at|from)\s+([A-Za-z0-9 &'’-]{2,60})", re.I)


def _intent_for(transcript: str) -> VoiceIntentType:
    text = transcript.casefold()
    rules = (
        (r"(भेजें|भेजो|पैसे भेज|ट्रांसफर)", VoiceIntentType.TRANSFER_FUNDS),
        (r"\b(transfer|send money|bhej(?:o|na)?|paise bhej)\b", VoiceIntentType.TRANSFER_FUNDS),
        (r"(बिल|किस्त|देय राशि)", VoiceIntentType.CHECK_OBLIGATIONS),
        (r"\b(obligation|bill|due date|kisht|emi due)\b", VoiceIntentType.CHECK_OBLIGATIONS),
        (r"(क्रेडिट पासपोर्ट|क्रेडिट प्रोफ़ाइल|क्रेडिट स्कोर)", VoiceIntentType.CHECK_CREDIT_PASSPORT),
        (r"\b(credit passport|credit profile|credit score)\b", VoiceIntentType.CHECK_CREDIT_PASSPORT),
        (r"(कर्ज़ की क्षमता|लोन की क्षमता)", VoiceIntentType.SIMULATE_AFFORDABILITY),
        (r"\b(affordability|loan simulation|loan afford)\b", VoiceIntentType.SIMULATE_AFFORDABILITY),
        (r"(सुरक्षित खर्च|खर्च कर सकता)", VoiceIntentType.CHECK_SAFE_TO_SPEND),
        (r"\b(safe to spend|kharch kar sakta)\b", VoiceIntentType.CHECK_SAFE_TO_SPEND),
        (r"(बैलेंस|शेष राशि|कितना पैसा)", VoiceIntentType.CHECK_BALANCE),
        (r"\b(balance|kitna paisa|account mein kitna)\b", VoiceIntentType.CHECK_BALANCE),
        (r"(लक्ष्य में जोड़)", VoiceIntentType.ADD_TO_GOAL),
        (r"\b(add to goal|goal mein jod|goal mein daal)\b", VoiceIntentType.ADD_TO_GOAL),
        (r"(लक्ष्य बनाओ|बचत लक्ष्य)", VoiceIntentType.CREATE_GOAL),
        (r"\b(create goal|new goal|goal banao|bachat goal)\b", VoiceIntentType.CREATE_GOAL),
        (r"(वेतन|कमाई|प्राप्त हुआ|आय)", VoiceIntentType.LOG_INCOME),
        (r"\b(income|salary|received|earned|kamai|mila|aaye|becha)\b", VoiceIntentType.LOG_INCOME),
        (r"(खर्च|भुगतान किया|दिया|खरीदा)", VoiceIntentType.LOG_EXPENSE),
        (r"\b(expense|spent|paid|kharch|kharcha|diya|kharida)\b", VoiceIntentType.LOG_EXPENSE),
    )
    for pattern, intent in rules:
        if re.search(pattern, text):
            return intent
    return VoiceIntentType.UNKNOWN


def _amount_paise(transcript: str) -> str | None:
    match = AMOUNT_PATTERN.search(transcript)
    if not match:
        return None
    try:
        amount = Decimal(match.group(1).replace(",", ""))
    except InvalidOperation:
        return None
    amount_paise = int(amount * 100)
    if amount_paise > MAX_SAFE_PAISE:
        return None
    return str(amount_paise)


def extract_intent(request: IntentExtractRequest) -> IntentExtractResponse:
    intent = _intent_for(request.transcript)
    amount = _amount_paise(request.transcript)
    merchant_match = MERCHANT_PATTERN.search(request.transcript)
    merchant = merchant_match.group(1).strip(" .,-") if merchant_match else None
    needs_amount = intent in {
        VoiceIntentType.LOG_EXPENSE,
        VoiceIntentType.LOG_INCOME,
        VoiceIntentType.TRANSFER_FUNDS,
    }
    needs_clarification = intent == VoiceIntentType.UNKNOWN or (
        needs_amount and amount is None
    )
    prompt = None
    if needs_clarification:
        prompt = (
            "कृपया बताएं कि आप क्या करना चाहते हैं और कितनी राशि है।"
            if request.language.value == "hi-IN"
            else "Please clarify what you want to do and the amount, if applicable."
        )

    return IntentExtractResponse(
        intent_type=intent,
        amount_paise=amount,
        merchant_hint=merchant,
        confidence=0.85 if intent != VoiceIntentType.UNKNOWN else 0.2,
        requires_clarification=needs_clarification,
        clarification_prompt=prompt,
    )


async def extract_intent_proposal(
    request: IntentExtractRequest,
) -> IntentExtractResponse:
    if get_settings().structured_ai_url:
        return await request_structured(
            "intents.extract",
            request.model_dump(mode="json"),
            IntentExtractResponse,
        )
    return extract_intent(request)
