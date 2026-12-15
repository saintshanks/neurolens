type Props = {
  size?: number
  withWordmark?: boolean
  className?: string
}

function spiralPath(): string {
  const turns = 2.35
  const thetaMax = turns * Math.PI * 2
  const segments = 48
  const parts: string[] = []
  for (let i = 0; i <= segments; i += 1) {
    const fraction = i / segments
    const theta = fraction * thetaMax
    const radius = 1.6 + fraction * 8.6
    const x = 12 + Math.cos(theta) * radius
    const y = 12 + Math.sin(theta) * radius
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
  }
  return parts.join(' ')
}

const PATH = spiralPath()

export function Brand({ size = 22, withWordmark = true, className }: Props) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ''}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-signal"
      >
        <path
          d={PATH}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {withWordmark ? (
        <span className="text-[17px] font-medium tracking-[-0.02em] text-mist">
          NeuroLens
        </span>
      ) : null}
    </span>
  )
}
