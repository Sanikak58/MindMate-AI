# MindMate AI

## Run on Windows

Keep the project wherever you like, but keep Python environments outside OneDrive. Make a separate environment on each device.

### 1. Set up Python (once per device)

Open PowerShell in the project folder and run:

```powershell
$Venv = Join-Path $env:LOCALAPPDATA "MindMateAI\venv"
py -3 -m venv $Venv
& "$Venv\Scripts\python.exe" -m pip install -r .\backend\requirements.txt
```

### 2. Start the backend

Open a second PowerShell terminal in the project folder and run:

```powershell
$Venv = Join-Path $env:LOCALAPPDATA "MindMateAI\venv"
Set-Location .\backend
& "$Venv\Scripts\python.exe" -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Leave this terminal open. Check that `http://127.0.0.1:8000/health` shows `"status":"ok"`.

### 3. Start the website

Open another PowerShell terminal in the project folder and run:

```powershell
py -m http.server 5500
```

Leave it open, then visit `http://127.0.0.1:5500/frontend/index.html`.

If you see **Failed to fetch**, make sure the backend terminal is still running and the health check works. Both servers must run on the same device as your browser.
