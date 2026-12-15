# NeuroLens: Technical Methodology

NeuroLens contains two independently trained screening modules. Both follow the same protocol: subject-level leave-one-subject-out (LOSO) validation, interpretable logistic regression compared against a gradient-boosted benchmark, and group-level explanations expressed in probability points (ablation) and, for logistic models, exact additive log-odds. Every reported number on this page is produced by the scripts in `ml/src/` and stored in the artifacts read by the API.

---

## 1. Spiral Motor Lab

### 1.1 Dataset
UCI ML Repository, *Parkinson Disease Spiral Drawings Using Digitized Graphics Tablet* (Isenkul, Sakar & Kursun, 2013; DOI 10.24432/C5Q01S; CC BY 4.0).

- 77 subjects: 62 people with Parkinson's disease (PWP) and 15 healthy controls, recorded on a Wacom Cintiq 12WX digitizing tablet.
- Three tests per subject: Static Spiral Test (SST), Dynamic Spiral Test (DST), Stability Test on Certain Point (STCP).
- Trajectory format: `x; y; z; pressure; angle; time_ms; testid` (pressure 0-1023; angle = grip angle; testid 0/1/2).
- The web app replicates the Static Spiral Test (`testid == 0`). 76 subjects have a usable SST recording (61 Parkinson's, 15 control); one Parkinson's recording (`H_p000-0017`) contains only a Stability Test and is excluded by the feature build.

### 1.2 Preprocessing
1. Parse semicolon-delimited trajectories; coerce numeric columns; drop malformed rows.
2. Select `testid == 0` and require at least 50 samples.
3. Sort by timestamp; drop duplicate timestamps; require at least 50 samples and at least 1 s duration.
4. Normalise coordinates by the bounding-box diagonal (scale invariance).
5. Resample to a uniform 50 Hz grid; compute velocity, acceleration and jerk by numerical differentiation.
6. Welch PSD of the speed signal (segment length at most 4 s, 50% overlap) for spectral features.
7. Least-squares fit of radius against unwrapped angle for the spiral residual features.

### 1.3 Feature set: 32 features in 5 groups

| Group | Features | Neuroscience rationale |
|---|---|---|
| Tremor (6) | relative 3-7 Hz power, relative 4-6 Hz power, dominant frequency, peak prominence, spectral entropy, speed-oscillation RMS | Parkinsonian rest tremor is a 4-6 Hz basal-ganglia oscillation that leaks into voluntary drawing as an oscillatory velocity component |
| Kinematics (9) | duration, normalised path length, path efficiency, speed mean/median/CV/p95, acceleration RMS, jerk RMS | Bradykinesia (slowness) and hypokinesia (reduced amplitude) lower speed and lengthen movement; jerk indexes smoothness |
| Spatial (9) | radial error RMS/std vs fitted Archimedean spiral, residual autocorrelation, fit R-squared, turning-angle std, mean/std curvature, bounding-box aspect, oscillations per second | Loss of coordination increases deviation from the intended spiral and fragments its curvature |
| Pressure (5) | mean, std, CV, temporal slope, zero fraction | Reduced pen pressure and pressure decline over time are documented in PD handwriting |
| Pauses (3) | count, time fraction, longest pause (> 300 ms gaps) | Motor initiation deficits produce drawing interruptions |

Inputs without a pressure sensor (mouse, touch) do not carry pressure information. For those requests the API replaces the five pressure features with the training-mean profile, removes the pressure group from attribution, and reports `pressure_measured: false` and `measured_groups` without `pressure`. The UI labels the group as neutral. The browser sends pressure only for `pointerType === "pen"`.

### 1.4 Models
- **Logistic regression** (L2, C = 0.5, `class_weight="balanced"`, `max_iter=5000`, seed 42) on median-imputed, standardised features. Selected model.
- **Histogram gradient boosting** (max depth 3, learning rate 0.05, 300 iterations, `class_weight="balanced"`, seed 42), as a nonlinear benchmark.

Model selection uses weighted balanced accuracy, with ROC AUC as tie-breaker.

### 1.5 Validation
**Leave-one-subject-out cross-validation.** Each of the 76 subjects is held out once; the full pipeline (median imputation, standardisation, model) is fit on the remaining 75. No trial or epoch from a test subject appears in training, which removes subject-level leakage. Reported per model: accuracy, balanced accuracy, sensitivity, specificity, F1, ROC AUC, PR AUC, confusion matrix and per-subject held-out probabilities (`backend/app/models/parkinson/metrics.json`).

| Model | Accuracy | Balanced acc. | Sensitivity | Specificity | F1 | ROC AUC | PR AUC | CM (TN/FP/FN/TP) |
|---|---|---|---|---|---|---|---|---|
| Logistic regression (selected) | 0.882 | 0.876 | 0.885 | 0.867 | 0.923 | 0.922 | 0.978 | 13 / 2 / 7 / 54 |
| Histogram gradient boosting | 0.882 | 0.826 | 0.918 | 0.733 | 0.926 | 0.923 | 0.980 | 11 / 4 / 5 / 56 |

The deployed classifier is the logistic regression refit on all 76 subjects.

### 1.6 Explainability
- **Group ablation (primary):** for each of the five groups, replace that group's features with the training-mean profile and measure the probability change, `prob_delta = p(full) - p(group ablated)`. Positive values push toward the Parkinsonian pattern. Results are shown in probability points (for example, `Pressure: -82.9 pts`) and sorted by absolute effect.
- **Exact log-odds (technical view):** for logistic regression, each group's log-odds contribution is the sum of `coefficient x z-score` over its features. The neutral-profile probability is `p(training means)` (about 48.3% for this model) and is shown alongside the threshold of 0.5.
- **Per-feature readout:** each feature's value is placed against parked p10-p90, control p10-p90 and median reference distributions computed from the training table (`reference.json`); percentile context is returned per request for every finite feature.
- **Global importance:** standardised logistic coefficients plus permutation importance (AUC drop, 5 repeats, 5-fold grouped by subject) computed during training (`feature_importance.json`).

---

## 2. EEG Biomarker Lab

### 2.1 Dataset
Nasrabadi, Allahverdy, Samavati & Mohammadi (2020), *EEG data for ADHD / Control children*, IEEE DataPort, DOI 10.21227/rzfh-zn36; CC BY 4.0. Kaggle mirror: `danizo/eeg-dataset-for-adhd` (`adhdata.csv`).

- 121 children aged 7-12: 61 with ADHD, 60 controls.
- 19 channels in the 10-20 system (Fz, Cz, Pz, C3, T3, C4, T4, Fp1, Fp2, F3, F4, F7, F8, P3, P4, T5, T6, O1, O2), sampled at 128 Hz, recorded during a visual attention task (counting cartoon characters).
- The CSV has 2,166,383 rows. Rows are grouped by subject `ID` with time order preserved. Channel aliases T7/T8/P7/P8 are mapped to T3/T4/T5/T6 by the loader.

### 2.2 Signal pipeline
1. Group rows by subject `ID` (2,166,383 rows across 121 subjects).
2. Epoch into 2-second windows (256 samples) with 50% overlap (1-second step).
3. Per-epoch Welch PSD per channel: `nperseg` = min(epoch length, 1 s = 128 samples), 50% overlap.
4. Band power by trapezoidal integration over delta 1-4 Hz, theta 4-8 Hz, alpha 8-13 Hz, beta 13-30 Hz, gamma 30-45 Hz; relative power is divided by total power over 1-45 Hz per channel.
5. Regional relative power: mean across the channels of each region. Frontal: 7 channels (Fp1, Fp2, F3, F4, F7, F8, Fz); central: 3 (C3, C4, Cz); temporal: 4 (T3, T4, T5, T6); parietal: 3 (P3, P4, Pz); occipital: 2 (O1, O2).
6. Subject aggregation: median across epochs for every feature, except variability features, which are the standard deviation across epochs.
7. Demo displays: the waveform card shows the first 10 s of the recording decimated to 64 Hz; scoring always uses the full recording at 128 Hz. Per-channel band powers for the scalp map are the mean across epochs of per-channel relative band power.

### 2.3 Feature set: 45 features in 5 families

| Family | Count | Features |
|---|---|---|
| Band power (`band_power`) | 25 | Relative power for 5 bands x 5 regions (`rel_<band>_<region>`) |
| Absolute power (`absolute_power`) | 5 | Global mean absolute band power per band (`abs_<band>_global`) |
| Classical markers (`biomarkers`) | 6 | Theta/beta ratio, frontal and global (ratios of mean absolute power); frontal alpha asymmetry `ln(alpha F4) - ln(alpha F3)`; theta, alpha and beta asymmetry = mean of `(R - L) / (R + L)` over five homologous pairs (F3-F4, F7-F8, C3-C4, T3-T4, P3-P4) |
| Spectral entropy (`entropy`) | 5 | Normalised spectral entropy per region over 1-45 Hz (Shannon entropy divided by log number of bins) |
| Epoch variability (`variability`) | 4 | Across-epoch standard deviation of global theta/beta ratio, frontal alpha asymmetry, frontal relative alpha, frontal relative theta |

**Excluded:** recording length (`n_epochs`, `duration_s`). See Section 2.6.

### 2.4 Models and validation
Same protocol as the Spiral Lab: LOSO by subject (121 folds), median imputation and standardisation inside each fold.

- **Logistic regression** (L2, C = 0.3, `class_weight="balanced"`, `max_iter=5000`, seed 42). Selected model.
- **Histogram gradient boosting** (max depth 3, learning rate 0.05, 300 iterations, `class_weight="balanced"`, seed 42).

| Model | Accuracy | Balanced acc. | Sensitivity | Specificity | F1 | ROC AUC | PR AUC | CM (TN/FP/FN/TP) |
|---|---|---|---|---|---|---|---|---|
| Logistic regression (selected) | 0.678 | 0.678 | 0.689 | 0.667 | 0.683 | 0.681 | 0.667 | 40 / 20 / 19 / 42 |
| Histogram gradient boosting | 0.628 | 0.628 | 0.639 | 0.617 | 0.634 | 0.678 | 0.655 | 37 / 23 / 22 / 39 |

ROC AUC 0.681 is modest and is presented as such throughout the app. It is the honest cross-subject result on this cohort once epoch leakage and the recording-length shortcut are removed; it is not a clinical performance claim.

### 2.5 Explainability
- **Group ablation (primary):** identical to the Spiral Lab. Each of the five families is replaced with its training-mean profile and the probability change is reported in probability points. Example (subject `v31p`): spectral entropy +23.5 pts, epoch variability +7.8, classical markers +2.2, relative band power -2.2, absolute power +1.0.
- **Exact log-odds (technical view):** sum of `coefficient x z-score` per family, with the neutral-profile probability (48.3%). Top standardised coefficients in the final model (fit on all 121 subjects; positive pushes toward the ADHD pattern): alpha asymmetry -0.698, spectral entropy temporal +0.556, relative alpha frontal -0.550, spectral entropy central +0.495, relative alpha occipital +0.489, theta asymmetry +0.480, spectral entropy parietal +0.455, theta variability +0.439, relative gamma occipital -0.388, relative alpha temporal +0.366.
- **Per-feature readout:** 15 of the 45 features (three per family) are displayed with the recording's value and the ADHD and control p10, median and p90 from the training table, read live from `/api/eeg/model-card` and `/api/eeg/analyze` reference context. All 45 features enter the score.
- **Scalp map:** the 19-electrode relative band power for the selected band (delta, theta, alpha, beta, gamma) is interpolated onto a 30 x 30 scalp grid with inverse-distance weighting, clipped to the head, and drawn with electrode markers and a min-max percent legend. Values are relative band power per electrode in percent.
- **Global importance:** standardised logistic coefficients served in `/api/eeg/model-card`.

### 2.6 Recording-length confound

The length of each recording was set by the child's pace on the visual-attention task, not by the child's diagnosis. An internal audit checked whether a model could exploit that timing:

- Recording duration differs by cohort: control mean 124.9 s (median 122.1), ADHD mean 154.6 s (median 143.7). Mann-Whitney U p = 0.0031. Mean epoch counts: 123.4 (control) vs 153.2 (ADHD).
- Using the identical logistic-regression LOSO pipeline:

| Feature set | ROC AUC | Balanced accuracy |
|---|---|---|
| 45 physiological features (deployed) | 0.681 | 0.678 |
| 45 physiological + `n_epochs` + `duration_s` (47) | 0.772 | 0.710 |
| 2 recording-length features only | 0.648 | 0.629 |

Two acquisition-timing features alone reach AUC 0.648 and adding them lifts the full model by about 0.09 AUC. That is a confound, not a biomarker: a model using it would be reading the recording session, not the brain. Both features are therefore excluded from the deployed model. The exclusion is exposed in `/api/eeg/model-card` (`excluded_features`), the home page Method rows, the EEG lab notes and the live readout caption.

Reproduce the audit from the repository root with `python -m ml.src.audit_length_confound` (requires the trained feature table and `data/raw/adhdata.csv`).

### 2.7 Bundled demo subjects

The four EEG demo subjects are real recordings from the cohort, chosen because their held-out (out-of-fold) LOSO predictions were confidently correct. The probabilities shown in the app are from the deployed model trained on all 121 subjects.

| Key | Subject | Cohort | Duration | Deployed probability | Held-out (OOF) probability |
|---|---|---|---|---|---|
| `adhd_0` | `v31p` | ADHD | 91.2 s | 0.963 | 0.960 |
| `adhd_1` | `v179` | ADHD | 99.0 s | 0.953 | 0.950 |
| `control_0` | `v109` | Control | 125.3 s | 0.002 | 0.003 |
| `control_1` | `v110` | Control | 129.3 s | 0.004 | 0.004 |

The app samples uniformly between the two recordings for a chosen label. These subjects are illustrative examples, not a performance estimate; the LOSO metrics in Section 2.4 are the estimate.

The Spiral Lab demo samples are pre-baked from every UCI recording that has a usable Static Spiral Test (61 Parkinson's, 15 control) and drawn uniformly at random. Because they are random, a Parkinson's sample can score low. That is a true model miss, not an error, and is left visible.

---

## 3. Ethics and limitations

- **Not a medical device.** Every output is labelled a research screening aid, not a diagnosis, and no output should guide care or replace a clinician.
- **No user data stored.** The drawn spiral is sent to the inference API for scoring and is not persisted. The EEG lab replays bundled cohort recordings by subject ID and accepts no arbitrary upload. Nothing is written to disk by either analysis route.
- **Small, single-cohort data.** Spiral: 76 subjects from one tablet study (61 Parkinson's, 15 control); EEG: 121 children from one cohort. Neither model has external validation.
- **EEG performance is modest.** ROC AUC 0.681 and balanced accuracy 67.8% mean roughly two to three errors in ten decisions; the app states this plainly.
- **Confound removed, not solved.** Excluding recording length makes the EEG score more physiological, but single-cohort cross-subject ADHD classification remains hard.
- **Population limits.** Children aged 7-12 only for EEG; ADHD medication status, comorbidity and symptom severity are not modelled. Parkinson's severity and medication state are not stratified; the control group is small (n = 15).
- **Hardware drift.** The Spiral Lab accepts browser-drawn strokes, while the training data comes from a digitising tablet; cross-device drift is unmeasured, and mouse or touch input has its pressure group neutralised.
- **Attribution is local and associational.** Group ablation shows how the model's output responds to replacing a group with cohort-mean values. It is not a causal claim about any individual.

---

## 4. Reproducibility

- Dependencies: `requirements.txt` (fastapi, uvicorn, numpy, pandas, scipy, scikit-learn, joblib). Feature extraction uses `scipy.signal.welch`; MNE is not required.
- Data: see `data/README.md`. Raw data are gitignored; the small processed feature tables, trained artifacts and demo samples are committed so the API runs without retraining.
- Training commands (from the repository root, Python 3.11):
  - `python -m ml.src.train_parkinson`
  - `python -m ml.src.train_eeg`
- Confound audit (requires the trained EEG feature table and raw CSV):
  - `python -m ml.src.audit_length_confound` reproduces the duration statistics and the 0.681 / 0.772 / 0.648 AUC comparison in Section 2.6.
- Deterministic seed 42 for model fitting, data order and permutation importance.
- Artifacts written:
  - `backend/app/models/parkinson/{model.joblib,metrics.json,feature_importance.json,reference.json,samples.json}`
  - `backend/app/models/eeg/{model.joblib,metrics.json,coefficients.json,samples.json}`
  - `data/processed/{parkinson_features.csv,eeg_features.csv}`
- The backend loads these artifacts at import time (`backend/app/main.py`). All numbers in the UI come from these artifacts or the live analysis endpoints; none are hard-coded into the model cards.
