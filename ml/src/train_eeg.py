"""Train and validate the NeuroLens ADHD EEG classifier.

Protocol: subject-level leave-one-out cross-validation. All epochs from one
child are held out together, preventing the epoch-leakage that inflates many
published results on this corpus.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    confusion_matrix,
    f1_score,
    roc_auc_score,
)
from sklearn.model_selection import LeaveOneGroupOut
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.src.config import DATA_RAW, MODELS_DIR, RANDOM_STATE  # noqa: E402
from ml.src.eeg import (  # noqa: E402
    BIOMARKER_META,
    FEATURE_GROUPS,
    FEATURE_NAMES,
    build_feature_table,
)

EEG_MODEL_DIR = MODELS_DIR / "eeg"


def _pipeline(model) -> Pipeline:
    return Pipeline(
        [
            ("impute", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
            ("model", model),
        ]
    )


def loso(model, X, y, groups) -> dict:
    logo = LeaveOneGroupOut()
    y_true, y_prob = [], []
    folds = []
    for train_idx, test_idx in logo.split(X, y, groups):
        pipe = _pipeline(model)
        pipe.fit(X[train_idx], y[train_idx])
        prob = float(pipe.predict_proba(X[test_idx])[:, 1][0])
        pred = int(prob >= 0.5)
        y_true.append(int(y[test_idx][0]))
        y_prob.append(prob)
        folds.append(
            {
                "subject": str(groups[test_idx][0]),
                "y_true": int(y[test_idx][0]),
                "prob": prob,
                "correct": pred == int(y[test_idx][0]),
            }
        )

    y_true = np.asarray(y_true)
    y_prob = np.asarray(y_prob)
    y_pred = (y_prob >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()

    return {
        "n_subjects": int(len(y_true)),
        "n_adhd": int(y_true.sum()),
        "n_control": int((1 - y_true).sum()),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "balanced_accuracy": float(balanced_accuracy_score(y_true, y_pred)),
        "sensitivity": float(tp / (tp + fn)) if (tp + fn) else None,
        "specificity": float(tn / (tn + fp)) if (tn + fp) else None,
        "f1": float(f1_score(y_true, y_pred)),
        "roc_auc": float(roc_auc_score(y_true, y_prob)),
        "pr_auc": float(average_precision_score(y_true, y_prob)),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "folds": folds,
    }


def main() -> None:
    csv_path = DATA_RAW / "adhdata.csv"
    if not csv_path.exists():
        raise SystemExit(
            f"Missing {csv_path}. Download adhdata.csv from "
            "https://www.kaggle.com/datasets/danizo/eeg-dataset-for-adhd and place it in data/raw/."
        )

    print("Building EEG feature table (this may take a few minutes)...")
    table, samples = build_feature_table(csv_path)
    print(f"Subjects: {len(table)} | ADHD: {int(table['label'].sum())} | "
          f"Control: {int((1 - table['label']).sum())}")

    EEG_MODEL_DIR.mkdir(parents=True, exist_ok=True)
    processed_dir = DATA_RAW.parent / "processed"
    processed_dir.mkdir(parents=True, exist_ok=True)
    table.to_csv(processed_dir / "eeg_features.csv", index=False)

    X = table[FEATURE_NAMES].to_numpy(dtype=float)
    y = table["label"].to_numpy(dtype=int)
    groups = table["subject_id"].to_numpy()

    models = {
        "logistic_regression": LogisticRegression(
            C=0.3, class_weight="balanced", max_iter=5000, random_state=RANDOM_STATE
        ),
        "hist_gradient_boosting": HistGradientBoostingClassifier(
            max_depth=3,
            learning_rate=0.05,
            max_iter=300,
            class_weight="balanced",
            random_state=RANDOM_STATE,
        ),
    }

    results = {}
    for name, model in models.items():
        print(f"\nEvaluating {name} (LOSO)...")
        m = loso(model, X, y, groups)
        results[name] = m
        print(
            f"  acc={m['accuracy']:.3f}  bal_acc={m['balanced_accuracy']:.3f}  "
            f"sens={m['sensitivity']:.3f}  spec={m['specificity']:.3f}  "
            f"AUC={m['roc_auc']:.3f}  PR-AUC={m['pr_auc']:.3f}"
        )

    best_name = max(
        results, key=lambda k: (results[k]["balanced_accuracy"], results[k]["roc_auc"])
    )
    print(f"\nSelected model: {best_name}")

    pipe = _pipeline(models[best_name])
    pipe.fit(X, y)

    lr_pipe = _pipeline(models["logistic_regression"])
    lr_pipe.fit(X, y)
    coefs = dict(zip(FEATURE_NAMES, lr_pipe.named_steps["model"].coef_[0].tolist()))

    artifacts = {
        "pipeline": pipe,
        "feature_names": FEATURE_NAMES,
        "feature_groups": FEATURE_GROUPS,
        "model_name": best_name,
        "train_medians": {
            n: float(np.nanmedian(X[:, i])) for i, n in enumerate(FEATURE_NAMES)
        },
        "threshold": 0.5,
        "biomarker_meta": BIOMARKER_META,
    }
    joblib.dump(artifacts, EEG_MODEL_DIR / "model.joblib")
    (EEG_MODEL_DIR / "metrics.json").write_text(json.dumps(results, indent=2))
    (EEG_MODEL_DIR / "coefficients.json").write_text(
        json.dumps(coefs, indent=2)
    )
    (EEG_MODEL_DIR / "samples.json").write_text(json.dumps(samples))
    print(f"Artifacts written to {EEG_MODEL_DIR}")


if __name__ == "__main__":
    main()
