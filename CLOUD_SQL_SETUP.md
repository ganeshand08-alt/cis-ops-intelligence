# Cloud SQL Setup — One-Shot Guide

Migrates CIS Ops Intelligence from ephemeral SQLite to Cloud SQL PostgreSQL 15.
Data will persist permanently across deployments and container restarts.

**Run all `gcloud` commands in `cmd.exe` (not PowerShell) on Windows.**
If you get a script execution error, open cmd.exe and try again there.

---

## Before you start

Fix PowerShell execution policy (one-time, optional):
```
# Open PowerShell as Administrator, run:
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
```

Or just use cmd.exe for all steps below — no fix needed.

---

## Step 1 — Enable required GCP APIs

```cmd
gcloud services enable sqladmin.googleapis.com --project=cis-ops-intelligence
gcloud services enable secretmanager.googleapis.com --project=cis-ops-intelligence
```

Wait ~30 seconds after enabling before proceeding.

---

## Step 2 — Create the Cloud SQL instance

```cmd
gcloud sql instances create cis-ops-db ^
  --database-version=POSTGRES_15 ^
  --tier=db-f1-micro ^
  --region=asia-south1 ^
  --storage-type=SSD ^
  --storage-size=10GB ^
  --storage-auto-increase ^
  --backup-start-time=02:00 ^
  --project=cis-ops-intelligence
```

> `db-f1-micro` = shared vCPU, 614 MB RAM, ~$7–10/month. Fine for an internal tool.
> This takes 3–5 minutes. Check status:

```cmd
gcloud sql instances describe cis-ops-db --project=cis-ops-intelligence --format="value(state)"
```

Wait until it says `RUNNABLE`.

---

## Step 3 — Create database and user

```cmd
gcloud sql databases create cis_ops --instance=cis-ops-db --project=cis-ops-intelligence

gcloud sql users create cis_ops_user ^
  --instance=cis-ops-db ^
  --password=YOUR_STRONG_PASSWORD_HERE ^
  --project=cis-ops-intelligence
```

**Save the password — you'll need it in Step 5.**

---

## Step 4 — Grant Cloud Run access to Cloud SQL

Get your project number and service account:

```cmd
gcloud projects describe cis-ops-intelligence --format="value(projectNumber)"
```

The service account is: `PROJECT_NUMBER-compute@developer.gserviceaccount.com`
(Replace PROJECT_NUMBER with the number returned above.)

Grant Cloud SQL Client role:

```cmd
gcloud projects add-iam-policy-binding cis-ops-intelligence ^
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" ^
  --role="roles/cloudsql.client"
```

---

## Step 5 — Store the DATABASE_URL in Secret Manager

Replace `YOUR_STRONG_PASSWORD_HERE` with the password from Step 3:

```cmd
echo postgresql+psycopg2://cis_ops_user:YOUR_STRONG_PASSWORD_HERE@/cis_ops?host=/cloudsql/cis-ops-intelligence:asia-south1:cis-ops-db | gcloud secrets create DATABASE_URL --data-file=- --project=cis-ops-intelligence
```

Grant the service account access to read the secret:

```cmd
gcloud secrets add-iam-policy-binding DATABASE_URL ^
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" ^
  --role="roles/secretmanager.secretAccessor" ^
  --project=cis-ops-intelligence
```

Verify it looks right:

```cmd
gcloud secrets versions access latest --secret=DATABASE_URL --project=cis-ops-intelligence
```

---

## Step 6 — Uncomment Cloud SQL flags in deploy.yml

Open `.github/workflows/deploy.yml` and find these 3 commented lines near the bottom
of the "Deploy to Cloud Run" step. **Remove the `#` from the two Cloud SQL lines:**

```yaml
            --quiet
          # Remove the # from the next two lines:
          --add-cloudsql-instances cis-ops-intelligence:asia-south1:cis-ops-db
          --set-secrets DATABASE_URL=DATABASE_URL:latest
```

Save the file.

---

## Step 7 — Push everything (one shot)

In cmd.exe from the project folder:

```cmd
cd "C:\Users\ganes\Downloads\CIS Operational Intelligence\CIS Ops Intelligence"

git add .github/workflows/deploy.yml CLOUD_SQL_SETUP.md

git commit -m "feat: enable Cloud SQL PostgreSQL for persistent storage"

git push
```

GitHub Actions builds (~3 min), then deploys. On first boot:
- `entrypoint.sh` detects the postgres DATABASE_URL → skips SQLite copy
- Alembic creates all tables in the new PostgreSQL DB
- App starts with empty DB

---

## Step 8 — Import your data

The PostgreSQL DB starts empty. Re-import via the app:

1. Open the live URL
2. Go to **Settings → Import Excel**
3. Upload `CIS_Operations_Overview_v1.1.xlsx`
4. Confirm the import

Your data is now in PostgreSQL and **persists permanently**.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `Secret Manager API has not been used` | API not enabled | Run Step 1 |
| `could not connect to server` in logs | Wrong socket path or instance not attached | Check `--add-cloudsql-instances` matches exactly |
| `password authentication failed` | Wrong password in secret | `echo NEW_PASSWORD \| gcloud secrets versions add DATABASE_URL --data-file=-` |
| `permission denied` reading secret | IAM not granted | Re-run `add-iam-policy-binding` in Step 5 |
| App shows empty data after deploy | PostgreSQL DB is new/empty | Do Step 8 (re-import Excel) |

---

## Local development (unchanged)

`docker-compose up` does not set DATABASE_URL, so `entrypoint.sh` uses SQLite as before.
No changes needed locally.
