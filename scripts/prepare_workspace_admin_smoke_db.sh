#!/usr/bin/env bash

set -euo pipefail

SOURCE_DB="${SOURCE_DB:-$HOME/.updatebeam/dev.db}"
TARGET_DB="${1:-/tmp/openclaw-workspace-admin-smoke.db}"
SEEDED_EMAIL="${SEEDED_EMAIL:-teammate@example.com}"
SEEDED_NAME="${SEEDED_NAME:-Workspace Teammate}"
SEEDED_USER_ID="${SEEDED_USER_ID:-workspace_admin_smoke_user}"

if [[ ! -f "$SOURCE_DB" ]]; then
  echo "Source database not found: $SOURCE_DB" >&2
  exit 1
fi

cp "$SOURCE_DB" "$TARGET_DB"

if [[ "$(sqlite3 "$TARGET_DB" "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='WorkspaceInvite';")" == "0" ]]; then
  sqlite3 "$TARGET_DB" < "$(dirname "$0")/../prisma/migrations/20260325113000_workspace_invites/migration.sql"
fi

sqlite3 "$TARGET_DB" <<SQL
INSERT INTO AuthUser (
  id,
  name,
  email,
  role,
  internalReviewAccess,
  createdAt,
  updatedAt
)
SELECT
  '$SEEDED_USER_ID',
  '$SEEDED_NAME',
  '$SEEDED_EMAIL',
  'ADMIN',
  1,
  datetime('now'),
  datetime('now')
WHERE NOT EXISTS (
  SELECT 1 FROM AuthUser WHERE email = '$SEEDED_EMAIL'
);

UPDATE AuthUser
SET
  name = '$SEEDED_NAME',
  role = 'ADMIN',
  internalReviewAccess = 1,
  updatedAt = datetime('now')
WHERE email = '$SEEDED_EMAIL';
SQL

echo "Prepared workspace admin smoke DB at: $TARGET_DB"
echo "Seeded operator email: $SEEDED_EMAIL"
