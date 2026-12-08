# Release verification · 8 December 2026

**Status: hold for integration and security verification.** The candidate contains application changes and locally tested financial workflows. It has no verified production web or API URL. The source revision on GitHub during verification was `7de0412b86b4eff2ead9c347b5d63bdf73b4462d`.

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

## Executed on the candidate

| Check | Result | Scope |
| --- | --- | --- |
| Backend financial services | 23 passed | SQLite cross-business amounts, calendar aggregates, edits/delete/reopen, real CSV/XLSX files, duplicate handling, persisted revocation, forecasting and assistant classification/fallback. Local Python was 3.14.6 with available packages. |
| Web Vitest | 15 passed | Dashboard, authentication errors, filters, ledger questions, display-name updates and financial utilities. Component HTTP fixtures are used. |
| Mobile Jest | 65 passed | React Native screens with native-module fixtures, offline workspaces, money, storage, imports/exports and synchronization logic. |
| Mobile build tools | 3 passed | Installed package compatibility and existing dependency patches. |
| Static checks | Passed | Web ESLint, web and mobile TypeScript, Python byte compilation, Ruff fatal-error checks, YAML parsing and Git whitespace checks. Offline Expo compatibility used its local reference data. |
| Web production build | Passed | Next.js 16.4.4 using webpack, Node 24.20.0, explicit loopback API URL and demo button disabled. |
| Local Chromium | 3 public journeys passed | 390×844, 768×1024 and 1440×900. Checked sign-in/registration UI, HTML validation, showcase navigation, horizon change, FAQ, page width, console/exceptions and network failures. Home returned 200 and the missing route returned 404 with the expected headers. |

**106 automated test cases passed.** The three public browser journeys are counted separately. The backend tests reopened actual SQLite databases. The external interpreter's success, invalid response, timeout and 429 paths used controlled responses. No FinSight-specific OpenAI key was available for a live request.

A read-only secret-pattern check covered the 21 locally reachable commits and candidate source files. It looked for private keys, common provider token formats, credential-bearing database URLs and sensitive filenames. It found no matches in those patterns. Intentional development and test credentials are documented as such.

## Checks awaiting an external environment

- The full FastAPI suite stopped during fixture import because FastAPI was missing. Python 3.12, Alembic and other pinned packages could not be installed from the restricted network. HTTP integration, migration upgrades, tenant/role enforcement over HTTP and the authenticated browser journey still require a complete stack.
- Docker and a usable PostgreSQL service were unavailable locally. Compose startup, PostgreSQL migration locking, schema comparison, backup restoration, API restart, queued Celery training and cloud mobile synchronization remain unverified on this revision.
- Native prebuild completed. The Android APK build could not fetch Gradle. A retry with the installed Gradle 8.14.3 distribution stopped at the uncached `org.gradle.toolchains.foojay-resolver-convention:0.5.0` plugin. Candidate signing, APK installation and API 29/35 emulator runs remain unverified.
- The npm advisory endpoint was unreachable for both lockfiles. The original GitHub run reported **45 mobile findings** including one critical (`cross-spawn`), six high, 37 moderate and one low. Dependency resolution and refreshed audits require registry access. The original backend, web and Compose jobs passed. The original native jobs were skipped after the mobile failure. [Original GitHub Actions run](https://github.com/durveshk01/finsight-ai/actions/runs/48020613737)

## Publication and hosting

The shared checkout's Git metadata is read-only. The GitHub connector required approval to create a branch and this session disallowed approvals. Shell Git could not reach GitHub. The release handoff uses a local candidate branch and Git bundle. Open a pull request from that branch to run the candidate workflow.

The recorded Vercel project returned 404 in the linked team. Render requires reconnection. Railway had no dedicated FinSight project and creating one required approval. The connected Supabase inventory had no project identified as FinSight. No production database, migrations, worker or provider calls were verified. Requests to the historical web and API hostnames returned no HTTP response from this environment.

## Steps to release

1. Restore the candidate from the supplied bundle into a clean checkout. Push the release branch to `durveshk01/finsight-ai` and open a pull request targeting `main`.
2. On a network-enabled runner with Node 24 and Python 3.12, update the affected transitive dependencies within the Expo/React Native compatibility constraints. Refresh both lockfiles as needed, review the dependency audits and run the complete CI workflow, including native jobs.
3. Reconnect the target frontend and backend projects and supply a dedicated PostgreSQL connection. Configure the API signing secret and production CORS origin, then rebuild the web client with the final API origin. Add Redis/worker and an OpenAI project key for the optional services enabled for the deployment.
4. Run the live financial workflow, restart and restore checks with a dedicated QA workspace. Record deployed Git SHAs, verified HTTPS URLs, health responses and production log results. [Deployment and recovery instructions](deployment.md)
