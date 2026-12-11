from __future__ import annotations

import json
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from model import (
    LABEL_MAP,
    METRICS_PATH,
    MODEL_PATH,
    extract_text_chunks,
    load_pipeline,
    preprocess_text,
)
from social import SocialFetchResult, fetch_social_texts
from train import main as train_model


class AnalyzeRequest(BaseModel):
    text: str | None = Field(default=None, description="User-written text to classify")


class AnalyzeResponse(BaseModel):
    label: str
    confidence: float


class SocialAnalyzeRequest(BaseModel):
    platform: str = Field(description="reddit or x/twitter")
    username: str = Field(description="Reddit username or X handle")
    access_token: str | None = Field(default=None, description="Optional API bearer token")
    limit: int = Field(default=20, ge=1, le=100, description="How many posts or comments to fetch")


class SocialAnalyzeResponse(BaseModel):
    platform: str
    username: str
    items_analyzed: int
    prediction: AnalyzeResponse


class ModelInfoResponse(BaseModel):
    accuracy: float | None = None


_pipeline = None
_metrics: dict[str, float] = {}
_last_prediction: dict[str, float | str] | None = None


def load_model():
    global _pipeline, _metrics
    if not Path(MODEL_PATH).exists():
        train_model()
    _pipeline = load_pipeline()
    if METRICS_PATH.exists():
        _metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_model()
    yield


app = FastAPI(title="MindMate AI API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "model_path": str(MODEL_PATH)}


@app.get("/model-info", response_model=ModelInfoResponse)
def model_info():
    return {"accuracy": _metrics.get("accuracy")}


def _run_prediction(text: str) -> AnalyzeResponse:
    global _last_prediction
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    text = text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Empty text")
    if not preprocess_text(text):
        raise HTTPException(status_code=400, detail="Please enter meaningful words")

    label = _pipeline.predict([text])[0]
    if hasattr(_pipeline, "predict_proba"):
        proba = _pipeline.predict_proba([text])[0]
        confidence = float(max(proba))
    else:
        confidence = 1.0

    mapped_label = LABEL_MAP.get(str(label).lower(), str(label).title())
    result = {"label": mapped_label, "confidence": round(confidence, 4)}
    _last_prediction = result
    return AnalyzeResponse(**result)

def _run_prediction_many(texts: list[str]) -> AnalyzeResponse:
    global _last_prediction
    if _pipeline is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    cleaned: list[str] = []
    for t in texts:
        t = str(t or "").strip()
        if t and preprocess_text(t):
            cleaned.append(t)

    if not cleaned:
        raise HTTPException(status_code=400, detail="No meaningful text found to analyze")

    if hasattr(_pipeline, "predict_proba"):
        probas = _pipeline.predict_proba(cleaned)
        avg = [sum(column) / len(probas) for column in zip(*probas)]
        idx = max(range(len(avg)), key=avg.__getitem__)
        label_raw = list(_pipeline.classes_)[idx]
        confidence = float(avg[idx])
    else:
        label_raw = _pipeline.predict([" ".join(cleaned)])[0]
        confidence = 1.0

    mapped_label = LABEL_MAP.get(str(label_raw).lower(), str(label_raw).title())
    result = {"label": mapped_label, "confidence": round(float(confidence), 4)}
    _last_prediction = result
    return AnalyzeResponse(**result)


def _store_last_prediction(prediction: AnalyzeResponse, source: str, item_count: int | None = None) -> dict[str, float | str | int | None]:
    global _last_prediction
    stored = {
        "label": prediction.label,
        "confidence": prediction.confidence,
        "source": source,
        "items_analyzed": item_count,
    }
    _last_prediction = stored
    return stored


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(body: AnalyzeRequest):
    if not body.text:
        raise HTTPException(status_code=400, detail="Provide text or upload JSON first")
    return _run_prediction(body.text)


@app.post("/upload-data")
async def upload_data(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".json"):
        raise HTTPException(status_code=400, detail="Only JSON files are supported")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    try:
        payload = json.loads(data.decode("utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON file") from exc

    # Supported format: { "posts": ["text1", "text2"] }
    if isinstance(payload, dict) and isinstance(payload.get("posts"), list):
        posts = [str(item) for item in payload.get("posts") if str(item or "").strip()]
        if not posts:
            raise HTTPException(status_code=400, detail="JSON contains empty posts")
        prediction = _run_prediction_many(posts[:100])
        extracted_count = len(posts)
    else:
        chunks = extract_text_chunks(payload)
        if not chunks:
            raise HTTPException(status_code=400, detail="No text found in JSON file")
        prediction = _run_prediction_many(chunks[:200])
        extracted_count = len(chunks)

    return {
        "extracted_text_count": extracted_count,
        "prediction": prediction.model_dump(),
    }


@app.get("/social/providers")
def social_providers():
    return {
        "providers": [
            {
                "id": "reddit",
                "name": "Reddit",
                "requires_token": False,
                "description": "Fetch recent public posts and comments, or use an OAuth token for private access.",
            },
            {
                "id": "x",
                "name": "X / Twitter",
                "requires_token": True,
                "description": "Fetch recent posts from an authenticated account using a bearer token.",
            },
        ]
    }


@app.post("/social/analyze-account", response_model=SocialAnalyzeResponse)
def analyze_social_account(body: SocialAnalyzeRequest):
    social_data: SocialFetchResult = fetch_social_texts(
        platform=body.platform,
        username=body.username,
        access_token=body.access_token,
        limit=body.limit,
    )
    prediction = _run_prediction_many(social_data.snippets)
    _store_last_prediction(prediction, social_data.source_label, social_data.item_count)
    return {
        "platform": social_data.platform,
        "username": social_data.username,
        "items_analyzed": social_data.item_count,
        "prediction": prediction.model_dump(),
    }


@app.get("/get-results")
def get_results():
    if _last_prediction is None:
        return {"message": "No analysis yet"}
    return _last_prediction


@app.post("/predict", response_model=AnalyzeResponse)
def predict_compat(body: AnalyzeRequest):
    if not body.text:
        raise HTTPException(status_code=400, detail="Text is required")
    return _run_prediction(body.text)
