# NeuroLens frontend

React 19 + TypeScript + Vite + Tailwind CSS 4 single-page app for NeuroLens. See the
[root README](../README.md) for the full project, data and backend setup.

```
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # type-check (tsc -b) + production bundle in dist/
npm run lint     # oxlint
npm run preview  # serve the production build
```

The app talks to the FastAPI backend at `VITE_API_URL` (default `http://127.0.0.1:8000`).
Routes use hash navigation: `#/` home, `#/spiral` Spiral Motor Lab, `#/eeg` EEG Biomarker Lab.
