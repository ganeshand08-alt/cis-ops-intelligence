#!/bin/sh
# entrypoint.sh — Container boot script for Cloud Run.
#
# PostgreSQL (Cloud Run + Cloud SQL via Unix socket):
#   If DATABASE_URL starts with "postgres", skip SQLite copy and use the
#   DATABASE_URL injected from Secret Manager as-is.
#
# SQLite (local development / docker-compose):
#   If DATABASE_URL is not set or starts with "sqlite", copy the baked-in
#   DB file to /tmp and set DATABASE_URL accordingly.
#
# In both cases: run Alembic migrations then exec uvicorn.
set -e

# Determine database mode
if echo "${DATABASE_URL:-}" | grep -q "^postgres"; then
    # --- PostgreSQL / Cloud SQL mode ---
    echo "PostgreSQL mode: using DATABASE_URL from environment."
else
    # --- SQLite / local dev mode ---
    echo "SQLite mode: setting up local database."
    if [ -f /app/cis_ops.db ]; then
        cp /app/cis_ops.db /tmp/cis_ops.db
        echo "DB copied to /tmp/cis_ops.db"
    fi
    export DATABASE_URL="sqlite:////tmp/cis_ops.db"
fi

echo "Running Alembic migrations..."
cd /app && python3 -m alembic upgrade head
echo "Migrations complete."

exec uvicorn main:app --host 0.0.0.0 --port "${PORT:-8080}"
