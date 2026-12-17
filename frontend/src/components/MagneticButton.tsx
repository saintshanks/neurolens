import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'

type Props = {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'ghost'
  icon?: ReactNode
  className?: string
  ariaLabel?: string
}

/**
 * Pill CTA with a nested icon capsule and a light magnetic pull toward the cursor.
 * Motion collapses to static under prefers-reduced-motion.
 */
export function MagneticButton({
  children,
  onClick,
  variant = 'primary',
  icon,
  className,
  ariaLabel,
}: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const reduce = useReducedMotion()
  const targetX = useMotionValue(0)
  const targetY = useMotionValue(0)
  const x = useSpring(targetX, { stiffness: 260, damping: 22, mass: 0.4 })
  const y = useSpring(targetY, { stiffness: 260, damping: 22, mass: 0.4 })
  const primary = variant === 'primary'

  const handleMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (reduce || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const dx = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2)
    const dy = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2)
    targetX.set(dx * 5)
    targetY.set(dy * 4)
  }

  const reset = () => {
    targetX.set(0)
    targetY.set(0)
  }

  return (
    <motion.button
      ref={ref}
      type="button"
      onClick={onClick}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      aria-label={ariaLabel}
      style={{ x, y }}
      whileHover={reduce ? undefined : { scale: 1.02 }}
      whileTap={reduce ? undefined : { scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className={`group inline-flex h-12 items-center gap-3 rounded-full pl-6 pr-2 text-[14px] font-medium transition-colors duration-500 ease-out-expo ${
        primary
          ? 'bg-signal text-ink shadow-[0_14px_44px_-16px_rgba(225,124,75,0.7)] hover:bg-signal-strong'
          : 'border border-line bg-white/[0.02] text-mist hover:border-fog/40 hover:bg-white/[0.045]'
      } ${className ?? ''}`}
    >
      <span className="whitespace-nowrap">{children}</span>
      {icon ? (
        <span
          aria-hidden="true"
          className={`flex size-8 items-center justify-center rounded-full transition-transform duration-500 ease-out-expo group-hover:translate-x-0.5 group-hover:-translate-y-px ${
            primary ? 'bg-ink/15 text-ink' : 'bg-white/[0.06] text-fog'
          }`}
        >
          {icon}
        </span>
      ) : null}
    </motion.button>
  )
}
