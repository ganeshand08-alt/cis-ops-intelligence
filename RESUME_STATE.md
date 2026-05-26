# CIS Ops Intelligence — Session Resume State
**Last updated:** 2026-05-26 — Session 7: Depth polish — provider split, chart palette, hero, drop-zone, Team Built  
**Status:** ✅ All 5 modified JSX files syntax-clean. Ready to commit & push from local terminal.

---

## SESSION 7 CHANGES (2026-05-26)

### Depth Polish — Cloud Provider Split, Chart Palette, Hero, Drop-Zone

#### CloudEstate.jsx
- Added `PROVIDER_META` const — orange for AWS, blue for Azure, grey for Other
- New **Cloud Provider Split Bento Row** between the KPI tiles and filter chips:
  - One KPI card per cloud provider (shows total count + % progress bar + colour stripe)
  - Right-hand "Cloud Distribution" card: stacked proportional bar + legend
  - Row is hidden if no data, adapts to 1/2/3 providers dynamically
- Doughnut chart updated to use provider-aware colours (AWS=orange, Azure=blue)
- Chart 2 title/subtitle changed to "By Cloud Provider" / "Resource distribution across AWS / Azure"
- PALETTE reordered to indigo-first for better visual distinction

#### Overview.jsx
- Added 5th KPI card: **Resources / FTE** (blue, `📐`) — routes to `/cloud-estate`
- KPI grid changed from `repeat(4)` → `repeat(5, 1fr)`
- Chart palette updated: indigo-first colour order
- FTE bar: per-account colours (was single teal), transparent fill + solid border
- Scope bar: same per-account multi-colour treatment
- Chart scale improved: `drawBorder: false`, refined grid opacity `0.04`
- Tooltip styled: dark background, Poppins font, rounded corners

#### AccountDetail.jsx
- `CloudPlatformPills` component updated with `onHero` prop
- On hero (dark background): pills render white text + `rgba(255,255,255,0.15)` background with white border
- Non-hero pills unchanged

#### index.css
- Account hero: gradient changed from teal → **deep indigo** `linear-gradient(135deg, #1e1b4b, #312e81, #1a1a2e)`
- Account avatar: border `2px solid rgba(255,255,255,0.3)` added
- Added full Drop Zone CSS block (`.drop-zone`, `.drop-zone-active`, `.drop-zone .drop-icon/title/sub`)
- Added Contract Estimator polished layout CSS (`.estimator-layout`, `.step-card`, `.category-grid`, etc.)
- Added `.badge-teambuilt` badge style (orange tint)

#### AutomationCatalogue.jsx
- `TYPE_BADGE` / `TYPE_BORDER` maps updated to include `'Team Built'` type
- `<select>` in the create/edit form now includes "Team Built" as a valid type option
- `AutomationCard` border uses `TYPE_BORDER` lookup (was fixed to `borderColor`)
- AI-type cards get a subtle violet gradient background `linear-gradient(135deg, rgba(139,92,246,0.04), #fff)`

#### ContractEstimator.jsx
- Category section wrapper changed from bare `<div>` to `<div className="category-grid">` for the 2-column layout

### Files changed (6)
```
frontend/src/views/CloudEstate.jsx
frontend/src/views/Overview.jsx
frontend/src/views/AccountDetail.jsx
frontend/src/views/AutomationCatalogue.jsx
frontend/src/views/ContractEstimator.jsx
frontend/src/index.css
```

### TO DEPLOY — run from your local terminal:
```bash
cd "CIS Ops Intelligence"
git add -A
git commit -m "feat(ui): provider split bento, 5-KPI overview, indigo hero, Team Built badge, estimator grid"
git push origin main
```
Then: GitHub Actions → Deploy to Cloud Run (~3-5 min)

---

## SESSION 6 CHANGES (2026-05-26)

### UI/UX Overhaul — Light Theme + Poppins + Bento Grid

#### Font
- Replaced Syne / Inter / DM Mono with **Poppins** (400/500/600/700/800) across entire app
- `frontend/index.html` — updated Google Fonts link
- All `--font-display`, `--font-body`, `--font-mono` CSS vars now resolve to Poppins / monospace

