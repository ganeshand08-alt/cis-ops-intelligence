# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**CIS Ops Intelligence** is an internal operational intelligence dashboard for UST's Cloud Infrastructure Services (CIS) practice. It tracks cloud accounts, team capacity, activity scope, automations, and generates FTE/cost estimates for cloud operations contracts.

Live URL: `https://cis-ops-intelligence-618592327778.asia-south1.run.app`  
GitHub: `https://github.com/ganeshand08-alt/cis-ops-intelligence`  
Deployment: push to `main` → GitHub Actions → Docker build → Cloud Run (asia-south1)

---

## Development Commands

### Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
# SQLite (local dev — no setup needed)
DATABASE_URL=sqlite:///./data/cis_ops.db uvicorn main:app --reload --port 8000
# API docs: http://localhost:8000/docs
```

### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev      # http://localhost:3000 (proxies /api/* → localhost:8000)
npm run build    # outputs to frontend/dist/
```

### Database migrations
```bash
cd backend
alembic upgrade head          # apply all migrations
alembic revision -m "desc"    # create new migration
```

### Docker (full stack)
```bash
# Dev
docker-compose up

# Production image (single container — backend serves frontend/dist as static)
docker build -f Dockerfile.cloudrun -t cis-ops .
```

### Trigger Cloud Run redeploy without code changes
```bash
git commit --allow-empty -m "chore: redeploy" && git push
```

---

## Architecture

### Request flow
```
Browser → Vite dev server (:3000)
           └─ /api/* proxied → FastAPI (:8000)

Production:
Browser → nginx (:3000) → serves React static + proxies /api/* → FastAPI (:8000)
                                                                     └─ SQLite (local) / Cloud SQL PostgreSQL (prod)
```

### Backend structure (`backend/`)
- **`main.py`** — FastAPI app, CORS, lifespan (seeds DB if empty), mounts `frontend/dist` as static in prod
- **`database.py`** — SQLAlchemy engine; reads `DATABASE_URL` from env
- **`models/`** — 11 ORM model files; each maps to a DB table
- **`routers/`** — one file per domain; all prefixed `/api/<domain>` in `main.py`
- **`services/estimation.py`** — FTE calculation engine (activity hours + cloud coefficients + ticket volume + automation savings + overhead); used by `POST /api/estimate`
- **`services/excel_importer.py`** — parses 4-sheet Excel (Cloud Estate, Resources, Activities, Contract Estimates); 2-step: stage → confirm
- **`services/coefficient_tuner.py`** — LOOCV ridge regression to auto-tune estimation coefficients
- **`alembic/versions/`** — 6 migrations (current head: `006`)

### Frontend structure (`frontend/src/`)
- **`App.jsx`** — React Router v6; 10 routes including `/accounts/:id` (AccountDetail) and `/accounts-hub` (AccountHubView)
- **`api/client.js`** — all Axios calls; single source of truth for API shape
- **`store/useStore.js`** — Zustand store; holds accounts, activities, resources, automations, coefficients, editMode, toasts
- **`views/`** — one file per route; each view fetches its own data on mount
- **`index.css`** — entire design system as CSS custom properties; no CSS framework
- **`components/`** — Layout, Sidebar, Topbar, KpiCard, DataTable, Badge, Modal, Toast, LoadingSpinner

### Data flow pattern
Views call `api/client.js` functions → update local state (not Zustand) → re-render. Zustand holds global UI state (editMode, toasts) and cross-view data (accounts list, selected account). Per-view data (cloud estate, tickets, etc.) is local component state fetched on mount.

---

## Key Domain Concepts

**Accounts** — client engagements (Aptia, Advantasure, HPS, Compass). Status: Active/Inactive/Prospect. Cloud primary: AWS/Azure/Both. Extended fields (added migration `006`): `support_model` (24x7/8x5), `noc_in_scope` (bool), `has_project_activities` (bool), `team_model` (Shared/Dedicated), `monthly_revenue`, `end_user_entities`, `aws_account_count`, `azure_account_count`.

