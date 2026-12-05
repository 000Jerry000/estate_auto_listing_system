#!/usr/bin/env bash
# PostgreSQL のバックアップ（docker compose 環境）
#   ./scripts/backup.sh               → backups/tadaheya-YYYYmmdd-HHMMSS.sql.gz を作成
#   KEEP_DAYS=30 ./scripts/backup.sh  → 30日より古いバックアップを削除（既定 14日）
# 復元: gunzip -c backups/<file>.sql.gz | docker compose exec -T db psql -U tadaheya -d tadaheya
set -euo pipefail
cd "$(dirname "$0")/.."
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_USER="${POSTGRES_USER:-tadaheya}"
DB_NAME="${POSTGRES_DB:-tadaheya}"
mkdir -p backups
chmod 700 backups
out="backups/${DB_NAME}-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges | gzip -9 > "$out"
chmod 600 "$out"
echo "バックアップを作成しました: $out ($(du -h "$out" | cut -f1))"
find backups -name "${DB_NAME}-*.sql.gz" -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/古いバックアップを削除: /'
