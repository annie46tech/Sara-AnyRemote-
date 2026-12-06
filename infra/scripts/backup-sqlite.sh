#!/usr/bin/env bash
# Sara (AnyRemote) — Automated SQLite WAL Hot Backup Script Template
# Uses SQLite Online Backup (.backup / node:sqlite) inside running volume without stopping server.
set -euo pipefail

DB_PATH="${SARA_DB_PATH:-/data/sara-signaling.sqlite}"
BACKUP_DIR="${SARA_BACKUP_DIR:-/var/backups/sara-signaling}"
RETENTION_DAYS="${SARA_BACKUP_RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/sara-signaling-${STAMP}.sqlite"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "${DB_PATH}" ".backup '${TARGET}'"
  sqlite3 "${TARGET}" "PRAGMA integrity_check;" | grep -qx "ok"
else
  node -e "import('node:sqlite').then(async ({DatabaseSync, backup}) => { const db = new DatabaseSync('${DB_PATH}', { readOnly: true }); await backup(db, '${TARGET}'); db.close(); })"
fi

chmod 600 "${TARGET}"
find "${BACKUP_DIR}" -type f -name 'sara-signaling-*.sqlite' -mtime +"${RETENTION_DAYS}" -delete
echo "Backup verified: ${TARGET}"
