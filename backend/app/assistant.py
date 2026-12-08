"""Questions select a calculation. The tenant ledger supplies every figure."""

import os
import re
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .ledger import operating_totals
from .models import Business, Transaction

Period = Literal["this_month", "last_month", "last_30_days"]


class Question(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=400)]


class Intent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    metric: Literal["summary", "revenue", "spending", "largest_expense", "unsupported"]
    period: Period


class Figure(BaseModel):
    label: str
    amount: str
    previous_amount: str | None = None


class Answer(BaseModel):
    status: Literal["answered", "empty", "unsupported"]
    interpretation: Literal["local", "model"]
    message: str
    currency: str
    start: date | None = None
    end: date | None = None
    previous_start: date | None = None
    previous_end: date | None = None
    figures: list[Figure] = Field(default_factory=list)


_PHRASES = {
    "summary": r"(?:summari[sz]e (?:our |my )?(?:cash flow|finances)|(?:cash flow|financial) summary|how did we do)",
    "revenue": r"(?:revenue|income|sales|(?:what (?:is|was)|show(?: me)?) (?:our |my |total )?(?:revenue|income|sales)|how much (?:did (?:we|i) (?:earn|receive)|came in))",
    "spending": r"(?:spending|expenses|(?:what (?:is|was)|show(?: me)?) (?:our |my |total )?(?:spending|expenses)|how much did (?:we|i) spend)",
    "largest_expense": r"(?:(?:what (?:is|was) |show (?:me )?)?(?:our |my |the )?(?:largest|top|biggest) (?:expense|spending)(?: category)?|where did (?:we|i) spend the most)",
}


def interpret(question: str):
    normalized = " ".join(question.casefold().strip(" ?.").split())
    period = "this_month"
    for suffix, code in (("this month", "this_month"), ("last month", "last_month"),
                         ("in the last 30 days", "last_30_days"), ("last 30 days", "last_30_days")):
        if normalized.endswith(" " + suffix):
            normalized = normalized.removesuffix(" " + suffix)
            period = code
            break
    for metric, pattern in _PHRASES.items():
        if re.fullmatch(pattern, normalized):
            return Intent(metric=metric, period=period), "local", ""
    fallback = Intent(metric="unsupported", period="this_month")
    key = os.getenv("FINSIGHT_OPENAI_API_KEY")
    if not key:
        return fallback, "local", ""
    try:
        response = httpx.post(
            "https://api.openai.com/v1/chat/completions", headers={"Authorization": f"Bearer {key}"},
            timeout=httpx.Timeout(6, connect=2), json={
                "model": os.getenv("FINSIGHT_OPENAI_MODEL") or "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": "Classify one workspace cash-basis ledger question. "
                     "Default to this_month. Use unsupported for external data, forecasts, named vendors, "
                     "extra filters, specific dates or requests outside the schema. Summary includes income, "
                     "spending and net cash flow. Return only the requested JSON."},
                    {"role": "user", "content": question}],
                "response_format": {"type": "json_schema", "json_schema": {
                    "name": "ledger_intent", "strict": True, "schema": Intent.model_json_schema()}},
                "max_completion_tokens": 100, "store": False})
        response.raise_for_status()
        return Intent.model_validate_json(response.json()["choices"][0]["message"]["content"]), "model", ""
    except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
        return fallback, "local", "Language interpretation is temporarily unavailable. "


def period_dates(period: Period, today: date):
    first = today.replace(day=1)
    last_month_end = first - timedelta(days=1)
    if period == "last_month":
        start = last_month_end.replace(day=1)
        previous_end = start - timedelta(days=1)
        return start, last_month_end, previous_end.replace(day=1), previous_end
    if period == "last_30_days":
        start = today - timedelta(days=29)
        return start, today, start - timedelta(days=30), start - timedelta(days=1)
    previous_start = last_month_end.replace(day=1)
    return first, today, previous_start, min(last_month_end, previous_start + timedelta(days=today.day - 1))


def answer_question(db: Session, business: Business, question: str, today: date) -> Answer:
    intent, interpretation, notice = interpret(question)
    base = {"interpretation": interpretation, "currency": business.currency}
    if intent.metric == "unsupported":
        return Answer(**base, status="unsupported", message=notice + "Ask about workspace revenue, spending, "
                      "cash flow or the largest expense category this month, last month or over the last 30 days.")
    start, end, prev_start, prev_end = period_dates(intent.period, today)
    base.update(start=start, end=end, previous_start=prev_start, previous_end=prev_end)
    scope = (Transaction.business_id == business.id, Transaction.status == "completed")

    current = operating_totals(db, business, start, end)
    if not current:
        return Answer(**base, status="empty", message="No completed income or expense entries in this period.")
    if intent.metric == "largest_expense":
        stmt = select(Transaction.category, func.sum(Transaction.amount).label("spent")).where(
            *scope, Transaction.kind == "expense", Transaction.date.between(start, end)
        ).group_by(Transaction.category).order_by(func.sum(Transaction.amount).desc(), Transaction.category).limit(1)
        row = db.execute(stmt).first()
        if row is None:
            return Answer(**base, status="empty", message="No completed expenses in this period.")
        return Answer(**base, status="answered", message="Largest expense category by recorded spending.",
                      figures=[Figure(label=row.category, amount=format(row.spent, ".2f"))])

    previous = operating_totals(db, business, prev_start, prev_end)

    def measures(values):
        income = values.get("income", Decimal("0"))
        spending = values.get("expense", Decimal("0"))
        return {"revenue": income, "spending": spending, "net": income - spending}

    now, then = measures(current), measures(previous)
    labels = {"revenue": "Revenue", "spending": "Spending", "net": "Net operating cash flow"}
    metrics = labels if intent.metric == "summary" else [intent.metric]
    return Answer(**base, status="answered", message="Calculated from completed workspace transactions.",
                  figures=[Figure(label=labels[m], amount=format(now[m], ".2f"),
                                  previous_amount=format(then[m], ".2f") if previous else None) for m in metrics])
