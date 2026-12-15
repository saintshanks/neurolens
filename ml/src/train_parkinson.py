"""Train and validate the NeuroLens Parkinson's spiral classifier.

Protocol
--------
* Subject-level leave-one-out cross-validation (LOSO). No trial from a test
  subject ever appears in training — this is the honest way to validate on a
  small clinical dataset and avoids the leakage that inflates many published
  results on this corpus.
* Two models are compared: an interpretable L2 logistic regression and a
  gradient-boosted tree ensemble. Metrics: accuracy, balanced accuracy,
  sensitivity, specificity, ROC-AUC, PR-AUC.
* Artifacts exported for the inference API:
    model.joblib      - imputer, scaler, model, feature names, metadata
    metrics.json      - LOSO metrics + confusion matrix + per-fold scores
    reference.json    - per-class feature percentiles for the UI
    feature_importance.json - standardised LR coefficients / permutation importance
    samples.json      - downsampled demo traces for /api/spiral/sample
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

from ml.src.config import (  # noqa: E402
    DATA_PROCESSED,
    PARKINSON_MODEL_DIR,
    PARKINSON_RAW,
    RANDOM_STATE,
    STATIC_SPIRAL,
)
from ml.src.parkinson import (  # noqa: E402
    FEATURE_GROUPS,
    FEATURE_NAMES,
    build_feature_table,
    build_samples,
)


def _fit_pipeline(model, X: np.ndarray) -> Pipeline:
    pipe = Pipeline(
        [
            ("impute", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
            ("model", model),
        ]
    )
    return pipe


def loso_evaluate(model, X: np.ndarray, y: np.ndarray, groups: np.ndarray) -> dict:
    logo = LeaveOneGroupOut()
    y_true, y_prob = [], []
    fold_metrics = []

    for train_idx, test_idx in logo.split(X, y, groups):
        pipe = _fit_pipeline(model, X[train_idx])
        pipe.fit(X[train_idx], y[train_idx])
        prob = pipe.predict_proba(X[test_idx])[:, 1]
        pred = (prob >= 0.5).astype(int)
        y_true.extend(y[test_idx].tolist())
        y_prob.extend(prob.tolist())
        fold_metrics.append(
            {
                "subject": str(groups[test_idx][0]),
                "y_true": int(y[test_idx][0]),
                "prob": float(prob[0]),
                "correct": int(pred[0] == y[test_idx][0]),
            }
        )

    y_true = np.asarray(y_true)
    y_prob = np.asarray(y_prob)
    y_pred = (y_prob >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()

    return {
        "n_subjects": int(len(y_true)),
        "n_pd": int(y_true.sum()),
        "n_control": int((1 - y_true).sum()),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "balanced_accuracy": float(balanced_accuracy_score(y_true, y_pred)),
        "sensitivity": float(tp / (tp + fn)) if (tp + fn) else None,
        "specificity": float(tn / (tn + fp)) if (tn + fp) else None,
        "f1": float(f1_score(y_true, y_pred)),
        "roc_auc": float(roc_auc_score(y_true, y_prob)),
        "pr_auc": float(average_precision_score(y_true, y_prob)),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "folds": fold_metrics,
    }


def permutation_importance_grouped(
    model, X: np.ndarray, y: np.ndarray, groups: np.ndarray,
    n_repeats: int = 5, n_splits: int = 5,
) -> dict[str, float]:
    """Model-agnostic global importance via AUC drop under permutation.

    Grouped K-fold keeps subjects intact while keeping the computation
    affordable (5 fits instead of one per subject).
    """
    from sklearn.model_selection import GroupKFold

    rng = np.random.default_rng(RANDOM_STATE)
    gkf = GroupKFold(n_splits=n_splits)
    importances = {name: [] for name in FEATURE_NAMES}

    for train_idx, test_idx in gkf.split(X, y, groups):
        pipe = _fit_pipeline(model, X[train_idx])
        pipe.fit(X[train_idx], y[train_idx])
        base_prob = pipe.predict_proba(X[test_idx])[:, 1]
        try:
            base_auc = roc_auc_score(y[test_idx], base_prob)
        except ValueError:
            continue
        X_test = X[test_idx].copy()
        for j, name in enumerate(FEATURE_NAMES):
            drops = []
            for _ in range(n_repeats):
                perm = X_test.copy()
                perm[:, j] = rng.permutation(perm[:, j])
                prob = pipe.predict_proba(perm)[:, 1]
                try:
                    auc = roc_auc_score(y[test_idx], prob)
                except ValueError:
                    continue
                drops.append(base_auc - auc)
            if drops:
                importances[name].append(float(np.mean(drops)))

    return {k: float(np.mean(v)) if v else 0.0 for k, v in importances.items()}


def lr_coefficients(pipe: Pipeline) -> dict[str, float]:
    coefs = pipe.named_steps["model"].coef_[0]
    return {name: float(c) for name, c in zip(FEATURE_NAMES, coefs)}


def reference_distributions(table: pd.DataFrame) -> dict:
    ref = {}
    for label, name in [(1, "parkinson"), (0, "control")]:
        subset = table[table["label"] == label]
        ref[name] = {
            feat: {
                "p10": float(subset[feat].quantile(0.10)),
                "p25": float(subset[feat].quantile(0.25)),
                "median": float(subset[feat].median()),
                "p75": float(subset[feat].quantile(0.75)),
                "p90": float(subset[feat].quantile(0.90)),
                "mean": float(subset[feat].mean()),
                "std": float(subset[feat].std()),
            }
            for feat in FEATURE_NAMES
        }
    return ref


def main() -> None:
    print("Building feature table from UCI archive...")
    table = build_feature_table(PARKINSON_RAW, testid=STATIC_SPIRAL)
    print(f"Subjects: {len(table)}  |  PD: {int(table['label'].sum())}  |  "
          f"Controls: {int((1 - table['label']).sum())}")

    PARKINSON_MODEL_DIR.mkdir(parents=True, exist_ok=True)
    DATA_PROCESSED.mkdir(parents=True, exist_ok=True)
    table.to_csv(DATA_PROCESSED / "parkinson_features.csv", index=False)

    X = table[FEATURE_NAMES].to_numpy(dtype=float)
    y = table["label"].to_numpy(dtype=int)
    groups = table["subject_id"].to_numpy()

    models = {
        "logistic_regression": LogisticRegression(
            C=0.5,
            class_weight="balanced",
            max_iter=5000,
            random_state=RANDOM_STATE,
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
        metrics = loso_evaluate(model, X, y, groups)
        results[name] = metrics
        print(
            f"  acc={metrics['accuracy']:.3f}  bal_acc={metrics['balanced_accuracy']:.3f}  "
            f"sens={metrics['sensitivity']:.3f}  spec={metrics['specificity']:.3f}  "
            f"AUC={metrics['roc_auc']:.3f}  PR-AUC={metrics['pr_auc']:.3f}"
        )

    # Choose the best model by balanced accuracy, tie-break on ROC-AUC
    best_name = max(
        results,
        key=lambda k: (results[k]["balanced_accuracy"], results[k]["roc_auc"]),
    )
    best_model = models[best_name]
    print(f"\nSelected model: {best_name}")

    final_pipe = _fit_pipeline(best_model, X)
    final_pipe.fit(X, y)

    # Global importance
    lr_pipe = _fit_pipeline(models["logistic_regression"], X)
    lr_pipe.fit(X, y)
    importance = {
        "model": best_name,
        "logistic_coefficients": lr_coefficients(lr_pipe),
        "permutation_importance": permutation_importance_grouped(
            best_model, X, y, groups, n_repeats=5
        ),
        "feature_groups": FEATURE_GROUPS,
    }

    artifacts = {
        "pipeline": final_pipe,
        "feature_names": FEATURE_NAMES,
        "feature_groups": FEATURE_GROUPS,
        "model_name": best_name,
        "train_medians": {
            name: float(np.nanmedian(X[:, i])) for i, name in enumerate(FEATURE_NAMES)
        },
        "train_means": {
            name: float(np.nanmean(X[:, i])) for i, name in enumerate(FEATURE_NAMES)
        },
        "train_stds": {
            name: float(np.nanstd(X[:, i])) for i, name in enumerate(FEATURE_NAMES)
        },
        "threshold": 0.5,
    }
    joblib.dump(artifacts, PARKINSON_MODEL_DIR / "model.joblib")

    (PARKINSON_MODEL_DIR / "metrics.json").write_text(
        json.dumps(results, indent=2), encoding="utf-8"
    )
    (PARKINSON_MODEL_DIR / "feature_importance.json").write_text(
        json.dumps(importance, indent=2), encoding="utf-8"
    )
    (PARKINSON_MODEL_DIR / "reference.json").write_text(
        json.dumps(reference_distributions(table), indent=2), encoding="utf-8"
    )

    # Pre-baked demo traces for /api/spiral/sample (keeps the raw UCI archive
    # out of the deployed runtime bundle and avoids empty-sample 404s).
    samples = build_samples(PARKINSON_RAW)
    (PARKINSON_MODEL_DIR / "samples.json").write_text(
        json.dumps(samples, separators=(",", ":")), encoding="utf-8"
    )
    print(
        f"Demo samples: {len(samples['pd'])} PD, {len(samples['control'])} control"
    )

    print(f"\nArtifacts written to {PARKINSON_MODEL_DIR}")


if __name__ == "__main__":
    main()
