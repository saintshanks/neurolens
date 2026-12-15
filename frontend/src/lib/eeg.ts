import type { EegBand, EegFeatureGroup } from './api'

export const BAND_ORDER: EegBand[] = ['delta', 'theta', 'alpha', 'beta', 'gamma']

export const BAND_META: Record<EegBand, { label: string; range: string; blurb: string }> = {
  delta: {
    label: 'Delta',
    range: '1-4 Hz',
    blurb: 'Slow waves that carry the largest share of the raw spectrum.',
  },
  theta: {
    label: 'Theta',
    range: '4-8 Hz',
    blurb: 'The band most often linked to attention control in ADHD EEG work.',
  },
  alpha: {
    label: 'Alpha',
    range: '8-13 Hz',
    blurb: 'Posterior resting rhythm that rises when the eyes close.',
  },
  beta: {
    label: 'Beta',
    range: '13-30 Hz',
    blurb: 'Fast, alert activity that balances theta in the theta/beta ratio.',
  },
  gamma: {
    label: 'Gamma',
    range: '30-45 Hz',
    blurb: 'Low-amplitude, high-frequency activity at the top of the band plan.',
  },
}

export const EEG_GROUP_ORDER: EegFeatureGroup[] = [
  'band_power',
  'absolute_power',
  'biomarkers',
  'entropy',
  'variability',
]

export const EEG_GROUP_META: Record<EegFeatureGroup, { label: string; blurb: string }> = {
  band_power: {
    label: 'Relative band power',
    blurb: 'Each band share of 1-45 Hz power across five scalp regions.',
  },
  absolute_power: {
    label: 'Absolute power',
    blurb: 'Mean band power over all 19 electrodes.',
  },
  biomarkers: {
    label: 'Classical markers',
    blurb: 'Theta/beta ratios, frontal alpha asymmetry, and hemispheric differences.',
  },
  entropy: {
    label: 'Spectral entropy',
    blurb: 'How evenly energy spreads across frequencies, by region.',
  },
  variability: {
    label: 'Epoch variability',
    blurb: 'Epoch-to-epoch change of the ratios and frontal band shares.',
  },
}

export const EEG_GROUP_LABELS: Record<string, string> = {
  band_power: 'Relative band power',
  absolute_power: 'Absolute power',
  biomarkers: 'Classical markers',
  entropy: 'Spectral entropy',
  variability: 'Epoch variability',
}

export const EEG_MODEL_LABELS: Record<string, string> = {
  logistic_regression: 'Logistic regression',
  hist_gradient_boosting: 'Gradient boosting',
}

export type EegFeatureMeta = {
  label: string
  group: EegFeatureGroup
  digits: number
  scale?: number
  unit?: string
}

const BAND_TITLE: Record<EegBand, string> = {
  delta: 'Delta',
  theta: 'Theta',
  alpha: 'Alpha',
  beta: 'Beta',
  gamma: 'Gamma',
}

const REGION_TITLE: Record<string, string> = {
  frontal: 'frontal',
  central: 'central',
  temporal: 'temporal',
  parietal: 'parietal',
  occipital: 'occipital',
}

const meta: Record<string, EegFeatureMeta> = {}

for (const band of BAND_ORDER) {
  for (const region of ['frontal', 'central', 'temporal', 'parietal', 'occipital']) {
    meta[`rel_${band}_${region}`] = {
      label: `${BAND_TITLE[band]} / ${REGION_TITLE[region]}`,
      group: 'band_power',
      digits: 1,
      scale: 100,
      unit: '%',
    }
  }
  meta[`abs_${band}_global`] = {
    label: `Global ${BAND_TITLE[band].toLowerCase()} power`,
    group: 'absolute_power',
    digits: 0,
  }
}