**Account Hub** — `/accounts-hub` route; dual-panel layout (account list left, detail right). Detail panel fetches summary, resources, cloud estate, activities (in-scope), automations, and tickets for the selected account. Sections: Support Model card, KPI strip, Cloud Estate, Team Roster, Activity Scope, Ticket Breakdown, Automations. `GET /accounts/{id}/summary` returns `AccountSummary` which includes `cloud_primary` and `contract_type` — both are required so the hero doesn't fall back to "Unknown".

**Activities** — operational tasks with complexity L1/L2/L3/SME. Scoped per-account via `account_activity_scope` table. The estimator uses activity counts by complexity level.

**Automations** — tagged by type (AI/Infracode/ClientMade/Team Built), status (Live/In Build/Planned/Retired), linked to activities and accounts via junction tables.

**Cloud Estate** — per-account counts of cloud resource types (EC2, ECS, RDS, S3, Azure VMs, etc.). ECS containers are tracked separately from VMs — never roll them together.

**Tickets** — `TicketData` rows store `volume_per_month` and `effort_hrs` per ticket type per account. Ticket types follow P1–P4 priority structure (migration `005` reset the type list). The API field is **`volume_per_month`** — never `volume`. `GET /tickets/{account_id}` returns all types; rows with `volume_per_month == 0` mean no data for that type.

**FTE Estimation** — `services/estimation.py::compute_fte_estimate()` takes activity counts by complexity, cloud estate quantities, ticket volumes, and automation savings. Coefficients are tunable in Settings → Coefficients tab. 160 hrs = 1 FTE/month.

**Band Rates** — hourly rates by resource band (A1–B3). Used by the estimator to convert FTE → cost.

**Alan O'Connor (Advantasure)** — customer-side resource, FTE = 0.0. Must be excluded from all FTE totals. The backend resource record has a `customer_side` flag for this.

---

## Design System — "Calm Ops Console" (light-first, Session 9+)

Ported from the `tom-team-tracker` repo, replacing the earlier "Ember Pro" dark
glassmorphism theme. Light-first (Todoist clarity × Notion restraint). All styles
live in `frontend/src/index.css` as CSS custom properties.

