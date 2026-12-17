# Devpost Submission: NeuroLens

> **Status:** Final, ready to submit. All links below are live; the captioned demo video is committed at `docs/NeuroLens-demo.mp4`.

## Project title
**NeuroLens**

## Tagline
An explainable, multimodal neurological screening lab that turns pen strokes and brainwaves into transparent, biomarker-level evidence.

## Inspiration
Neurological and neurodevelopmental conditions such as Parkinson's disease and ADHD are often identified late, especially where specialists are scarce. Meanwhile a wave of "AI screening" demos promises answers from a single signal, then shows a number and nothing else: neither the person using it nor the clinician receiving it can see what the model measured or why it decided. We wanted to build the opposite. NeuroLens is a screening lab where every prediction decomposes into named, literature-grounded neurophysiological constructs, validation is subject-held-out, and the model's limits sit on screen next to its result.

## What it does
NeuroLens is a single web app with two working labs and a shared honesty layer.

**Spiral Motor Lab.** Draw a three-turn spiral with a mouse, finger or pen, or load a real recording from the UCI Parkinson's spiral dataset. The API extracts 32 features in five groups (tremor 4-6 Hz power, kinematics and jerk, spatial deviation from the intended spiral, pen pressure, pauses) and a logistic-regression model returns a probability and a pattern label. Below it, group-ablation bars show how many probability points each feature group contributed and in which direction. Signal checks display the speed trace and tremor-band spectrum; a feature readout places each measurement against the Parkinson's and control percentile bands. A mouse cannot measure pen pressure, so for non-pen input the pressure group is neutralised and the interface says so instead of inventing a value.

**EEG Biomarker Lab.** Load a real 19-channel recording from an open cohort of 121 children (61 ADHD, 60 control). The recording view shows the first 10 seconds of any electrode, an interpolated topographic scalp map for each frequency band (delta through gamma), and the global band profile. Analyzing scores the full recording over 45 physiological features in five families (relative band power, absolute power, theta/beta ratio and asymmetries, spectral entropy, epoch variability) and explains the score the same way: ablation bars in probability points, a technical view with exact log-odds, signal checks (global band profile, frontal versus occipital), and a 15-of-45 feature readout with ADHD and control percentile bands. A recording-length confound we found and removed is disclosed in the lab and in the model card.

**Shared layer.** Model cards are served live from the API (metrics, confusion matrices, dataset metadata, exclusions). Every screen frames the output as a research screening aid, not a diagnosis.

## Neuroscience and AI integration
The connection runs in both directions.

- **Neuroscience to AI.** Features are not raw waveforms handed to an opaque model. Each one encodes a mechanistic hypothesis: parkinsonian tremor as a 4-6 Hz basal-ganglia oscillation leaking into voluntary movement; bradykinesia and hypokinesia in speed and jerk; the theta/beta ratio as the most replicated ADHD EEG marker; frontal alpha asymmetry as an approach-withdrawal index; spectral entropy as signal complexity; across-epoch variability as the temporal stability of each marker. The models learn over biomarkers, so their weights are interpretable by construction.
- **AI back to neuroscience.** Explanations use two currencies. Group ablation answers "how much did this family of markers move the probability?" in probability points. For logistic models, exact additive log-odds (coefficient x z-score) answer "what does the linear model actually add up to?". The neutral-profile probability (what the model would say about a cohort-average person) is shown as the baseline.
- **AI auditing the neuroscience claim.** The EEG audit is our favourite example. Recording length was set by each child's pace on the attention task, and it differs by cohort: control mean 124.9 s versus ADHD 154.6 s (Mann-Whitney p = 0.0031). With the same leave-one-subject-out pipeline, 45 physiological features reached ROC AUC 0.681; adding just `n_epochs` and `duration_s` lifted it to 0.772, and the two length features alone reached 0.648. Two acquisition-timing columns beat the physiological model. We excluded them so the score reflects EEG physiology rather than task duration, and we disclose the exclusion in the API model card, the home Method section and the lab notes. A black box would have shipped the higher number.

## Validation
Both models use leave-one-subject-out (LOSO) validation: every subject is held out once with all of their data, and the full pipeline (median imputation, standardisation, classifier) is fit only on the rest. This removes the epoch-level leakage that inflates many published results on these corpora. Logistic regression was compared with histogram gradient boosting and selected on balanced accuracy in both labs.

