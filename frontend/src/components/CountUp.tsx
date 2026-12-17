import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'

type Props = {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
  duration?: number
  className?: string
}

/**
 * Counts up to the target on mount. The final value is the initial state, so the
 * number is correct even when requestAnimationFrame is throttled (background tab,
 * static capture). The first animation frame resets to zero and eases upward.
 */
export function CountUp({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 1.4,
  className,
}: Props) {
  const reduce = useReducedMotion()
  const [display, setDisplay] = useState(value)

  useEffect(() => {
    if (reduce) {
      setDisplay(value)
      return
    }
    let frame = 0
    let done = false
    let start: number | null = null
    const total = duration * 1000
    const finish = () => {
      done = true
      setDisplay(value)
    }
    const fallback = window.setTimeout(finish, total + 250)
    const tick = (now: number) => {
      if (done) return
      if (start === null) start = now
      const progress = Math.min(1, (now - start) / total)
      const eased = 1 - Math.pow(1 - progress, 4)
      setDisplay(value * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else finish()
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(fallback)
    }
  }, [value, duration, reduce])

  return (
    <span className={className}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  )
}
