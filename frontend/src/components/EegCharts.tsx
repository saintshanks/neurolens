import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { EegSample } from '../lib/api'
import { BAND_META, BAND_ORDER, meanBandShare, REGION_CHANNELS } from '../lib/eeg'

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

export function EegTraceChart({
  sample,
  channel,
}: {
  sample: EegSample
  channel: string
}) {
  const data = useMemo(() => {
    const index = sample.channels.indexOf(channel)
    const column = index >= 0 ? index : 0
    return sample.trace.map((row, position) => ({
      t: position / sample.display_hz,
      v: row[column] ?? 0,
    }))
  }, [sample, channel])

  const rms = useMemo(() => {
    let sum = 0
    for (const point of data) sum += point.v * point.v
    return Math.sqrt(sum / Math.max(data.length, 1))
  }, [data])

  const end = Math.ceil(data.length > 0 ? data[data.length - 1].t : 10)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between px-1">
        <span className="font-mono text-[10px] text-mist">{channel}</span>
        <span className="font-mono text-[9px] text-dim">RMS {Math.round(rms).toLocaleString('en-US')}</span>
      </div>
      <div className="mt-1 min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="rgba(34,44,48,0.7)" strokeDasharray="2 6" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              domain={[0, end]}
              ticks={[0, 2, 4, 6, 8, 10]}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => `${value.toFixed(0)}s`}
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={48}
              domain={['auto', 'auto']}
              tickFormatter={(value: number) => Math.round(value).toLocaleString('en-US')}
            />
            <ReferenceLine y={0} stroke="#222c30" />
            <Tooltip
              cursor={{ stroke: '#3a474c', strokeDasharray: '2 4' }}
              contentStyle={tooltipStyle}
              labelStyle={{ color: '#98a5aa', marginBottom: 2 }}
              itemStyle={{ color: '#e9eef0' }}
              labelFormatter={(label) => `t = ${Number(label).toFixed(2)} s`}
              formatter={(value) => [
                Number(value).toFixed(1),
                `${channel} amplitude`,
              ]}
            />
            <Line
              type="linear"
              dataKey="v"
              stroke="#e17c4b"
              strokeWidth={1.1}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function EegSignalChecks({ sample }: { sample: EegSample }) {
  const global = useMemo(
    () =>
      BAND_ORDER.map((band) => ({
        band: BAND_META[band].label,
        share: Number(
          (meanBandShare(sample.band_powers, sample.channels, band) * 100).toFixed(1),
        ),
      })),
    [sample],
  )

  const regional = useMemo(
    () =>
      BAND_ORDER.map((band) => ({
        band: BAND_META[band].label,
        frontal: Number(
          (
            meanBandShare(
              sample.band_powers,
              sample.channels,
              band,
              REGION_CHANNELS.frontal,
            ) * 100
          ).toFixed(1),
        ),
        occipital: Number(
          (
            meanBandShare(
              sample.band_powers,
              sample.channels,
              band,
              REGION_CHANNELS.occipital,
            ) * 100
          ).toFixed(1),
        ),
      })),
    [sample],
  )

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <figure className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <figcaption className="text-[12.5px] text-mist">Global band profile</figcaption>
          <span className="font-mono text-[10px] text-dim">share of 1-45 Hz</span>
        </div>
        <div className="mt-2 h-[176px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={global} margin={{ top: 8, right: 4, bottom: 0, left: -22 }}>
              <CartesianGrid
                stroke="rgba(34,44,48,0.7)"
                strokeDasharray="2 6"
                vertical={false}
              />
              <XAxis
                dataKey="band"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <YAxis
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={(value: number) => `${value.toFixed(0)}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(225,124,75,0.06)' }}
                contentStyle={tooltipStyle}
                labelStyle={{ color: '#98a5aa', marginBottom: 2 }}
                itemStyle={{ color: '#e9eef0' }}
                formatter={(value) => [`${Number(value).toFixed(1)}%`, 'share']}
              />
              <Bar
                dataKey="share"
                fill="#e17c4b"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[10.5px] leading-relaxed text-dim">
          Relative power averaged across epochs and all 19 electrodes.
        </p>
      </figure>

      <figure className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <figcaption className="text-[12.5px] text-mist">Frontal vs occipital</figcaption>
          <span className="font-mono text-[10px] text-dim">anterior-posterior</span>
        </div>
        <div className="mt-2 h-[176px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={regional}
              margin={{ top: 8, right: 4, bottom: 0, left: -22 }}
              barGap={2}
              barCategoryGap="24%"
            >
              <CartesianGrid
                stroke="rgba(34,44,48,0.7)"
                strokeDasharray="2 6"
                vertical={false}
              />
              <XAxis
                dataKey="band"
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <YAxis
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={44}
                tickFormatter={(value: number) => `${value.toFixed(0)}%`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                contentStyle={tooltipStyle}
                labelStyle={{ color: '#98a5aa', marginBottom: 2 }}
                itemStyle={{ color: '#e9eef0' }}
                formatter={(value, name) => [
                  `${Number(value).toFixed(1)}%`,
                  name === 'frontal' ? 'Frontal (7 ch)' : 'Occipital (2 ch)',
                ]}
              />
              <Bar
                dataKey="frontal"
                fill="#e17c4b"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="occipital"
                fill="#7f9ba6"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-dim">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-[7px] w-3 rounded-[1px] bg-signal" />
            Frontal (7 electrodes)
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-[7px] w-3 rounded-[1px] bg-steel" />
            Occipital (2 electrodes)
          </span>
        </div>
      </figure>
    </div>
  )
}
