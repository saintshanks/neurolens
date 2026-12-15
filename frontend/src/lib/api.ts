export type TracePoint = {
  x: number
  y: number
  t: number
  pressure?: number | null
}

export type FeatureGroup = 'tremor' | 'kinematics' | 'spatial' | 'pressure' | 'pauses'

export type AttributionItem = {
  group: FeatureGroup
  prob_delta: number
  log_odds: number | null
  measured: boolean
}

export type RefContext = {
  value: number
  pd_median: number
  control_median: number
  pd_p10: number
  pd_p90: number
  control_p10: number
  control_p90: number
}

export type Signals = {
  velocity: { t: number; v: number }[]
  spectrum: { hz: number; power: number }[]
}

export type AnalyzeResult = {
  probability: number
  label: string
  threshold: number
  features: Record<string, number | null>
  attribution: AttributionItem[]
  signals: Signals
  reference_context: Record<string, RefContext>
  model_name: string
  pressure_measured: boolean
  measured_groups: FeatureGroup[]
  neutral_probability: number
}

export type SpiralSample = {
  subject_id: string
  label: 'pd' | 'control'
  points: TracePoint[]
}

export type Metrics = {
  n_subjects: number
  n_pd: number
  n_control: number
  accuracy: number
  balanced_accuracy: number
  sensitivity: number
  specificity: number
  f1: number
  roc_auc: number
  pr_auc: number
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number }
}

export type Importance = {
  model: string
  logistic_coefficients: Record<string, number>
  permutation_importance: Record<string, number>
  feature_groups: Record<FeatureGroup, string[]>
}

export type ModelCard = {
  model_name: string
  metrics: Record<string, Metrics>
  feature_groups: Record<FeatureGroup, string[]>
  feature_names: string[]
  n_features: number
  dataset: {
    name: string
    subjects: number
    task: string
    license: string
    citation: string
  }
  validation: string
  disclaimer: string
  importance: Importance
}

export type EegBand = 'delta' | 'theta' | 'alpha' | 'beta' | 'gamma'

export type EegFeatureGroup =
  | 'band_power'
  | 'absolute_power'
  | 'biomarkers'
  | 'entropy'
  | 'variability'

export type EegAttributionItem = {
  group: EegFeatureGroup
  prob_delta: number
  log_odds: number | null
  measured: boolean
}

export type EegRefContext = {
  value: number
  adhd_median: number
  control_median: number
  adhd_p10: number
  adhd_p90: number
  control_p10: number
  control_p90: number
}

export type EegSample = {
  subject_id: string
  label: 'adhd' | 'control'
  duration_s: number
  trace: number[][]
  channels: string[]
  band_powers: Record<EegBand, number[]>
  features: Record<string, number>
  sampling_hz: number
  display_hz: number
}

export type EegAnalyzeResult = {
  subject_id: string
  cohort_label: 'adhd' | 'control'
  probability: number
  label: string
  threshold: number
  features: Record<string, number | null>
  attribution: EegAttributionItem[]
  reference_context: Record<string, EegRefContext>
  model_name: string
  measured_groups: EegFeatureGroup[]
  neutral_probability: number
}

export type EegMetrics = {
  n_subjects: number
  n_adhd: number
  n_control: number
  accuracy: number
  balanced_accuracy: number
  sensitivity: number
  specificity: number
  f1: number
  roc_auc: number
  pr_auc: number
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number }
}

export type EegModelCard = {
  model_name: string
  metrics: Record<string, EegMetrics>
  feature_groups: Record<EegFeatureGroup, string[]>
  feature_names: string[]
  n_features: number
  dataset: {
    name: string
    subjects: number
    adhd: number
    control: number
    task: string
    license: string
    citation: string
  }
  validation: string
  importance: {
    logistic_coefficients: Record<string, number>
    biomarker_meta: Record<
      string,
      { label?: string; direction?: string; note?: string }
    >
  }
  excluded_features: { features: string[]; reason: string }
  disclaimer: string
}

export type Health = {
  status: string
  parkinson_model: boolean
  eeg_model?: boolean
  model_name: string | null
  eeg_model_name?: string | null
}

const BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:8000'

const LOCAL_API = BASE.includes('127.0.0.1') || BASE.includes('localhost')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
      signal: init?.signal ?? AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error(
      LOCAL_API
        ? 'The analysis API is unreachable. Start the backend on port 8000, then retry.'
        : 'The analysis API is unreachable. Please try again in a moment.',
    )
  }

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`
    try {
      const body = (await response.json()) as { detail?: unknown }
      if (typeof body.detail === 'string') detail = body.detail
    } catch {
      // keep the status line
    }
    throw new Error(detail)
  }

  return (await response.json()) as T
}

export const api = {
  health: () => request<Health>('/api/health'),
  modelCard: () => request<ModelCard>('/api/parkinson/model-card'),
  sample: (label: 'pd' | 'control') =>
    request<SpiralSample>(`/api/spiral/sample?label=${label}`),
  analyze: (points: TracePoint[], pressureAvailable: boolean) =>
    request<AnalyzeResult>('/api/spiral/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        test_id: 0,
        pressure_available: pressureAvailable,
        points: points.map((p) => ({
          x: p.x,
          y: p.y,
          t: p.t,
          pressure: p.pressure ?? null,
        })),
      }),
    }),
  eegModelCard: () => request<EegModelCard>('/api/eeg/model-card'),
  eegSample: (label: 'adhd' | 'control') =>
    request<EegSample>(`/api/eeg/sample?label=${label}`),
  eegAnalyze: (subjectId: string) =>
    request<EegAnalyzeResult>('/api/eeg/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject_id: subjectId }),
    }),
}
