"""Audit the recording-length confound in the ADHD EEG cohort.

Recording length was set by each child's pace on the visual-attention task.
This script checks whether length differs by cohort and whether a model can
exploit it, using the same LOSO logistic-regression pipeline as train_eeg.py:

  1. 45 physiological features (the deployed feature set)
  2. 45 physiological features + n_epochs + duration_s
  3. n_epochs and duration_s alone

Run from the repository root (after training has written eeg_features.csv):

    python -m ml.src.audit_length_confound
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import mannwhitneyu
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score, roc_auc_score
from sklearn.model_selection import LeaveOneGroupOut
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.src.config import DATA_PROCESSED, DATA_RAW, RANDOM_STATE  # noqa: E402
from ml.src.eeg import (  # noqa: E402
    CHANNELS,
    EPOCH_OVERLAP,
    EPOCH_SECONDS,
    FS,
    load_adhdata,
)


def recording_lengths(csv_path: Path) -> pd.DataFrame:
    """Per-subject duration and epoch count, matching eeg.subject_features."""
    df = load_adhdata(csv_path)
    epoch_len = int(FS * EPOCH_SECONDS)
    step = int(epoch_len * (1.0 - EPOCH_OVERLAP))
    rows = []
    for subject_id, sub in df.groupby("ID", sort=True):
        data = sub[CHANNELS].to_numpy(dtype=float)
        data = data[np.isfinite(data).all(axis=1)]
        n = len(data)
        n_epochs = 1 + (n - epoch_len) // step if n >= epoch_len else 0
        rows.append(
            {
                "subject_id": str(subject_id),
                "duration_s": n / FS,
                "n_epochs": int(max(n_epochs, 0)),
            }
        )
    return pd.DataFrame(rows).set_index("subject_id")


def loso_scores(cols: list[str], table: pd.DataFrame) -> tuple[float, float]:
    X = table[cols].to_numpy(dtype=float)
    y = table["label"].to_numpy(dtype=int)
    groups = table.index.to_numpy()
    probs = []
    for train_idx, test_idx in LeaveOneGroupOut().split(X, y, groups):
        pipe = Pipeline(
            [
                ("impute", SimpleImputer(strategy="median")),
                ("scale", StandardScaler()),
                (
                    "model",
                    LogisticRegression(
                        C=0.3,
                        class_weight="balanced",
                        max_iter=5000,
                        random_state=RANDOM_STATE,
                    ),
                ),
            ]
        )
        pipe.fit(X[train_idx], y[train_idx])
        probs.append(float(pipe.predict_proba(X[test_idx])[:, 1][0]))
    probs_arr = np.asarray(probs)
    return (
        float(roc_auc_score(y, probs_arr)),
        float(balanced_accuracy_score(y, (probs_arr >= 0.5).astype(int))),
    )


def main() -> None:
    features_path = DATA_PROCESSED / "eeg_features.csv"
    csv_path = DATA_RAW / "adhdata.csv"
    if not features_path.exists():
        raise SystemExit(
            f"Missing {features_path}. Run `python -m ml.src.train_eeg` first."
        )
    if not csv_path.exists():
        raise SystemExit(f"Missing {csv_path}. Download adhdata.csv (see data/README.md).")

    table = pd.read_csv(features_path)
    table["subject_id"] = table["subject_id"].astype(str)
    table = table.set_index("subject_id").join(recording_lengths(csv_path), how="inner")

    y = table["label"].to_numpy(dtype=int)
    duration = table["duration_s"].to_numpy(dtype=float)
    epochs = table["n_epochs"].to_numpy(dtype=float)
    p_value = mannwhitneyu(duration[y == 1], duration[y == 0]).pvalue

    print(f"Subjects: {len(table)} (ADHD {int(y.sum())}, control {int((1 - y).sum())})")
    print(
        "Duration (s): control mean %.1f median %.1f | ADHD mean %.1f median %.1f"
        % (
            duration[y == 0].mean(),
            np.median(duration[y == 0]),
            duration[y == 1].mean(),
            np.median(duration[y == 1]),
        )
    )
    print(
        "Epochs: control mean %.1f | ADHD mean %.1f | Mann-Whitney p = %.4f"
        % (epochs[y == 0].mean(), epochs[y == 1].mean(), p_value)
    )

    phys = [c for c in table.columns if c not in ("label", "duration_s", "n_epochs")]
    length = ["n_epochs", "duration_s"]
    print("\nLOSO logistic regression (same pipeline as train_eeg.py):")
    for name, cols in [
        (f"{len(phys)} physiological features (deployed)", phys),
        (f"{len(phys) + 2} features incl. recording length", phys + length),
        ("2 recording-length features only", length),
    ]:
        auc, bal = loso_scores(cols, table)
        print(f"  {name:<40s} ROC AUC {auc:.3f} | balanced accuracy {bal:.3f}")


if __name__ == "__main__":
    main()
