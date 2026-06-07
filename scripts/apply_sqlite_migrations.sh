#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
MIGRATIONS_DIR="${PROJECT_ROOT}/prisma/migrations"
TARGET_DB_PATH="${1:-}"

fail() {
  printf 'FAIL %s\n' "$1" >&2
  exit 1
}

[ -n "$TARGET_DB_PATH" ] || fail "Usage: $0 /absolute/path/to/database.db"
command -v sqlite3 >/dev/null 2>&1 || fail "sqlite3 is required"
[ -d "$MIGRATIONS_DIR" ] || fail "Missing migrations directory: $MIGRATIONS_DIR"

TARGET_DIR="$(CDPATH= cd -- "$(dirname "$TARGET_DB_PATH")" && pwd)"
TARGET_DB_PATH="${TARGET_DIR}/$(basename "$TARGET_DB_PATH")"

mkdir -p "$TARGET_DIR"
rm -f "$TARGET_DB_PATH"

find "$MIGRATIONS_DIR" -mindepth 2 -maxdepth 2 -name migration.sql | sort | while IFS= read -r migration_file; do
  printf 'Applying %s\n' "${migration_file#$PROJECT_ROOT/}"
  sqlite3 "$TARGET_DB_PATH" < "$migration_file"
done

printf 'SQLite migrations applied to %s\n' "$TARGET_DB_PATH"