Object.assign(meta, {
  theta_beta_ratio_frontal: {
    label: 'Frontal theta/beta ratio',
    group: 'biomarkers',
    digits: 2,
  },
  theta_beta_ratio_global: {
    label: 'Global theta/beta ratio',
    group: 'biomarkers',
    digits: 2,
  },
  frontal_alpha_asymmetry: {
    label: 'Frontal alpha asymmetry',
    group: 'biomarkers',
    digits: 3,
  },
  theta_asymmetry: { label: 'Theta asymmetry', group: 'biomarkers', digits: 3 },
  alpha_asymmetry: { label: 'Alpha asymmetry', group: 'biomarkers', digits: 3 },
  beta_asymmetry: { label: 'Beta asymmetry', group: 'biomarkers', digits: 3 },
  spectral_entropy_frontal: {
    label: 'Frontal spectral entropy',
    group: 'entropy',
    digits: 3,
  },
  spectral_entropy_central: {
    label: 'Central spectral entropy',
    group: 'entropy',
    digits: 3,
  },
  spectral_entropy_temporal: {
    label: 'Temporal spectral entropy',
    group: 'entropy',
    digits: 3,
  },
  spectral_entropy_parietal: {
    label: 'Parietal spectral entropy',
    group: 'entropy',
    digits: 3,
  },
  spectral_entropy_occipital: {
    label: 'Occipital spectral entropy',
    group: 'entropy',
    digits: 3,
  },
  tbr_variability: {
    label: 'Theta/beta ratio variability',
    group: 'variability',
    digits: 3,
  },
  faa_variability: {
    label: 'Frontal alpha asymmetry variability',
    group: 'variability',
    digits: 3,
  },
  alpha_variability: {
    label: 'Frontal alpha share variability',
    group: 'variability',
    digits: 3,
  },
  theta_variability: {
    label: 'Frontal theta share variability',
    group: 'variability',
    digits: 3,
  },
} satisfies Record<string, EegFeatureMeta>)

export const EEG_FEATURE_META: Record<string, EegFeatureMeta> = meta

export const EEG_READOUT: Record<EegFeatureGroup, string[]> = {
  band_power: ['rel_theta_frontal', 'rel_alpha_frontal', 'rel_beta_frontal'],
  absolute_power: ['abs_theta_global', 'abs_alpha_global', 'abs_beta_global'],
  biomarkers: ['theta_beta_ratio_frontal', 'frontal_alpha_asymmetry', 'alpha_asymmetry'],
  entropy: [
    'spectral_entropy_frontal',
    'spectral_entropy_central',
    'spectral_entropy_parietal',
  ],
  variability: ['tbr_variability', 'faa_variability', 'alpha_variability'],
}

export const EEG_GROUP_TOTAL = EEG_GROUP_ORDER.reduce<Record<EegFeatureGroup, number>>(
  (totals, group) => {
    totals[group] = Object.values(EEG_FEATURE_META).filter((item) => item.group === group).length
    return totals
  },
  {
    band_power: 0,
    absolute_power: 0,
    biomarkers: 0,
    entropy: 0,
    variability: 0,
  },
)

export function eegGroupLabel(group: string): string {
  return (
    EEG_GROUP_LABELS[group] ??
    EEG_GROUP_META[group as EegFeatureGroup]?.label ??
    group
  )
}

export function eegFeatureLabel(name: string): string {
  return EEG_FEATURE_META[name]?.label ?? name.replaceAll('_', ' ')
}

export function eegFeatureValue(name: string, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  const featureMeta = EEG_FEATURE_META[name]
  const scaled = value * (featureMeta?.scale ?? 1)
  const digits = featureMeta?.digits ?? 3
  const formatted =
    digits === 0 ? Math.round(scaled).toLocaleString('en-US') : scaled.toFixed(digits)
  return featureMeta?.unit ? `${formatted} ${featureMeta.unit}` : formatted
}

