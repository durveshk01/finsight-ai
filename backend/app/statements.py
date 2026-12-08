"""Bank statement preview, duplicate recognition and spreadsheet text handling."""

import io
from collections.abc import Iterable
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import BinaryIO
from zipfile import BadZipFile, ZipFile

import pandas as pd
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .ledger import TransactionIn
from .models import Transaction


class StatementError(ValueError):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


def csv_text(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def import_key(row):
    return (row.date, row.kind, row.amount, row.category.casefold(), row.description, row.reference,
            row.account_id, row.to_account_id, row.status, row.payment_method)


def existing_import_keys(db: Session, business_id: int, rows: Iterable[TransactionIn]) -> set[tuple]:
    requested = {import_key(row) for row in rows}
    dates = sorted({key[0] for key in requested})
    existing = set()
    for offset in range(0, len(dates), 400):
        statement = select(Transaction.date, Transaction.kind, Transaction.amount, Transaction.category,
                           Transaction.description, Transaction.reference, Transaction.account_id,
                           Transaction.to_account_id, Transaction.status, Transaction.payment_method).where(
            Transaction.business_id == business_id, Transaction.date.in_(dates[offset:offset + 400]))
        for record in db.execute(statement.execution_options(yield_per=250)):
            key = import_key(record)
            if key in requested:
                existing.add(key)
    return existing


def read_statement(filename: str | None, source: BinaryIO, mapping: dict[str, str | None] | None = None,
                   allow_unmapped: bool = False) -> dict:
    if not filename or Path(filename).suffix.lower() not in {".csv", ".xlsx", ".xls"}:
        raise StatementError(415, "Upload a CSV or Excel file")
    raw = source.read(10 * 1024 * 1024 + 1)
    if len(raw) > 10 * 1024 * 1024:
        raise StatementError(413, "File is larger than 10 MB")
    suffix = Path(filename).suffix.lower()
    if suffix == ".xlsx":
        try:
            with ZipFile(io.BytesIO(raw)) as archive:
                if sum(member.file_size for member in archive.infolist()) > 32 * 1024 * 1024:
                    raise StatementError(413, "Expanded workbook exceeds 32 MB")
        except BadZipFile:
            raise StatementError(400, "Invalid XLSX workbook") from None
    try:
        buffer = io.BytesIO(raw)
        if suffix == ".csv":
            frame = pd.read_csv(buffer, nrows=10001, dtype=str, keep_default_na=False)
        else:
            frame = pd.read_excel(buffer, engine="openpyxl" if suffix == ".xlsx" else "xlrd",
                                  nrows=10001, dtype=str, keep_default_na=False)
    except Exception:
        raise StatementError(400, "Could not read this statement. Check its format and column headers.") from None
    if len(frame) > 10000:
        raise StatementError(413, "A single import is limited to 10,000 rows")
    normalized = {str(c).strip().lower().replace(" ", "_"): c for c in frame.columns}
    def col(*options):
        return next((normalized[o] for o in options if o in normalized), None)
    resolved = {"date": col("date", "transaction_date"), "amount": col("amount", "value"),
                "kind": col("type", "kind"), "category": col("category"),
                "description": col("description", "memo", "note")}
    resolved.update(mapping or {})
    for target, column in resolved.items():
        if column and column not in frame.columns:
            raise StatementError(422, f"Mapped {target} column {column!r} does not exist in this file")
    date_col, amount_col = resolved["date"], resolved["amount"]
    kind_col, cat_col, desc_col = resolved["kind"], resolved["category"], resolved["description"]
    if not date_col or not amount_col:
        if allow_unmapped:
            return {"rows": [], "errors": [], "valid_count": 0, "invalid_count": 0, "mapping_required": True,
                    "columns": list(map(str, frame.columns)), "mapping": resolved}
        raise StatementError(422, "Map date and amount to columns in the uploaded file")
    rows, errors = [], []
    for line, record in enumerate(frame.to_dict(orient="records"), start=2):
        try:
            parsed_date = pd.to_datetime(record[date_col], errors="raise")
            if pd.isna(parsed_date):
                raise ValueError("Date is required")
            when = parsed_date.date()
            amount = Decimal(str(record[amount_col]))
            typ = (str(record.get(kind_col, "")).strip().lower() or "expense")
            if typ in ("income", "revenue", "credit", "inflow"):
                typ = "income"
            elif typ in ("expense", "debit", "outflow", "spending"):
                typ = "expense"
            else:
                raise ValueError("Choose an income or expense transaction type")
            category = str(record.get(cat_col, "")).strip() or ("Other Income" if typ == "income" else "Other Expenses")
            entry = TransactionIn(date=when, amount=amount, kind=typ, category=category,
                                  description=record.get(desc_col, "") or "", payment_method="Imported")
            if entry.date > date.today():
                raise ValueError("Use scheduled status for future transactions")
            row = entry.model_dump(mode="json", exclude_none=True)
            row["amount"] = format(entry.amount, ".2f")
            rows.append(row)
        except ValidationError as exc:
            errors.append({"line": line, "error": exc.errors()[0]["msg"]})
        except (ValueError, TypeError, InvalidOperation):
            errors.append({"line": line, "error": "Check the date, amount and income or expense type"})
    return {"rows": rows, "errors": errors, "valid_count": len(rows), "invalid_count": len(errors),
            "columns": [str(column) for column in frame.columns], "mapping": resolved}
