import { useCallback, useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import type { TracePoint } from '../lib/api'
import {
  drawCenter,
  drawReferenceSpiral,
  drawRings,
  drawTrace,
  fitTrace,
  syncCanvas,
} from '../lib/canvas'

type Props = {
  points: TracePoint[]
  animateKey?: number
  showReference?: boolean
  className?: string
  label?: string
}

export function TracePreview({
  points,
  animateKey = 0,
  showReference = false,
  className,
  label = 'Spiral trajectory preview',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointsRef = useRef(points)
  pointsRef.current = points
  const reduce = useReducedMotion()

  const paint = useCallback(
    (fraction = 1) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const surface = syncCanvas(canvas)
      if (!surface) return
      const { ctx, width, height } = surface

      drawRings(ctx, width, height)
      if (showReference) drawReferenceSpiral(ctx, width, height)
      drawCenter(ctx, width, height)

      const all = pointsRef.current
      if (all.length < 2) return
      const count = Math.max(2, Math.ceil(all.length * fraction))
      const visible = all.slice(0, count)
      drawTrace(ctx, fitTrace(visible, width, height), '#e17c4b', 1.8)
    },
    [showReference],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const wrapper = canvas.parentElement
    if (!wrapper) return

    const observer = new ResizeObserver(() => paint(1))
    observer.observe(wrapper)
    paint(1)
    return () => observer.disconnect()
  }, [paint])

  useEffect(() => {
    if (!animateKey || reduce) {
      paint(1)
      return
    }
    let frame = 0
    const start = performance.now()
    const duration = 1700

    const tick = () => {
      const fraction = Math.min(1, (performance.now() - start) / duration)
      paint(fraction)
      if (fraction < 1) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [animateKey, paint, points, reduce])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={className ?? 'h-full w-full'}
    />
  )
}
