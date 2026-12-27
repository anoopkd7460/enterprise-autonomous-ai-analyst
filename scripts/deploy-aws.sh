#!/usr/bin/env bash
set -Eeuo pipefail

APPROVED_SHA="${1:-}"
if [[ ! "$APPROVED_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: $0 <approved-40-character-main-commit-sha>" >&2
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Refusing deployment: working tree is not clean." >&2
  exit 1
fi

git fetch --no-tags origin main
REMOTE_MAIN_SHA="$(git rev-parse origin/main)"
if [[ "$REMOTE_MAIN_SHA" != "$APPROVED_SHA" ]]; then
  echo "Refusing deployment: approved SHA is not the current origin/main head." >&2
  echo "Approved: $APPROVED_SHA" >&2
  echo "origin/main: $REMOTE_MAIN_SHA" >&2
  exit 1
fi

required_env_files=(.env .env.postgres .env.pgadmin .env.runtime)
for env_file in "${required_env_files[@]}"; do
  if [[ ! -s "$env_file" ]]; then
    echo "Refusing deployment: required host-only file $env_file is missing or empty." >&2
    exit 1
  fi
done

chmod 600 "${required_env_files[@]}"

COMPOSE=(docker compose --env-file .env -f compose.aws.yml)
"${COMPOSE[@]}" config --quiet

git checkout --detach "$APPROVED_SHA"

echo "Building and starting the reviewed release: $APPROVED_SHA"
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
        echo "$service entered terminal state: $status" >&2
        "${COMPOSE[@]}" ps >&2
        return 1
      fi
    fi
    sleep 5
  done

  echo "Timed out waiting for $service health." >&2
  "${COMPOSE[@]}" ps >&2
  return 1
}

wait_healthy postgres
wait_healthy api
wait_healthy frontend

APP_DOMAIN="$(sed -n 's/^APP_DOMAIN=//p' .env | head -n 1 | tr -d '"\r')"
APP_ORIGIN="$(sed -n 's/^APP_ORIGIN=//p' .env | head -n 1 | tr -d '"\r')"
if [[ -z "$APP_DOMAIN" || ! "$APP_DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]]; then
  echo "APP_DOMAIN is missing or invalid in .env." >&2
  exit 1
fi
if [[ "$APP_ORIGIN" != "https://$APP_DOMAIN" ]]; then
  echo "APP_ORIGIN must exactly match https://APP_DOMAIN." >&2
  exit 1
fi

echo "Checking public HTTPS endpoint for $APP_DOMAIN"
curl --fail --silent --show-error --retry 12 --retry-delay 5 \
  --retry-all-errors "https://$APP_DOMAIN/" >/dev/null

echo "Deployment health checks passed for $APPROVED_SHA."
echo "Persistent volumes were not removed. Keep the previous approved SHA for rollback."
