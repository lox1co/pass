#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
source .env
mkdir -p backups
TARGET="backups/$DB_NAME-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$TARGET.partial"' EXIT
docker compose exec -T postgres pg_dump -U pass_owner -Fc "$DB_NAME" > "$TARGET.partial"
mv "$TARGET.partial" "$TARGET"
find backups -name '*.dump' -mtime "+${KEEP_DAYS:-14}" -delete
echo "$TARGET"
