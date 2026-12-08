# FinSight AI

[![FinSight CI](https://github.com/durveshk01/finsight-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/durveshk01/finsight-ai/actions/workflows/ci.yml)

FinSight is a cash-basis financial workspace for a business. Record income, expenses, transfers and invoices, reconcile a bank statement, explore trends, and project cash against a minimum reserve. The web client and the offline-first Android client share a tenant-scoped FastAPI service.

**Release status, 8 December 2026.** The candidate has local build, browser, financial-service and mobile test evidence. Publication, production infrastructure and authenticated live verification are outstanding. [Release verification](docs/release-verification.md)

## Features

- Register a workspace, switch businesses, manage team roles, update a display name and sign out individual sessions.
- Track accounts, transaction history, transfers, invoice ageing, partial payments and recurring obligations. Preview mapped CSV or Excel statements, review rejected rows, confirm imports and export the filtered ledger across pages.
- Inspect completed activity by category and period, compare with prior activity, simulate scenarios and generate PDF, XLSX or CSV reports. Forecasts disclose their horizon, model and validation history.
- Ask the ledger about revenue, spending, cash flow and the largest expense category. The API calculates amounts from the selected business. Supported phrases work locally. An optional server-side OpenAI connection interprets additional phrasing.
- Use the Android app offline for ledger edits, invoices, scenarios, reports and backups, then synchronize a cloud workspace when connected. Device-only workspaces keep records on the device.
- Explore an explicitly illustrative calculator in the product showcase. Registered businesses start with their own records.

## Local setup

### Docker Compose

From the repository root, copy `.env.example` to `.env` and run the following command with Docker Compose v2.

```sh
docker compose up --build
```

Open `http://localhost:3000` for the web client, `http://localhost:8000/docs` for interactive API documentation and `http://localhost:8000/health` for database readiness. The Compose database uses a named PostgreSQL volume. The default Compose setup starts without sample activity. To explore the seeded development workspace, set `SEED_DEMO=true` and rebuild the web client. The demo login is `demo@finsight.ai` with password `Demo1234!`.

### Standalone development

Use Node 24 for the web client and Python 3.12 for the API. Run these commands from `backend/` in an activated virtual environment.

```sh
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

The API reads process environment variables and runs Alembic at startup. Standalone development defaults to `backend/finsight.db` when started in that directory. Set `SEED_DEMO=false` for a fresh workspace. Leave `REDIS_URL` unset to use synchronous forecasting and single-process rate limiting.

In a second terminal at the repository root, run the web development server.

```sh
npm ci
npm run dev
```

The web development default is `http://localhost:8000`. To use another API, set `NEXT_PUBLIC_API_URL` in the web build environment. Set `NEXT_PUBLIC_DEMO_ENABLED=false` when using an unseeded development API.

### Android

From `mobile/`, run `npm ci` and `npm start` for Expo development or `npm run build:android` for the signed release APK. Native builds require Java 21 and Android SDK/build-tools 36. The release target is Android 7.0/API 24 or later on arm64-v8a and x86_64. Cloud mode accepts the HTTPS address of a FinSight API with sync protocol 2. [Android setup, signing and verification](mobile/README.md)

## Project structure

| Path | Responsibility |
| --- | --- |
| `app/`, `components/`, `lib/` | Next.js 16 App Router, React 19 dashboard and showcase, Recharts, web financial utilities |
| `backend/app/` | FastAPI routes, SQLAlchemy models, tenant authorization, ledger calculations, imports, assistant and forecast worker |
| `backend/migrations/`, `backend/tests/` | Alembic schema history and Python service, API and migration tests |
| `mobile/` | Expo SDK 54, React Native 0.81, Android builds, offline storage, sync protocol and native tests |
| `tests/browser_journey.py` | Authenticated desktop, tablet and phone journeys against a running web/API stack |
| `.github/workflows/` | CI, disposable database restore, signed Android builds and emulator verification |

## Run checks

From the repository root, run `npm run lint`, `npm run typecheck`, `npm run test:ui` and `npm run build`. This Windows environment used `npm run build -- --webpack`. Set the browser-visible API address before a production build.

From `backend/`, target a disposable database. Run `python -m alembic upgrade head`, `python -m alembic check` and `python -m pytest -q`. From `mobile/`, run `npx expo install --check`, `npm run typecheck`, `npm test` and `npm run test:build-tools`.

For browser integration, start the disposable Compose stack. Install Python Playwright and Chromium, then run the test from the repository root. It creates three QA workspaces. The optional restart applies to the local Compose API.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_journey.py --restart-api
```

CI includes npm audits, pip-audit, a PostgreSQL schema check and a backup/restore check. Android emulator jobs use the APK built by the same CI run. [Release evidence and open gates](docs/release-verification.md)

## Documentation

- [Architecture, authentication and mobile synchronization](docs/architecture.md)
- [API operations, imports and query semantics](docs/api.md)
- [Forecasting methods and data requirements](docs/forecasting.md)
- [Configuration, deployment, backups and troubleshooting](docs/deployment.md)
