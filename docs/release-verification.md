# Release verification · 8 December 2026

The application passed full-stack integration and native Android checks. Public production acceptance is open because the configured API is unavailable. The deployment guide includes a replacement API host and a managed PostgreSQL configuration.

## Changes and audit findings

| Area | Finding and repair |
| --- | --- |
| Ledger and reports | Cash, invoice remainders and matching scheduled entries were treated differently across views. Shared calculations now handle partial/full settlement, transfer exclusions and account opening cash. A zero revenue denominator produces an unavailable margin in the dashboard and reports. |
| Imports and exports | Confirmed import rows bypassed parts of the normal ledger write path. CSV and Excel now use the validated transaction contract, bounded parsing, row-level savepoints, auditing and mobile journal entries. Duplicate checks query the submitted dates. Filtered exports stream across pagination. Bulk-edit action names match the API. |
| Statistical forecasting | Recursive validation could use held-out observations. Later steps now use prior predictions. The forecast starts after the reporting date and includes gaps in stale history. Both training paths honor the selected horizon and persist results. |
| Ledger questions | The assistant uses deterministic local parsing or an optional schema-constrained OpenAI interpreter. SQL computes dated, tenant-scoped figures in the business currency. Missing data, unsupported questions and provider failure have distinct user-facing responses. |
| Identity, storage and security | Online logout stores a session revocation through expiry. A separate login remains usable. Users can edit their display name. PostgreSQL migration startup is serialized. Both readiness endpoints query the database. Validation errors omit raw inputs, rate limits recover after a Redis outage and web responses have security headers. |
| Web and Android | The dashboard defaults to dark styling, date filters work on narrow screens, and the showcase identifies its examples. Public navigation and horizon controls work at the tested sizes. Android logout clears device credentials when connectivity is unavailable. |
| Performance | Account balances, operating totals, month and category totals, and forecast inputs use grouped queries. The overview retrieves eight recent entries directly and exports use batched reads. Production throughput, latency, memory and query plans remain unmeasured. |
| Delivery | CI now includes frontend and Python dependency audits, an authenticated browser journey at three sizes, an API restart, PostgreSQL model comparison and a disposable database restore. Compose starts the worker after the API is healthy. |

## Executed checks

| Check | Result | Coverage |
| --- | --- | --- |
| Python API and services | 63 passed on Python 3.12 | Authentication, authorization, cross-business isolation, CRUD, imports, migration from existing schemas, direct migration connection, reports, forecasts and ledger questions. FastAPI dependencies emitted two deprecation warnings. |
| Web | 15 Vitest cases passed | Dashboard, authentication errors, filters, financial questions, profile edits and calculations. ESLint, TypeScript and the Next.js 16.5.1 production build passed. |
| Expo / React Native | 65 Jest cases and 5 build-tool cases passed | Offline workspaces, imports and exports, storage, sync and native screens. The extraction regression test checks real tar contents and the archive digest. Clean installation reapplied all four dependency patches. Expo compatibility and TypeScript passed. |
| Dependency advisories | No known findings reported | npm audited both lockfiles. pip-audit checked the Python environment locally; CI audited the API requirements on Linux. |
| Authenticated Chromium | Three viewport sizes passed | 1440 × 900, 768 × 1024 and 390 × 844. Registration, real CSV import, a ledger-grounded answer, chart, report download, profile update, logout/login and persistence. The desktop journey also exercised Redis/Celery training from the dashboard and an API restart. |
| PostgreSQL | Migration comparison and restore passed | PostgreSQL 17 matched the SQLAlchemy models. A new database restored from a custom-format dump contained all three QA imports, both forecast targets and revision `0004_revoked_sessions`. |
| Android APK | Built and exercised on API 29 and API 35 | GitHub's two emulator jobs verified the same PR-built 64-bit APK. Version 1.1.1 uses Android version code 3. Main-branch builds use the configured release key. |
| Cloud Run configuration | Local production-mode container passed | The non-root image listened on port 8080 with demo seeding off. Verified CORS, registration, import, synchronous forecasting, restart, login and the persisted ledger answer. The Google Cloud CLI selected 25 files for upload. |

The service, UI and build-tool suites contain 148 test cases. Browser journeys and real Android emulator jobs are counted separately. GitHub ran all seven PR jobs successfully, including the Docker stack and the two emulator jobs. [Verified run](https://github.com/durveshk01/finsight-ai/actions/runs/48050872446) · [Pull request](https://github.com/durveshk01/finsight-ai/pull/1) · [Latest main CI](https://github.com/durveshk01/finsight-ai/actions/workflows/ci.yml?query=branch%3Amain) · [Android releases and checksums](https://github.com/durveshk01/finsight-ai/releases)

## Public hosting

- The existing production web alias returned HTTP 200. The API address configured in Vercel returned HTTP 404 at its database readiness endpoint. Production registration, financial requests, persistence, provider calls and logs could not be certified. [Web](https://finsight-ai-demo.vercel.app/) · [Previously configured API health](https://finsight-api-public.onrender.com/health)
- A protected Vercel preview served the updated client. Chromium passed sign-in and registration screen checks, showcase navigation and the 90-day chart at desktop, tablet and phone sizes. The application returned 404 for an unknown route. The temporary verification credential was revoked. [Preview](https://finsight-ai-demo-q9vahdrgn-durvesh-s-projects1.vercel.app/)
- The alternative deployment uses Google Cloud Run for FastAPI and Neon for persistent PostgreSQL. The connected Google Cloud account showed no billing account and no FinSight project. Neon's free Vercel integration returned `integration_terms_acceptance_required`; no database was created. Railway reported an expired trial. [Cloud Run deployment instructions](deployment.md#google-cloud-run-and-neon) · [Neon account-owner acceptance](https://vercel.com/durvesh-s-projects1/~/integrations/accept-terms/neon)
- The deterministic ledger assistant and statistical forecasts ran with real persisted data. OpenAI interpretation was tested with controlled success, timeout, invalid-response and rate-limit cases. No FinSight-specific OpenAI key was available for a live provider call.
- An existing hosted customer database or backup has not been transferred. Before switching customer traffic, restore and reconcile any historical data, verify the new origin and readiness endpoints, and run the authenticated smoke test against the public URL. Production workload capacity and backup retention require the provisioned environment.
