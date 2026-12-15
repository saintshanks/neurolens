"""NeuroLens inference API.

Endpoints
---------
GET  /                               service info
GET  /api/health                     service + artifact status
GET  /api/parkinson/model-card       validation metrics, model metadata, groups
POST /api/spiral/analyze             analyse a drawn trajectory
GET  /api/spiral/sample              sample UCI recording (pd | control)
GET  /api/spiral/reference           per-class feature reference distributions
GET  /api/eeg/model-card             EEG validation metrics, model metadata
GET  /api/eeg/sample                 sample EEG recording (adhd | control)
POST /api/eeg/analyze                score one cohort recording by subject id
"""
from __future__ import annotations

import json
import os
import sys
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from ml.src.config import (  # noqa: E402
    DATA_PROCESSED,
    MODELS_DIR,
    PARKINSON_MODEL_DIR,
    PARKINSON_RAW,
    STATIC_SPIRAL,
)
from ml.src.parkinson import (  # noqa: E402
    FEATURE_GROUPS,
    FEATURE_NAMES,
    discover_recordings,
    extract_features,
    load_trajectory,
)

EEG_MODEL_DIR = MODELS_DIR / "eeg"
EEG_FEATURES_CSV = DATA_PROCESSED / "eeg_features.csv"

# CORS: comma-separated allow-list via env var. In production set ALLOWED_ORIGINS
# to the deployed frontend origin(s); localhost Vite origins are the dev default.
DEFAULT_ALLOWED_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173"
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", DEFAULT_ALLOWED_ORIGINS).split(",")
    if origin.strip()
]
MAX_BODY_BYTES = int(os.environ.get("MAX_BODY_BYTES", "3000000"))
RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "120"))

app = FastAPI(title="NeuroLens API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    max_age=600,
)

_RATE_WINDOW_S = 60.0
_rate_hits: dict[str, deque[float]] = defaultdict(deque)


