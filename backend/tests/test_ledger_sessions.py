from datetime import date, timedelta
from decimal import Decimal
import time

import jwt
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import sessions
from app.database import Base
from app.ledger import current_cash, month_start, monthly_activity, operating_totals, outstanding, outstanding_totals
from app.models import Business, Invoice, RevokedSession, Transaction


def test_invoice_balance_wins_over_scheduled_copy_after_partial_or_full_payment(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'ledger.db').as_posix()}")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as db:
            business = Business(name="Shop", currency="USD", opening_cash=Decimal("25.21"))
            db.add(business)
            db.flush()
            common = {"business_id": business.id, "category": "Sales"}
            invoices = [Invoice(**common, invoice_number=f"A-{i}", direction="receivable", currency="USD",
                                issue_date=date.today(), due_date=date.today(), amount=Decimal("50.00"),
                                amount_paid=paid, counterparty="Customer") for i, paid in enumerate([10, 0, 50])]
            db.add_all(invoices)
            for ref, kind, status, amount in [("a-0", "income", "scheduled", 50), ("a-2", "income", "pending", 50),
                                              ("a-0", "expense", "pending", 12), (None, "transfer", "pending", 30),
                                              (None, "expense", "completed", Decimal("3.12"))]:
                db.add(Transaction(**common, kind=kind, date=date.today(), reference=ref, status=status, amount=amount))
            db.commit()
            assert outstanding_totals(*outstanding(db, business)) == (Decimal("90"), Decimal("12"))
            assert current_cash(db, business) == Decimal("22.09")
    finally:
        engine.dispose()


def test_revocation_survives_new_session_and_preserves_other_devices(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'sessions.db').as_posix()}")
    Base.metadata.create_all(engine)
    secret = "test-fixture-key-for-signature-validation-only"
    token, other_device = sessions.issue(1, secret), sessions.issue(1, secret)
    expires = sessions.claims(token, secret)["exp"]
    legacy = jwt.encode({"sub": "1", "exp": expires}, secret, algorithm="HS256")
    try:
        with Session(engine) as db:
            db.add(RevokedSession(token_digest="expired", expires_at=int(time.time()) - 1))
            db.commit()
            sessions.revoke(db, token, expires)
            sessions.revoke(db, token, expires)
            sessions.revoke(db, legacy, sessions.claims(legacy, secret)["exp"])
        engine.dispose()
        with Session(engine) as db:
            assert db.get(RevokedSession, sessions.digest(token))
            assert db.get(RevokedSession, sessions.digest(legacy))
            assert db.get(RevokedSession, sessions.digest(other_device)) is None
            assert db.get(RevokedSession, "expired") is None
    finally:
        engine.dispose()


def test_calendar_month_aggregation_matches_scoped_operating_totals(tmp_path):
    engine = create_engine(f"sqlite:///{(tmp_path / 'history.db').as_posix()}")
    Base.metadata.create_all(engine)
    last_month = month_start(1) - timedelta(days=1)
    today = date.today()
    try:
        with Session(engine) as db:
            business, other = Business(name="Studio"), Business(name="Other")
            db.add_all([business, other])
            db.flush()
            for owner, kind, day, amount, status in [
                (business, "income", last_month, "9.87", "completed"),
                (business, "income", today, "3.20", "completed"),
                (business, "expense", today, "1.52", "completed"),
                (business, "transfer", today, "5.00", "completed"),
                (business, "expense", today, "7.00", "scheduled"),
                (other, "income", today, "20.00", "completed"),
            ]:
                db.add(Transaction(business_id=owner.id, kind=kind, date=day, amount=Decimal(amount),
                                   category="General", status=status))
            db.commit()
            monthly = monthly_activity(db, business, 3)
            assert [row["net_cash_flow"] for row in monthly] == [0, 9.87, 1.68]
            assert monthly_activity(db, business, 1, kind="expense")[0]["revenue"] == 0
            assert operating_totals(db, business, month_start(1), today) == {
                "income": Decimal("3.20"), "expense": Decimal("1.52")}
    finally:
        engine.dispose()
