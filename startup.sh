#!/bin/bash
# =============================================================================
# CIS Ops Intelligence -- One-command startup (Linux / macOS)
# Requirements: Docker Desktop (https://www.docker.com/products/docker-desktop/)
#
# Usage:
#   chmod +x startup.sh
#   ./startup.sh
# =============================================================================

set -euo pipefail

CYAN="[0;36m"
GREEN="[0;32m"
RED="[0;31m"
YELLOW="[1;33m"
RESET="[0m"

echo ""
echo "${CYAN}=============================================================${RESET}"
echo "${CYAN}  CIS Ops Intelligence -- Starting up...${RESET}"
echo "${CYAN}=============================================================${RESET}"
echo ""

# -- Check Docker is running --------------------------------------------------
if ! docker info > /dev/null 2>&1; then
  echo "${RED}ERROR: Docker is not running.${RESET}"
  echo "Please start Docker Desktop and try again."
  echo "Download: https://www.docker.com/products/docker-desktop/"
  exit 1
fi
echo "${GREEN}Docker is running.${RESET}"

# -- Copy .env if it does not exist -------------------------------------------
if [ ! -f .env ]; then
  cp .env.example .env
  echo "${YELLOW}Created .env from template. Edit it to customize settings.${RESET}"
else
  echo ".env already exists -- skipping copy."
fi

# -- Create required local directories ----------------------------------------
mkdir -p imports data
echo "Directories ready: imports/ data/"

# -- Pull latest images / build images ----------------------------------------
echo ""
echo "Building images (this may take a few minutes on first run)..."
docker compose build

# -- Start all services -------------------------------------------------------
echo ""
echo "Starting services..."
docker compose up -d

# -- Wait for backend health --------------------------------------------------
echo ""
echo "Waiting for backend to be ready..."
for i in {1..30}; do
  if docker compose exec -T backend curl -sf http://localhost:8000/health > /dev/null 2>&1; then
    break
  fi
  printf "."
  sleep 2
done
echo ""

# -- Done! --------------------------------------------------------------------
echo ""
echo "${GREEN}=============================================================${RESET}"
echo "${GREEN}  CIS Ops Intelligence is running!${RESET}"
echo "${GREEN}=============================================================${RESET}"
echo ""
echo "  Frontend:  http://localhost:3000"
echo "  API:       http://localhost:8000"
echo "  API Docs:  http://localhost:8000/docs"
echo ""
echo "Quick commands:"
echo "  Stop:      docker compose down"
echo "  Logs:      docker compose logs -f"
echo "  Restart:   docker compose restart"
echo "  Rebuild:   docker compose up --build -d"
echo ""
echo "First run? Go to http://localhost:3000 and click Import Excel"
echo "to load your CIS_Operations_Overview_v1.1.xlsx file."
echo ""
