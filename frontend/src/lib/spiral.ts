export type UnitPoint = { x: number; y: number }

export const SPIRAL_TURNS = 3
export const SPIRAL_R_MAX = 0.44
const SPIRAL_R_MIN = 0.035

/** Archimedean reference spiral in unit coordinates, centered on 0,0. */
export function referenceSpiral(steps = 320): UnitPoint[] {
  const points: UnitPoint[] = []
  const thetaMax = SPIRAL_TURNS * Math.PI * 2
  for (let i = 0; i <= steps; i += 1) {
    const fraction = i / steps
    const theta = fraction * thetaMax
    const radius = SPIRAL_R_MIN + (SPIRAL_R_MAX - SPIRAL_R_MIN) * fraction
    points.push({ x: Math.cos(theta) * radius, y: Math.sin(theta) * radius })
  }
  return points
}

/** Map a point in unit space (-0.5..0.5) onto a square canvas. */
export function unitToScreen(
  point: UnitPoint,
  width: number,
  height: number,
): { x: number; y: number } {
  const side = Math.min(width, height)
  return { x: width / 2 + point.x * side, y: height / 2 + point.y * side }
}

/**
 * Fit a tablet recording into the canvas without distorting its aspect ratio.
 * Used when replaying the UCI samples, whose raw units are device specific.
 */
export function fitPointsToScreen(
  points: { x: number; y: number }[],
  width: number,
  height: number,
  fill = 0.84,
): { x: number; y: number }[] {
  if (points.length === 0) return []
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const spanX = Math.max(maxX - minX, 1e-9)
  const spanY = Math.max(maxY - minY, 1e-9)
  const side = Math.min(width, height) * fill
  const scale = Math.min(side / spanX, side / spanY)
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  return points.map((p) => ({
    x: width / 2 + (p.x - centerX) * scale,
    y: height / 2 + (p.y - centerY) * scale,
  }))
}

export function traceDurationMs(points: { t: number }[]): number {
  if (points.length < 2) return 0
  return Math.max(0, points[points.length - 1].t - points[0].t)
}
