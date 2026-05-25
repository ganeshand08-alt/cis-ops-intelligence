# CIS Ops Intelligence

Operational intelligence dashboard for CIS account management — tracking cloud
estates, resource utilisation, contract estimates, and activity logs across all
accounts.

---

## Prerequisites

**You only need one thing: Docker Desktop.**

| Platform | Download |
|----------|----------|
| Windows  | https://www.docker.com/products/docker-desktop/ |
| macOS    | https://www.docker.com/products/docker-desktop/ |
| Linux    | https://docs.docker.com/engine/install/ |

Nothing else (no Python, no Node, no database) needs to be installed on your machine.

---

## Quick Start (3 steps)

### 1. Get the project folder
Copy or download the entire `CIS Ops Intelligence` folder to the new machine.
Keep the internal structure intact — all subfolders must stay in place.

### 2. Open a terminal in that folder

**Windows:** Right-click the folder in Explorer → "Open in Terminal"
(or open Command Prompt and `cd` to the folder path)

**macOS / Linux:** Right-click the folder → "New Terminal at Folder"
(or `cd /path/to/CIS Ops Intelligence`)

### 3. Run the startup script

**macOS / Linux:**
```bash
chmod +x startup.sh
./startup.sh
```

**Windows:**
```
startup.bat
```

The script will:
- Check Docker is running
- Create a `.env` config file from the template (first run only)
- Create `imports/` and `data/` directories
- Build and start all containers

Once it finishes, open **http://localhost:3000** in your browser.

---

## First-Time Setup: Importing Your Data

The app starts with an empty database. To load your accounts:

1. Open **http://localhost:3000**
2. Click **"Import Excel"** in the navigation
3. Upload `CIS_Operations_Overview_v1.1.xlsx`
4. All four accounts will be imported automatically

You can import additional Excel files at any time — they will be merged with
existing data. The import pipeline handles all four sheets (Cloud Estate,
Resources, Activities, Contract Estimates).

---

## Stopping and Restarting

```bash
# Stop all containers (data is preserved in the data/ folder)
docker compose down

# Start again without rebuilding
docker compose up -d

# Start and rebuild images (after code changes)
docker compose up --build -d

# View live logs
docker compose logs -f

# View logs for one service only
docker compose logs -f backend
docker compose logs -f frontend
```

---

## Transferring to a New Machine

Your entire database lives in the `data/` folder as a single SQLite file.

1. **Stop the app** on the current machine:
   ```bash
   docker compose down
   ```

2. **Copy the entire project folder** to the new machine, including:
   - `data/` (contains `cis_ops.db` — your database)
   - `imports/` (any Excel files you have placed there)
   - All other files and subfolders

3. **On the new machine**, run the startup script:
   ```bash
   ./startup.sh   # macOS/Linux
   startup.bat    # Windows
   ```

All your data will be exactly as you left it.

---

## Data Backup

The entire database is a single file:
```
data/cis_ops.db
```

To back up: copy this file anywhere (USB drive, cloud storage, email).
To restore: replace `data/cis_ops.db` with your backup, then restart.

```bash
# Quick backup example
cp data/cis_ops.db "data/cis_ops_backup_$(date +%Y%m%d).db"
```

---

## Upgrading

If you are tracking changes with Git:
```bash
git pull
docker compose up --build -d
```

If updating manually (copying files):
1. Copy the new project files over (do NOT overwrite `data/`, `imports/`, `.env`)
2. Rebuild and restart:
   ```bash
   docker compose up --build -d
   ```

Alembic migrations run automatically on startup — your database schema will be
updated to match the new code with no manual steps required.

---

## Environment Variables

All configuration lives in the `.env` file (created automatically from
`.env.example` on first run). Edit it with any text editor.

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `sqlite:///./data/cis_ops.db` | Database connection string. Change to a PostgreSQL URL for cloud deployments. |
| `SECRET_KEY` | `change-this-...` | Secret used for token signing. Must be changed for production. |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Comma-separated list of allowed frontend origins. |
| `EXCEL_IMPORT_PATH` | `./imports` | Directory scanned for batch Excel imports. |

**Generating a strong SECRET_KEY:**
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

---

## Architecture Overview

```
Browser (http://localhost:3000)
        |
        v
  [nginx : 3000]  -- serves React static files
        |  /api/* proxy
        v
  [FastAPI : 8000]  -- REST API
        |
        v
  [SQLite : data/cis_ops.db]  -- local file database
```

