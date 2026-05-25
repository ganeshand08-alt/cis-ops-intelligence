# CIS Ops Intelligence — Session Resume State
**Last updated:** 2026-05-25 — Cloud SQL + Cloud Run fully working  
**Status:** ✅ App live and healthy. PostgreSQL persistent storage active.

---

## CURRENT STATUS

The app is **fully operational** at the live URL below. Cloud SQL PostgreSQL is connected and working. All previous Cloud Run / SQLite / schema issues are resolved.

**After any fresh Cloud SQL DB (e.g. new Cloud SQL instance):** re-import data via Settings → Import Excel.

---

## LIVE URL
```
https://cis-ops-intelligence-618592327778.asia-south1.run.app
```
Region: `asia-south1` (Mumbai)  
GCP Project: `cis-ops-intelligence`  
GitHub repo: https://github.com/ganeshand08-alt/cis-ops-intelligence

---

## HOW DEPLOYMENT WORKS

```
Push to GitHub main → GitHub Actions → Docker build →
Artifact Registry → Cloud Run deploy → prints live URL
```

- Build time: ~3–5 min
- GitHub Actions tab shows live logs
- Manual redeploy: GitHub Actions → "Deploy to Cloud Run" → "Run workflow"
- Empty commit to trigger deploy: `git commit --allow-empty -m "chore: redeploy" && git push`

---

## INFRASTRUCTURE (all set up — do not redo)

### GCP
- Cloud Run service: `cis-ops-intelligence`
- Cloud SQL: `cis-ops-db` (PostgreSQL 15, `db-f1-micro`, `asia-south1`, 10GB SSD)
- Secret Manager: `DATABASE_URL` — PostgreSQL connection string (no `\r`)
- Artifact Registry: `asia-south1-docker.pkg.dev/cis-ops-intelligence/cis-ops/`
- IAM: `PROJECT_NUMBER-compute@developer.gserviceaccount.com` has `cloudsql.client` + `secretmanager.secretAccessor`

### GitHub Secrets
- `GCP_PROJECT_ID` — cis-ops-intelligence
- `GCP_SA_KEY` — service account JSON
- `SECRET_KEY` — FastAPI secret key

