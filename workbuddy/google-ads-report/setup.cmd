@echo off
setlocal
set "SETUP_SCRIPT=%~dp0scripts\setup.py"
set "PYTHON_CHECK=import sys; sys.exit(sys.version_info < (3, 11))"
for /f "delims=" %%P in ('where py.exe 2^>nul') do (
    "%%P" -3 -c "%PYTHON_CHECK%" >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_EXE=%%P"
        set "PYTHON_FLAGS=-3"
        goto run
    )
)
for /d %%P in ("%LOCALAPPDATA%\Programs\Python\Python3*" "%ProgramFiles%\Python3*") do (
    if exist "%%P\python.exe" (
        "%%P\python.exe" -c "%PYTHON_CHECK%" >nul 2>&1
        if not errorlevel 1 (
            set "PYTHON_EXE=%%P\python.exe"
            goto run
        )
    )
)
for /f "delims=" %%P in ('dir /b /o-n "%USERPROFILE%\.workbuddy\binaries\python\versions" 2^>nul') do (
    if exist "%USERPROFILE%\.workbuddy\binaries\python\versions\%%P\python.exe" (
        "%USERPROFILE%\.workbuddy\binaries\python\versions\%%P\python.exe" -c "%PYTHON_CHECK%" >nul 2>&1
        if not errorlevel 1 (
            set "PYTHON_EXE=%USERPROFILE%\.workbuddy\binaries\python\versions\%%P\python.exe"
            goto run
        )
    )
)
python -c "%PYTHON_CHECK%" >nul 2>&1
if not errorlevel 1 (
    set "PYTHON_EXE=python"
    goto run
)
echo Python 3.11 or newer is required. Install Python or enable the WorkBuddy local Python runtime.
if "%~1"=="" pause
exit /b 1

:run
"%PYTHON_EXE%" %PYTHON_FLAGS% -X utf8 "%SETUP_SCRIPT%" %*
exit /b %errorlevel%