In production this becomes:

```
CDN / Load Balancer
        |
        v
  [nginx container]  -- same image, no volume mounts
        |  /api/* proxy
        v
  [FastAPI container]  -- same image, --workers 2, no --reload
        |
        v
  [Azure PostgreSQL / any managed DB]
```

---

## Azure Deployment (Brief Guide)

### Build and push images

```bash
# Log in to your Azure Container Registry
az acr login --name yourregistry

# Build production images
docker compose -f docker-compose.yml -f docker-compose.prod.yml build

# Tag images
docker tag cis-ops-backend yourregistry.azurecr.io/cis-ops-backend:latest
docker tag cis-ops-frontend yourregistry.azurecr.io/cis-ops-frontend:latest

# Push images
docker push yourregistry.azurecr.io/cis-ops-backend:latest
docker push yourregistry.azurecr.io/cis-ops-frontend:latest
```

### Set production environment variables

In Azure Container Apps / App Service, set:
- `DATABASE_URL` = your Azure PostgreSQL connection string
- `SECRET_KEY` = a strong random value
- `CORS_ORIGINS` = your production frontend URL

### Deploy via Azure Container Apps

```bash
az containerapp create \
  --name cis-ops-backend \
  --resource-group your-rg \
  --image yourregistry.azurecr.io/cis-ops-backend:latest \
  --env-vars DATABASE_URL=secretref:db-url SECRET_KEY=secretref:secret-key \
  --ingress internal --target-port 8000
```

---

## Switching from SQLite to PostgreSQL

1. Uncomment the `db` service in `docker-compose.yml`
2. Update `.env`:
   ```env
   DATABASE_URL=postgresql://cis_user:cis_password@db:5432/cis_ops
   ```
3. Restart:
   ```bash
   docker compose up --build -d
   ```
4. Alembic will create all tables automatically in PostgreSQL on startup.

---

## Troubleshooting

### "Docker is not running"
Start Docker Desktop from your Applications / Start Menu and wait for the whale
icon to appear in the system tray before retrying.

### Port 3000 or 8000 already in use
Another app is using those ports. Either stop that app, or change the ports in
`docker-compose.yml` (left side of `ports: "HOST:CONTAINER"`).

### Frontend shows "Could not connect to API"
The backend may still be starting. Wait 30 seconds and refresh. Check backend
logs with `docker compose logs backend`.

### Alembic migration error on startup
This usually means a stale migration state. Run:
```bash
docker compose exec backend alembic stamp head
docker compose restart backend
```

### Excel import fails
- Ensure the file follows the expected sheet names from the original
  `CIS_Operations_Overview_v1.1.xlsx`.
- Check backend logs: `docker compose logs -f backend`

### Reset everything (wipe database)
```bash
docker compose down -v      # removes named volumes
rm -rf data/cis_ops.db
docker compose up -d
```
Then re-import your Excel file.

### Rebuild from scratch (fixes most image issues)
```bash
docker compose down --rmi all -v
docker compose up --build -d
```

---

## Project Layout

```
CIS Ops Intelligence/
├── backend/               FastAPI application
│   ├── main.py            App entry point
│   ├── database.py        SQLAlchemy engine and session
│   ├── models/            ORM models (accounts, resources, activities...)
│   ├── routers/           API route handlers
│   ├── services/          Business logic
│   ├── alembic/           Database migration scripts
│   ├── seed_data.py       Optional initial data seeder
│   └── requirements.txt   Python dependencies
├── frontend/              React + Vite application
│   ├── src/               React source code
│   └── package.json       Node dependencies
├── nginx/
│   └── nginx.conf         nginx config (static + /api/ proxy)
├── data/                  SQLite database (auto-created, gitignored)
├── imports/               Drop Excel files here for batch import
├── Dockerfile.backend     Backend container definition
├── Dockerfile.frontend    Frontend multi-stage build
├── docker-compose.yml     Local development services
├── docker-compose.prod.yml  Production overrides
├── .env                   Your local config (gitignored)
├── .env.example           Config template (committed to git)
├── startup.sh             One-command startup (Linux/macOS)
└── startup.bat            One-command startup (Windows)
```

---

*CIS Ops Intelligence — built with FastAPI, React, and SQLite. Deployable anywhere Docker runs.*
