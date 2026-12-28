#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
DATE_STR="$(date +%Y%m%d-%H%M%S)"
PASS="${BACKUP_ENC_PASS:-kaido-backup-change-me}"
mkdir -p "$BACKUP_DIR"

if [ -n "${DATABASE_URL:-}" ] && command -v pg_dump >/dev/null 2>&1; then
  pg_dump "$DATABASE_URL" | gzip | openssl enc -aes-256-cbc -pbkdf2 -pass "pass:${PASS}" -out "${BACKUP_DIR}/kaido-pg-${DATE_STR}.sql.gz.enc"
elif [ -f "./storage/kaido.db" ]; then
  gzip -c ./storage/kaido.db | openssl enc -aes-256-cbc -pbkdf2 -pass "pass:${PASS}" -out "${BACKUP_DIR}/kaido-sqlite-${DATE_STR}.db.gz.enc"
fi

# 保留最近 7 天加密备份
find "$BACKUP_DIR" -name "kaido-*.enc" -mtime +7 -delete || true
echo "[KaiDo Backup] Encrypted backup completed at ${DATE_STR}"