| Lab | Model | Subjects | Accuracy | Balanced accuracy | Sensitivity | Specificity | ROC AUC | PR AUC |
|---|---|---|---|---|---|---|---|---|
| Spiral Motor | Logistic regression | 76 (61 Parkinson's, 15 control) | 0.882 | 0.876 | 0.885 | 0.867 | 0.922 | 0.978 |
| EEG Biomarker | Logistic regression | 121 (61 ADHD, 60 control) | 0.678 | 0.678 | 0.689 | 0.667 | 0.681 | 0.667 |

Confusion matrices: Spiral TN 13 / FP 2 / FN 7 / TP 54; EEG TN 40 / FP 20 / FN 19 / TP 42. The EEG result is modest and is shown as 0.681 AUC everywhere in the app. It is the honest cross-subject number on this cohort once epoch leakage and the recording-length shortcut are removed, not a clinical claim.

## How we built it
- **Data and ML:** Python 3.11, pandas, NumPy, SciPy and scikit-learn. Feature extraction uses `scipy.signal.welch`; training scripts run LOSO and export joblib pipelines plus JSON artifacts (`metrics.json`, coefficients, reference percentiles, demo samples). The recording-length audit is a committed script (`ml/src/audit_length_confound.py`) that reproduces the duration statistics and the 0.681 / 0.772 / 0.648 AUC comparison.
- **API:** FastAPI + Uvicorn with endpoints for spiral analysis, EEG analysis, model cards, samples and reference distributions. The API loads artifacts at startup and serves model-card numbers live, so the UI cannot drift from the trained models.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, Recharts and Motion, with custom SVG and Canvas work: a pointer-event spiral canvas with pressure capture, an inverse-distance-weighted scalp map over the 19-electrode 10-20 layout, percentile-band readouts, and a custom dark instrument design (near-black surfaces, one burnt-orange accent, Space Grotesk and JetBrains Mono). Layout verified at 1440 x 900 and 390 x 844.
- **Privacy:** the drawn spiral is scored in memory and not stored; the EEG lab replays bundled cohort recordings by subject ID and accepts no arbitrary upload.

## Challenges we ran into
- **Leakage in EEG data.** Epochs from the same child look alike, so epoch-level splits inflate accuracy. We grouped every epoch by subject and validated at the subject level only.
- **The recording-length confound.** Discovering that task duration alone predicts the label was a setback and then the most important finding of the project. Removing the two length features costs about 0.09 AUC, which is exactly the point.
- **Pressure on a mouse.** A pointer without a pressure sensor reports a constant, which would fabricate evidence. We neutralise the pressure group and disclose it in the response and the UI.
- **Making an interpolated scalp map without heavy libraries.** A small inverse-distance-weighting field over the 10-20 electrode coordinates, clipped to a circular head outline, was enough and keeps the bundle small.
- **Explaining nonlinear models honestly.** Gradient boosting was benchmarked but logistic regression won on balanced accuracy in both labs, which also gives exact additive log-odds instead of post-hoc approximations. Ablation attribution works for either model.

## Potential impact
- **Access:** the Spiral Lab needs only a browser and a mouse or touchscreen. If a motor-screening signal can be extracted from a drawing, it could one day help flag who should see a specialist where specialists are scarce.
- **Transparency:** every result shows its evidence. That is useful for builders of medical AI who need to audit what a model latches onto, as the recording-length audit shows.
- **Education:** each analysis explains the neuroscience behind its features, turning a screening tool into a learning instrument for students and patients.
- **Research reproducibility:** data acquisition notes, feature definitions, validation protocol and training scripts are documented so others can reproduce or challenge the numbers.

## Limitations
NeuroLens is a research and educational prototype, not a medical device, and no output should guide care. Both datasets are small and single-cohort (76 spiral subjects from one tablet study; 121 children aged 7-12 from one EEG cohort), and neither model has external validation. EEG performance is modest (AUC 0.681, balanced accuracy 67.8%). ADHD medication status, comorbidity and symptom severity are not modelled, and Parkinson's severity is not stratified. The browser spiral uses different hardware from the training tablet, so cross-device drift is unmeasured, and mouse input has pressure neutralised. The EEG lab replays bundled recordings and does not yet accept arbitrary EEG uploads. Attribution is local and associational, not causal.

## What's next
Arbitrary EEG upload with a proper reader and artifact-aware preprocessing; external validation on independent cohorts; prospective testing of browser-drawn spirals against tablet recordings and a pen-enabled device; larger and more diverse samples; clinician feedback loops; on-device inference for privacy.

## Built with
Python, scikit-learn, NumPy, SciPy, pandas, joblib, FastAPI, Uvicorn, React, TypeScript, Vite, Tailwind CSS, Recharts, Motion, Lucide, HTML Canvas and SVG.

## Supporting materials
Screenshots of the home page, both labs, the attribution and signal-check views, the Method section and a 390 px mobile layout are in `docs/screenshots/` in the repository. Full feature definitions, equations and the confound audit are in `docs/METHODOLOGY.md`. An 83-second captioned product walkthrough is at `docs/NeuroLens-demo.mp4`.

## Links
- GitHub repository: https://github.com/saintshanks/neurolens
- Live demo: https://neurolens-livid.vercel.app
- Demo video: https://github.com/saintshanks/neurolens/blob/master/docs/NeuroLens-demo.mp4

## Try it
The repository README covers local setup in five commands: install dependencies, place the two open datasets in `data/raw/`, run the two training scripts, start the FastAPI server, run `npm run dev`. Trained model artifacts and processed feature tables are committed so the app runs without retraining; raw datasets are not committed. The training scripts rebuild every artifact from the public sources.
