"""
database.py — SQLAlchemy engine, session factory, and FastAPI dependency.
Reads DATABASE_URL from env; defaults to SQLite for local dev.
"""

import os
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, Session
from typing import Generator

DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./cis_ops.db")

# SQLite needs foreign_keys pragma enabled per connection
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    echo=False,
)

# Enable FK enforcement for SQLite
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_conn, _connection_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency — yields a DB session and closes on exit."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables() -> None:
    """Create all tables based on imported models. Safe to call repeatedly."""
    from models.base import Base  # noqa: F401 — triggers subclass registration
    import models  # noqa: F401 — ensure all models are imported
    Base.metadata.create_all(bind=engine)
