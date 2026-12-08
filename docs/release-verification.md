# Release verification — 2026-11-26

**Decision: hold.** These are local, uncommitted changes based on `6585b04`, not a deployed release. Do not infer a passing test from the presence of a test file, APK, prior build directory, or CI badge.

| Area | Evidence this session | Status |
| --- | --- | --- |
| Inventory | Tracked source/configuration mapped: Next.js 16 / React 19, FastAPI, SQLAlchemy and Alembic, PostgreSQL or local SQLite, optional Redis/Celery, Expo/React Native Android, Vercel/Render configuration | Inspected |
| Financial reporting | Replaced month-based synthetic category shares with aggregation of completed ledger entries in the reporting period; recent activity uses the overview response. Changed the comparison labels to use the corresponding period. | Implemented; runtime unverified |
| Workspace and auth | Workspace-keyed state, expiring vs temporarily unavailable session handling, scoped report requests, cross-tab session refresh, input validation before registration writes | Implemented; runtime unverified |
| Web UX and requests | Category table includes every row and exact amounts; chart tabs and status are labeled; cash forecast loads on selection; ledger search requests can be canceled; keyboard focus and reduced-motion handling improved | Implemented; no browser or device measurements |
| Backend/deployment | DB-backed health response and redacted 503; explicit hosted DB target, psycopg 3 URL handling, no default production demo seeding, example JWT secret rejected, production Vercel API URL check, lockfile-based web image | Implemented; runtime unverified |
| Static checks | `git diff --check` succeeded. Filename checks found no tracked `.env.local`, APK, keystore, PEM, P12, or database in the patterns checked. This is not a full secret-content or dependency scan. | Pass, limited scope |
| Web lint, types, Vitest, build and browser | Attempted web checks and server launch were blocked before execution by the command permission service | Blocked; no test/build outcome |
| API, database and Android | pytest and mobile test commands were blocked before execution. No live Postgres, migration, emulator, cloud-sync, or signed APK verification was completed. | Not verified |
| Public deployment | The repository names `https://finsight-ai-demo.vercel.app` and `https://finsight-api-public.onrender.com`. Requests to verify those targets were blocked. No new deployment, production login, or smoke transaction occurred. | Not deployed or verified |
| Git publication | Branch creation was blocked; changes remain in the local working tree on `main`. Nothing was committed or pushed. | Not published |

## Resume in this order

1. Create a release branch preserving the local diff. Run the documented checks in the root, `backend/`, and `mobile/` using Node 24 and Python 3.12. Use a fresh disposable DB and no production secrets; the API test fixture now runs real startup migrations on a per-test temporary SQLite database. Run dependency audits and address findings before promotion.
2. Build and launch the production web client and API against a disposable PostgreSQL stack. Exercise registration, login/logout/expiry, two-workspace switching, role restrictions, payments/transfers, import/export, notifications, settings, forecasting and revision status. Check actual amounts before and after reload. Drive desktop, laptop, tablet and phone layouts in a browser, check keyboard navigation and console/network errors. Run native checks on the exact candidate revision. Record failures as well as passes.
3. Confirm the Vercel project, Render service, approved PostgreSQL target and backup. Configure provider-side secrets without printing them. Verify any existing public demo account separately: turning off seeding does not disable an existing account. Confirm before any paid provisioning or irreversible migration.
4. Release only after tests pass; verify the intended Git SHA and environment on both services. Check HTTPS, CORS, DB readiness and one end-to-end financial workflow in a dedicated synthetic workspace. Record the actual deployment URLs, commit SHA, push result, and smoke outcome.
