@echo off
:: =============================================================================
:: CIS Ops Intelligence -- One-command startup (Windows)
:: Requirements: Docker Desktop (https://www.docker.com/products/docker-desktop/)
::
:: Usage: Double-click startup.bat  OR  run from Command Prompt
:: =============================================================================

setlocal EnableDelayedExpansion

echo.
echo =============================================================
echo   CIS Ops Intelligence -- Starting up...
echo =============================================================
echo.

:: -- Check Docker is running -------------------------------------------------
docker info > nul 2>&1
if errorlevel 1 (
    echo ERROR: Docker is not running.
    echo Please start Docker Desktop and try again.
    echo Download: https://www.docker.com/products/docker-desktop/
    echo.
    pause
    exit /b 1
)
echo [OK] Docker is running.

:: -- Copy .env if it does not exist -----------------------------------------
if not exist .env (
    copy .env.example .env > nul
    echo [INFO] Created .env from template. Edit it to customize settings.
) else (
    echo [OK] .env already exists -- skipping copy.
)

:: -- Create required local directories --------------------------------------
if not exist imports  mkdir imports
if not exist data     mkdir data
echo [OK] Directories ready: imports\ data
:: -- Build images ------------------------------------------------------------
echo.
echo Building images (this may take a few minutes on first run)...
docker compose build
if errorlevel 1 (
    echo ERROR: docker compose build failed. See output above.
    pause
    exit /b 1
)

:: -- Start all services ------------------------------------------------------
echo.
echo Starting services...
docker compose up -d
if errorlevel 1 (
    echo ERROR: docker compose up failed. See output above.
    pause
    exit /b 1
)

:: -- Wait briefly for services to initialize --------------------------------
echo.
echo Waiting for services to initialize...
timeout /t 10 /nobreak > nul

:: -- Done! -------------------------------------------------------------------
echo.
echo =============================================================
echo   CIS Ops Intelligence is running!
echo =============================================================
echo.
echo   Frontend:  http://localhost:3000
echo   API:       http://localhost:8000
echo   API Docs:  http://localhost:8000/docs
echo.
echo Quick commands (run in this folder):
echo   Stop:      docker compose down
echo   Logs:      docker compose logs -f
echo   Restart:   docker compose restart
echo   Rebuild:   docker compose up --build -d
echo.
echo First run? Go to http://localhost:3000 and click Import Excel
echo to load your CIS_Operations_Overview_v1.1.xlsx file.
echo.
pause
