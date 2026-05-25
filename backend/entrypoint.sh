#!/bin/sh
# Runs before uvicorn. Copies baked-in DB to /tmp (writable on Cloud Run).
# Schema creation and seeding happen in the FastAPI lifespan (after port binds).
set -e

if [ -f /app/cis_ops.db ]; then
    cp /app/cis_ops.db /tmp/cis_ops.db
    echo "DB copied to /tmp/cis_ops.db"
fi

export DATABASE_URL="sqlite:////tmp/cis_ops.db"

exec uvicorn main:app --host 0.0.0.0 --port "${PORT:-8080}"
