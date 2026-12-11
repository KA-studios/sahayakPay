from collections import defaultdict
from datetime import date, timedelta

from app.schemas import (
    IncomeAnalyzeRequest,
    IncomeAnalyzeResponse,
    IncomeForecastPoint,
    IncomeForecastRequest,
    IncomeForecastResponse,
)


def analyze_income(request: IncomeAnalyzeRequest) -> IncomeAnalyzeResponse:
    amounts = sorted(int(item.amount_paise) for item in request.observations)
    total = sum(amounts)
    count = len(amounts)
    median = None
    if count:
        middle = count // 2
        median_value = (
            amounts[middle]
            if count % 2
            else (amounts[middle - 1] + amounts[middle]) // 2
        )
        median = str(median_value)

    if count < 2:
        pattern = "INSUFFICIENT_DATA"
    elif amounts[0] == amounts[-1]:
        pattern = "CONSISTENT"
    else:
        pattern = "VARIABLE"

    return IncomeAnalyzeResponse(
        observation_count=count,
        total_paise=str(total),
        median_paise=median,
        pattern=pattern,
    )


def forecast_income(request: IncomeForecastRequest) -> IncomeForecastResponse:
    daily_totals: dict[date, int] = defaultdict(int)
    for observation in request.observations:
        daily_totals[observation.occurred_on] += int(observation.amount_paise)

    daily_rate = 0
    if daily_totals:
        first_date = min(daily_totals)
        last_date = max(daily_totals)
        observed_days = (last_date - first_date).days + 1
        daily_rate = sum(daily_totals.values()) // observed_days
        forecast_start = last_date + timedelta(days=1)
    else:
        forecast_start = None

    points = []
    if forecast_start is not None:
        points = [
            IncomeForecastPoint(
                forecast_date=forecast_start + timedelta(days=offset),
                amount_paise=str(daily_rate),
            )
            for offset in range(request.forecast_horizon_days)
        ]

    return IncomeForecastResponse(
        forecast_horizon_days=request.forecast_horizon_days,
        points=points,
    )
