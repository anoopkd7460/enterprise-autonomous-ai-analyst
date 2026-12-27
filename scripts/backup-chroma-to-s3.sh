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
echo "ChromaDB snapshot uploaded; API service restarted."
