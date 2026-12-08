from datetime import date
from decimal import Decimal
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.assistant import Question, answer_question, interpret, period_dates
from app.database import Base
from app.models import Business, Transaction

TODAY = date(2026, 3, 15)


@pytest.fixture
def books(tmp_path, monkeypatch):
    monkeypatch.delenv("FINSIGHT_OPENAI_API_KEY", raising=False)
    url = f"sqlite:///{(tmp_path / 'books.db').as_posix()}"
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([Business(id=1, name="Studio", currency="EUR"), Business(id=2, name="Other", currency="USD")])
        db.flush()
        for tenant, kind, amount, day, status in [
            (1, "income", "120.51", TODAY, "completed"), (1, "expense", "20.32", TODAY, "completed"),
            (1, "expense", "3.11", date(2026, 2, 12), "completed"), (1, "income", "200", TODAY, "pending"),
            (1, "transfer", "25", TODAY, "completed"), (2, "income", "2250", TODAY, "completed")]:
            db.add(Transaction(business_id=tenant, kind=kind, category="Services", amount=Decimal(amount), date=day, status=status))
        db.commit()
    engine.dispose()
    # Reopen the file with a fresh engine, as a restarted API process would.
    reopened = create_engine(url)
    try:
        with Session(reopened) as db:
            yield db, db.get(Business, 1)
    finally:
        reopened.dispose()


def test_summary_uses_only_completed_workspace_cash_and_compares_periods(books):
    result = answer_question(*books, "Summarize cash flow this month", TODAY)
    assert result.start == date(2026, 3, 1) and result.previous_end == date(2026, 2, 15)
    assert [r.amount for r in result.figures] == ["120.51", "20.32", "100.19"]
    assert result.figures[1].previous_amount == "3.11" and result.currency == "EUR"


def test_largest_expense_is_ledger_category(books):
    result = answer_question(*books, "Largest expense last month?", TODAY)
    assert [(r.label, r.amount) for r in result.figures] == [("Services", "3.11")]


def test_no_activity_and_external_questions(books):
    assert answer_question(*books, "Revenue", date(2025, 1, 1)).status == "empty"
    result = answer_question(*books, "Share price of an external company?", TODAY)
    assert result.status == "unsupported" and result.figures == []


def test_comparison_at_month_boundary():
    assert period_dates("last_month", date(2024, 3, 31)) == (
        date(2024, 2, 1), date(2024, 2, 29), date(2024, 1, 1), date(2024, 1, 31))
    assert period_dates("this_month", date(2025, 3, 31))[-1] == date(2025, 2, 28)
    with pytest.raises(ValueError):
        Question(text="   ")


@pytest.mark.parametrize("outcome", ["limited", "timeout", "invalid", "success"])
def test_optional_interpreter_contract(books, monkeypatch, outcome):
    monkeypatch.setenv("FINSIGHT_OPENAI_API_KEY", "test-fixture")
    def provider(url, *, json, headers, timeout):
        assert json["messages"][1]["content"] == "Show my outgoings"
        assert "120.51" not in str(json) and "Studio" not in str(json)
        if outcome == "timeout":
            raise httpx.ReadTimeout("fixture")
        content = '{"metric":"spending","period":"this_month"}' if outcome == "success" else '{"amount":9999}'
        return httpx.Response(429 if outcome == "limited" else 200, request=httpx.Request("POST", url),
                              json={"choices": [{"message": {"content": content}}]})
    with patch("app.assistant.httpx.post", side_effect=provider):
        result = answer_question(*books, "Show my outgoings", TODAY)
        if outcome == "success":
            assert result.interpretation == "model" and result.figures[0].amount == "20.32"
        else:
            assert result.status == "unsupported" and result.figures == []
            assert interpret("How much did we spend last month?")[0].period == "last_month"
