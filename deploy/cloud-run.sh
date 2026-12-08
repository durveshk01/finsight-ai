#!/usr/bin/env bash
set -euo pipefail

project=${FINSIGHT_GCP_PROJECT:?Set FINSIGHT_GCP_PROJECT to the FinSight Google Cloud project ID}
region=${FINSIGHT_GCP_REGION:-us-east4}
origin=${FINSIGHT_WEB_ORIGIN:-https://finsight-ai-demo.vercel.app}
schema=${FINSIGHT_DB_SCHEMA:-}
runtime_account="finsight-api@$project.iam.gserviceaccount.com"
backend=$(cd "$(dirname "$0")/../backend" && pwd)
location=(--project "$project" --region "$region" --quiet)
api_secrets="DATABASE_URL=finsight-database-url:latest,JWT_SECRET=finsight-jwt-secret:latest"
if [[ -n ${FINSIGHT_DIRECT_DB_SECRET:-} ]]; then
  api_secrets+=",DATABASE_URL_UNPOOLED=$FINSIGHT_DIRECT_DB_SECRET"
fi
if [[ -n ${FINSIGHT_OPENAI_SECRET:-} ]]; then
  api_secrets+=",FINSIGHT_OPENAI_API_KEY=$FINSIGHT_OPENAI_SECRET"
fi

gcloud run deploy finsight-api "${location[@]}" --source "$backend" \
  --service-account "$runtime_account" --allow-unauthenticated --port 8080 \
  --memory 2Gi --cpu 1 --concurrency 4 --min-instances 0 --max-instances 2 --timeout 600 \
  --update-env-vars "^|^APP_ENV=production|SEED_DEMO=false|DATABASE_SCHEMA=$schema|CORS_ORIGINS=$origin" \
  --update-secrets "$api_secrets"

if [[ -n ${FINSIGHT_REDIS_SECRET:-} ]]; then
  revision=$(gcloud run services describe finsight-api "${location[@]}" --format='value(status.latestReadyRevisionName)')
  image=$(gcloud run revisions describe "$revision" "${location[@]}" --format='value(status.imageDigest)')
  gcloud run worker-pools deploy finsight-forecast "${location[@]}" --image "$image" \
    --service-account "$runtime_account" --instances 1 --cpu 1 --memory 2Gi \
    --command celery --args=-A,app.tasks.celery_app,worker,--loglevel=info,--pool=solo \
    --update-env-vars "APP_ENV=production,DATABASE_SCHEMA=$schema" \
    --update-secrets "DATABASE_URL=finsight-database-url:latest,REDIS_URL=$FINSIGHT_REDIS_SECRET"
  gcloud run services update finsight-api "${location[@]}" --update-secrets "REDIS_URL=$FINSIGHT_REDIS_SECRET"
fi

api=$(gcloud run services describe finsight-api "${location[@]}" --format='value(status.url)')
curl --fail --silent --show-error --max-time 90 --retry 3 "$api/health" |
  python3 -c 'import json,sys; r=json.load(sys.stdin); sys.exit(0 if r.get("status")=="ok" and r.get("service")=="finsight-api" else 1)'
printf 'Database readiness passed at %s/health\n' "$api"
