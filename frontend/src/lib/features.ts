import type { FeatureGroup } from './api'

export const GROUP_ORDER: FeatureGroup[] = [
  'tremor',
  'kinematics',
  'spatial',
  'pressure',
  'pauses',
]

export const GROUP_META: Record<
  FeatureGroup,
  { label: string; short: string; blurb: string }
> = {
  tremor: {
    label: 'Tremor',
    short: 'Rhythm',
    blurb: 'Oscillatory power in the speed signal between 3 and 6 Hz.',
  },
  kinematics: {
    label: 'Kinematics',
    short: 'Speed',
    blurb: 'Stroke speed, variability, acceleration, and path efficiency.',
  },
  spatial: {
    label: 'Geometry',
    short: 'Shape',
    blurb: 'How closely the trace follows an Archimedean spiral.',
  },
  pressure: {
    label: 'Pressure',
    short: 'Load',
    blurb: 'Pen load, variation, and moments of lost contact.',
  },
  pauses: {
    label: 'Pauses',
    short: 'Stops',
    blurb: 'Hesitation and stops during the stroke.',
  },
}

type FeatureMeta = {
  label: string
  group: FeatureGroup
  unit?: string
  digits?: number
  scale?: number
}

export const FEATURE_META: Record<string, FeatureMeta> = {
  duration_s: { label: 'Stroke duration', group: 'kinematics', unit: 's', digits: 1 },
  path_length_norm: { label: 'Normalised path length', group: 'kinematics', digits: 2 },
  path_efficiency: { label: 'Path efficiency', group: 'kinematics', digits: 2 },
  speed_mean: { label: 'Mean speed', group: 'kinematics', digits: 3 },
  speed_median: { label: 'Median speed', group: 'kinematics', digits: 3 },
  speed_cv: { label: 'Speed variability', group: 'kinematics', digits: 2 },
  speed_p95: { label: '95th percentile speed', group: 'kinematics', digits: 3 },
  accel_rms: { label: 'Acceleration RMS', group: 'kinematics', digits: 2 },
  jerk_rms: { label: 'Jerk RMS', group: 'kinematics', digits: 1 },
  tremor_rel_power: { label: '3-6 Hz relative power', group: 'tremor', unit: '%', digits: 1, scale: 100 },
  tremor_core_rel_power: { label: '3-5 Hz relative power', group: 'tremor', unit: '%', digits: 1, scale: 100 },
  tremor_dominant_hz: { label: 'Dominant tremor frequency', group: 'tremor', unit: 'Hz', digits: 2 },
  tremor_peak_ratio: { label: 'Tremor peak ratio', group: 'tremor', digits: 2 },
  spectral_entropy: { label: 'Spectral entropy', group: 'tremor', digits: 2 },
  speed_oscillation_rms: { label: 'Speed oscillation RMS', group: 'tremor', digits: 3 },
  radial_error_rms: { label: 'Radial error RMS', group: 'spatial', digits: 3 },
  radial_error_std: { label: 'Radial error deviation', group: 'spatial', digits: 3 },
  radial_residual_ac1: { label: 'Residual autocorrelation', group: 'spatial', digits: 2 },
  radial_fit_r2: { label: 'Spiral fit R2', group: 'spatial', digits: 3 },
  turning_angle_std: { label: 'Turning angle deviation', group: 'spatial', digits: 3 },
  curvature_mean_abs: { label: 'Mean curvature', group: 'spatial', digits: 1 },
  curvature_std: { label: 'Curvature deviation', group: 'spatial', digits: 1 },
  bbox_aspect: { label: 'Bounding box aspect', group: 'spatial', digits: 2 },
  oscillations_per_s: { label: 'Radial oscillations per second', group: 'spatial', digits: 1 },
  pressure_mean: { label: 'Mean pressure', group: 'pressure', unit: '%', digits: 1, scale: 100 },
  pressure_std: { label: 'Pressure deviation', group: 'pressure', unit: '%', digits: 1, scale: 100 },
  pressure_cv: { label: 'Pressure variability', group: 'pressure', digits: 2 },
  pressure_slope: { label: 'Pressure drift', group: 'pressure', digits: 4 },
  pressure_zero_frac: { label: 'Lost contact time', group: 'pressure', unit: '%', digits: 1, scale: 100 },
  pause_count: { label: 'Pause count', group: 'pauses', digits: 0 },
  pause_time_frac: { label: 'Pause time share', group: 'pauses', unit: '%', digits: 1, scale: 100 },
  pause_max_ms: { label: 'Longest pause', group: 'pauses', unit: 'ms', digits: 0 },
}

export const READOUT_FEATURES: Record<FeatureGroup, string[]> = {
  tremor: ['tremor_dominant_hz', 'tremor_core_rel_power'],
  kinematics: ['speed_cv', 'speed_mean'],
  spatial: ['radial_fit_r2', 'oscillations_per_s'],
  pressure: ['pressure_mean', 'pressure_zero_frac'],
  pauses: ['pause_time_frac', 'pause_max_ms'],
}

export function featureLabel(name: string): string {
  return FEATURE_META[name]?.label ?? name.replaceAll('_', ' ')
}

export function featureValue(name: string, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  const meta = FEATURE_META[name]
  const scaled = value * (meta?.scale ?? 1)
  const digits = meta?.digits ?? 2
  const formatted = scaled.toFixed(digits)
  return meta?.unit ? `${formatted} ${meta.unit}` : formatted
}

export function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`
}

export function signedPts(value: number): string {
  const points = value * 100
  const sign = points >= 0 ? '+' : '-'
  return `${sign}${Math.abs(points).toFixed(1)} pts`
}

export function formatCoefficient(value: number): string {
  const sign = value >= 0 ? '+' : '-'
  return `${sign}${Math.abs(value).toFixed(2)}`
}
