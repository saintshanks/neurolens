"""Parkinson's spiral data parsing and feature extraction.

Dataset: UCI "Parkinson Disease Spiral Drawings Using Digitized Graphics Tablet"
(Isenkul, Sakar & Kursun, 2013; CC BY 4.0).

Each .txt file is a semicolon-delimited trajectory:
    x; y; z; pressure; angle; time_ms; testid
where testid 0 = Static Spiral Test, 1 = Dynamic Spiral Test, 2 = Stability Test.

Design notes
------------
Features are engineered to be:
  * scale-invariant (coordinates normalised by bounding-box diagonal),
  * sampling-rate robust (uniform resampling at 50 Hz before derivatives),
  * biologically interpretable (grouped into tremor / kinematics / spatial / pressure / pauses).

This same module is used by the training script and the inference API, guaranteeing
that the browser demo and the offline pipeline compute identical features.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import signal as sps

from .config import (
    PAUSE_THRESHOLD_MS,
    RESAMPLE_HZ,
    STATIC_SPIRAL,
    TREMOR_BAND,
    TREMOR_CORE_BAND,
    TRAJECTORY_COLUMNS,
    VELOCITY_BAND,
)

# ---------------------------------------------------------------------------
# Data discovery
# ---------------------------------------------------------------------------

@dataclass(frozen=True)
class Recording:
    path: Path
    subject_id: str
    label: int          # 1 = Parkinson's, 0 = healthy control
    cohort: str         # "hw" or "new"


def discover_recordings(root: Path) -> list[Recording]:
    """Walk the UCI archive and build the recording index."""
    recordings: list[Recording] = []
    for path in sorted(root.rglob("*.txt")):
        parts = [p.lower() for p in path.parts]
        if "control" in parts:
            label = 0
        elif "parkinson" in parts:
            label = 1
        else:
            continue
        cohort = "new" if "new_dataset" in parts else "hw"
        recordings.append(
            Recording(path=path, subject_id=path.stem, label=label, cohort=cohort)
        )
    return recordings


def load_trajectory(path: Path) -> pd.DataFrame:
    """Load one trajectory file, tolerating malformed lines."""
    df = pd.read_csv(
        path,
        sep=";",
        header=None,
        names=TRAJECTORY_COLUMNS,
        usecols=range(len(TRAJECTORY_COLUMNS)),
        engine="python",
        on_bad_lines="skip",
    )
    for col in TRAJECTORY_COLUMNS:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=["x", "y", "time_ms", "testid"])
    df["testid"] = df["testid"].astype(int)
    return df


def build_samples(root: Path, max_points: int = 1200) -> dict[str, list[dict]]:
    """Pre-bake compact, downsampled demo traces for the web app.

    The deployed API should not need the raw UCI archive at runtime, so every
    recording with a usable Static Spiral Test is exported once as a
    JSON-serialisable list of ``[x, y, t_ms, pressure]`` points. Recordings
    without a static spiral are skipped so the demo never returns a 404.
    """
    samples: dict[str, list[dict]] = {"pd": [], "control": []}
    for rec in discover_recordings(root):
        try:
            df = load_trajectory(rec.path)
        except Exception:
            continue
        trial = df[df["testid"] == STATIC_SPIRAL].sort_values("time_ms")
        if len(trial) < 50:
            continue
        t0 = float(trial["time_ms"].iloc[0])
        step = max(len(trial) // max_points, 1)
        points = []
        for row in trial.iloc[::step].itertuples():
            pressure = float(row.pressure)
            points.append(
                [
                    round(float(row.x), 2),
                    round(float(row.y), 2),
                    round(float(row.time_ms) - t0, 1),
                    round(pressure, 1) if np.isfinite(pressure) else None,
                ]
            )
        samples["pd" if rec.label == 1 else "control"].append(
            {"subject_id": rec.subject_id, "points": points}
        )
    return samples


# ---------------------------------------------------------------------------
# Feature extraction
# ---------------------------------------------------------------------------

FEATURE_NAMES: list[str] = [
    # kinematics
    "duration_s",
    "path_length_norm",
    "path_efficiency",
    "speed_mean",
    "speed_median",
    "speed_cv",
    "speed_p95",
    "accel_rms",
    "jerk_rms",
    # tremor
    "tremor_rel_power",
    "tremor_core_rel_power",
    "tremor_dominant_hz",
    "tremor_peak_ratio",
    "spectral_entropy",
    "speed_oscillation_rms",
    # spatial
    "radial_error_rms",
    "radial_error_std",
    "radial_residual_ac1",
    "radial_fit_r2",
    "turning_angle_std",
    "curvature_mean_abs",
    "curvature_std",
    "bbox_aspect",
    "oscillations_per_s",
    # pressure
    "pressure_mean",
    "pressure_std",
    "pressure_cv",
    "pressure_slope",
    "pressure_zero_frac",
    # pauses
    "pause_count",
    "pause_time_frac",
    "pause_max_ms",
]

FEATURE_GROUPS: dict[str, list[str]] = {
    "tremor": [
        "tremor_rel_power",
        "tremor_core_rel_power",
        "tremor_dominant_hz",
        "tremor_peak_ratio",
        "spectral_entropy",
        "speed_oscillation_rms",
    ],
    "kinematics": [
        "duration_s",
        "path_length_norm",
        "path_efficiency",
        "speed_mean",
        "speed_median",
        "speed_cv",
        "speed_p95",
        "accel_rms",
        "jerk_rms",
    ],
    "spatial": [
        "radial_error_rms",
        "radial_error_std",
        "radial_residual_ac1",
        "radial_fit_r2",
        "turning_angle_std",
        "curvature_mean_abs",
        "curvature_std",
        "bbox_aspect",
        "oscillations_per_s",
    ],
    "pressure": [
        "pressure_mean",
        "pressure_std",
        "pressure_cv",
        "pressure_slope",
        "pressure_zero_frac",
    ],
    "pauses": ["pause_count", "pause_time_frac", "pause_max_ms"],
}


def _empty_features() -> dict[str, float]:
    return {name: np.nan for name in FEATURE_NAMES}


def _resample(x: np.ndarray, y: np.ndarray, t: np.ndarray, fs: float):
    n = max(int(np.floor(t[-1] * fs)) + 1, 2)
    grid = np.linspace(0.0, t[-1], n)
    return np.interp(grid, t, x), np.interp(grid, t, y), grid


def _spectral_features(speed: np.ndarray, fs: float) -> dict[str, float]:
    """Tremor-band features from the speed signal."""
    out = {
        "tremor_rel_power": np.nan,
        "tremor_core_rel_power": np.nan,
        "tremor_dominant_hz": np.nan,
        "tremor_peak_ratio": np.nan,
        "spectral_entropy": np.nan,
        "speed_oscillation_rms": np.nan,
    }
    if len(speed) < int(fs * 1.0):
        return out

    # Detrend with a moving average to isolate oscillatory components
    win = max(int(fs * 0.5), 5)
    kernel = np.ones(win) / win
    trend = np.convolve(speed, kernel, mode="same")
    osc = speed - trend
    out["speed_oscillation_rms"] = float(np.sqrt(np.mean(osc**2)))

    nperseg = int(min(len(speed), fs * 4))
    freqs, psd = sps.welch(speed, fs=fs, nperseg=nperseg, noverlap=nperseg // 2)
    lo, hi = VELOCITY_BAND
    band = (freqs >= lo) & (freqs <= hi)
    if not np.any(band) or psd[band].sum() <= 0:
        return out

    f = freqs[band]
    p = psd[band]
    total = p.sum()
    rel = p / total

    trem = (f >= TREMOR_BAND[0]) & (f <= TREMOR_BAND[1])
    core = (f >= TREMOR_CORE_BAND[0]) & (f <= TREMOR_CORE_BAND[1])
    out["tremor_rel_power"] = float(rel[trem].sum()) if np.any(trem) else np.nan
    out["tremor_core_rel_power"] = float(rel[core].sum()) if np.any(core) else np.nan

    if np.any(trem):
        idx = np.argmax(p * trem)
        out["tremor_dominant_hz"] = float(f[idx])
        median_power = float(np.median(p[trem]) + 1e-12)
        out["tremor_peak_ratio"] = float(p[idx] / median_power)

    # Normalised spectral entropy over the analysis band
    pn = rel[rel > 0]
    if len(pn) > 1:
        out["spectral_entropy"] = float(
            -np.sum(pn * np.log(pn)) / np.log(len(rel))
        )
    return out


def extract_features(
    df: pd.DataFrame,
    testid: int = STATIC_SPIRAL,
    fs: float = RESAMPLE_HZ,
) -> dict[str, float]:
    """Extract one feature vector from a trajectory DataFrame.

    Returns a dict with every name in FEATURE_NAMES; NaN marks unavailable signals.
    """
    feats = _empty_features()

    trial = df[df["testid"] == testid].copy()
    if len(trial) < 50:
        return feats

    trial = trial.sort_values("time_ms")
    trial = trial.drop_duplicates(subset="time_ms", keep="last")
    if len(trial) < 50:
        return feats

    x = trial["x"].to_numpy(dtype=float)
    y = trial["y"].to_numpy(dtype=float)
    t_ms = trial["time_ms"].to_numpy(dtype=float)
    pressure = trial["pressure"].to_numpy(dtype=float)

    # Collapse identical timestamps introduced by floating point issues
    keep = np.concatenate([[True], np.diff(t_ms) > 0])
    x, y, t_ms, pressure = x[keep], y[keep], t_ms[keep], pressure[keep]
    if len(x) < 50:
        return feats

    t = (t_ms - t_ms[0]) / 1000.0
    duration = float(t[-1])
    if duration < 1.0:
        return feats

    # --- geometry / normalisation -----------------------------------------
    span_x = float(np.max(x) - np.min(x))
    span_y = float(np.max(y) - np.min(y))
    diag = float(np.hypot(span_x, span_y))
    if diag <= 0:
        return feats
    xn = (x - np.min(x)) / diag
    yn = (y - np.min(y)) / diag

    steps = np.hypot(np.diff(xn), np.diff(yn))
    path_length = float(steps.sum())
    feats["path_length_norm"] = path_length
    feats["bbox_aspect"] = float(span_x / span_y) if span_y > 0 else np.nan

    # --- uniform resampling & derivatives ----------------------------------
    xr, yr, tr = _resample(xn, yn, t, fs)
    vx = np.gradient(xr, 1.0 / fs)
    vy = np.gradient(yr, 1.0 / fs)
    speed = np.hypot(vx, vy)
    accel = np.gradient(speed, 1.0 / fs)
    jerk = np.gradient(accel, 1.0 / fs)

    feats["duration_s"] = duration
    feats["speed_mean"] = float(np.mean(speed))
    feats["speed_median"] = float(np.median(speed))
    feats["speed_p95"] = float(np.percentile(speed, 95))
    feats["speed_cv"] = (
        float(np.std(speed) / np.mean(speed)) if np.mean(speed) > 0 else np.nan
    )
    feats["accel_rms"] = float(np.sqrt(np.mean(accel**2)))
    feats["jerk_rms"] = float(np.sqrt(np.mean(jerk**2)))

    # --- tremor ------------------------------------------------------------
    feats.update(_spectral_features(speed, fs))

    # --- radial fit to Archimedean spiral ----------------------------------
    cx, cy = float(np.mean(xn)), float(np.mean(yn))
    dx, dy = xn - cx, yn - cy
    r = np.hypot(dx, dy)
    theta = np.unwrap(np.arctan2(dy, dx))
    if len(theta) > 10 and np.ptp(theta) > 1e-6:
        design = np.column_stack([np.ones_like(theta), theta])
        coef, *_ = np.linalg.lstsq(design, r, rcond=None)
        fit = design @ coef
        resid = r - fit
        ss_res = float(np.sum(resid**2))
        ss_tot = float(np.sum((r - np.mean(r)) ** 2)) + 1e-12
        feats["radial_error_rms"] = float(np.sqrt(np.mean(resid**2)))
        feats["radial_error_std"] = float(np.std(resid))
        feats["radial_fit_r2"] = float(1.0 - ss_res / ss_tot)
        if len(resid) > 2 and np.std(resid) > 0:
            feats["radial_residual_ac1"] = float(
                np.corrcoef(resid[:-1], resid[1:])[0, 1]
            )
        sign_changes = np.sum(np.diff(np.sign(np.diff(resid))) != 0)
        feats["oscillations_per_s"] = float(sign_changes / duration)

    # --- curvature / turning ----------------------------------------------
    heading = np.unwrap(np.arctan2(vy, vx))
    dheading = np.diff(heading)
    seg_len = np.hypot(np.diff(xr), np.diff(yr))
    feats["turning_angle_std"] = float(np.std(dheading))
    curv = np.abs(dheading) / (seg_len + 1e-9)
    feats["curvature_mean_abs"] = float(np.mean(curv))
    feats["curvature_std"] = float(np.std(curv))

    # --- path efficiency (drawn length vs ideal spiral over observed angle)
    if "radial_fit_r2" in feats and np.isfinite(feats["radial_fit_r2"]):
        # Arc length integral: ∫ sqrt(r'(θ)² + r(θ)²) dθ — take abs because the
        # subject may trace the spiral outside-in (negative θ direction).
        ideal_len = float(abs(np.trapezoid(np.hypot(coef[1], fit), theta)))
        if ideal_len > 1e-9:
            feats["path_efficiency"] = float(min(path_length / ideal_len, 3.0))

    # --- pressure ----------------------------------------------------------
    if np.isfinite(pressure).all() and np.nanmax(pressure) > 0:
        p = pressure / 1023.0
        feats["pressure_mean"] = float(np.mean(p))
        feats["pressure_std"] = float(np.std(p))
        feats["pressure_cv"] = (
            float(np.std(p) / np.mean(p)) if np.mean(p) > 0 else np.nan
        )
        feats["pressure_zero_frac"] = float(np.mean(p <= 0.01))
        if duration > 0:
            slope = np.polyfit(t, p, 1)[0]
            feats["pressure_slope"] = float(slope)

    # --- pauses ------------------------------------------------------------
    dt_ms = np.diff(t_ms)
    pause_mask = dt_ms > PAUSE_THRESHOLD_MS
    feats["pause_count"] = float(np.sum(pause_mask))
    feats["pause_time_frac"] = float(dt_ms[pause_mask].sum() / (duration * 1000.0))
    feats["pause_max_ms"] = (
        float(np.max(dt_ms[pause_mask])) if np.any(pause_mask) else 0.0
    )

    return feats


def build_feature_table(root: Path, testid: int = STATIC_SPIRAL) -> pd.DataFrame:
    """Extract a subject-level feature table from the UCI archive."""
    rows = []
    for rec in discover_recordings(root):
        try:
            df = load_trajectory(rec.path)
        except Exception as exc:  # pragma: no cover - defensive
            print(f"[warn] failed to parse {rec.path.name}: {exc}")
            continue
        feats = extract_features(df, testid=testid)
        if not np.isfinite(feats.get("duration_s", np.nan)):
            continue
        feats.update(
            subject_id=rec.subject_id,
            label=rec.label,
            cohort=rec.cohort,
        )
        rows.append(feats)
    if not rows:
        return pd.DataFrame(columns=FEATURE_NAMES + ["subject_id", "label", "cohort"])
    table = pd.DataFrame(rows)
    # Median-aggregate duplicate recordings of the same subject (rare)
    num_cols = [c for c in table.columns if c not in ("subject_id", "label", "cohort")]
    agg = {c: "median" for c in num_cols}
    agg["label"] = "max"
    agg["cohort"] = "first"
    table = table.groupby("subject_id", as_index=False).agg(agg)
    return table
