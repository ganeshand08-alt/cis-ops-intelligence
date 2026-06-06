"""
main.py — FastAPI application entry point for CIS Ops Intelligence API.
"""

import os
import subprocess
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Runs after uvicorn binds to port (Cloud Run health check passes).
    Schema is already up-to-date — Alembic ran in entrypoint.sh before uvicorn.
    This lifespan only seeds reference data on a brand-new empty DB.
    DATABASE_URL is set by entrypoint.sh before uvicorn starts.
    """
    try:
        from database import SessionLocal
        from models.accounts import Account
        db = SessionLocal()
        try:
            count = db.query(Account).count()
        finally:
            db.close()

        if count == 0:
            print("No accounts found — seeding reference data...")
            result = subprocess.run(
                ["python", "seed_data.py"],
                capture_output=True, text=True, cwd="/app", timeout=120
            )
            print(result.stdout or result.stderr)
        else:
            print(f"DB ready: {count} account(s) found.")
    except Exception as e:
        print(f"Lifespan init error (non-fatal): {e}")

    yield  # app is now serving requests


app = FastAPI(title="CIS Ops Intelligence API", version="2.0.0", lifespan=lifespan)

# CORS — allow frontend origins from env
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include all routers
from routers import accounts, activities, resources, cloud_estate, automations, tickets, estimate, coefficients, import_excel, band_rates, export  # noqa: E402

app.include_router(accounts.router, prefix="/api/accounts", tags=["accounts"])
app.include_router(activities.router, prefix="/api/activities", tags=["activities"])
app.include_router(resources.router, prefix="/api/resources", tags=["resources"])
app.include_router(cloud_estate.router, prefix="/api/cloud-estate", tags=["cloud-estate"])
app.include_router(automations.router, prefix="/api/automations", tags=["automations"])
app.include_router(tickets.router, prefix="/api/tickets", tags=["tickets"])
app.include_router(estimate.router, prefix="/api/estimate", tags=["estimate"])
app.include_router(coefficients.router, prefix="/api/coefficients", tags=["coefficients"])
app.include_router(import_excel.router, prefix="/api/import", tags=["import"])
app.include_router(band_rates.router, prefix="/api/band-rates", tags=["band-rates"])
app.include_router(export.router, prefix="/api/export", tags=["export"])


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "version": "2.0.0"}


# Serve frontend static files (for production / Cloud Run)
# Try the Cloud Run layout first (/app/frontend/dist),
# then fall back to the docker-compose dev layout (../frontend/dist)
_base = os.path.dirname(__file__)
_frontend_dist = os.environ.get(
    "FRONTEND_DIST",
    os.path.join(_base, "frontend", "dist")          # Cloud Run: /app/frontend/dist
)
if not os.path.exists(_frontend_dist):
    _frontend_dist = os.path.join(_base, "..", "frontend", "dist")  # dev fallback

if os.path.exists(_frontend_dist):
    from fastapi.responses import FileResponse as _FileResponse

    @app.get("/{full_path:path}", include_in_schema=False)
    async def _serve_spa(full_path: str = ""):
        f = os.path.join(_frontend_dist, full_path)
        if os.path.isfile(f):
            return _FileResponse(f)
        return _FileResponse(os.path.join(_frontend_dist, "index.html"))
