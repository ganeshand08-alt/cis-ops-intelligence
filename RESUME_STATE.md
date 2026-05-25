# CIS Ops Intelligence — Session Resume State
**Last updated:** 2026-05-25 — Theme refinement + Cloud Run / GitHub deployment setup
**Status:** ✅ Production-ready. Push to GitHub → auto-deploys to Cloud Run via GitHub Actions.

---

## HOW TO DEMO (no Docker needed on your laptop)

### One-time setup (do this once)
See **DEPLOYMENT SETUP** section below for step-by-step.

### After setup — deploy is automatic
```
Push to GitHub main branch → GitHub Action builds & deploys → URL ready in ~3 min
```
Live URL format: `https://cis-ops-intelligence-HASH-uc.a.run.app`

### Local dev (if Docker is available on another machine)
```bash
cd "CIS Ops Intelligence"
startup.bat         # Windows
./startup.sh        # Mac/Linux
# Opens at http://localhost:3000
```

---

## DEPLOYMENT SETUP (one-time, ~20 min)

### Step 1 — Create GitHub repo
1. Go to https://github.com/new
2. Name: `cis-ops-intelligence` (make it **Private** — contains client account names)
3. Don't add README/gitignore (we have them)
4. Copy the repo URL (e.g. `https://github.com/YOUR_USERNAME/cis-ops-intelligence.git`)

### Step 2 — Push code from your laptop
Open PowerShell in the project folder:
```powershell
cd "C:\Users\ganes\Downloads\CIS Operational Intelligence\CIS Ops Intelligence"

git init
git branch -m main
git add .
git commit -m "Initial commit — CIS Ops Intelligence v2"
git remote add origin https://github.com/YOUR_USERNAME/cis-ops-intelligence.git
git push -u origin main
```

### Step 3 — Set up Google Cloud
```powershell
# Install gcloud CLI if not already (no Docker required, just Python)
# https://cloud.google.com/sdk/docs/install

# Login and create/select project
gcloud auth login
gcloud projects create cis-ops-intel --name="CIS Ops Intelligence"
gcloud config set project cis-ops-intel

# Enable required APIs
gcloud services enable run.googleapis.com containerregistry.googleapis.com cloudbuild.googleapis.com

# Create a service account for GitHub Actions
gcloud iam service-accounts create github-actions --display-name="GitHub Actions"
gcloud projects add-iam-policy-binding cis-ops-intel \
  --member="serviceAccount:github-actions@cis-ops-intel.iam.gserviceaccount.com" \
  --role="roles/run.admin"
gcloud projects add-iam-policy-binding cis-ops-intel \
  --member="serviceAccount:github-actions@cis-ops-intel.iam.gserviceaccount.com" \
  --role="roles/storage.admin"
gcloud projects add-iam-policy-binding cis-ops-intel \
  --member="serviceAccount:github-actions@cis-ops-intel.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountUser"

# Download the key (keep it secret — don't commit)
gcloud iam service-accounts keys create gcp-key.json \
  --iam-account=github-actions@cis-ops-intel.iam.gserviceaccount.com
```

### Step 4 — Add GitHub Secrets
Go to your GitHub repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret name      | Value                                |
|------------------|--------------------------------------|
| `GCP_PROJECT_ID` | `cis-ops-intel`                      |
| `GCP_SA_KEY`     | Paste entire contents of `gcp-key.json` |
| `SECRET_KEY`     | Any long random string (e.g. `openssl rand -hex 32`) |

Then delete `gcp-key.json` locally (it's in .gitignore so it won't be committed).

### Step 5 — Push to trigger deploy
```powershell
git commit --allow-empty -m "Trigger first Cloud Run deploy"
git push
```
Watch the Actions tab in GitHub. First build ~5 min, subsequent ~3 min.

---

## FILE STRUCTURE (current)

```
CIS Ops Intelligence/
├── .github/workflows/deploy.yml   ← GitHub Actions CI/CD
├── .gitignore                     ← git ignore rules
├── backend/                       ← FastAPI Python API
│   ├── main.py                    ← App entry point (serves React SPA + API)
│   ├── database.py                ← SQLAlchemy engine + session
│   ├── models/                    ← 15 SQLAlchemy models
│   ├── routers/                   ← 9 router files (all CRUD + estimate + import)
│   ├── services/
│   │   ├── excel_importer.py      ← Multi-file Excel import pipeline
│   │   ├── estimation.py          ← Workload calculation engine
│   │   └── coefficient_tuner.py   ← Ridge OLS + LOOCV algorithm
│   ├── requirements.txt
│   └── cis_ops.db                 ← SQLite DB (intentionally committed — demo data)
├── frontend/                      ← React 18 + Vite SPA
│   ├── index.html                 ← Loads Inter + Syne + DM Mono fonts
│   ├── src/
│   │   ├── views/                 ← 7 view components
│   │   ├── components/            ← 9 reusable components
│   │   ├── api/client.js          ← All API functions (baseURL: '/api')
│   │   └── store/useStore.js      ← Zustand state
│   └── dist/                      ← Built assets (NOT in git — CI rebuilds)
├── data/cis_ops.db                ← Docker volume copy (NOT in git)
├── Dockerfile.cloudrun            ← Single container for Cloud Run
├── Dockerfile.backend             ← Docker Compose backend
├── Dockerfile.frontend            ← Docker Compose frontend
├── docker-compose.yml             ← Local dev (requires Docker)
├── nginx/nginx.conf               ← Used by local Docker setup
├── startup.sh / startup.bat       ← One-command local start
├── CIS_Ticket_Data_Template.xlsx  ← Import template for ticket data
└── RESUME_STATE.md                ← This file
```

