import { useMemo } from 'react'
import type { EegBand } from '../lib/api'
import { bandRange, bandValues, BAND_META, ELECTRODES, HEAT_GRADIENT, heatColor } from '../lib/eeg'

type Props = {
  band: EegBand
  bandPowers: Record<EegBand, number[]>
  channels: string[]
}

const CX = 130
const CY = 136
const R = 98
const GRID = 30

type FieldPoint = { x: number; y: number; color: string }

function buildField(
  electrodes: { x: number; y: number; t: number }[],
): FieldPoint[] {
  const span = 2.08
  const points: FieldPoint[] = []
  const limit = 1.0

  for (let gy = 0; gy < GRID; gy += 1) {
    const ny = span / 2 - (gy / (GRID - 1)) * span
    for (let gx = 0; gx < GRID; gx += 1) {
      const nx = -span / 2 + (gx / (GRID - 1)) * span
      if (nx * nx + ny * ny > limit * limit) continue

      let weightSum = 0
      let valueSum = 0
      for (const electrode of electrodes) {
        const dx = nx - electrode.x
        const dy = ny - electrode.y
        const weight = 1 / (dx * dx + dy * dy + 0.008)
        weightSum += weight
        valueSum += weight * electrode.t
      }
      const t = weightSum > 0 ? valueSum / weightSum : 0
      points.push({
        x: CX + nx * R,
        y: CY - ny * R,
        color: heatColor(t),
      })
    }
  }
  return points
}

export function EegTopomap({ band, bandPowers, channels }: Props) {
  const values = useMemo(() => bandValues(bandPowers, channels, band), [bandPowers, channels, band])
  const range = useMemo(() => bandRange(bandPowers, channels, band), [bandPowers, channels, band])

  const electrodeData = useMemo(() => {
    const span = range.max - range.min || 1
    return ELECTRODES.map((electrode) => {
      const index = channels.indexOf(electrode.name)
      const value = index >= 0 ? (values[index] ?? 0) : 0
      return {
        ...electrode,
        value,
        t: Math.min(1, Math.max(0, (value - range.min) / span)),
      }
    })
  }, [channels, range, values])

  const field = useMemo(() => buildField(electrodeData), [electrodeData])

  const cellRadius = (2.08 * R) / (GRID - 1) * 0.62
  const bandInfo = BAND_META[band]

  return (
    <div className="mt-2">
      <div className="mx-auto w-full max-w-[260px]">
        <svg
          viewBox="0 0 260 268"
          className="h-auto w-full"
          role="img"
          aria-label={`Scalp map of relative ${bandInfo.label.toLowerCase()} power, from ${(range.min * 100).toFixed(1)} to ${(range.max * 100).toFixed(1)} percent across 19 electrodes.`}
        >
          <defs>
            <clipPath id={`eeg-head-clip-${band}`}>
              <circle cx={CX} cy={CY} r={R} />
            </clipPath>
          </defs>

          <circle cx={CX} cy={CY} r={R} fill="#0b1114" />

          <g clipPath={`url(#eeg-head-clip-${band})`}>
            {field.map((point, index) => (
              <circle
                key={index}
                cx={point.x.toFixed(2)}
                cy={point.y.toFixed(2)}
                r={cellRadius.toFixed(2)}
                fill={point.color}
              />
            ))}
          </g>

          <circle
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke="rgba(233,238,240,0.28)"
            strokeWidth="1.2"
          />
          <path
            d={`M ${CX - 10} ${CY - R + 3} L ${CX} ${CY - R - 13} L ${CX + 10} ${CY - R + 3}`}
            fill="none"
            stroke="rgba(233,238,240,0.34)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d={`M ${CX - R} ${CY - 16} C ${CX - R - 12} ${CY - 8} ${CX - R - 12} ${CY + 8} ${CX - R} ${CY + 16}`}
            fill="none"
            stroke="rgba(233,238,240,0.28)"
            strokeWidth="1.2"
          />
          <path
            d={`M ${CX + R} ${CY - 16} C ${CX + R + 12} ${CY - 8} ${CX + R + 12} ${CY + 8} ${CX + R} ${CY + 16}`}
            fill="none"
            stroke="rgba(233,238,240,0.28)"
            strokeWidth="1.2"
          />

          {electrodeData.map((electrode) => {
            const px = CX + electrode.x * R
            const py = CY - electrode.y * R
            let dx = 0
            let dy = 13
            if (Math.abs(electrode.y) > 0.85) {
              dy = electrode.y > 0 ? -9 : 13
            } else if (Math.abs(electrode.x) > 0.85) {
              dx = electrode.x > 0 ? 16 : -16
              dy = 3
            }
            return (
              <g key={electrode.name}>
                <circle
                  cx={px}
                  cy={py}
                  r="2.6"
                  fill="#f2f6f7"
                  stroke="#0a0e10"
                  strokeWidth="0.8"
                />
                <text
                  x={px + dx}
                  y={py + dy}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                  fill="#dfe7ea"
                  stroke="#080a0b"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke' }}
                >
                  {electrode.name}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="mt-2 flex items-center gap-2 px-1">
        <span className="font-mono text-[9px] text-dim">{(range.min * 100).toFixed(1)}%</span>
        <span
          className="h-[5px] flex-1 rounded-[1px]"
          style={{ background: HEAT_GRADIENT }}
          aria-hidden="true"
        />
        <span className="font-mono text-[9px] text-dim">{(range.max * 100).toFixed(1)}%</span>
      </div>
    </div>
  )
}
