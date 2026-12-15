import { useCallback, useEffect, useRef, type PointerEvent } from 'react'
import { useReducedMotion } from 'motion/react'
import type { TracePoint } from '../lib/api'
import {
  drawCenter,
  drawReferenceSpiral,
  drawRings,
  drawTrace,
  fitTrace,
  syncCanvas,
  unitTrace,
} from '../lib/canvas'

export type LiveInfo = { count: number; durationMs: number; pen: boolean }

type Playback = { id: number; points: TracePoint[] }

type Props = {
  value: TracePoint[]
  source: 'user' | 'sample'
  playback: Playback | null
  disabled?: boolean
  onCommit: (points: TracePoint[]) => void
  onLive?: (info: LiveInfo) => void
  onPlaybackEnd?: () => void
  describedBy?: string
}

const PLAYBACK_MS = 2300

export function SpiralCanvas({
  value,
  source,
  playback,
  disabled = false,
  onCommit,
  onLive,
  onPlaybackEnd,
  describedBy,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const valueRef = useRef(value)
  const sourceRef = useRef(source)
  const playbackRef = useRef<{ points: TracePoint[]; count: number } | null>(null)
  const liveRef = useRef<TracePoint[]>([])
  const drawingRef = useRef(false)
  const startRef = useRef(0)
  const penRef = useRef(false)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)
  const lastPaintRef = useRef(0)
  const lastEmitRef = useRef(0)

  const commitRef = useRef(onCommit)
  commitRef.current = onCommit
  const liveCbRef = useRef(onLive)
  liveCbRef.current = onLive
  const endCbRef = useRef(onPlaybackEnd)
  endCbRef.current = onPlaybackEnd

  const reduce = useReducedMotion()

  const paint = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const surface = syncCanvas(canvas)
    if (!surface) return
    const { ctx, width, height } = surface

    drawRings(ctx, width, height)
    drawReferenceSpiral(ctx, width, height)
    drawCenter(ctx, width, height)

    const playing = playbackRef.current
    const committed = valueRef.current

    if (playing) {
      const visible = playing.points.slice(0, playing.count)
      const mapped =
        sourceRef.current === 'sample'
          ? fitTrace(visible, width, height)
          : unitTrace(visible, width, height)
      drawTrace(ctx, mapped, '#e17c4b', 1.9)
      const head = mapped[mapped.length - 1]
      if (head) {
        ctx.save()
        ctx.fillStyle = '#f09062'
        ctx.beginPath()
        ctx.arc(head.x, head.y, 2.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      return
    }

    if (!drawingRef.current && committed.length > 1) {
      const mapped =
        sourceRef.current === 'sample'
          ? fitTrace(committed, width, height)
          : unitTrace(committed, width, height)
      drawTrace(ctx, mapped, '#e17c4b', 1.9)
    }

    if (drawingRef.current && liveRef.current.length > 1) {
      drawTrace(ctx, unitTrace(liveRef.current, width, height), '#f09062', 2)
    }
  }, [])

  useEffect(() => {
    valueRef.current = value
    sourceRef.current = source
    if (!playbackRef.current) paint()
  }, [value, source, paint])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const wrapper = canvas.parentElement
    if (!wrapper) return

    const observer = new ResizeObserver(() => paint())
    observer.observe(wrapper)
    paint()
    return () => observer.disconnect()
  }, [paint])

  useEffect(() => {
    if (!playback) return

    if (reduce) {
      playbackRef.current = null
      paint()
      const frame = requestAnimationFrame(() => endCbRef.current?.())
      return () => cancelAnimationFrame(frame)
    }

    let frame = 0
    const started = performance.now()

    const tick = () => {
      const fraction = Math.min(1, (performance.now() - started) / PLAYBACK_MS)
      const count = Math.max(2, Math.ceil(playback.points.length * fraction))
      playbackRef.current = { points: playback.points, count }
      paint()

      if (fraction < 1) {
        frame = requestAnimationFrame(tick)
      } else {
        playbackRef.current = null
        paint()
        endCbRef.current?.()
      }
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      playbackRef.current = null
    }
  }, [playback, reduce, paint])

  const emitLive = useCallback((force = false) => {
    const now = performance.now()
    if (!force && now - lastEmitRef.current < 90) return
    lastEmitRef.current = now
    const points = liveRef.current
    const durationMs =
      points.length > 1 ? points[points.length - 1].t - points[0].t : 0
    liveCbRef.current?.({ count: points.length, durationMs, pen: penRef.current })
  }, [])

  const pointFromEvent = (event: PointerEvent<HTMLCanvasElement>): TracePoint => {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    const pressure =
      event.pointerType === 'pen' ? Math.round(event.pressure * 1023) : undefined
    return { x, y, t: performance.now() - startRef.current, pressure }
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || playbackRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return

    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = true
    startRef.current = performance.now()
    penRef.current = event.pointerType === 'pen'
    liveRef.current = []
    lastPointRef.current = null
    lastEmitRef.current = 0

    const point = pointFromEvent(event)
    liveRef.current.push(point)
    lastPointRef.current = { x: point.x, y: point.y }
    emitLive(true)
    paint()
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const point = pointFromEvent(event)
    const previous = lastPointRef.current
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 0.0016) {
      return
    }
    liveRef.current.push(point)
    lastPointRef.current = { x: point.x, y: point.y }

    const now = performance.now()
    if (now - lastPaintRef.current > 14) {
      lastPaintRef.current = now
      paint()
    }
    emitLive()
  }

  const finishStroke = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    const points = liveRef.current
    liveRef.current = []
    lastPointRef.current = null

    if (points.length >= 2) {
      commitRef.current(points)
      emitLive(true)
    }
    paint()
  }

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    finishStroke()
  }

  const onPointerCancel = () => {
    drawingRef.current = false
    liveRef.current = []
    lastPointRef.current = null
    paint()
  }

  return (
    <canvas
      ref={canvasRef}
      className={`h-full w-full touch-none select-none ${
        disabled ? 'cursor-default opacity-60' : 'cursor-crosshair'
      }`}
      role="img"
      aria-label="Spiral drawing area. Press and drag from the center dot outward in one continuous stroke."
      aria-describedby={describedBy}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    />
  )
}
