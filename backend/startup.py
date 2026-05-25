"""
startup.py — Run at container boot before uvicorn starts.
1. Applies any pending Alembic migrations
2. Seeds reference data if the DB is empty
"""
import os
import sys
import subprocess

sys.path.insert(0, os.path.dirname(__file__))


def run_migrations():
    print("Running Alembic migrations...")
    result = subprocess.run(["alembic", "upgrade", "head"], capture_output=True, text=True)
    print(result.stdout)
    if result.returncode != 0:
        print("Migration error:", result.stderr)
        sys.exit(1)
    print("Migrations complete.")


def seed_if_empty():
    from database import SessionLocal
    from models.account import Account
    db = SessionLocal()
    try:
        count = db.query(Account).count()
    finally:
        db.close()

    if count == 0:
        print("No accounts found — seeding reference data...")
        result = subprocess.run(["python", "seed_data.py"], capture_output=True, text=True)
        print(result.stdout)
        if result.returncode != 0:
            print("Seed error:", result.stderr)
    else:
        print(f"Database ready: {count} account(s) found.")


if __name__ == "__main__":
    run_migrations()
    seed_if_empty()
    print("Startup complete.")