### deploy.yml — correct Cloud SQL flag order
```yaml
--set-env-vars "CORS_ORIGINS=*,SECRET_KEY=${{ secrets.SECRET_KEY }}" \
--add-cloudsql-instances cis-ops-intelligence:asia-south1:cis-ops-db \
--set-secrets DATABASE_URL=DATABASE_URL:latest \
--quiet
```
> `--quiet` must be LAST. All flags need `\` continuation.

---

## ARCHITECTURE

```
CIS Ops Intelligence/
├── .github/workflows/deploy.yml     ← CI/CD (Cloud SQL flags enabled)
├── backend/
│   ├── entrypoint.sh                ← runs alembic upgrade head → uvicorn
│   ├── main.py                      ← FastAPI; lifespan seeds empty DB
│   ├── database.py                  ← SQLAlchemy engine (reads DATABASE_URL)
│   ├── seed_data.py                 ← reference data seeder
│   ├── alembic.ini + alembic/       ← migrations (current head: 003)
│   ├── models/                      ← 15 ORM models
│   ├── routers/                     ← 11 routers
│   │   ├── accounts, activities, resources, cloud_estate, automations
│   │   ├── tickets, estimate, coefficients, import_excel
│   │   ├── band_rates               ← NEW — GET/PATCH band rates
│   │   └── export                   ← NEW — GET /api/export/excel
│   ├── services/
│   │   ├── excel_importer.py
│   │   ├── estimation.py            ← Ridge regression FTE calculator
│   │   └── coefficient_tuner.py    ← LOOCV tuning
│   ├── requirements.txt             ← includes psycopg2-binary==2.9.9
│   └── cis_ops.db                   ← SQLite fallback (local dev only)
├── frontend/
│   ├── src/views/                   ← 7 views
│   └── dist/                        ← built assets (rebuilt in CI)
├── Dockerfile.cloudrun              ← single container (React + FastAPI)
├── docker-compose.yml               ← local dev
├── CLOUD_SQL_SETUP.md               ← completed setup guide
└── CIS_Ticket_Data_Template.xlsx    ← ticket upload template
```

---

## DB SCHEMA (Alembic revision 003)

| Migration | Change |
|-----------|--------|
| 001_initial | All core tables |
| 002_add_effort_hrs_to_ticket_types | Added `effort_hrs` float column |
| 003_add_band_rates | New `band_rates` table |

**Band rates seeded:** A1=2500, A2=3200, A3=4200, B1=5500, B2=7000, B3=9000 (USD/month)  
**Ticket types:** 13 types with effort_hrs 0.25–4.0 hrs  
**Accounts (from Excel import):** Aptia, Advantasure, HPS, Compass

---

## API ROUTES

```
/api/accounts          /api/activities       /api/resources
/api/cloud-estate      /api/automations      /api/tickets
/api/estimate          /api/coefficients     /api/import/excel
/api/band-rates        /api/export/excel     /health
```

---

## COMPLETED THIS SESSION (2026-05-25)

### #36 — Multi-file incremental Excel import + ticket data sheet ✅
- `backend/services/excel_importer.py` — added `stage_ticket_import()` and `commit_ticket_import()`
- `backend/routers/import_excel.py` — added `POST /api/import/ticket-data` and `POST /api/import/ticket-data/{id}/confirm`
- `frontend/src/api/client.js` — added `importTicketData`, `confirmTicketImport`
- `frontend/src/views/Settings.jsx` — Import tab has two upload cards:
  1. **Operations Overview** card: single file (preview→confirm) OR multi-file batch (auto-confirms each)
  2. **Ticket Data** card: `CIS_Ticket_Data_Template.xlsx` format, preview→confirm
  Accounts must exist in DB before ticket data import.

### #37 — Band rates UI + Excel export UI in Settings ✅
- Settings.jsx now has **4 tabs**: Coefficients | Band Rates | Import | Export
- **Band Rates tab**: editable table (A1–B3), edit mode toggles inputs, PATCH per row
- **Export tab**: account filter checkboxes + "Download Excel Export" button (streams .xlsx)
- `frontend/src/api/client.js` — added `getBandRates`, `updateBandRate`, `exportExcel`

## PENDING TASKS

(none — all session tasks complete)

---

## IMPORTANT CONSTRAINTS

- **No hardcoded data** — everything reads from DB (imported from Excel)
- **ECS containers tracked separately** from VMs — do not roll into VM counts
- **Alan O'Connor (Advantasure)** is a customer resource, 0.0 FTE — exclude from FTE totals
- **Automation coverage is activity-level** — confirm with Ganeshan before mapping
- **No SharePoint iframe** — tool must work locally or on Azure Static Web Apps

---

## LOCAL DEV

```bash
# Backend
cd backend
pip install -r requirements.txt
DATABASE_URL=sqlite:///./cis_ops.db uvicorn main:app --reload --port 8000

# Frontend
cd frontend
npm install && npm run dev   # http://localhost:5173
```
Or: `startup.bat` (Windows) / `./startup.sh` (Mac/Linux) with Docker.

---

## KNOWN QUIRKS

- **DATABASE_URL secret on Windows**: Never use `echo ... | gcloud secrets create` in cmd.exe — adds `\r`. Use Python: `python -c "open('f.txt','w',newline='').write('...')"` then `gcloud secrets versions add DATABASE_URL --data-file=f.txt`
- **deploy.yml flag order**: `--quiet` must be the absolute last flag. Cloud SQL flags before it with `\` continuation.
- **PostgreSQL vs SQLite fallback**: `entrypoint.sh` checks if `DATABASE_URL` starts with `postgres` — if yes, skips SQLite copy. Local dev without `DATABASE_URL` set uses SQLite.
- **Empty DB after new Cloud SQL**: Alembic creates tables but data is empty — re-import via Settings → Import Excel.

---

*Updated by Claude — 2026-05-25 (Session 3 end)*
