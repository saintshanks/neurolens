# NeuroLens: Execution Plan (Dec 15 to Dec 27, 2026)

> **Status: superseded.** This is the day-1 execution plan, kept for history. Several details changed during the build: the palette is now a single burnt-orange accent on near-black, the EEG lab replays real cohort recordings rather than accepting uploads, and feature extraction uses SciPy Welch PSD rather than MNE. See `docs/METHODOLOGY.md` and the repository `README.md` for what was actually built and validated.

## Strategic context

**Hackathon judging criteria (verified):**
1. Creativity & Innovation
2. Neuroscience & AI Integration
3. Potential Impact
4. Presentation & Clarity

**Differentiator:** Most submissions are black-box screening apps with inflated accuracy claims.
NeuroLens wins by being *explainable and scientifically honest*: every prediction decomposes into
named neurophysiological biomarkers, validated at subject level (no data leakage), with limitations stated openly.

## Product definition

**NeuroLens — an explainable, multimodal neurological screening lab.**

### Module A — Spiral Motor Lab (primary demo)
- User draws an Archimedean spiral on a canvas (mouse/touch/stylus).
- Browser captures (x, y, t) at pointer-event resolution.
- Backend extracts kinematic + tremor features:
  - **Kinematics:** mean/median velocity, velocity variance, path efficiency (drawn length / ideal length), drawing duration, pauses, acceleration profile, jerk (smoothness).
  - **Tremor:** spectral power of the velocity signal in 3–7 Hz (parkinsonian tremor band), dominant frequency, spectral entropy, amplitude of oscillation around the reference spiral.
  - **Spatial:** radial error vs. ideal Archimedean spiral, curvature irregularity, micrographia proxy.
- Classifier trained on UCI digitized spiral data (subject-level cross-validation).
- Output: probability + per-feature attribution ("velocity variance contributed +0.18 toward PD pattern")
  + live signal plots (velocity trace, tremor spectrum) + comparison against cohort distributions.

### Module B — EEG Biomarker Lab
- Upload EDF/CSV (or load a bundled sample subject).
- Pipeline: bandpass 0.5–45 Hz → artifact-aware epoching → Welch PSD → band powers
  (delta 1–4, theta 4–8, alpha 8–13, beta 13–30, gamma 30–45) → derived biomarkers:
  theta/beta ratio (TBR), frontal alpha asymmetry (FAA), spectral entropy, interhemispheric theta asymmetry.
- Classifier: gradient-boosted trees / logistic regression on biomarker features (subject-level CV).
- Output: probability + biomarker cards with reference ranges + channel-level importance
  + topographic head map (19-electrode 10–20 layout, interpolated scalp plot).

### Shared experience
- "Patient mode" (guided test) and "Clinician mode" (raw signal inspection, cohort comparison).
- Every result page includes: model card (dataset, validation protocol, accuracy, limitations), and a
  "This is a screening aid, not a diagnosis" disclaimer.
- Design language: dark neuro-lab aesthetic, electric cyan/violet accents, glowing EEG traces,
  precision-instrument typography, purposeful motion.

## Architecture

```
React SPA (Vite + TS + Tailwind)
   │  canvas capture / file upload
   ▼
FastAPI inference service
   ├── /api/spiral/analyze   → kinematic feature extraction → model → attribution
   ├── /api/eeg/analyze      → MNE pipeline → biomarker extraction → model → attribution
   └── /api/health, /api/samples
   ▼
artifacts: joblib models, feature scalers, reference distributions (JSON)
```

- Frontend deployed to Vercel; backend to Render (or run locally for the demo video).
- No user data persisted; uploads processed in memory.

## Model specifications

### Spiral classifier
- Data: UCI 77 subjects × 3 tests. Parse `.txt` trajectories; filter to spiral tests; resample to fixed length.
- Features: ~30 engineered kinematic/tremor features per trial; subject-level aggregation.
- Models: logistic regression (interpretable baseline) + gradient boosting (XGBoost/LightGBM or sklearn HistGradientBoosting).
- Validation: **leave-one-subject-out** (critical — avoid trial leakage). Report accuracy, sensitivity, specificity, AUC.
- Explainability: coefficients / SHAP values per feature.

### EEG classifier
- Data: Nasrabadi 121 subjects (61 ADHD / 60 control), 19ch @ 128 Hz.
- Epoching: 2-second windows with 50% overlap; per-epoch band powers; subject-level mean/std aggregation.
- Models: logistic regression on biomarkers + HistGradientBoosting; compare.
- Validation: **leave-one-subject-out** / stratified group K-fold by subject ID.
- Explainability: model coefficients + permutation importance; topographic channel maps.

## 12-day timeline

| Day | Date | Deliverable |
|---|---|---|
| 1 | Dec 15 | Scaffold, datasets, EDA, feature extraction prototype |
| 2 | Dec 16 | Spiral features finalized; baseline model trained + validated |
| 3 | Dec 17 | Spiral model tuned; artifact export; backend API skeleton |
| 4 | Dec 18 | EEG pipeline (once data arrives); baseline model |
| 5 | Dec 19 | EEG model validated; both APIs complete |
| 6–7 | Dec 20–21 | Frontend shell, design system, Spiral Motor Lab UI |
| 8 | Dec 22 | Spiral results view + visualizations + explanations |
| 9 | Dec 23 | EEG Biomarker Lab UI + topomaps |
| 10 | Dec 24 | Clinician mode, model cards, polish, responsive pass |
| 11 | Dec 25 | Demo video script + recording; Devpost writeup draft |
| 12 | Dec 26 | Final QA, deploy, submit early (buffer for Dec 27) |

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| ADHD data not obtained | Alzheimer's EEG via public S3 as fallback; EEG module designed data-agnostic |
| Small spiral dataset (77 subjects) | Subject-level CV, honest metrics, feature-based approach (less overfitting than CNN on 102 images) |
| Judge skepticism of screening claims | Explicit model cards, limitations, "screening aid not diagnosis" framing |
| Demo fails live | Recorded video + bundled sample subjects + local fallback |

## Devpost deliverables checklist

- [ ] Project title + tagline
- [ ] Description: inspiration, problem, solution
- [ ] Neuroscience & AI connection section (two-way: biomarkers → features → model; model → attribution → neuroscience)
- [ ] Methodology: datasets, preprocessing, models, validation protocol
- [ ] Potential impact: accessible screening in low-resource settings, transparency in medical AI
- [ ] Supporting materials: architecture diagram, screenshots, topomaps, model cards
- [ ] 2–3 minute demo video
- [ ] GitHub repository link
- [ ] Live app link (if deployed)