def _client_ip(request: Request) -> str:
    """Client IP, preferring the value added by the trusted proxy."""
    trusted = request.headers.get("x-vercel-forwarded-for")
    if trusted:
        return trusted.split(",")[-1].strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def _guard_response(
    request: Request,
    status_code: int,
    detail: str,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    response = JSONResponse({"detail": detail}, status_code=status_code, headers=headers)
    origin = request.headers.get("origin")
    if origin and origin in ALLOWED_ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
    return response


def _rate_limited(request: Request) -> bool:
    now = time.monotonic()
    cutoff = now - _RATE_WINDOW_S
    bucket = _rate_hits[_client_ip(request)]
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_PER_MINUTE:
        return True
    bucket.append(now)
    if len(_rate_hits) > 4096:
        for key in [k for k, q in _rate_hits.items() if not q or q[-1] < cutoff]:
            _rate_hits.pop(key, None)
    return False


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    """Security headers, request-size cap and per-IP rate limit for /api/*."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_BODY_BYTES:
                return _guard_response(request, 413, "Request body too large")
        except ValueError:
            pass

    if request.url.path.startswith("/api/") and request.method != "OPTIONS":
        if _rate_limited(request):
            return _guard_response(
                request,
                429,
                "Too many requests. Try again in a minute.",
                headers={"Retry-After": "60"},
            )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
    )
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response

# ---------------------------------------------------------------------------
# Artifact loading
# ---------------------------------------------------------------------------

ARTIFACTS: dict = {}
_LOADED = False


def load_artifacts() -> None:
    """Load committed model artifacts once per process.

    Called at import time so serverless cold starts (where startup events are
    not guaranteed to run) always serve with models ready.
    """
    global _LOADED
    if _LOADED:
        return
    _LOADED = True

    model_path = PARKINSON_MODEL_DIR / "model.joblib"
    if model_path.exists():
        import joblib

        ARTIFACTS["parkinson"] = joblib.load(model_path)
        ARTIFACTS["metrics"] = json.loads(
            (PARKINSON_MODEL_DIR / "metrics.json").read_text(encoding="utf-8")
        )
        ARTIFACTS["importance"] = json.loads(
            (PARKINSON_MODEL_DIR / "feature_importance.json").read_text(encoding="utf-8")
        )
        ARTIFACTS["reference"] = json.loads(
            (PARKINSON_MODEL_DIR / "reference.json").read_text(encoding="utf-8")
        )
        print("[startup] Parkinson model loaded.")
    else:
        print("[startup] No Parkinson model found — run ml/src/train_parkinson.py")

    spiral_samples_path = PARKINSON_MODEL_DIR / "samples.json"
    if spiral_samples_path.exists():
        ARTIFACTS["spiral_samples"] = json.loads(
            spiral_samples_path.read_text(encoding="utf-8")
        )

    eeg_model_path = EEG_MODEL_DIR / "model.joblib"
    if eeg_model_path.exists() and EEG_FEATURES_CSV.exists():
        import joblib

        eeg = joblib.load(eeg_model_path)
        scaler = eeg["pipeline"].named_steps["scale"]
        eeg["train_means"] = {
            name: float(value)
            for name, value in zip(eeg["feature_names"], scaler.mean_)
        }
        ARTIFACTS["eeg"] = eeg
        ARTIFACTS["eeg_metrics"] = json.loads(
            (EEG_MODEL_DIR / "metrics.json").read_text(encoding="utf-8")
        )
        ARTIFACTS["eeg_coefficients"] = json.loads(
            (EEG_MODEL_DIR / "coefficients.json").read_text(encoding="utf-8")
        )
        ARTIFACTS["eeg_samples"] = json.loads(
            (EEG_MODEL_DIR / "samples.json").read_text(encoding="utf-8")
        )
        table = pd.read_csv(EEG_FEATURES_CSV)
        table["subject_id"] = table["subject_id"].astype(str)
        ARTIFACTS["eeg_table"] = table.set_index("subject_id")

        # Cohort reference percentiles for the feature readout (ADHD vs control).
        reference: dict[str, dict[str, dict[str, float]]] = {}
        for class_value, class_key in ((1, "adhd"), (0, "control")):
            cohort = table[table["label"] == class_value]
            reference[class_key] = {
                name: {
                    "p10": float(np.percentile(cohort[name].dropna(), 10)),
                    "median": float(np.median(cohort[name].dropna())),
                    "p90": float(np.percentile(cohort[name].dropna(), 90)),
                }
                for name in eeg["feature_names"]
                if cohort[name].notna().any()
            }
        ARTIFACTS["eeg_reference"] = reference
        print("[startup] EEG model loaded.")
    else:
        print("[startup] No EEG model found — run ml.src.train_eeg")


try:
    load_artifacts()
except Exception as exc:  # keep /api/health reachable to report broken artifacts
    print(f"[startup] Artifact loading failed: {exc}")


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class Point(BaseModel):
    x: float
    y: float
    t: float = Field(..., description="Milliseconds since stroke start")
    pressure: float | None = None


class SpiralRequest(BaseModel):
    points: list[Point] = Field(..., min_length=50, max_length=20000)
    test_id: int = STATIC_SPIRAL
    pressure_available: bool = Field(
        default=False,
        description="True only when a pressure-sensitive pen produced the trace.",
    )


class EegAnalyzeRequest(BaseModel):
    subject_id: str = Field(..., min_length=1, max_length=64)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _features_from_points(points: list[Point], test_id: int) -> pd.DataFrame:
    rows = []
    for p in points:
        rows.append(
            {
                "x": p.x,
                "y": p.y,
                "z": 0.0,
                "pressure": np.nan if p.pressure is None else p.pressure,
                "angle": 0.0,
                "time_ms": p.t,
                "testid": test_id,
            }
        )
    return pd.DataFrame(rows)


def _signal_payload(df: pd.DataFrame, test_id: int) -> dict:
    """Downsampled signals for frontend visualisations."""
    trial = df[df["testid"] == test_id].sort_values("time_ms")
    if len(trial) < 10:
        return {"velocity": [], "spectrum": []}
    t = (trial["time_ms"].to_numpy(dtype=float) - trial["time_ms"].iloc[0]) / 1000.0
    x = trial["x"].to_numpy(dtype=float)
    y = trial["y"].to_numpy(dtype=float)
    span = max(np.hypot(np.ptp(x), np.ptp(y)), 1e-9)
    xn, yn = (x - x.min()) / span, (y - y.min()) / span

    fs = 50.0
    grid = np.linspace(0, t[-1], max(int(t[-1] * fs), 2))
    xr = np.interp(grid, t, xn)
    yr = np.interp(grid, t, yn)
    speed = np.hypot(np.gradient(xr, 1 / fs), np.gradient(yr, 1 / fs))

    # Decimate trace to ~240 points
    step = max(len(grid) // 240, 1)
    velocity = [
        {"t": round(float(grid[i]), 3), "v": round(float(speed[i]), 4)}
        for i in range(0, len(grid), step)
    ]

    from scipy import signal as sps

    nperseg = int(min(len(speed), fs * 4))
    freqs, psd = sps.welch(speed, fs=fs, nperseg=nperseg, noverlap=nperseg // 2)
    band = (freqs >= 0.5) & (freqs <= 15.0)
    spectrum = [
        {"hz": round(float(f), 2), "power": float(p)}
        for f, p in zip(freqs[band], psd[band])
    ]
    return {"velocity": velocity, "spectrum": spectrum}


def _group_attribution(
    artifacts: dict,
    x_row: np.ndarray,
    prob: float,
    measured_groups: list[str],
) -> tuple[list[dict], float]:
    """Group-level explanation in two honest currencies.

    prob_delta: ablation. Replace one feature group with the training-mean
        profile and measure how much the predicted probability moves. Positive
        means the group pushed the result toward the Parkinsonian pattern.
    log_odds: exact additive term for logistic regression (coef * z-score).
        Null for models where an additive decomposition would be misleading.
    """
    names = artifacts["feature_names"]
    groups = artifacts["feature_groups"]
    pipeline = artifacts["pipeline"]
    means = np.array([artifacts["train_means"][n] for n in names], dtype=float)
    neutral_prob = float(pipeline.predict_proba(means.reshape(1, -1))[0, 1])

    by_name: dict[str, float] = {}
    if artifacts["model_name"] == "logistic_regression":
        scaler = pipeline.named_steps["scale"]
        lr = pipeline.named_steps["model"]
        z = scaler.transform(x_row.reshape(1, -1))[0]
        by_name = dict(zip(names, lr.coef_[0] * z))

    out = []
    for group, feats in groups.items():
        measured = group in measured_groups
        ablated = x_row.copy()
        for f in feats:
            i = names.index(f)
            ablated[i] = means[i]
        p_without = float(pipeline.predict_proba(ablated.reshape(1, -1))[0, 1])
        log_odds = (
            float(sum(by_name[f] for f in feats if np.isfinite(by_name[f])))
            if by_name
            else None
        )
        out.append(
            {
                "group": group,
                "prob_delta": float(prob - p_without) if measured else 0.0,
                "log_odds": log_odds,
                "measured": measured,
            }
        )
    out.sort(key=lambda d: abs(d["prob_delta"]), reverse=True)
    return out, neutral_prob


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/")
def root() -> dict:
    return {
        "name": "NeuroLens API",
        "version": app.version,
        "status": "ok",
        "docs": "/docs",
        "endpoints": [
            "/api/health",
            "/api/parkinson/model-card",
            "/api/spiral/sample?label=pd|control",
            "/api/spiral/analyze",
            "/api/eeg/model-card",
            "/api/eeg/sample?label=adhd|control",
            "/api/eeg/analyze",
        ],
        "disclaimer": "Research screening aid only. Not a medical device and not a diagnosis.",
    }


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "parkinson_model": "parkinson" in ARTIFACTS,
        "eeg_model": "eeg" in ARTIFACTS,
        "model_name": ARTIFACTS.get("parkinson", {}).get("model_name"),
        "eeg_model_name": ARTIFACTS.get("eeg", {}).get("model_name"),
    }


@app.get("/api/parkinson/model-card")
def model_card() -> dict:
    if "parkinson" not in ARTIFACTS:
        raise HTTPException(503, "Parkinson model not loaded")
    arts = ARTIFACTS["parkinson"]
    return {
        "model_name": arts["model_name"],
        "metrics": ARTIFACTS["metrics"],
        "feature_groups": FEATURE_GROUPS,
        "feature_names": FEATURE_NAMES,
        "n_features": len(FEATURE_NAMES),
        "dataset": {
            "name": "UCI Parkinson Disease Spiral Drawings (Digitized Graphics Tablet)",
            "subjects": 77,
            "task": "Static Spiral Test",
            "license": "CC BY 4.0",
            "citation": "Isenkul, Sakar & Kursun (2013), DOI 10.24432/C5Q01S",
        },
        "validation": "Leave-one-subject-out cross-validation",
        "importance": ARTIFACTS.get("importance", {}),
        "disclaimer": (
            "Research screening aid only. Not a medical device and not a diagnosis. "
            "Performance on this small open dataset does not guarantee clinical validity."
        ),
    }


@app.get("/api/spiral/reference")
def spiral_reference() -> dict:
    if "reference" not in ARTIFACTS:
        raise HTTPException(503, "Reference data not loaded")
    return ARTIFACTS["reference"]


@app.post("/api/spiral/analyze")
def analyze_spiral(req: SpiralRequest) -> dict:
    if "parkinson" not in ARTIFACTS:
        raise HTTPException(503, "Parkinson model not loaded")
    arts = ARTIFACTS["parkinson"]

    df = _features_from_points(req.points, req.test_id)
    feats = extract_features(df, testid=req.test_id)
    if not np.isfinite(feats.get("duration_s", np.nan)):
        raise HTTPException(
            422, "Trajectory too short or invalid — draw the full spiral."
        )

    x_row = np.array([feats.get(n, np.nan) for n in arts["feature_names"]], dtype=float)
    measured_groups = list(arts["feature_groups"])
    if not req.pressure_available:
        # A mouse reports a constant pressure value. Feeding it to a model that
        # learned tablet pressure distributions would fabricate evidence, so we
        # neutralise the pressure group and disclose that it was not measured.
        for f in arts["feature_groups"].get("pressure", []):
            x_row[arts["feature_names"].index(f)] = arts["train_means"][f]
        measured_groups = [g for g in measured_groups if g != "pressure"]

    pipeline = arts["pipeline"]
    prob = float(pipeline.predict_proba(x_row.reshape(1, -1))[0, 1])

    attribution, neutral_prob = _group_attribution(
        arts, x_row, prob, measured_groups
    )
    signals = _signal_payload(df, req.test_id)

    # Reference percentile context per feature
    ref = ARTIFACTS.get("reference", {})
    context = {}
    for name in arts["feature_names"]:
        pd_ref = ref.get("parkinson", {}).get(name, {})
        ctl_ref = ref.get("control", {}).get(name, {})
        val = feats.get(name, np.nan)
        if pd_ref and ctl_ref and np.isfinite(val):
            context[name] = {
                "value": float(val),
                "pd_median": pd_ref.get("median"),
                "control_median": ctl_ref.get("median"),
                "pd_p10": pd_ref.get("p10"),
                "pd_p90": pd_ref.get("p90"),
                "control_p10": ctl_ref.get("p10"),
                "control_p90": ctl_ref.get("p90"),
            }

    return {
        "probability": prob,
        "label": "parkinsonian_pattern" if prob >= arts.get("threshold", 0.5) else "typical_pattern",
        "threshold": arts.get("threshold", 0.5),
        "features": {k: (None if not np.isfinite(v) else float(v)) for k, v in feats.items()},
        "attribution": attribution,
        "signals": signals,
        "reference_context": context,
        "model_name": arts["model_name"],
        "pressure_measured": req.pressure_available,
        "measured_groups": measured_groups,
        "neutral_probability": neutral_prob,
    }


@app.get("/api/spiral/sample")
def spiral_sample(
    label: Literal["pd", "control"] = Query(..., description="pd or control")
) -> dict:
    rng = np.random.default_rng()
    pool = ARTIFACTS.get("spiral_samples", {}).get(label, [])
    if pool:
        item = pool[int(rng.integers(0, len(pool)))]
        return {
            "subject_id": item["subject_id"],
            "label": label,
            "points": [
                {"x": p[0], "y": p[1], "t": p[2], "pressure": p[3]}
                for p in item["points"]
            ],
        }

    # Fallback for local development before samples.json is generated from the
    # raw UCI archive.
    if not PARKINSON_RAW.exists():
        raise HTTPException(503, "Spiral sample archive not available")
    target = 1 if label == "pd" else 0
    recordings = [r for r in discover_recordings(PARKINSON_RAW) if r.label == target]
    if not recordings:
        raise HTTPException(404, "No recordings found")
    rec = recordings[int(rng.integers(0, len(recordings)))]
    df = load_trajectory(rec.path)
    trial = df[df["testid"] == STATIC_SPIRAL].sort_values("time_ms")
    if len(trial) < 50:
        raise HTTPException(404, "Sample has no static spiral test")
    t0 = trial["time_ms"].iloc[0]
    step = max(len(trial) // 1500, 1)
    pts = [
        {
            "x": float(row.x),
            "y": float(row.y),
            "t": float(row.time_ms - t0),
            "pressure": float(row.pressure),
        }
        for row in trial.iloc[::step].itertuples()
    ]
    return {"subject_id": rec.subject_id, "label": label, "points": pts}


# ---------------------------------------------------------------------------
# EEG Biomarker Lab
# ---------------------------------------------------------------------------

@app.get("/api/eeg/model-card")
def eeg_model_card() -> dict:
    if "eeg" not in ARTIFACTS:
        raise HTTPException(503, "EEG model not loaded")
    arts = ARTIFACTS["eeg"]
    metrics = {
        name: {key: value for key, value in summary.items() if key != "folds"}
        for name, summary in ARTIFACTS["eeg_metrics"].items()
    }
    return {
        "model_name": arts["model_name"],
        "metrics": metrics,
        "feature_groups": arts["feature_groups"],
        "feature_names": arts["feature_names"],
        "n_features": len(arts["feature_names"]),
        "dataset": {
            "name": "EEG data for ADHD / Control children (Nasrabadi et al., 2020)",
            "subjects": 121,
            "adhd": 61,
            "control": 60,
            "task": "Visual attention task, 19 channels (10-20), 128 Hz, ages 7-12",
            "license": "CC BY 4.0",
            "citation": (
                "Nasrabadi, Allahverdy, Samavati & Mohammadi (2020), IEEE DataPort, "
                "DOI 10.21227/rzfh-zn36"
            ),
        },
        "validation": "Leave-one-subject-out cross-validation",
        "importance": {
            "logistic_coefficients": ARTIFACTS.get("eeg_coefficients", {}),
            "biomarker_meta": arts.get("biomarker_meta", {}),
        },
        "excluded_features": {
            "features": ["n_epochs", "duration_s"],
            "reason": (
                "Recording length was set by each child's response pace, so it "
                "differs by cohort (Mann-Whitney p = 0.003) and inflated LOSO AUC "
                "from 0.681 to 0.772 in an internal audit. It is excluded so the "
                "score reflects EEG physiology, not task duration."
            ),
        },
        "disclaimer": (
            "Research screening aid only. Not a medical device and not a diagnosis. "
            "Trained on 121 children from one open research cohort; performance "
            "does not establish clinical validity."
        ),
    }


@app.get("/api/eeg/sample")
def eeg_sample(
    label: Literal["adhd", "control"] = Query(..., description="adhd or control")
) -> dict:
    if "eeg" not in ARTIFACTS or "eeg_samples" not in ARTIFACTS:
        raise HTTPException(503, "EEG model not loaded")
    candidates = [
        sample
        for sample in ARTIFACTS["eeg_samples"].values()
        if sample.get("label") == label
    ]
    if not candidates:
        raise HTTPException(404, "No EEG sample available for this label")
    rng = np.random.default_rng()
    sample = dict(candidates[int(rng.integers(0, len(candidates)))])
    subject_id = str(sample.get("subject_id", ""))
    table = ARTIFACTS["eeg_table"]
    sample["features"] = (
        {
            name: float(table.at[subject_id, name])
            for name in ARTIFACTS["eeg"]["feature_names"]
        }
        if subject_id in table.index
        else {}
    )
    sample["sampling_hz"] = 128
    sample["display_hz"] = 64
    return sample


@app.post("/api/eeg/analyze")
def analyze_eeg(req: EegAnalyzeRequest) -> dict:
    if "eeg" not in ARTIFACTS:
        raise HTTPException(503, "EEG model not loaded")
    arts = ARTIFACTS["eeg"]
    table = ARTIFACTS["eeg_table"]
    subject_id = req.subject_id.strip()
    if subject_id not in table.index:
        raise HTTPException(404, f"Unknown EEG subject: {subject_id}")

    row = table.loc[subject_id]
    names = arts["feature_names"]
    x_row = np.array([float(row.get(name, np.nan)) for name in names], dtype=float)
    if not np.isfinite(x_row).any():
        raise HTTPException(422, "Recording has no usable EEG features")

    pipeline = arts["pipeline"]
    prob = float(pipeline.predict_proba(x_row.reshape(1, -1))[0, 1])
    measured_groups = list(arts["feature_groups"])
    attribution, neutral_prob = _group_attribution(arts, x_row, prob, measured_groups)

    reference = ARTIFACTS["eeg_reference"]
    context = {}
    for name, value in zip(names, x_row):
        adhd_ref = reference.get("adhd", {}).get(name)
        control_ref = reference.get("control", {}).get(name)
        if adhd_ref and control_ref and np.isfinite(value):
            context[name] = {
                "value": float(value),
                "adhd_median": adhd_ref["median"],
                "control_median": control_ref["median"],
                "adhd_p10": adhd_ref["p10"],
                "adhd_p90": adhd_ref["p90"],
                "control_p10": control_ref["p10"],
                "control_p90": control_ref["p90"],
            }

    threshold = float(arts.get("threshold", 0.5))
    return {
        "subject_id": subject_id,
        "cohort_label": "adhd" if int(row["label"]) == 1 else "control",
        "probability": prob,
        "label": "adhd_pattern" if prob >= threshold else "typical_pattern",
        "threshold": threshold,
        "features": {
            name: (None if not np.isfinite(value) else float(value))
            for name, value in zip(names, x_row)
        },
        "attribution": attribution,
        "reference_context": context,
        "model_name": arts["model_name"],
        "measured_groups": measured_groups,
        "neutral_probability": neutral_prob,
    }