**Color semantics (important):**
- **Green** is primary / active / selection (`--coral` and its alias `--teal` both
  resolve to green `#1F7A45` — the historical CIS variable names were kept so markup
  didn't change; they no longer mean coral/teal).
- **Red is reserved for danger only** (`--red` `#C53D30`) — never decorative.
- **Amber** = warnings (`--amber` `#B26B00`).
- **Charcoal sidebar rail** (`--sidebar-bg` `#1E2128`) with neon-green (`#4ADE80`)
  active states — theme-constant, stays dark even in light mode. Hardcoded inline in
  `Sidebar.jsx`, not via theme tokens.

Canvas `--bg` `#F7F7F8` · surfaces white `--surface` `#FFFFFF` · ink `--txt` `#16181D`,
`--txt-muted` `#5A6170`, `--txt-faint` `#8A92A0`. No backdrop-filter / glassmorphism —
the `.glass*` utility classes were kept by name but now render as solid paper cards.

A `html.dark` parity block exists in `index.css` (warm Notion-dark) but **no toggle is
wired yet** — the app is light-only for now.

Chart palette (Calm Ops analogous blue→green ramp + towers):
```js
['#4A77A8', '#5891AE', '#67A9B0', '#7BBCAE', '#93CBAA', '#6366F1', '#8B5CF6', '#0EA5E9']
```

Provider colors: AWS = `#f97316` (orange, kept as brand), Azure = `#3F86C4` (blue).

Layout utilities: `.bento-2col`, `.bento-3col`, `.bento-4col`, `.bento-span-2`, `.chart-card`, `.chart-grid`, `.chart-empty`

Font: **Hanken Grotesk** (400/500/600/700/800) + **IBM Plex Mono** via Google Fonts in
`frontend/index.html`.

---

## Infrastructure

| Resource | Value |
|---|---|
| Cloud Run service | `cis-ops-intelligence` (asia-south1) |
| Cloud SQL | `cis-ops-db` (PostgreSQL 15, db-f1-micro) |
| Secret Manager | `DATABASE_URL` secret (no `\r` — use Python to write, never `echo` in cmd.exe) |
| Artifact Registry | `asia-south1-docker.pkg.dev/cis-ops-intelligence/cis-ops/` |
| GitHub secrets | `GCP_PROJECT_ID`, `GCP_SA_KEY`, `SECRET_KEY` |

**deploy.yml flag order matters:** `--quiet` must be the absolute last flag in the `gcloud run deploy` command.

**Empty DB after new Cloud SQL instance:** Alembic creates the schema but data is empty — re-import via Settings → Import Excel.

---

## Windows / NTFS File Editing Constraint

The Edit tool can cause null-byte corruption on NTFS when files are written via the Linux sandbox layer. **Always use Python string replacement for JSX/CSS edits:**

```python
import subprocess
result = subprocess.run(['git', 'show', 'HEAD:path/to/file.jsx'], capture_output=True)
content = result.stdout.decode('utf-8')
content = content.replace(old_str, new_str)
with open('path/to/file.jsx', 'w', encoding='utf-8', newline='\n') as f:
    f.write(content)
```

**`str.replace()` safety rule:** Python's `str.replace()` replaces ALL occurrences. If the anchor pattern (e.g. a closing `</div>\n  )\n}`) appears in multiple functions in the same file, every match gets the replacement — causing duplicate code and runtime `ReferenceError` crashes. Always use a **unique** anchor string (e.g. include a surrounding comment or a function-specific line), or use **line-range operations** (`lines[:n] + new + lines[m:]`) when the closing boilerplate is not unique.

Verify syntax after writing:
```bash
cd frontend && node_modules/.bin/esbuild src/views/SomeFile.jsx --bundle=false --platform=browser --jsx=automatic
```

Note: `esbuild` is only available via `npx` on Windows — the Bash sandbox cannot run Windows node binaries. Use the Python brace/paren balance check as a fallback, plus visual inspection of the output file.

**git index lock:** If `.git/index.lock` is held by a Windows process:
```bash
cp .git/index /tmp/git_idx
GIT_INDEX_FILE=/tmp/git_idx git add <files>
GIT_INDEX_FILE=/tmp/git_idx git commit -m "..."
```
Then ask the user to `git push` — the sandbox has no GitHub credentials.

---

## Excel Import Format

The primary import file (`CIS_Operations_Overview_v1.1.xlsx`) must contain 4 sheets:
- **Cloud Estate** — resource type counts per account
- **Resources** — team member records (band, FTE, skills, tenure, track)
- **Activities** — activity items with complexity and category
- **Contract Estimates** — baseline estimates

Ticket data uses a separate template (`CIS_Ticket_Data_Template.xlsx`). Accounts must exist in the DB before ticket data can be imported.

Import is 2-step: `POST /api/import/excel` (stages + returns preview) → `POST /api/import/excel/{id}/confirm` (commits).

---

## Post-Push Deployment Check (MANDATORY)

After every `git push` to `main`, immediately monitor the GitHub Actions deployment and confirm it succeeds before reporting the task as done.

```bash
# Get the latest run ID and watch it to completion
gh run list --limit 1
gh run watch <run-id>
```

- If the run **succeeds**: confirm to the user that the deploy is live.
- If the run **fails**: fetch the logs (`gh run view <run-id> --log-failed`), diagnose the failure, fix it, and push again.

Do not skip this check. Do not mark a task complete until the Cloud Run deployment is confirmed green.

---

## Remaining Roadmap

1. **PDF export** — professional compact layout, colour-preserved, header/footer
2. **Scope overlap analysis** — shared-activity matrix across accounts
3. **Automation gap intelligence** — activities with no automation coverage
4. **Contract Estimator V2** — FTE/skill extrapolation from a new account's cloud estate
