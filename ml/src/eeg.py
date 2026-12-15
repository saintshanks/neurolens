"""EEG biomarker extraction for the NeuroLens ADHD module.

Dataset: Nasrabadi et al. (2020), IEEE DataPort DOI 10.21227/rzfh-zn36.
121 children (61 ADHD / 60 control), 19 channels (10-20), 128 Hz, visual
attention task.

Feature philosophy
------------------
We do not feed raw waveforms to a black box. We compute established
neurophysiological biomarkers, then let the model weight them:

* Band power (delta/theta/alpha/beta/gamma) by region — spectral slowing.
* Theta/beta ratio (TBR) — the most replicated ADHD EEG marker.
* Frontal alpha asymmetry (FAA) — approach/withdrawal motivation index.
* Interhemispheric asymmetries — lateralised network differences.
* Spectral entropy — signal complexity / arousal.
* Across-epoch variability — temporal stability of each marker.

Every feature maps to a named neuroscience construct, so the UI can explain
model output in the language of the brain, not just "feature_17".
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
from scipy import signal as sps

FS = 128.0
EPOCH_SECONDS = 2.0
EPOCH_OVERLAP = 0.5

CHANNELS = [
    "Fz", "Cz", "Pz", "C3", "T3", "C4", "T4", "Fp1", "Fp2",
    "F3", "F4", "F7", "F8", "P3", "P4", "T5", "T6", "O1", "O2",
]

BANDS: dict[str, tuple[float, float]] = {
    "delta": (1.0, 4.0),
    "theta": (4.0, 8.0),
    "alpha": (8.0, 13.0),
    "beta": (13.0, 30.0),
    "gamma": (30.0, 45.0),
}

REGIONS: dict[str, list[str]] = {
    "frontal": ["Fp1", "Fp2", "F3", "F4", "F7", "F8", "Fz"],
    "central": ["C3", "C4", "Cz"],
    "temporal": ["T3", "T4", "T5", "T6"],
    "parietal": ["P3", "P4", "Pz"],
    "occipital": ["O1", "O2"],
}

HEMISPHERIC_PAIRS = [("F3", "F4"), ("F7", "F8"), ("C3", "C4"), ("T3", "T4"), ("P3", "P4")]

# ---------------------------------------------------------------------------
# Feature schema
# ---------------------------------------------------------------------------

FEATURE_NAMES: list[str] = []
FEATURE_GROUPS: dict[str, list[str]] = {}

for _band in BANDS:
    for _region in REGIONS:
        FEATURE_NAMES.append(f"rel_{_band}_{_region}")
FEATURE_GROUPS["band_power"] = [f for f in FEATURE_NAMES if f.startswith("rel_")]

FEATURE_NAMES += [f"abs_{b}_global" for b in BANDS]
FEATURE_GROUPS["absolute_power"] = [f for f in FEATURE_NAMES if f.startswith("abs_")]

FEATURE_NAMES += [
    "theta_beta_ratio_frontal",
    "theta_beta_ratio_global",
    "frontal_alpha_asymmetry",
    "theta_asymmetry",
    "alpha_asymmetry",
    "beta_asymmetry",
]
FEATURE_GROUPS["biomarkers"] = [
    "theta_beta_ratio_frontal",
    "theta_beta_ratio_global",
    "frontal_alpha_asymmetry",
    "theta_asymmetry",
    "alpha_asymmetry",
    "beta_asymmetry",
]

FEATURE_NAMES += [f"spectral_entropy_{r}" for r in REGIONS]
FEATURE_GROUPS["entropy"] = [f for f in FEATURE_NAMES if f.startswith("spectral_entropy")]

FEATURE_NAMES += [
    "tbr_variability",
    "faa_variability",
    "alpha_variability",
    "theta_variability",
]
FEATURE_GROUPS["variability"] = [
    "tbr_variability",
    "faa_variability",
    "alpha_variability",
    "theta_variability",
]

# NOTE: recording length (n_epochs, duration_s) is deliberately excluded.
# In this cohort ADHD recordings run significantly longer (p = 0.003), so a
# model that sees length scores the acquisition protocol, not the brain.
# See docs/METHODOLOGY.md "Recording-length confound".

BIOMARKER_META = {
    "theta_beta_ratio_frontal": {
        "label": "Frontal theta/beta ratio",
        "direction": "elevated in ADHD",
        "note": "Theta excess and beta deficit are the most replicated ADHD EEG finding.",
    },
    "theta_beta_ratio_global": {
        "label": "Global theta/beta ratio",
        "direction": "elevated in ADHD",
        "note": "Whole-scalp marker of cortical slowing.",
    },
    "frontal_alpha_asymmetry": {
        "label": "Frontal alpha asymmetry",
        "direction": "right-shifted in some ADHD profiles",
        "note": "Relative right frontal alpha suggests reduced approach motivation.",
    },
    "theta_asymmetry": {
        "label": "Hemispheric theta asymmetry",
        "direction": "variable",
        "note": "Lateralised theta may reflect network immaturity.",
    },
    "alpha_asymmetry": {
        "label": "Hemispheric alpha asymmetry",
        "direction": "variable",
        "note": "Alpha lateralisation differences in attention networks.",
    },
    "beta_asymmetry": {
        "label": "Hemispheric beta asymmetry",
        "direction": "variable",
        "note": "Beta lateralisation linked to motor/executive control.",
    },
}


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------

# The Kaggle CSV uses the newer 10-20 names for the temporal chain.
CHANNEL_ALIASES = {"t7": "T3", "t8": "T4", "p7": "T5", "p8": "T6"}


def _canonical(name: str) -> str | None:
    cleaned = name.strip().lower()
    if cleaned in CHANNEL_ALIASES:
        return CHANNEL_ALIASES[cleaned]
    for ch in CHANNELS:
        if cleaned == ch.lower():
            return ch
    return None


def load_adhdata(path: Path) -> pd.DataFrame:
    """Load the Kaggle mirror CSV and normalise its schema."""
    df = pd.read_csv(path)
    rename = {}
    for col in df.columns:
        canon = _canonical(col)
        if canon:
            rename[col] = canon
    df = df.rename(columns=rename)

    missing = [c for c in CHANNELS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing EEG channels in CSV: {missing}")

    if "Class" not in df.columns:
        raise ValueError("CSV must contain a 'Class' column")
    if "ID" not in df.columns:
        raise ValueError("CSV must contain an 'ID' column")

    df["Class"] = df["Class"].astype(str).str.strip().str.lower()
    df["label"] = df["Class"].map(
        {"adhd": 1, "control": 0, "healthy": 0, "normal": 0}
    )
    if df["label"].isna().any():
        raise ValueError(f"Unexpected Class values: {df['Class'].unique()}")

    for ch in CHANNELS:
        df[ch] = pd.to_numeric(df[ch], errors="coerce")
    return df


# ---------------------------------------------------------------------------
# Feature extraction
# ---------------------------------------------------------------------------

def _band_power(freqs: np.ndarray, psd: np.ndarray, lo: float, hi: float) -> np.ndarray:
    mask = (freqs >= lo) & (freqs <= hi)
    return np.trapezoid(psd[mask], freqs[mask], axis=0)


def _epoch_spectrum(epoch: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Welch PSD for all channels at once. epoch: (n_samples, n_channels)."""
    nperseg = min(len(epoch), int(FS * 1.0))
    freqs, psd = sps.welch(
        epoch, fs=FS, nperseg=nperseg, noverlap=nperseg // 2, axis=0
    )
    return freqs, psd


