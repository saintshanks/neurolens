# NeuroLens

**An explainable, multimodal neurological screening lab. Built for the NeuroAI Hackathon 2026.**

[Live demo](https://neurolens-livid.vercel.app) &nbsp;·&nbsp; [Demo video](docs/NeuroLens-demo.mp4) &nbsp;·&nbsp; [API](https://neurolens-api-beige.vercel.app) &nbsp;·&nbsp; [GitHub](https://github.com/saintshanks/neurolens)

NeuroLens turns two kinds of biological signal into transparent, biomarker-level evidence instead of a black-box verdict. It pairs real machine learning with real neuroscience, and it is as explicit about what it cannot do as about what it can.

| Lab | Input | What the model reads | Live validation (leave-one-subject-out) |
|---|---|---|---|
| **Spiral Motor Lab** | A spiral drawn in the browser with mouse, touch or pen, or a bundled UCI recording | 32 kinematic, tremor, spatial, pressure and pause features in 5 groups | Logistic regression, 76 subjects (61 Parkinson's, 15 control): ROC AUC 0.922, balanced accuracy 87.6% |
| **EEG Biomarker Lab** | Bundled real recordings from an open cohort of 121 children (no arbitrary upload yet) | 45 physiological features in 5 families: relative band power, absolute power, classical markers, spectral entropy, epoch variability | Logistic regression, 121 children (61 ADHD, 60 control): ROC AUC 0.681, balanced accuracy 67.8% |

**Core principle:** every prediction is explained. The interface shows which feature group moved the probability, in which direction, and by how many probability points, then places each biomarker against its cohort distribution.

---

## Screenshots

| Home | Spiral Motor Lab |
|---|---|
| ![Home page](docs/screenshots/home.png) | ![Spiral Motor Lab with a real UCI sample scored and explained](docs/screenshots/spiral-lab.png) |
| **EEG Biomarker Lab** | **EEG attribution and signal checks** |
| ![EEG Biomarker Lab with a sample recording loaded](docs/screenshots/eeg-lab.png) | ![EEG results with group attribution bars and signal checks](docs/screenshots/eeg-results.png) |

More in [`docs/screenshots/`](docs/screenshots) (method section and mobile layout).

---

## What is live

- **Spiral Motor Lab** (`#/spiral`). Draw a spiral on the canvas or load a real UCI recording. The API extracts 32 features, scores the stroke, and returns a probability, a pattern label, group attribution bars (ablation in probability points), signal checks (speed trace and tremor-band spectrum) and a per-feature readout against cohort percentiles. Input without a pressure sensor (mouse, touch) has its pressure group neutralised and clearly disclosed instead of fed fabricated values.
- **EEG Biomarker Lab** (`#/eeg`). Load a real ADHD or control recording from the open cohort. Inspect the first 10 s of any of the 19 channels, an interpolated scalp map for each frequency band, the global band profile, and the frontal-versus-occipital profile. Score the full recording, then read group attribution (ablation in probability points), exact log-odds in the technical view, a 15-of-45 feature readout with ADHD and control p10-p90 bands, and signal checks. Scoring uses all 45 features; the display selects three per family.
- **Honesty layer.** Model cards are served live from `/api/parkinson/model-card` and `/api/eeg/model-card`. The EEG recording-length confound (see below) is disclosed in the API card, the home Method section and the lab notes. Every view frames outputs as a research screening aid, not a diagnosis.
- **Design.** Near-black surfaces, a single burnt-orange accent (`#e17c4b`), Space Grotesk and JetBrains Mono, responsive from 390 px upward.

---

## Repository layout

```
├── data/                # raw sources (gitignored) + processed feature tables (committed)
├── ml/
│   └── src/             # feature extraction + LOSO training (Parkinson's and EEG)
├── backend/
│   └── app/             # FastAPI inference API (main.py) + committed model artifacts (models/)
├── frontend/            # React 19 + TypeScript + Vite + Tailwind CSS app
├── requirements.txt     # API runtime dependencies (also installed by Vercel)
├── main.py              # Vercel serverless entrypoint (re-exports backend.app.main:app)
├── vercel.json
├── docs/                # methodology, Devpost submission text, initial plan, demo video, screenshots
└── README.md
```

---

## Quick start

Prerequisites: Python 3.11+, Node.js 20+. The trained artifacts, processed feature tables and demo samples are committed, so the app runs without downloading data. To retrain from scratch, also fetch the two source datasets (see [`data/README.md`](data/README.md)).

1. Install Python dependencies:

   ```
   python -m venv .venv
   .venv\Scripts\activate          # Windows PowerShell
   # source .venv/bin/activate     # macOS / Linux
   pip install -r requirements.txt
   ```

2. (Optional, only to regenerate artifacts) Put the datasets in `data/raw/`:

   - `data/raw/parkinsons_uci/` with `hw_dataset/`, `hw_drawings/`, `new_dataset/`, `readme.txt`
   - `data/raw/adhdata.csv` (267 MB)

3. (Optional) Retrain both models. This rewrites processed feature tables in `data/processed/` and artifacts in `backend/app/models/{parkinson,eeg}/`:

   ```
   python -m ml.src.train_parkinson
   python -m ml.src.train_eeg
   ```

   The EEG feature build takes a few minutes on the 2.1M-row CSV. Both scripts run leave-one-subject-out validation and write `metrics.json`, `model.joblib` and supporting files. Deterministic seed: 42.

4. Start the API (from `backend/`):

   ```
   cd backend
   ..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

   `GET /api/health` reports `parkinson_model` and `eeg_model`. If artifacts are absent the API still starts, health flags are false, analysis routes return 503, and the home stat tiles show `--`.

5. Start the frontend:

   ```
   cd frontend
   npm install
   npm run dev
   ```

   Open http://127.0.0.1:5173. The frontend reads `VITE_API_URL` (default `http://127.0.0.1:8000`).

---

## Validation results

Leave-one-subject-out (LOSO): each subject is held out once with all of their data, and the full pipeline (median imputation, standardisation, model) is fit on the rest.

| Lab | Selected model | n (cases / controls) | Accuracy | Balanced accuracy | Sensitivity | Specificity | ROC AUC | PR AUC |
|---|---|---|---|---|---|---|---|---|
| Spiral Motor | Logistic regression (L2, C = 0.5) | 76 (61 / 15) | 0.882 | 0.876 | 0.885 | 0.867 | 0.922 | 0.978 |
| EEG Biomarker | Logistic regression (L2, C = 0.3) | 121 (61 / 60) | 0.678 | 0.678 | 0.689 | 0.667 | 0.681 | 0.667 |

Confusion matrices: Spiral TN 13, FP 2, FN 7, TP 54. EEG TN 40, FP 20, FN 19, TP 42. Histogram gradient boosting was also validated and lost on balanced accuracy in both labs (Spiral: balanced accuracy 82.6%, AUC 0.923; EEG: balanced accuracy 62.8%, AUC 0.678).

### The EEG recording-length confound

Recording length was set by each child's pace in the visual-attention task, and it differs by cohort: control mean 124.9 s (median 122.1), ADHD mean 154.6 s (median 143.7), Mann-Whitney p = 0.0031. In an internal audit using the identical LOSO pipeline:

- 45 physiological features: ROC AUC 0.681 (balanced accuracy 0.678)
- Adding `n_epochs` and `duration_s`: ROC AUC 0.772 (balanced accuracy 0.710)
- The two length features alone: ROC AUC 0.648 (balanced accuracy 0.629)

Two acquisition-timing features beat the physiological model, so they are excluded from the deployed model so the score reflects EEG physiology, not task duration. The exclusion is disclosed in the model card, the home Method section and the lab notes. Reproduce the audit with `python -m ml.src.audit_length_confound`.

---

## Stack

- **ML:** Python 3.11, scikit-learn, NumPy, SciPy, pandas, joblib (Welch PSD via `scipy.signal`; no deep learning, no MNE dependency for inference)
- **Backend:** FastAPI, Uvicorn, Pydantic
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, Recharts, Motion, Lucide, custom SVG/Canvas visualisations
- **Deployment:** Vercel (static frontend + Python serverless API)

---

## Status

- [x] Dataset acquisition + preprocessing (UCI spiral drawings, Nasrabadi ADHD EEG)
- [x] Parkinson's Spiral Lab: 32 features, 5 groups, LOSO validation on 76 subjects
- [x] EEG Biomarker Lab: 45 features, 5 families, LOSO validation on 121 children
- [x] Recording-length confound audit and exclusion
- [x] FastAPI inference API: spiral + EEG analysis, model cards, samples, reference distributions
- [x] Frontend: home, Spiral Motor Lab, EEG Biomarker Lab, model cards, disclaimers, mobile layout
- [x] Public deployment (frontend + API): frontend at https://neurolens-livid.vercel.app, API at https://neurolens-api-beige.vercel.app
- [x] Demo video
- [ ] Devpost submission

---

## Documentation

- [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md): datasets, preprocessing, feature definitions, models, validation, explainability, confound audit, limitations.
- [`docs/DEVPOST.md`](docs/DEVPOST.md): final Devpost submission text (ready to submit).
- [`data/README.md`](data/README.md): how to obtain the datasets.
- [`docs/PLAN.md`](docs/PLAN.md): initial day-1 execution plan (kept for history; superseded by the methodology).

---

*NeuroAI Hackathon 2026. Submission deadline December 27, 2026. NeuroLens is a research and educational prototype, not a medical device.*
