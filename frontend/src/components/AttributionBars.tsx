import { motion, useReducedMotion } from 'motion/react'
import type { FeatureGroup } from '../lib/api'
import { GROUP_META, signedPts } from '../lib/features'

type BarItem = {
  group: string
  prob_delta: number
  log_odds: number | null
  measured: boolean
}

type Props = {
  items: BarItem[]
  labels?: Record<string, string>
}

function fallbackLabel(group: string): string {
  return GROUP_META[group as FeatureGroup]?.label ?? group
}

export function AttributionBars({ items, labels }: Props) {
  const reduce = useReducedMotion()
  const maxAbs = Math.max(0.02, ...items.map((item) => Math.abs(item.prob_delta)))

  return (
    <div className="grid gap-5">
      {items.map((item, index) => {
        const positive = item.prob_delta >= 0
        const width = (Math.abs(item.prob_delta) / maxAbs) * 100
        const label = labels?.[item.group] ?? fallbackLabel(item.group)
        return (
          <div key={item.group}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[12.5px] text-mist">{label}</span>
              <span
                className={`font-mono text-[10.5px] ${
                  !item.measured
                    ? 'text-dim'
                    : positive
                      ? 'text-signal'
                      : 'text-steel'
                }`}
              >
                {item.measured ? signedPts(item.prob_delta) : 'not measured'}
              </span>
            </div>

            <div
              className="relative mt-2 h-[9px] overflow-hidden rounded-[2px] border border-line-soft bg-carbon"
              role="img"
              aria-label={`${label}: ${
                item.measured ? signedPts(item.prob_delta) : 'not measured'
              }`}
            >
              <span className="absolute inset-y-0 left-1/2 w-px bg-line" aria-hidden="true" />
              {item.measured && item.prob_delta !== 0 ? (
                <div
                  className={`absolute inset-y-0 ${
                    positive ? 'left-1/2 w-1/2' : 'right-1/2 w-1/2'
                  }`}
                  aria-hidden="true"
                >
                  <motion.span
                    className={`block h-full ${
                      positive ? 'origin-left bg-signal' : 'origin-right bg-steel'
                    }`}
                    style={{ width: `${width}%` }}
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      duration: 0.55,
                      delay: index * 0.04,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  />
                </div>
              ) : null}
            </div>
          </div>
        )
      })}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[10px] text-dim">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-[7px] w-3 rounded-[1px] bg-signal" />
          Toward the pattern
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-[7px] w-3 rounded-[1px] bg-steel" />
          Away from the pattern
        </span>
      </div>
    </div>
  )
}
