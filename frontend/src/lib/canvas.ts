import { fitPointsToScreen, referenceSpiral, unitToScreen } from './spiral'

const REFERENCE = referenceSpiral(360)

export function syncCanvas(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D
  width: number
  height: number
} | null {
  const rect = canvas.getBoundingClientRect()
  const width = Math.max(1, Math.round(rect.width))
  const height = Math.max(1, Math.round(rect.height))
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)

  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return { ctx, width, height }
}

export function drawRings(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const side = Math.min(width, height)
  ctx.save()
  ctx.strokeStyle = 'rgba(233, 238, 240, 0.06)'
  ctx.lineWidth = 1
  ctx.setLineDash([2, 7])
  for (const radius of [0.15, 0.3, 0.45]) {
    ctx.beginPath()
    ctx.arc(width / 2, height / 2, radius * side, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawReferenceSpiral(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha = 0.22,
): void {
  ctx.save()
  ctx.strokeStyle = `rgba(233, 238, 240, ${alpha})`
  ctx.lineWidth = 1
  ctx.setLineDash([3, 5])
  ctx.beginPath()
  REFERENCE.forEach((point, index) => {
    const screen = unitToScreen(point, width, height)
    if (index === 0) ctx.moveTo(screen.x, screen.y)
    else ctx.lineTo(screen.x, screen.y)
  })
  ctx.stroke()
  ctx.restore()
}

export function drawCenter(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save()
  ctx.fillStyle = 'rgba(152, 165, 170, 0.55)'
  ctx.beginPath()
  ctx.arc(width / 2, height / 2, 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawTrace(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  color = '#e17c4b',
  lineWidth = 1.8,
): void {
  if (points.length < 2) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y)
    else ctx.lineTo(point.x, point.y)
  })
  ctx.stroke()
  ctx.restore()
}

export function fitTrace(
  points: { x: number; y: number }[],
  width: number,
  height: number,
): { x: number; y: number }[] {
  return fitPointsToScreen(points, width, height)
}

export function unitTrace(
  points: { x: number; y: number }[],
  width: number,
  height: number,
): { x: number; y: number }[] {
  return points.map((point) => unitToScreen(point, width, height))
}