#### Design System (`frontend/src/index.css`)
- Complete rewrite: white/light theme replacing dark slate
- `--bg: #f4f6fb`, `--surface: #ffffff`, soft shadows (`0 2px 8px rgba(0,0,0,0.06)`)
- New pastel KPI icon backgrounds (pink, peach, mint, lavender)
- Bento grid utility classes: `.bento-2col`, `.bento-3col`, `.bento-4col`, `.bento-span-2`
- Light-theme borders, badges, buttons, toasts, modals, tabs all updated
- `color-scheme: light` set on html element

#### Sidebar (`frontend/src/components/Sidebar.jsx`)
- White background with subtle right shadow
- Teal gradient active nav pill (`linear-gradient(135deg, #14b8a6, #0e9488)`)
- "Main Menu" section label, teal brand mark logo
- Quick Import card with teal-tinted background

#### Topbar (`frontend/src/components/Topbar.jsx`)
- White header with soft bottom shadow
- Page title + subtitle per route (dynamic for account detail pages)
- Centered search bar with rounded pill styling
- Right side: edit controls, date chip, gradient user avatar (G)

#### Overview (`frontend/src/views/Overview.jsx`)
- Full asymmetric **bento grid** layout:
  - Row 1: 4 pastel KPI cards (FTE=pink, Activities=peach, Cloud=mint, Automations=lavender)
  - Row 2: 2/3 FTE bar chart + 1/3 Band donut
  - Row 3: 1/2 Scope coverage bar + 1/2 Ticket volume bar
  - Row 4: Scope % progress cards per account (clickable → account detail)
  - Row 5: Accounts table with avatar initials, status badges, contract type sub-label
- All chart fonts set to Poppins
- Added `LineElement`, `PointElement`, `Filler` to ChartJS registration

#### Dark-theme remnants fixed across all views
- Chart grid lines: `rgba(255,255,255,0.04–0.06)` → `rgba(0,0,0,0.05)`
- Settings inline spinners: white border → `var(--border-med)` / teal top
- CloudEstate inset bg: `rgba(255,255,255,0.06)` → `var(--surface3)`
- Settings table bg: `rgba(255,255,255,0.03)` → `var(--surface2)`
- Chart tick font families → Poppins in AccountDetail, CloudEstate

#### Files changed (12)
```
frontend/index.html
frontend/src/index.css
frontend/src/components/KpiCard.jsx
frontend/src/components/Layout.jsx
frontend/src/components/Sidebar.jsx
frontend/src/components/Topbar.jsx
frontend/src/views/Overview.jsx
frontend/src/views/AccountDetail.jsx
frontend/src/views/CloudEstate.jsx
frontend/src/views/ContractEstimator.jsx
frontend/src/views/Settings.jsx
frontend/src/views/TicketIntelligence.jsx
```

### TO DEPLOY — run from your local terminal:
```bash
cd "CIS Ops Intelligence"
git add -A
git commit -m "feat(ui): full light theme overhaul — Poppins, white bg, bento grid"
git push origin main
```
Then: GitHub Actions → Deploy to Cloud Run (~3-5 min)

---

---

## SESSION 5 CHANGES (2026-05-25)

### New Features
- **Cloud Estate view** (`/cloud-estate`): KPI row (Total Assets, Compute VMs, Containers, Databases, Storage), stacked horizontal bar chart by account, doughnut by cloud layer, expandable per-account detail table. Accessible from sidebar and Overview Cloud Resources KPI card.
- **Automation multi-account tagging**: Each automation can now be tagged to multiple accounts. New `automation_account_links` table (migration 004). Origin Account is now a dropdown (not a text field). Applicable accounts shown as teal pill badges on cards. Filter by account added to filter bar.
- **Automation improvements**: Account filter in filter bar, delete confirmation modal, description snippet on cards, origin account name displayed.

