import re

from app.schemas import ExpenseClassifyRequest, ExpenseClassifyResponse


def classify_expense(request: ExpenseClassifyRequest) -> ExpenseClassifyResponse:
    text = f"{request.description} {request.merchant_name or ''}".casefold()
    text_terms = set(re.findall(r"[a-z0-9]+", text))
    matches: list[tuple[str, float]] = []
    for option in request.category_options:
        category_terms = set(re.findall(r"[a-z0-9]+", option.casefold()))
        if not category_terms:
            continue
        overlap = len(text_terms & category_terms) / len(category_terms)
        if overlap >= 0.5:
            matches.append((option, overlap))

    if matches:
        best_score = max(score for _, score in matches)
        best_matches = [name for name, score in matches if score == best_score]
    else:
        best_score = 0.0
        best_matches = []
    if len(best_matches) == 1:
        return ExpenseClassifyResponse(
            category_hint=best_matches[0],
            confidence=min(best_score, 0.9),
            requires_clarification=False,
        )
    return ExpenseClassifyResponse(
        category_hint=None,
        confidence=0.0,
        requires_clarification=True,
    )
