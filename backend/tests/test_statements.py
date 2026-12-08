from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from openpyxl import Workbook
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.database import Base
from app.ledger import TransactionIn, current_cash
from app.models import Business, Transaction
from app.statements import StatementError, csv_text, existing_import_keys, import_key, read_statement


def test_map_csv_and_reject_invalid_rows_without_changing_valid_money():
    today = date.today()
    content = (f"When,Value USD,Flow,Note\n{today},12.30,Credit,Receipt\n"
               f"{today},12.345,Debit,Too precise\n{today},1,Unknown,Invalid type\n"
               f"{today + timedelta(days=1)},20,Debit,Future entry\n,2,Debit,Missing date\n").encode()
    before = read_statement("bank.csv", BytesIO(content), allow_unmapped=True)
    assert before["mapping_required"] and before["columns"] == ["When", "Value USD", "Flow", "Note"]
    after = read_statement("bank.csv", BytesIO(content),
                           {"date": "When", "amount": "Value USD", "kind": "Flow", "description": "Note"})
    assert [error["line"] for error in after["errors"]] == [3, 4, 5, 6]
    assert after["rows"] == [{"kind": "income", "date": today.isoformat(), "amount": "12.30",
                              "category": "Other Income", "description": "Receipt", "status": "completed",
                              "payment_method": "Imported"}]


def test_real_xlsx_preview_preserves_codes_and_rejects_invalid_formats():
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(["Date", "Amount", "Kind", "Category", "Memo"])
    sheet.append([date.today(), 12.34, "debit", "Books", "000021"])
    stream = BytesIO()
    workbook.save(stream)
    workbook.close()
    stream.seek(0)
    row = read_statement("ledger.xlsx", stream)["rows"][0]
    assert (row["amount"], row["description"], row["kind"]) == ("12.34", "000021", "expense")
    for name, code in (("ledger.xlsx", 400), ("ledger.txt", 415)):
        with pytest.raises(StatementError) as exc:
            read_statement(name, BytesIO(b"ordinary text"))
        assert exc.value.status_code == code


def test_statement_row_limit_and_export_text():
    data = b"date,amount\n" + b"2026-01-01,10\n" * 10001
    with pytest.raises(StatementError) as exc:
        read_statement("ledger.csv", BytesIO(data))
    assert exc.value.status_code == 413
    assert csv_text("=1+1") == "'=1+1"
    assert csv_text("Reference 123") == "Reference 123"
    assert csv_text(Decimal("-3.10")) == Decimal("-3.10")


def test_import_identity_and_cash_survive_edits_restart_and_deletion(tmp_path):
    url = f"sqlite:///{(tmp_path / 'imports.db').as_posix()}"
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    item = TransactionIn(kind="expense", date=date.today(), amount="1.50", category="Books")
    try:
        with Session(engine) as db:
            business, other = Business(name="Studio", opening_cash=10), Business(name="Other")
            db.add_all([business, other])
            db.flush()
            entry = Transaction(business_id=business.id, **item.model_dump())
            db.add(entry)
            db.commit()
            business_id, entry_id = business.id, entry.id
            assert existing_import_keys(db, business_id, [item]) == {import_key(item)}
            assert existing_import_keys(db, other.id, [item]) == set()
            assert current_cash(db, business) == Decimal("8.50")
            entry.amount = Decimal("2.75")
            db.commit()
    finally:
        engine.dispose()

    reopened = create_engine(url)
    try:
        with Session(reopened) as db:
            business = db.get(Business, business_id)
            assert current_cash(db, business) == Decimal("7.25")
            assert not existing_import_keys(db, business_id, [item])
            db.delete(db.get(Transaction, entry_id))
            db.commit()
            assert current_cash(db, business) == Decimal("10.00")
    finally:
        reopened.dispose()
