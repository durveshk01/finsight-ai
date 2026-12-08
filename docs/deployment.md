# Deployment and operations

## Service layout

The web client is a Next.js application at the repository root. The API needs a long-running Python container for financial calculations, file processing and statistical models. Use dedicated persistent PostgreSQL for production. Redis and a Celery worker support background training. Synchronous training and the ledger assistant also operate without them.

`docker-compose.yml` runs the complete stack, including the worker, on a container host. It publishes web port 3000 and API port 8000. Put the public web and API endpoints behind HTTPS and restrict the database and Redis to their private network. An alternative is Vercel for the web client and the existing Render Docker configuration for the API, with PostgreSQL supplied separately. The current Render Blueprint's free instance setting is for evaluation. Measure peak memory, forecast runtime and cold starts before selecting a production instance.

## Google Cloud Run and Neon

The API can run independently of Render. Cloud Run builds `backend/Dockerfile`, supplies its HTTP port and scales the container. Neon holds the ledger in PostgreSQL. Vercel serves the web client. Cloud Run accepts HTTP/1 requests up to 32 MiB, which accommodates the API's 10 MiB statement upload. Neon Functions currently supports JavaScript and TypeScript. FinSight's Python forecasting and spreadsheet libraries run in the API container. [Cloud Run limits](https://cloud.google.com/run/quotas) · [Neon Functions](https://neon.com/docs/compute/functions/overview)

1. Select a dedicated billing-enabled Google Cloud project. Enable Cloud Run, Cloud Build, Artifact Registry and Secret Manager. Create the runtime service account `finsight-api`. The deploying identity needs Cloud Run source-deployment permissions, permission to use the runtime account and permission to make this API publicly reachable. The build service account needs the Cloud Run Builder role. Financial routes still require a FinSight bearer token. [Source deployment permissions](https://cloud.google.com/run/docs/deploying-source-code)
2. Create a dedicated Neon project and use its TLS connection string. In Google Secret Manager, store the direct DSN as `finsight-database-url` and a private random signing value of at least 32 bytes as `finsight-jwt-secret`. Grant the runtime account Secret Manager Secret Accessor on those individual secrets. For a pooled runtime DSN, also store the direct DSN separately and set `FINSIGHT_DIRECT_DB_SECRET` to its secret reference, such as `finsight-database-direct:latest`. Use separate databases or branches and secrets for preview deployments. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)
3. From a checkout of the intended release in Cloud Shell or a terminal with Bash, Python 3 and an authenticated Google Cloud CLI, run the following. The script accepts Secret Manager references. It prints the API address after the database-backed health check succeeds.

   ```sh
   export FINSIGHT_GCP_PROJECT=your-finsight-project-id
   export FINSIGHT_GCP_REGION=us-east4
   export FINSIGHT_WEB_ORIGIN=https://finsight-ai-demo.vercel.app
   bash deploy/cloud-run.sh
   ```

4. The default configuration trains forecasts synchronously and scales the API to zero when idle. To enable queued training, supply a reachable private Redis-compatible service, store its TLS connection string in Secret Manager and set `FINSIGHT_REDIS_SECRET` to the secret reference. The script deploys a Cloud Run worker pool using the ready API revision's image digest before enabling the broker on the API. A running worker pool incurs charges while idle. To enable model-assisted question interpretation, set `FINSIGHT_OPENAI_SECRET` to the OpenAI key's secret reference before running the script.
5. Set Vercel's production `NEXT_PUBLIC_API_URL` to the returned HTTPS origin. Rebuild the web client, verify the browser journeys and check both services' logs. Use `/api/health` and `/health` for readiness. Confirm backup retention in the Neon plan and rehearse recovery to a separate database.

The script uses the dedicated database's default schema. When moving an existing installation, restore its backup before sending customer traffic to the new API, compare ledger counts and balances, and run `alembic check`. If the backup uses a custom namespace, set `FINSIGHT_DB_SCHEMA` to match and use a direct DSN unless the pooler supports the required search path. For Redis over TLS, use a Celery-compatible broker URL with certificate verification enabled.

## Environment

| Variable | Used by | Value and behavior |
| --- | --- | --- |
| `APP_ENV` | API | Set to `production` for a hosted workspace. Render also enables production checks. |
| `DATABASE_URL` | API and worker | Supply an explicit PostgreSQL DSN and the provider's TLS options. `postgres://` and `postgresql://` select psycopg 3. Compose builds its internal DSN from the three `POSTGRES_*` variables. |
| `DATABASE_SCHEMA` | API and worker | Optional lowercase PostgreSQL namespace, such as `finsight`. Configure the same value on both. The API migration role must be able to create or migrate the selected namespace. |
| `DATABASE_URL_UNPOOLED` | API startup and Alembic | Set this to a direct connection to the same database when the application uses a transaction pooler. Schema changes and their session-level lock use this connection. With a direct runtime DSN, leave it unset. |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Compose | Database name, role and password for the bundled PostgreSQL service. Use a private URL-safe password in the interpolated Compose DSN. Existing volumes retain their initialized credentials. |
| `JWT_SECRET` | API | Private random signing secret of at least 32 bytes. Production rejects the development/example values. Rotation invalidates existing tokens. |
| `CORS_ORIGINS` | API | Comma-separated exact browser origins, including scheme and any nonstandard port. Set this to the verified frontend origin. |
| `NEXT_PUBLIC_API_URL` | Web build | Public API origin. A production Vercel build requires a valid HTTPS address. Rebuild the frontend after changing it. |
| `SEED_DEMO`, `NEXT_PUBLIC_DEMO_ENABLED` | API, web build | Leave demo seeding and demo login disabled for customer workspaces. Compose derives the web build flag from `SEED_DEMO`. Existing seeded accounts require a separate review. |
| `REDIS_URL` | API and worker | Private Redis service for shared rate limits, broker and task results. Configure both services and start the worker when enabling queued training. |
| `FINSIGHT_OPENAI_API_KEY` | API only | Optional secret for interpreting additional question phrasing. Local ledger calculations and statistical forecasts work without it. |
| `FINSIGHT_OPENAI_MODEL` | API only | Defaults to `gpt-4o-mini`. Select a model available to the project that supports structured JSON output on Chat Completions. |
| `EXPO_PUBLIC_API_URL` | Mobile build | Optional prefill for the API address. Cloud mode accepts HTTPS. |
| `FINSIGHT_BIND_ADDRESS` | Compose | Set to `127.0.0.1` to keep the published web and API ports on the current machine. |

Store hosted secrets in the provider's secret manager. Supply only the public addresses and demo display flag to client builds. The API's standalone development settings use an SQLite file relative to the process working directory. Docker Compose persists PostgreSQL and Redis in named volumes.

## Deploy a candidate

1. Run the required CI jobs on the exact candidate revision. Review dependency audit output and resolve findings before promotion. For the Android package, the native jobs exercise the signed artifact on API 29 and 35.
2. Take a database backup and restore it to a disposable target. Set `APP_ENV=production`, the private `JWT_SECRET`, database connection, browser origin and `SEED_DEMO=false` on the API. Verify the database/namespace belongs to this project.
3. Deploy `backend/Dockerfile` with build context `backend/`. Its start command runs Uvicorn on `PORT`. Startup migrates the database to `0004_revoked_sessions`. PostgreSQL startups serialize migrations in the same configured namespace.
4. Configure `/health` as the API readiness probe and check `/api/health` as well. If queued training is enabled, start `celery -A app.tasks.celery_app worker --loglevel=info --pool=solo` from the same backend image after migration. Use the same database/namespace and Redis URL.
5. Build the root web project with Node 24 and `NEXT_PUBLIC_API_URL` set to the HTTPS API. Vercel uses `npm ci` and `npm run build`. The root Dockerfile packages the standalone Next.js server and static files. Render's Git deployment trigger is `checksPass`.
6. Verify the deployed revision and logs on both services. From the public web origin, exercise registration, login, workspace isolation, an import, ledger totals, report download, assistant, forecasting, profile changes and logout/login persistence. Check for browser and network errors at desktop, tablet and phone sizes. Use a dedicated QA workspace for release verification.

Local `tests/browser_journey.py --restart-api --worker` restarts the **local** Compose API and requires a completed Redis/Celery job through the dashboard. Set `COMPOSE_PROJECT_NAME`, `FINSIGHT_API_PORT` and `FINSIGHT_WEB_PORT` when running an isolated stack alongside other services. Set the matching `NEXT_PUBLIC_API_URL`, `CORS_ORIGINS` and browser `--url`. Against a deployed test environment, pass its web URL and omit `--restart-api`. Test service restarts separately on the intended provider. The browser journey creates three QA workspaces at the target.

## PostgreSQL backup and restore

Use the managed provider's scheduled, encrypted backups and retention settings, or schedule `pg_dump` outside the application container. Store backups separately from the deployment machine and repository. Keep a record of successful restore drills. The following POSIX shell example uses the Compose service and a fresh disposable restore database. Set `BACKUP_FILE` to a private path outside the checkout.

```sh
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$BACKUP_FILE"
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" finsight_restorecheck'
docker compose exec -T db sh -c 'pg_restore --exit-on-error --no-owner -U "$POSTGRES_USER" -d finsight_restorecheck' < "$BACKUP_FILE"
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d finsight_restorecheck -c "TABLE alembic_version"'
```

Run the last query in the configured schema if using a custom namespace. Check workspace, transaction and payment counts against the source. CI exercises a disposable dump/restore after importing records through the browser. Android signing material and device-only financial backups require separate storage. [Android release operations](../mobile/README.md)

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Web loads but sign-in fails | Inspect the browser request origin and status. Confirm the compiled `NEXT_PUBLIC_API_URL`, the API's HTTPS certificate and exact `CORS_ORIGINS`. |
| Health returns 503 or startup exits | Check database service reachability, TLS, namespace permissions, migration logs, the production signing secret and `DATABASE_URL`. |
| Sign-in or generation returns 429 | Respect `Retry-After`. Check shared Redis availability and the reverse proxy's trusted client-address configuration. |
| Ordinary ledger questions work, an unusual question does not | Check whether the question fits the supported metrics and periods. For optional interpretation, verify the server-side key, model access and provider quota. |
| Forecast task stays pending | Check the Celery worker, broker, result backend and database settings. Use the synchronous training endpoint on an API-only installation. |
| Windows production build cannot load native SWC | Try `npm run build -- --webpack` with the installed Next.js version. Stop an older standalone server before rebuilding its output directory. |

Verified production addresses and release blockers belong in the release record. [Current verification](release-verification.md)
