import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  onClick: () => void
  onEnter?: () => void
  className?: string
  ariaLabel: string
}

/**
 * Showcase card with a nested bezel and a cursor-tracked spotlight.
 * The spotlight is painted with CSS variables, so no React re-renders occur on move.
 */
export function SpotlightCard({ children, onClick, onEnter, className, ariaLabel }: Props) {
  const ref = useRef<HTMLButtonElement>(null)

  const handleMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const element = ref.current
    if (!element) return
    const rect = element.getBoundingClientRect()
    element.style.setProperty('--mx', `${event.clientX - rect.left}px`)
    element.style.setProperty('--my', `${event.clientY - rect.top}px`)
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      onPointerEnter={onEnter}
      onPointerMove={handleMove}
      aria-label={ariaLabel}
      className={`group relative block w-full overflow-hidden rounded-[18px] border border-white/[0.07] bg-gradient-to-b from-white/[0.05] to-white/[0.012] p-1.5 text-left transition-[border-color,transform,box-shadow] duration-700 ease-out-expo hover:-translate-y-1 hover:border-white/[0.15] hover:shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] ${className ?? ''}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-700 group-hover:opacity-100"
        style={{
          background:
            'radial-gradient(340px circle at var(--mx, 50%) var(--my, 50%), rgba(225,124,75,0.14), transparent 62%)',
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      <div className="relative h-full overflow-hidden rounded-[12px] border border-white/[0.05] bg-panel/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        {children}
      </div>
    </button>
  )
}
