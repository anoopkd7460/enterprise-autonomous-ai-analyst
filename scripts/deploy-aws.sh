#!/usr/bin/env bash
set -Eeuo pipefail

APPROVED_SHA="${1:-}"
if [[ ! "$APPROVED_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: $0 <approved-40-character-main-commit-sha>" >&2
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [[ "$(id -un)" != "analyst" ]]; then
  echo "Run this deployment as the unprivileged analyst account." >&2
  exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Refusing deployment: working tree is not clean." >&2
  exit 1
fi
command -v aws >/dev/null || { echo "AWS CLI is required." >&2; exit 1; }
command -v docker >/dev/null || { echo "Docker is required." >&2; exit 1; }
source scripts/load-ec2-region.sh

git fetch --no-tags origin main
REMOTE_MAIN_SHA="$(git rev-parse origin/main)"
if [[ "$REMOTE_MAIN_SHA" != "$APPROVED_SHA" ]]; then
  echo "Refusing deployment: approved SHA is not the current origin/main head." >&2
  echo "Approved: $APPROVED_SHA" >&2
  echo "origin/main: $REMOTE_MAIN_SHA" >&2
  exit 1
fi

PARAMETER_PREFIX="${SSM_PARAMETER_PREFIX:-/enterprise-analyst/prod}"
TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
trap 'rm -rf "$TMP_DIR"' EXIT

fetch_parameter() {
  local suffix="$1"
  local destination="$2"
  aws ssm get-parameter \
    --name "${PARAMETER_PREFIX}/${suffix}" \
    --with-decryption \
    --query 'Parameter.Value' \
    --output text > "$destination"
}

git checkout --detach "$APPROVED_SHA"

fetch_parameter app "$TMP_DIR/app.json"
fetch_parameter pgadmin "$TMP_DIR/pgadmin.json"
fetch_parameter postgres "$TMP_DIR/postgres.json"
fetch_parameter runtime "$TMP_DIR/runtime.json"

# Render only with the helper from the exact approved release.
python3 scripts/render-aws-secrets.py \
  "$TMP_DIR/app.json" "$TMP_DIR/pgadmin.json" \
  "$TMP_DIR/postgres.json" "$TMP_DIR/runtime.json"

chmod 600 .env .env.pgadmin .env.postgres .env.runtime
COMPOSE=(docker compose --env-file .env -f compose.aws.yml)
"${COMPOSE[@]}" config --quiet

echo "Building and starting reviewed release $APPROVED_SHA"
"${COMPOSE[@]}" up -d --build --remove-orphans

wait_healthy() {
  local service="$1"
  local attempt container_id status
  for attempt in $(seq 1 120); do
    container_id="$("${COMPOSE[@]}" ps -q "$service")"
    if [[ -n "$container_id" ]]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_id" 2>/dev/null || true)"
      if [[ "$status" == "healthy" ]]; then
        echo "$service is healthy."
        return 0
      fi
      if [[ "$status" == "unhealthy" || "$status" == "exited" || "$status" == "dead" ]]; then
        "${COMPOSE[@]}" ps >&2
        echo "$service entered terminal state: $status" >&2
        return 1
      fi
    fi
    sleep 5
  done
  "${COMPOSE[@]}" ps >&2
  echo "Timed out waiting for $service health." >&2
  return 1
}

wait_healthy postgres
wait_healthy api
wait_healthy frontend

APP_PUBLIC_IP="$(sed -n 's/^APP_PUBLIC_IP=//p' .env | head -n 1 | tr -d '"\r')"
APP_ORIGIN="$(sed -n 's/^APP_ORIGIN=//p' .env | head -n 1 | tr -d '"\r')"
if [[ -z "$APP_PUBLIC_IP" || ! "$APP_PUBLIC_IP" =~ ^[0-9a-fA-F:.]+$ ]]; then
  echo "APP_PUBLIC_IP is missing or invalid." >&2
  exit 1
fi
if [[ "$APP_ORIGIN" != "https://$APP_PUBLIC_IP" ]]; then
  echo "APP_ORIGIN must exactly match https://APP_PUBLIC_IP." >&2
  exit 1
fi
if [[ -s "/etc/letsencrypt/live/$APP_PUBLIC_IP/fullchain.pem" ]]; then
  curl --fail --silent --show-error --retry 12 --retry-delay 5 --retry-all-errors "https://$APP_PUBLIC_IP/" >/dev/null
else
  echo "No production IP certificate found yet; verifying the local frontend before TLS setup."
  curl --fail --silent --show-error --retry 12 --retry-delay 5 --retry-all-errors "http://127.0.0.1:8080/" >/dev/null
  echo "Run scripts/setup-ip-https.sh $APP_PUBLIC_IP as root to enable HTTPS."
fi

echo "Deployment health checks passed for $APPROVED_SHA."
echo "Persistent volumes were retained."
