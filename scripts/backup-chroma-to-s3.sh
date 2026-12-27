#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -un)" != "analyst" ]]; then
  echo "Run as the unprivileged analyst account." >&2
  exit 1
fi
if [[ $# -ne 1 || -z "$1" ]]; then
  echo "Usage: $0 <private-s3-backup-bucket>" >&2
  exit 2
fi

BUCKET="$1"
if [[ ! "$BUCKET" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]]; then
  echo "Invalid S3 bucket name." >&2
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
source scripts/load-ec2-region.sh
COMPOSE=(docker compose --env-file .env -f compose.aws.yml)
VOLUME_NAME="enterprise-analyst_chroma_data"
TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
API_STOPPED=0
restart_api() {
  if [[ "$API_STOPPED" -eq 1 ]]; then
    "${COMPOSE[@]}" start api >/dev/null || true
  fi
}

wait_for_api_health() {
  local attempt container_id status
  for attempt in $(seq 1 120); do
    container_id="$("${COMPOSE[@]}" ps -q api)"
    if [[ -n "$container_id" ]]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_id" 2>/dev/null || true)"
      if [[ "$status" == "healthy" ]]; then
        return 0
      fi
      if [[ "$status" == "unhealthy" || "$status" == "exited" || "$status" == "dead" ]]; then
        "${COMPOSE[@]}" ps >&2
        return 1
      fi
    fi
    sleep 5
  done
  "${COMPOSE[@]}" ps >&2
  return 1
}
trap 'restart_api; rm -rf "$TMP_DIR"' EXIT

docker volume inspect "$VOLUME_NAME" >/dev/null
echo "Stopping API briefly to take a consistent ChromaDB volume snapshot."
"${COMPOSE[@]}" stop api
API_STOPPED=1

docker run --rm \
  -v "$VOLUME_NAME:/data:ro" \
  -v "$TMP_DIR:/backup" \
  alpine:3.20 \
  tar -czf /backup/chroma-data.tar.gz -C /data .
test -s "$TMP_DIR/chroma-data.tar.gz"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
aws s3 cp "$TMP_DIR/chroma-data.tar.gz" \
  "s3://$BUCKET/enterprise-analyst/chroma/$STAMP/chroma-data.tar.gz" \
  --sse AES256 --only-show-errors

restart_api
API_STOPPED=0
wait_for_api_health
echo "ChromaDB snapshot uploaded; API service restarted and healthy."