### Backend Changes
- `backend/alembic/versions/004_automation_account_links.py` — new migration
- `backend/models/automations.py` — `AutomationAccountLink` with `account` viewonly relationship
- `backend/models/__init__.py` — exports `AutomationAccountLink`
- `backend/routers/automations.py` — full rewrite: `automation_type` is now a name string (not ID), `AutomationOut` includes `origin_account_name`, `applicable_account_ids/names`; new link/unlink account endpoints

### Frontend Changes
- `frontend/src/views/CloudEstate.jsx` — new view (525 lines)
- `frontend/src/views/AutomationCatalogue.jsx` — origin dropdown, applicable accounts picker, account badges, account filter, delete modal
- `frontend/src/api/client.js` — added `linkAutomationAccount`, `unlinkAutomationAccount`, `deleteAutomation`
- `frontend/src/App.jsx` — `/cloud-estate` route added
- `frontend/src/components/Sidebar.jsx` — Cloud Estate nav item added
- `frontend/src/components/Topbar.jsx` — `/cloud-estate` title added
- `frontend/src/views/Overview.jsx` — Cloud Resources KPI navigates to `/cloud-estate`

### Pending after push
- Run `alembic upgrade head` on Cloud SQL to apply migration 004 (adds automation_account_links table)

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

## COMPLETED THIS SESSION (2026-05-25 Session 4)

### #38 — Professional theme redesign ✅
- `frontend/src/index.css` — complete rewrite: dark slate theme (#09090e bg, near-black sidebar), teal brand accent (#14b8a6), new CSS variables (--sky, --indigo), new utility classes: `.kpi-clickable`, `.chart-card`, `.chart-wrap`, `.chart-empty`, `.chart-grid`, `.account-hero`, `.account-avatar`, `.account-name`, `.account-meta`, `.kpi-mini-grid`, `.kpi-mini`, `.detail-grid`, `.detail-section`, `.detail-section-header`, `.detail-section-body`, `.detail-row`, `.detail-empty`, `.info-pill`

### #39 — Overview.jsx charts + clickable KPIs + account navigation ✅
- `frontend/src/views/Overview.jsx` — full JSX rewrite with:
  - 2×2 chart grid: Band Distribution (Doughnut), Ticket Volume by Account (Bar, empty-state if no tickets), FTE Allocation by Account (Bar), Scope Coverage by Account (Bar)
  - KPI cards now clickable: FTE→/team, Activities→/activities, Cloud Resources→/team, Automations→/automation
  - Account table rows navigate to `/accounts/:id`
  - Loads resources + per-account ticket data alongside accounts
- `frontend/src/components/KpiCard.jsx` — added `onClick`, `className` props; cursor:pointer when onClick present

### #40 — AccountDetail.jsx — new full account summary page ✅
- `frontend/src/views/AccountDetail.jsx` — new file at `/accounts/:id`:
  - Hero header (avatar, name, status pill, cloud + contract type pills, notes)
  - KPI mini-grid: Billable FTE, Activities in Scope, Automations Live, Cloud Resources, Monthly Tickets + FTE effort estimate
  - Detail grid sections: Automations table (name, tool_tech, status, linked activities), Cloud Estate (non-zero rows sorted by quantity), Team Roster (band, primary skill, track, FTE), Ticket Breakdown (bar chart + sorted list with FTE estimates), Activities in Scope (grouped by category)
  - Graceful empty states for all sections
- `frontend/src/App.jsx` — added `/accounts/:id` route for `AccountDetail`
- `frontend/src/components/Topbar.jsx` — dynamic title for account pages (shows account name from store), back button `←` shown on account detail pages

---

## COMPLETED EARLIER (2026-05-25 Session 3)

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

### Architecture additions this session
```
frontend/src/views/
├── Overview.jsx          ← rewritten (JSX, Chart.js, nav)
├── AccountDetail.jsx     ← NEW — /accounts/:id
frontend/src/components/
├── KpiCard.jsx           ← added onClick + className
├── Topbar.jsx            ← dynamic title + back arrow for account routes
frontend/src/App.jsx      ← added /accounts/:id route
frontend/src/index.css    ← complete professional theme rewrite
```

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

*Updated by Claude — 2026-05-25 (Session 4 end)*
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  