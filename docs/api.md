# Financial API

Open `/docs` on a running API for the complete method and schema reference. `/openapi.json` exposes the machine-readable specification. Public readiness is available at `/health` and `/api/health`. A successful database round trip returns HTTP 200 and `{"status":"ok","service":"finsight-api"}`. A connection failure returns HTTP 503.

## Authentication and workspace selection

`POST /api/auth/register` accepts `name`, `business_name`, `email`, `password` and a three-letter `currency`. It creates the owner and workspace together. `POST /api/auth/login` returns a bearer token and the businesses available to the user. Send the token in `Authorization: Bearer <token>` and the selected numeric business ID in `X-Business-Id`. When the header is omitted the API selects the user's first business.

Use `GET /api/auth/me` to read the profile, `PATCH /api/auth/me` with a `name` to edit it, and `POST /api/auth/logout` to revoke the current session. A signed-out or expired token receives HTTP 401. Missing workspace membership returns HTTP 404 and a write denied by role returns HTTP 403.

## Operations

| Area | Paths under `/api` | Behavior |
| --- | --- | --- |
| Businesses and people | `/businesses`, `/businesses/{id}`, `/businesses/current`, `/businesses/current/members` | Select or create businesses. Owners manage settings and existing users' memberships. |
| Accounts and categories | `/accounts`, `/accounts/{id}`, `/categories` | Manage ledger categories and accounts, view balances and change account activity. Transfers require two distinct active accounts in the workspace. |
| Transactions | `/transactions`, `/transactions/{id}`, `/transactions/bulk` | Create, edit, delete and page through the ledger. Bulk actions are `delete`, `update_category` and `update_status`. Payment-linked entries are protected. |
| Statements | `/transactions/template.csv`, `/transactions/template.xlsx`, `/transactions/import/preview`, `/transactions/import/confirm`, `/transactions/export.csv` | Templates, multipart upload, column mapping, validated import and filtered CSV download. |
| Invoices and recurring items | `/invoices`, `/invoices/{id}`, `/invoices/{id}/payments`, `/invoices/receivables/ageing`, `/invoices/payables/ageing`, `/recurring` | Record obligations and settlements, inspect balances and manage recurring cash flows. |
| Analytics | `/analytics/overview`, `/analytics/revenue`, `/analytics/expenses`, `/analytics/cash-flow`, `/risk` | Workspace-scoped totals, category breakdowns, period comparisons, projections and risk indicators. |
| Forecasts | `/forecasts/{target}`, `/forecasts/generate`, `/forecasts/train`, `/forecasts/train/async`, `/forecasts/tasks/{id}`, `/forecasts/history`, `/forecasts/models`, `/forecasts/expenses/categories`, `/forecasts/cash-flow` | Revenue and expense predictions, model metrics and saved histories. Asynchronous training requires Redis and a Celery worker connected to the same database. |
| Scenarios and intelligence | `/scenarios`, `/scenarios/simulate`, `/scenarios/{id}/simulate`, `/scenarios/compare`, `/assistant/query`, `/insights`, `/insights/generate`, `/insights/history` | Evaluate assumptions, ask supported ledger questions and generate financial observations with evidence. |
| Reports and notifications | `/reports`, `/reports/generate`, `/notifications`, `/notifications/{id}/read` | Download report files, see export history and mark notifications as read. |
| Mobile synchronization | `/sync/pull`, `/sync/push`, `/sync/status` | Tenant cursor, change journal, permission refresh and idempotent mutation acknowledgements. [Sync protocol](architecture.md) |

## Import and export

Upload a multipart `file` in CSV, XLSX or XLS format. The file limit is 10 MiB, the expanded XLSX limit is 32 MiB and the row limit is 10,000. A preview identifies valid rows and lists errors with source line numbers. Its `rows` can be submitted as `{"rows":[...]}` to confirmation. Each accepted entry follows the normal transaction rules and is journaled for mobile clients. The result includes `imported`, `duplicates` and row-level `errors`.

The importer recognizes date and amount headers and common aliases. For custom headers send a JSON object in the multipart `mapping` field, for example `{"date":"Posting date","amount":"Value","kind":"Flow"}`. Set `allow_unmapped=true` to retrieve the available columns before choosing a mapping. Amounts must be positive with at most two decimals. A missing type defaults to an expense. Preview and review the direction before confirmation.

`GET /api/transactions/export.csv` accepts the ledger's `search`, `kind`, `category`, `status`, `start`, `end`, `sort` and `direction` filters. It streams every matching row. `POST /api/reports/generate` accepts a report type, a period of 1–36 months and `pdf`, `xlsx` or `csv`. A successful report download records its metadata in `/api/reports`.

## Ledger questions

Send `POST /api/assistant/query` with a body such as `{"text":"How much did we spend this month?"}`. The answer includes `status`, `interpretation`, `currency`, period dates and decimal amounts as strings. The comparison for the current month runs through the comparable day of the prior month. Other supported periods are last calendar month and the trailing 30 days.

`answered` contains figures calculated from completed operating entries in the selected business. `empty` describes a period without matching activity. `unsupported` gives supported topics when a question needs unavailable data. A model can select a metric and period from a fixed schema. Its response never supplies an amount. The optional provider receives the question text, so questions passed to it may include details the user has typed.

## Error handling

Errors use FastAPI's `detail` field. Request validation returns HTTP 422 with field information. Oversized statements return 413, unsupported file extensions return 415 and a rate-limited request returns 429 with `Retry-After`. Shared Redis counters fall back to local process counters during an outage and retry Redis after a short delay. Readiness and forecast-worker failures return 503.
