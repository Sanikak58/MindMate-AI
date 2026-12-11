# MindMate AI – Mental Health Detection System

MindMate AI is an academic AI/ML project that analyzes text to identify possible mental health-related patterns such as Normal, Stress, Anxiety, and Depression.

The project combines a web-based frontend with a Python FastAPI backend and a machine learning model.

## Features

- Text-based mental health pattern detection
- Classification into Normal, Stress, Anxiety, and Depression categories
- Web-based user interface
- FastAPI backend
- Machine learning model integration
- Consent, login, signup, detection, and insights pages

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Python, FastAPI
- Machine Learning: Scikit-learn
- Model handling: Joblib
- API Server: Uvicorn

## Project Structure

- `frontend/` – Web interface
- `backend/` – API and ML-related code
- `backend/requirements.txt` – Backend dependencies
- `backend/models/` – Saved model pipeline
- `README.md` – Project documentation

## Run on Windows

### 1. Set up Python environment

Open PowerShell in the project folder:

```powershell
$Venv = Join-Path $env:LOCALAPPDATA "MindMateAI\venv"
py -3 -m venv $Venv
& "$Venv\Scripts\python.exe" -m pip install -r .\backend\requirements.txt
```

### 2. Start the backend

Open another PowerShell terminal in the project folder:

```powershell
$Venv = Join-Path $env:LOCALAPPDATA "MindMateAI\venv"
Set-Location .\backend
& "$Venv\Scripts\python.exe" -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Check the backend health endpoint:

`http://127.0.0.1:8000/health`

### 3. Start the frontend

Open another PowerShell terminal in the project folder:

```powershell
py -m http.server 5500
```

Open the website:

`http://127.0.0.1:5500/frontend/index.html`

## Disclaimer

MindMate AI is an educational project and is not a medical diagnostic tool. Its predictions should not be used as a substitute for professional mental health assessment or care.

## Author

BTech Final Year Project – AI and Machine Learning

## Screenshots

### Login / Signup
![Login](screenshots/Login.png)

### Dashboard
![Dashboard](screenshots/Dashboard.png)

### Mental Health Detection
![Detection](screenshots/Detection.png)

### Insights
![Insights](screenshots/Insights.png)