def _epoch_features(epoch: np.ndarray) -> dict[str, float]:
    """Compute biomarker features for a single epoch (n_samples x 19)."""
    freqs, psd = _epoch_spectrum(epoch)
    ch_index = {ch: i for i, ch in enumerate(CHANNELS)}

    total_mask = (freqs >= 1.0) & (freqs <= 45.0)
    total = np.trapezoid(psd[total_mask], freqs[total_mask], axis=0) + 1e-12

    band_abs: dict[str, np.ndarray] = {}
    band_rel: dict[str, np.ndarray] = {}
    for band, (lo, hi) in BANDS.items():
        p = _band_power(freqs, psd, lo, hi)
        band_abs[band] = p
        band_rel[band] = p / total

    feats: dict[str, float] = {}

    # Region relative power
    for region, chs in REGIONS.items():
        idx = [ch_index[c] for c in chs]
        for band in BANDS:
            feats[f"rel_{band}_{region}"] = float(np.mean(band_rel[band][idx]))

    # Global absolute power
    for band in BANDS:
        feats[f"abs_{band}_global"] = float(np.mean(band_abs[band]))

    # Theta/beta ratios
    frontal_idx = [ch_index[c] for c in REGIONS["frontal"]]
    tbr_f = float(
        np.mean(band_abs["theta"][frontal_idx])
        / (np.mean(band_abs["beta"][frontal_idx]) + 1e-12)
    )
    tbr_g = float(np.mean(band_abs["theta"]) / (np.mean(band_abs["beta"]) + 1e-12))
    feats["theta_beta_ratio_frontal"] = tbr_f
    feats["theta_beta_ratio_global"] = tbr_g

    # Frontal alpha asymmetry: ln(alpha F4) - ln(alpha F3)
    a_f3 = band_abs["alpha"][ch_index["F3"]] + 1e-12
    a_f4 = band_abs["alpha"][ch_index["F4"]] + 1e-12
    feats["frontal_alpha_asymmetry"] = float(np.log(a_f4) - np.log(a_f3))

    # Hemispheric asymmetries: (R - L) / (R + L), averaged across pairs
    for band, key in [("theta", "theta_asymmetry"), ("alpha", "alpha_asymmetry"),
                      ("beta", "beta_asymmetry")]:
        vals = []
        for left, right in HEMISPHERIC_PAIRS:
            l = band_abs[band][ch_index[left]]
            r = band_abs[band][ch_index[right]]
            vals.append((r - l) / (r + l + 1e-12))
        feats[key] = float(np.mean(vals))

    # Spectral entropy per region (normalised over 1-45 Hz)
    p = psd[total_mask] / (psd[total_mask].sum(axis=0, keepdims=True) + 1e-12)
    entropy_by_ch = -np.sum(p * np.log(p + 1e-12), axis=0) / np.log(p.shape[0])
    for region, chs in REGIONS.items():
        idx = [ch_index[c] for c in chs]
        feats[f"spectral_entropy_{region}"] = float(np.mean(entropy_by_ch[idx]))

    return feats


