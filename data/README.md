# Data acquisition

Source datasets are not committed to this repository (see `.gitignore`). Place them in `data/raw/` as described below. Training scripts write derived tables to `data/processed/` and model artifacts to `backend/app/models/`. Those small derived outputs are committed, so the API and app run without downloading the raw sources; the raw data below are only needed to rebuild them.

```
data/
├── raw/
│   ├── parkinsons_uci/       # UCI spiral drawings (extracted archive)
│   └── adhdata.csv           # ADHD EEG cohort CSV (267 MB)
└── processed/                # parkinson_features.csv, eeg_features.csv (generated)
```

## 1. Parkinson's spiral drawings (UCI)

Download the archive from:

```
https://archive.ics.uci.edu/static/public/395/parkinson+disease+spiral+drawings+using+digitized+graphics+tablet.zip
```

Extract it into `data/raw/parkinsons_uci/` so the folder contains:

```
parkinsons_uci/
├── hw_dataset/
├── hw_drawings/
├── new_dataset/
└── readme.txt
```

Contents: digitized pen trajectories (`x; y; z; pressure; angle; time_ms; testid`) for
Parkinson's patients and healthy controls, across Static Spiral, Dynamic Spiral and Stability
tests. The archive holds 77 subjects (62 Parkinson's, 15 control). `ml/src/parkinson.py`
reads the Static Spiral Test (`testid == 0`); 76 subjects have one (61 Parkinson's, 15 control).
One Parkinson's recording contains only a Stability Test and is excluded by the feature build.

Training `python -m ml.src.train_parkinson` writes `data/processed/parkinson_features.csv`
and `backend/app/models/parkinson/` artifacts, including `samples.json`: downsampled
traces for all 76 subjects with a usable Static Spiral Test, served by `/api/spiral/sample`.

License: CC BY 4.0. Citation: Isenkul, Sakar & Kursun (2013), UCI ML Repository,
DOI 10.24432/C5Q01S.

## 2. ADHD EEG (Nasrabadi et al., 2020)

The training script `ml/src/train_eeg.py` reads a single CSV at `data/raw/adhdata.csv`.

**Option A: Kaggle mirror (single CSV, free account).**
1. Sign in at https://www.kaggle.com
2. Open https://www.kaggle.com/datasets/danizo/eeg-dataset-for-adhd
3. Download and extract to get `adhdata.csv` (about 267 MB), place it at `data/raw/adhdata.csv`.
   With the Kaggle CLI: `kaggle datasets download -d danizo/eeg-dataset-for-adhd` then unzip.

Columns: `Fz, Cz, Pz, C3, T3, C4, T4, Fp1, Fp2, F3, F4, F7, F8, P3, P4, T5, T6, O1, O2, Class, ID`
for 19 EEG channels at 128 Hz; `Class` is ADHD or Control; `ID` is the subject.
The CSV has 2,166,383 rows covering 121 subjects (61 ADHD, 60 control).
Channel-name aliases (T7/T8/P7/P8 for T3/T4/T5/T6) are normalised by the loader.

Training `python -m ml.src.train_eeg` writes `data/processed/eeg_features.csv` (121 rows,
45 features plus `subject_id` and `label`) and `backend/app/models/eeg/` artifacts, including
`samples.json` with the four bundled demo subjects (`v31p`, `v179`, `v109`, `v110`).

**Option B: IEEE DataPort (original `.mat` files).**
1. Create a free IEEE account at https://ieee-dataport.org
2. Open https://ieee-dataport.org/open-access/eeg-data-adhd-control-children
3. Download `ADHD_part1/2` and `Control_part1/2` into `data/raw/adhd_ieee/`.

No script in this repository consumes the `.mat` files directly; the CSV mirror is the path
used by `ml/src/train_eeg.py`.

License: CC BY 4.0. Citation: Nasrabadi, Allahverdy, Samavati & Mohammadi (2020),
IEEE DataPort, DOI 10.21227/rzfh-zn36.

## 3. Notes

- `data/raw/` is gitignored apart from `.gitkeep` files. The derived files in
  `data/processed/` and `backend/app/models/` are committed; re-run
  `python -m ml.src.train_parkinson` and `python -m ml.src.train_eeg` from the
  repository root after placing the raw data to regenerate them.
- The EEG feature build takes a few minutes (2-second epochs, Welch PSD on 19 channels,
  121 subjects). The Parkinson's build takes seconds.
- The backend serves the EEG lab from the bundled cohort recordings by subject ID. No
  arbitrary EEG upload is accepted in the current version, and no user input is stored.
