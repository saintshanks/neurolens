import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useReducedMotion } from 'motion/react'
import type { Signals } from '../lib/api'
import { featureValue } from '../lib/features'

type Props = {
  signals: Signals
  features: Record<string, number | null>
}

const axisTick = {
  fill: '#647277',
  fontSize: 9.5,
  fontFamily: 'var(--font-mono)',
} as const

const tooltipStyle = {
  background: '#0c1012',
  border: '1px solid #222c30',
  borderRadius: 3,
  fontFamily: 'var(--font-mono)',
  fontSize: 10.5,
  padding: '5px 8px',
} as const

export function SignalCharts({ signals, features }: Props) {
  const reduce = useReducedMotion()
  const velocity = signals.velocity
  const spectrum = signals.spectrum
  const maxPower = Math.max(...spectrum.map((bin) => bin.power), 1e-12)
  const spectrumPct = spectrum.map((bin) => ({
    hz: bin.hz,
    relative: (bin.power / maxPower) * 100,
  }))
  const dominant = features.tremor_dominant_hz
  const meanSpeed = features.speed_mean

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <figure className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <figcaption className="text-[12.5px] text-mist">Speed over time</figcaption>
          <span className="font-mono text-[10px] text-dim">
            mean {featureValue('speed_mean', meanSpeed)}
          </span>
        </div>
        <div className="mt-2 h-[180px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={velocity} margin={{ top: 8, right: 4, bottom: 0, left: -14 }}>
              <defs>
                <linearGradient id="velocityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e17c4b" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#e17c4b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="rgba(34,44,48,0.7)"
                strokeDasharray="2 6"
                vertical={false}
              />
              <XAxis
                dataKey="t"
                type="number"
                domain={[0, 'dataMax']}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => `${value.toFixed(0)}s`}
                tickCount={4}
              />
              <YAxis
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => value.toFixed(2)}
                width={42}
              />
              <Tooltip
                cursor={{ stroke: '#3a474c', strokeDasharray: '2 4' }}
                contentStyle={tooltipStyle}
                labelStyle={{ color: '#98a5aa', marginBottom: 2 }}
                itemStyle={{ color: '#e9eef0' }}
                labelFormatter={(label) =>
                  `${Number(label).toFixed(2)} s`
                }
                formatter={(value) => [
                  Number(value).toFixed(3),
                  'normalised speed',
                ]}
              />
              <Area
                type="monotone"
                dataKey="v"
                stroke="#e17c4b"
                strokeWidth={1.5}
                fill="url(#velocityFill)"
                isAnimationActive={!reduce}
                animationDuration={600}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[10.5px] leading-relaxed text-dim">
          Uniformly resampled at 50 Hz, normalised by the bounding-box diagonal.
        </p>
      </figure>

      <figure className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <figcaption className="text-[12.5px] text-mist">Tremor spectrum</figcaption>
          <span className="font-mono text-[10px] text-dim">
            peak {featureValue('tremor_dominant_hz', dominant)}
          </span>
        </div>
        <div className="mt-2 h-[180px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={spectrumPct} margin={{ top: 8, right: 4, bottom: 0, left: -14 }}>
              <defs>
                <linearGradient id="spectrumFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e17c4b" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#e17c4b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="rgba(34,44,48,0.7)"
                strokeDasharray="2 6"
                vertical={false}
              />
              <XAxis
                dataKey="hz"
                type="number"
                domain={[0.5, 15]}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => `${value.toFixed(0)}`}
                ticks={[1, 5, 10, 15]}
              />
              <YAxis
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => value.toFixed(0)}
                width={42}
                domain={[0, 105]}
              />
              <ReferenceArea
                x1={3}
                x2={6}
                fill="rgba(225,124,75,0.10)"
                stroke="rgba(225,124,75,0.35)"
                strokeDasharray="2 4"
              />
              <Tooltip
                cursor={{ stroke: '#3a474c', strokeDasharray: '2 4' }}
                contentStyle={tooltipStyle}
                labelStyle={{ color: '#98a5aa', marginBottom: 2 }}
                itemStyle={{ color: '#e9eef0' }}
                labelFormatter={(label) => `${Number(label).toFixed(2)} Hz`}
                formatter={(value) => [
                  `${Number(value).toFixed(1)}%`,
                  'relative power',
                ]}
              />
              <Area
                type="monotone"
                dataKey="relative"
                stroke="#e17c4b"
                strokeWidth={1.5}
                fill="url(#spectrumFill)"
                isAnimationActive={!reduce}
                animationDuration={600}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] leading-relaxed text-dim">
          <span aria-hidden="true" className="h-[7px] w-3 rounded-[1px] bg-signal/30 ring-1 ring-signal/40" />
          Shaded 3-6 Hz band. Welch PSD of the speed signal.
        </p>
      </figure>
    </div>
  )
}
