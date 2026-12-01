
@echo off
setlocal

echo Installing Travel-Buddy

set "SCRIPT_DIR=%~dp0"
set "VENV_DIR=%SCRIPT_DIR%.venv"
set "PYTHON=%VENV_DIR%\Scripts\python.exe"

echo %VENV_DIR%

if exist "%VENV_DIR%\" (
    echo Deleting old venv.
    rmdir /s /q "%VENV_DIR%"
)

echo Creating new venv.
python -m venv "%VENV_DIR%"

if errorlevel 1 (
    echo Error: Failed to create virtual environment.
    exit /b 1
)

echo Installing requirements.
"%PYTHON%" -m pip install -e "%SCRIPT_DIR%."

if errorlevel 1 (
    echo Error: Failed to install requirements.
    exit /b 1
)

echo Fetching Data
"%PYTHON%" "%SCRIPT_DIR%src\TravelBuddy\utils\data_fetch.py"
if errorlevel 1 exit /b 1

echo Making Arcs
"%PYTHON%" "%SCRIPT_DIR%src\TravelBuddy\utils\make_arcs.py"
if errorlevel 1 exit /b 1

echo Making Schedules
"%PYTHON%" "%SCRIPT_DIR%src\TravelBuddy\utils\make_schedules.py"
if errorlevel 1 exit /b 1

echo Making World Routes
"%PYTHON%" "%SCRIPT_DIR%src\TravelBuddy\utils\make_world_routes.py"
if errorlevel 1 exit /b 1

echo Setup Complete
exit /b 0
