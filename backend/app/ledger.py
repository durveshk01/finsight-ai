from datetime import date, timedelta
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator
from sqlalchemy import case, extract, func, select
from sqlalchemy.orm import Session

from .models import Business, Invoice, Transaction


class TransactionIn(BaseModel):
    kind: Literal["income", "expense", "transfer"]
    category: str = Field(min_length=2, max_length=80)
    amount: Decimal = Field(gt=0, max_digits=16, decimal_places=2)
    date: date
    description: str = Field(default="", max_length=240)
    payment_method: str = Field(default="Bank transfer", max_length=48)
    status: Literal["completed", "pending", "scheduled"] = "completed"
    reference: str | None = Field(default=None, max_length=100)
    account_id: int | None = None
    to_account_id: int | None = None

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("category must contain at least two non-space characters")
        return cleaned


def month_start(months: int) -> date:
    today = date.today()
    month_index = today.year * 12 + today.month - 1 - max(months - 1, 0)
    year, zero_based_month = divmod(month_index, 12)
    return date(year, zero_based_month + 1, 1)


def monthly_activity(db: Session, business: Business, months: int = 6, kind: str | None = None) -> list[dict]:
    start_month = month_start(months)
    year, month = extract("year", Transaction.date), extract("month", Transaction.date)
    statement = select(year, month, Transaction.kind, func.sum(Transaction.amount)).where(
        Transaction.business_id == business.id, Transaction.status == "completed",
        Transaction.kind.in_(("income", "expense")), Transaction.date.between(start_month, date.today()),
    ).group_by(year, month, Transaction.kind)
    if kind:
        statement = statement.where(Transaction.kind == kind)
    totals: dict[str, dict[str, Decimal]] = {}
    cur = start_month
    for _ in range(months):
        key = cur.strftime("%Y-%m")
        totals[key] = {"income": Decimal("0"), "expense": Decimal("0")}
        next_month = (cur.replace(day=28) + timedelta(days=4)).replace(day=1)
        cur = next_month
    for year_number, month_number, entry_kind, amount in db.execute(statement):
        totals[f"{int(year_number):04d}-{int(month_number):02d}"][entry_kind] = amount
    return [{"month": key, "revenue": float(v["income"]), "expenses": float(v["expense"]),
             "net_cash_flow": float(v["income"] - v["expense"])} for key, v in totals.items()]


def operating_totals(db: Session, business: Business, start: date, end: date) -> dict[str, Decimal]:
    statement = select(Transaction.kind, func.sum(Transaction.amount)).where(
        Transaction.business_id == business.id, Transaction.status == "completed",
        Transaction.kind.in_(("income", "expense")), Transaction.date.between(start, end),
    ).group_by(Transaction.kind)
    return dict(db.execute(statement).all())


def current_cash(db: Session, business: Business) -> Decimal:
    signed = case((Transaction.kind == "income", Transaction.amount),
                  (Transaction.kind == "expense", -Transaction.amount), else_=0)
    net = db.scalar(select(func.sum(signed)).where(
        Transaction.business_id == business.id, Transaction.status == "completed", Transaction.date <= date.today()))
    return (business.opening_cash + (net or Decimal("0"))).quantize(Decimal("0.01"))


def outstanding(db: Session, business: Business) -> tuple[list[Transaction], list[Invoice]]:
    # An invoice's remaining balance is authoritative, including after full settlement.
    linked_invoice = select(Invoice.id).where(
        Invoice.business_id == Transaction.business_id,
        Invoice.direction == case((Transaction.kind == "income", "receivable"), else_="payable"),
        func.lower(func.trim(Invoice.invoice_number)) == func.lower(func.trim(Transaction.reference)),
    ).exists()
    pending = db.scalars(select(Transaction).where(
        Transaction.business_id == business.id, Transaction.kind.in_(("income", "expense")),
        Transaction.status.in_(("pending", "scheduled")), ~linked_invoice).order_by(Transaction.date, Transaction.id))
    invoices = db.scalars(select(Invoice).where(Invoice.business_id == business.id, Invoice.amount > Invoice.amount_paid))
    return list(pending), list(invoices)


def outstanding_totals(pending: list[Transaction], invoices: list[Invoice]) -> tuple[Decimal, Decimal]:
    totals = {"income": Decimal("0"), "expense": Decimal("0")}
    for row in pending:
        totals[row.kind] += row.amount
    for invoice in invoices:
        totals["income" if invoice.direction == "receivable" else "expense"] += invoice.amount - invoice.amount_paid
    return totals["income"], totals["expense"]
