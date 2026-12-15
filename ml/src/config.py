"""NeuroLens configuration."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_RAW = ROOT / "data" / "raw"
DATA_PROCESSED = ROOT / "data" / "processed"
MODELS_DIR = ROOT / "backend" / "app" / "models"

PARKINSON_RAW = DATA_RAW / "parkinsons_uci"
PARKINSON_MODEL_DIR = MODELS_DIR / "parkinson"

# UCI trajectory columns (official spec):
# x; y; z; pressure; angle; time_ms; testid
TRAJECTORY_COLUMNS = ["x", "y", "z", "pressure", "angle", "time_ms", "testid"]

# Test IDs
STATIC_SPIRAL = 0
DYNAMIC_SPIRAL = 1
STABILITY = 2

# Signal processing
RESAMPLE_HZ = 50.0
PAUSE_THRESHOLD_MS = 300.0
TREMOR_BAND = (3.0, 7.0)      # parkinsonian rest tremor band (Hz)
TREMOR_CORE_BAND = (4.0, 6.0)
VELOCITY_BAND = (0.5, 15.0)

RANDOM_STATE = 42
