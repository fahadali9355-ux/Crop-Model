"""FastAPI inference server for the trained Crop Recommendation ML model."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import pandas as pd
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"
FEATURE_COLUMNS = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]


class PredictRequest(BaseModel):
    N: float = Field(..., ge=0, le=200, description="Nitrogen content ratio in soil (dataset value)")
    P: float = Field(..., ge=0, le=200, description="Phosphorus content ratio in soil (dataset value)")
    K: float = Field(..., ge=0, le=250, description="Potassium content ratio in soil (dataset value)")
    temperature: float = Field(..., ge=-10, le=60, description="Temperature in Celsius")
    humidity: float = Field(..., ge=0, le=100, description="Relative humidity (%)")
    ph: float = Field(..., ge=0, le=14, description="Soil pH (0-14)")
    rainfall: float = Field(..., ge=0, le=1000, description="Rainfall in mm")


class CropPrediction(BaseModel):
    crop: str
    probability: float


class PredictResponse(BaseModel):
    model_name: str
    test_accuracy: float | None = None
    predictions: list[CropPrediction]


app = FastAPI(
    title="Crop Recommendation ML API",
    version="1.0.0",
    description="Predicts top 5 recommended crops using the trained scikit-learn model.",
)

_model = None
_metrics: dict = {}


def load_artifacts() -> None:
    global _model, _metrics
    if not MODEL_PATH.exists():
        raise RuntimeError(
            f"Model artifact not found at {MODEL_PATH}. Run ml/train.py first."
        )
    _model = joblib.load(MODEL_PATH)
    if METRICS_PATH.exists():
        _metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))


@app.on_event("startup")
def on_startup() -> None:
    load_artifacts()


@app.get("/health")
def health() -> dict:
    if _model is None:
        load_artifacts()
    best = _metrics.get("best_model", {})
    return {
        "status": "ok",
        "model_name": best.get("name", type(_model).__name__),
        "test_accuracy": best.get("test_accuracy"),
    }


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest) -> PredictResponse:
    if _model is None:
        try:
            load_artifacts()
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    row = pd.DataFrame(
        [
            [
                payload.N,
                payload.P,
                payload.K,
                payload.temperature,
                payload.humidity,
                payload.ph,
                payload.rainfall,
            ]
        ],
        columns=FEATURE_COLUMNS,
    )

    if not hasattr(_model, "predict_proba"):
        raise HTTPException(
            status_code=500, detail="Loaded model does not support predict_proba."
        )

    probs = _model.predict_proba(row)[0]
    classes = _model.classes_

    top_indices = probs.argsort()[::-1][:5]
    predictions = [
        CropPrediction(
            crop=str(classes[idx]),
            probability=round(float(probs[idx]), 6),
        )
        for idx in top_indices
    ]

    best = _metrics.get("best_model", {})
    return PredictResponse(
        model_name=str(best.get("name", type(_model).__name__)),
        test_accuracy=best.get("test_accuracy"),
        predictions=predictions,
    )


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
