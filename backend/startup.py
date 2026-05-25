"""
startup.py — Container boot script.
Copies the baked-in DB to /tmp (writable), creates schema, seeds if empty.
"""
import os
import sys
import shutil
import subprocess

sys.path.insert(0, '/app')

# ── 1. Ensure DB is in a writable location ────────────────────────
# Cloud Run image layers can be read-only; /tmp is always writable.
BAKED_DB  = '/app/cis_ops.db'
RUNTIME_DB = '/tmp/cis_ops.db'

if not os.path.exists(RUNTIME_DB):
    if os.path.exists(BAKED_DB):
        shutil.copy2(BAKED_DB, RUNTIME_DB)
        print(f"Copied baked DB to {RUNTIME_DB}")
    else:
        print("No baked DB found — will create fresh.")

# Point the app at the writable copy
os.environ['DATABASE_URL'] = f'sqlite:///{RUNTIME_DB}'

# ── 2. Create schema (no-op if tables already exist) ─────────────
from database import create_tables, SessionLocal
create_tables()
print("Schema ready.")

# ── 3. Seed if the DB is empty ────────────────────────────────────
from models.account import Account
db = SessionLocal()
try:
    count = db.query(Account).count()
finally:
    db.close()

if count == 0:
    print("No accounts found — seeding reference data...")
    result = subprocess.run(
        ['python', 'seed_data.py'],
        capture_output=True, text=True, cwd='/app'
    )
    print(result.stdout or result.stderr)
else:
    print(f"DB ready: {count} account(s) found.")

print("Startup complete — starting uvicorn.")