def subject_features(subject_df: pd.DataFrame) -> tuple[dict[str, float], np.ndarray]:
    """Aggregate epoch features for one subject.

    Returns (subject feature dict, per-channel relative band matrix 19x5).
    """
    data = subject_df[CHANNELS].to_numpy(dtype=float)
    data = data[np.isfinite(data).all(axis=1)]
    if len(data) < int(FS * EPOCH_SECONDS):
        return {}, np.zeros((len(CHANNELS), len(BANDS)))

    epoch_len = int(FS * EPOCH_SECONDS)
    step = int(epoch_len * (1 - EPOCH_OVERLAP))
    epochs = []
    for start in range(0, len(data) - epoch_len + 1, step):
        epochs.append(data[start : start + epoch_len])

    epoch_feats = [_epoch_features(e) for e in epochs]
    if not epoch_feats:
        return {}, np.zeros((len(CHANNELS), len(BANDS)))

    feat_df = pd.DataFrame(epoch_feats)
    agg = feat_df.median(numeric_only=True).to_dict()

    # Across-epoch variability of key biomarkers
    agg["tbr_variability"] = float(feat_df["theta_beta_ratio_global"].std())
    agg["faa_variability"] = float(feat_df["frontal_alpha_asymmetry"].std())
    agg["alpha_variability"] = float(feat_df["rel_alpha_frontal"].std())
    agg["theta_variability"] = float(feat_df["rel_theta_frontal"].std())


    # Per-channel band powers for topomaps (median across epochs)
    ch_bands = np.zeros((len(CHANNELS), len(BANDS)))
    for ei, epoch in enumerate(epochs):
        freqs, psd = _epoch_spectrum(epoch)
        total = np.trapezoid(
            psd[(freqs >= 1) & (freqs <= 45)], freqs[(freqs >= 1) & (freqs <= 45)], axis=0
        ) + 1e-12
        for bi, (band, (lo, hi)) in enumerate(BANDS.items()):
            p = _band_power(freqs, psd, lo, hi) / total
            ch_bands[:, bi] += p
    ch_bands /= max(len(epochs), 1)

    return agg, ch_bands


def build_feature_table(csv_path: Path) -> tuple[pd.DataFrame, dict]:
    """Build the subject-level feature table from adhdata.csv.

    Returns (feature table, sample payload with a few subjects' traces + topomaps).
    """
    df = load_adhdata(csv_path)
    rows = []
    samples: dict[str, dict] = {}

    for subject_id, sub in df.groupby("ID", sort=True):
        label = int(sub["label"].iloc[0])
        feats, ch_bands = subject_features(sub)
        if not feats:
            continue
        feats.update(subject_id=str(subject_id), label=label)
        rows.append(feats)

        # Store two demo subjects per class with downsampled traces
        key = f"{'adhd' if label else 'control'}_{len(samples)}"
        if label == 1 and sum(1 for k in samples if k.startswith("adhd")) < 2:
            samples[key] = _sample_payload(str(subject_id), sub, label, ch_bands)
        elif label == 0 and sum(1 for k in samples if k.startswith("control")) < 2:
            samples[key] = _sample_payload(str(subject_id), sub, label, ch_bands)

    table = pd.DataFrame(rows)
    return table, samples


def _sample_payload(subject_id: str, sub: pd.DataFrame, label: int, ch_bands: np.ndarray) -> dict:
    data = sub[CHANNELS].to_numpy(dtype=float)
    data = data[np.isfinite(data).all(axis=1)]
    # First 10 seconds, decimated to 64 Hz for payload size
    n = min(len(data), int(FS * 10))
    trace = data[:n]
    step = max(int(FS / 64), 1)
    trace = trace[::step]
    return {
        "subject_id": subject_id,
        "label": "adhd" if label else "control",
        "duration_s": round(len(data) / FS, 1),
        "trace": [[round(float(v), 2) for v in row] for row in trace],
        "channels": CHANNELS,
        "band_powers": {
            band: [round(float(v), 4) for v in ch_bands[:, bi]]
            for bi, band in enumerate(BANDS)
        },
    }