// Regions follow the feature-extraction schema (7 frontal, 3 central, 4 temporal,
// 3 parietal, 2 occipital electrodes).
export const REGION_CHANNELS: Record<string, string[]> = {
  frontal: ['Fp1', 'Fp2', 'F3', 'F4', 'F7', 'F8', 'Fz'],
  central: ['C3', 'C4', 'Cz'],
  temporal: ['T3', 'T4', 'T5', 'T6'],
  parietal: ['P3', 'P4', 'Pz'],
  occipital: ['O1', 'O2'],
}

// 10-20 scalp layout, normalised to a unit-radius head. x grows to the right,
// y grows toward the nose.
export const ELECTRODES: { name: string; x: number; y: number }[] = [
  { name: 'Fp1', x: -0.31, y: 0.92 },
  { name: 'Fp2', x: 0.31, y: 0.92 },
  { name: 'F7', x: -0.8, y: 0.58 },
  { name: 'F3', x: -0.4, y: 0.52 },
  { name: 'Fz', x: 0, y: 0.52 },
  { name: 'F4', x: 0.4, y: 0.52 },
  { name: 'F8', x: 0.8, y: 0.58 },
  { name: 'T3', x: -0.96, y: 0 },
  { name: 'C3', x: -0.5, y: 0 },
  { name: 'Cz', x: 0, y: 0 },
  { name: 'C4', x: 0.5, y: 0 },
  { name: 'T4', x: 0.96, y: 0 },
  { name: 'T5', x: -0.8, y: -0.58 },
  { name: 'P3', x: -0.4, y: -0.52 },
  { name: 'Pz', x: 0, y: -0.52 },
  { name: 'P4', x: 0.4, y: -0.52 },
  { name: 'T6', x: 0.8, y: -0.58 },
  { name: 'O1', x: -0.31, y: -0.92 },
  { name: 'O2', x: 0.31, y: -0.92 },
]

export function bandValues(
  bandPowers: Record<EegBand, number[]>,
  channels: string[],
  band: EegBand,
): number[] {
  const values = bandPowers[band] ?? []
  return channels.map((_, index) => {
    const value = values[index]
    return typeof value === 'number' && Number.isFinite(value) ? value : 0
  })
}

export function bandRange(
  bandPowers: Record<EegBand, number[]>,
  channels: string[],
  band: EegBand,
): { min: number; max: number } {
  const values = bandValues(bandPowers, channels, band)
  if (values.length === 0) return { min: 0, max: 1 }
  return { min: Math.min(...values), max: Math.max(...values) }
}

export function meanBandShare(
  bandPowers: Record<EegBand, number[]>,
  channels: string[],
  band: EegBand,
  subset?: string[],
): number {
  const values = bandPowers[band] ?? []
  let sum = 0
  let count = 0
  channels.forEach((channel, index) => {
    if (subset && !subset.includes(channel)) return
    const value = values[index]
    if (typeof value === 'number' && Number.isFinite(value)) {
      sum += value
      count += 1
    }
  })
  return count > 0 ? sum / count : 0
}

const HEAT_STOPS: [number, [number, number, number]][] = [
  [0, [20, 36, 44]],
  [0.5, [94, 122, 131]],
  [1, [225, 124, 75]],
]

export const HEAT_GRADIENT =
  'linear-gradient(90deg, rgb(20, 36, 44) 0%, rgb(94, 122, 131) 50%, rgb(225, 124, 75) 100%)'

export function heatColor(value: number): string {
  const t = Math.min(1, Math.max(0, value))
  for (let index = 1; index < HEAT_STOPS.length; index += 1) {
    const [t0, c0] = HEAT_STOPS[index - 1]
    const [t1, c1] = HEAT_STOPS[index]
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      const mix = (a: number, b: number) => Math.round(a + (b - a) * k)
      return `rgb(${mix(c0[0], c1[0])}, ${mix(c0[1], c1[1])}, ${mix(c0[2], c1[2])})`
    }
  }
  return 'rgb(225, 124, 75)'
}