---

## SESSION 2026-05-25 CHANGES

### 1. Professional theme (Supabase/Linear/Vercel-inspired slate-navy dark)
- **Font**: DM Sans → **Inter** (SaaS gold standard); Syne kept for display headings
- **Backgrounds**: Pure zinc `#09090b` → slate-navy tinted system:
  `--bg:#0d1117`, `--surface:#161b27`, `--surface2:#1c2235`, `--surface3:#222a3e`, `--surface4:#2b3450`
- **Text**: Pure white `#fafafa` → comfortable `#dde3ee`; muted → `#8b99b3`
- **Accent colors** (all desaturated to be less neon):
  - Amber: #F0A500 → #d4900f | Green: #4ade80 → #22c55e | Purple: #a78bfa → #818cf8
- **KPI Cards**: Big number is now `var(--txt)` (off-white); label gets accent color — eliminates 4 competing bright colors
- **Borders**: Slightly more visible (0.09 → 0.10 base, 0.13 → 0.16 med)
- **Files changed**: `index.css`, `KpiCard.jsx`, `Topbar.jsx`, `frontend/index.html`

### 2. Contract Estimator — category field fix
- API returns `category_name` (not `category`); fix: `a.category_name || a.category || 'Other'`
- Activities now show 16 real categories instead of lumping under "Other"

### 3. Overview — Activities KPI fix
- Was showing 161 (sum of per-account scope counts); now shows 80 (unique activities)
- Fix: separate `getActivities()` call, use `actRes.data.length`

### 4. Cloud Run deployment setup (new this session)
- `Dockerfile.cloudrun` — single container: Node builds React, Python serves everything
- `.github/workflows/deploy.yml` — push-to-deploy CI/CD via GitHub Actions
- `backend/main.py` — fixed `_frontend_dist` path for Cloud Run container layout
- `.gitignore` — proper Python+Node+Docker ignore rules

### 5. Ticket Data Template
- `CIS_Ticket_Data_Template.xlsx` — two-sheet import template with 13 ticket types

---

## EARLIER SESSION CHANGES

### Architecture
Full stack replacing the old single-HTML-file:
- **Backend:** FastAPI + SQLAlchemy + SQLite (swappable to PostgreSQL)
- **Frontend:** React 18 + Vite + Zustand + Chart.js
- **Coefficient tuning:** Ridge regression + LOOCV auto-tuning algorithm

### DB state
- 4 accounts: Aptia, Advantasure, HPS, Compass
- 80 activities across 16 categories | 73 resources | 21 automations
- 13 ticket types × 4 accounts | 13 estimation coefficients

### API routes (41 total)
- GET/POST /api/accounts, GET /api/accounts/{id}/summary
- GET /api/activities, PATCH /api/activities/{id}/scope
- GET/POST/PATCH/DELETE /api/resources
- GET /api/cloud-estate/{account_id}
- GET/POST/PATCH /api/automations + activity linking + ROI
- GET/PUT /api/tickets/{account_id}
- GET /api/estimate | GET/PATCH /api/coefficients | POST /api/coefficients/tune
- POST /api/import/excel + confirm | GET /api/import/history
- GET /health

---

## NEXT THINGS TO IMPROVE

1. **Persistent storage** — for prod (not demo), swap SQLite → Cloud SQL PostgreSQL and update `DATABASE_URL` secret in GitHub
2. **Custom domain** — in Cloud Run console, map a custom domain (e.g. cis-ops.ust.com)
3. **Account Summary view** — Overview per-account cards need richer data from `/api/accounts/{id}/summary`
4. **Coefficient tuning UI** — needs actual FTE input for Aptia before tuner has enough data
5. **Automation → Activity linking** — test linking via API, confirm badge appears on activity row

---

## KNOWN TECHNICAL QUIRKS

- **Windows filesystem bridge**: Edit/Write tools can write null bytes when replacing shorter content → use `tr -d '\000'` or Python to strip. JSX files with backtick template literals truncate in bash heredoc — use Python `open()` write instead.
- **Docker layer cache**: `docker compose up --build` reuses cached layers. Use `--build-arg CACHEBUST=$(Get-Date -UFormat %s)` to bust the frontend layer.
- **Cloud Run + SQLite**: DB is baked into the container image. If you update data via the UI, it resets on next deploy. For persistent edits, use the Excel import and re-deploy.
- **EPERM in Linux sandbox**: Can't run `git config` on Windows-mounted paths from Linux — run git commands from Windows PowerShell directly.

---

## COEFFICIENT TUNING ALGORITHM

- Takes accounts with known actual FTE (HPS: 14, Advantasure: 15, Compass: 18)
- Ridge regression (L-BFGS-B) + LOOCV, λ = 0.5/n_accounts
- Current result: REVIEW (23.8% improvement, LOW confidence — 3 data points)
- Will auto-apply once Aptia FTE is known

---
*Updated by Claude — 2026-05-25*
