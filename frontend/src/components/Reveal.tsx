import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const

type RevealProps = {
  children: ReactNode
  delay?: number
  y?: number
  blur?: boolean
  amount?: number
  className?: string
}

export function Reveal({
  children,
  delay = 0,
  y = 24,
  blur = false,
  amount = 0.25,
  className,
}: RevealProps) {
  const reduce = useReducedMotion()

  return (
    <motion.div
      initial={
        reduce
          ? false
          : { opacity: 0, y, filter: blur ? 'blur(6px)' : 'blur(0px)' }
      }
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.8, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

type LineMaskProps = {
  children: ReactNode
  delay?: number
  className?: string
}

/** Slides a line of display type up from behind a mask. */
export function LineMask({ children, delay = 0, className }: LineMaskProps) {
  const reduce = useReducedMotion()

  return (
    <span className={`block overflow-hidden pb-[0.08em] ${className ?? ''}`}>
      <motion.span
        className="block will-change-transform"
        initial={reduce ? false : { y: '112%' }}
        animate={{ y: '0%' }}
        transition={{ duration: 1.05, delay, ease: EASE_OUT_EXPO }}
      >
        {children}
      </motion.span>
    </span>
  )
}
