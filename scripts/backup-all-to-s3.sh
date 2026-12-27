#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <private-s3-backup-bucket>" >&2
  exit 2
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
bash ./scripts/backup-postgres-to-s3.sh "$1"
bash ./scripts/backup-chroma-to-s3.sh "$1"
echo "PostgreSQL and ChromaDB backup jobs completed."
