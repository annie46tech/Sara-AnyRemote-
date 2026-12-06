#!/usr/bin/env bash
# Sara (AnyRemote) — SQLite WAL Disaster Recovery Script Template
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup-sqlite-file>" >&2
  exit 1
fi

BACKUP_FILE="$1"
DB_PATH="${SARA_DB_PATH:-/data/sara-signaling.sqlite}"
QUARANTINE_DIR="/data/quarantine-$(date -u +%Y%m%dT%H%M%SZ)"

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "${BACKUP_FILE}" "PRAGMA integrity_check;" | grep -qx "ok"
fi

mkdir -p "${QUARANTINE_DIR}"
for suffix in "" "-wal" "-shm"; do
  if [ -e "${DB_PATH}${suffix}" ]; then
    mv "${DB_PATH}${suffix}" "${QUARANTINE_DIR}/"
  fi
done

cp "${BACKUP_FILE}" "${DB_PATH}"
chmod 600 "${DB_PATH}"
echo "Restored ${DB_PATH} from ${BACKUP_FILE} (previous files moved to ${QUARANTINE_DIR}). Restart sara-signaling."
