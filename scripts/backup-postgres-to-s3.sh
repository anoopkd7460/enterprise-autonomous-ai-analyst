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
TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
trap 'rm -rf "$TMP_DIR"' EXIT

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
for database in analyst_business analyst_auth; do
  echo "Creating PostgreSQL backup for $database"
  "${COMPOSE[@]}" exec -T postgres sh -lc \
    'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -U analyst_admin -d "$1" -Fc' \
    sh "$database" > "$TMP_DIR/$database.dump"
  test -s "$TMP_DIR/$database.dump"
  aws s3 cp "$TMP_DIR/$database.dump" \
    "s3://$BUCKET/enterprise-analyst/postgres/$STAMP/$database.dump" \
    --sse AES256 --only-show-errors
done

echo "PostgreSQL backups uploaded to the private S3 bucket."
echo "Restore-test these files in an isolated database before relying on them."
