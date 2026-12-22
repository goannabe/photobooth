// Drawn parts of the machine that act as controls (SPEC §6.5): lever toggles,
// the round machine button, chevrons, the room-code sticker badge, and the
// handwritten hints with curved arrows. All real <button>s underneath.

import type { ReactNode } from 'react'
import { seedOf, wobblyCircle, wobblyRect } from './wobble'

/** Curved hand-drawn arrow. `to` says where the head points. */
export function InkArrow({ to, className }: { to: 'left' | 'right' | 'up' | 'down'; className?: string }) {
  const paths = {
    right: { d: 'M4 26 Q 20 6, 44 16', head: 'M35 9 L 44 16 L 34 21' },
    left: { d: 'M44 26 Q 28 6, 4 16', head: 'M13 9 L 4 16 L 14 21' },
    up: { d: 'M10 44 Q 30 30, 22 6', head: 'M14 13 L 22 6 L 27 15' },
    down: { d: 'M10 4 Q 32 18, 24 42', head: 'M16 35 L 24 42 L 30 33' },
  }[to]
  return (
    <svg className={`ink-arrow${className ? ` ${className}` : ''}`} viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path d={paths.d} />
      <path d={paths.head} />
    </svg>
  )
}

/** Lowercase handwritten annotation, optionally with an arrow. */
export function Hint({ children, arrow, className }: { children: ReactNode; arrow?: 'left' | 'right' | 'up' | 'down'; className?: string }) {
  return (
    <span className={`hint${arrow ? ` hint-${arrow}` : ''}${className ? ` ${className}` : ''}`}>
      {arrow === 'left' || arrow === 'up' ? <InkArrow to={arrow} /> : null}
      <span>{children}</span>
      {arrow === 'right' || arrow === 'down' ? <InkArrow to={arrow} /> : null}
    </span>
  )
}

/** Real HTML button: sharp corners, navy outline, inverts on hover (SPEC §6.4). */
export function SketchButton({
  children,
  onClick,
  type = 'button',
  disabled,
  variant = 'default',
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  variant?: 'default' | 'quiet'
  ariaLabel?: string
}) {
  return (
    <button type={type} className={`btn${variant === 'quiet' ? ' btn-quiet' : ''}`} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
      {children}
    </button>
  )
}

/**
 * A little machine lever that flips between two options. Tap (or Enter/Space)
 * flips it; the current value is written underneath in handwriting.
 */
export function Lever<T extends string>({
  title,
  value,
  options,
  onChange,
  disabled,
}: {
  title: string
  value: T
  options: [[T, string], [T, string]]
  onChange: (v: T) => void
  disabled?: boolean
}) {
  const right = value === options[1][0]
  const current = right ? options[1][1] : options[0][1]
  const other = right ? options[0] : options[1]
  const seed = seedOf(title)
  return (
    <button
      type="button"
      className={`lever${right ? ' is-right' : ''}`}
      onClick={() => onChange(other[0])}
      disabled={disabled}
      aria-label={`${title}: ${current}. switch to ${other[1]}`}
    >
      <span className="lever-title">{title}</span>
      <svg viewBox="0 0 64 40" width="64" height="40" aria-hidden="true">
        <path className="lever-slot" d={wobblyRect(48, 8, seed, 0, 0.8, 8, 28)} />
        <g className="lever-arm">
          <path d="M32 32 L 32 9" />
          <path d={wobblyCircle(32, 8, 5.5, seed)} className="lever-knob" />
        </g>
        <circle cx="32" cy="32" r="2.4" className="lever-pivot" />
      </svg>
      <span className="lever-value">
        <span className={right ? '' : 'on'}>{options[0][1]}</span>
        <span className="lever-sep" aria-hidden="true">
          /
        </span>
        <span className={right ? 'on' : ''}>{options[1][1]}</span>
      </span>
    </button>
  )
}

export type MachineState = 'idle' | 'go' | 'pressed' | 'shooting'

/**
 * The big round machine button. Green = ready/go, red = shooting. Its label
 * sits beside it in handwriting, not inside it (SPEC §6.5).
 */
export function MachineButton({
  state,
  label,
  ariaLabel,
  onPress,
}: {
  state: MachineState
  label: ReactNode
  ariaLabel: string
  onPress?: () => void
}) {
  const inactive = state === 'idle' || state === 'shooting'
  return (
    <div className={`machine machine-${state}`}>
      <button type="button" className="machine-btn" onClick={onPress} disabled={inactive} aria-label={ariaLabel} aria-pressed={state === 'pressed'}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path className="machine-ring" d={wobblyCircle(50, 50, 46, 11, 0.025)} />
          <path className="machine-cap" d={wobblyCircle(50, 50, 34, 23, 0.03)} />
          <path className="machine-glare" d="M33 36 L 38 30 M30 44 L 33 40" />
        </svg>
      </button>
      <Hint arrow="left" className="machine-label">
        {label}
      </Hint>
    </div>
  )
}

/** Drawn chevron inside a real button with a 44px hit area. */
export function ChevronButton({ dir, label, onClick }: { dir: 'left' | 'right'; label: string; onClick: () => void }) {
  return (
    <button type="button" className="chevron" onClick={onClick} aria-label={label}>
      <svg viewBox="0 0 32 48" width="28" height="44" aria-hidden="true">
        <path d={dir === 'left' ? 'M23 5 Q 12 18, 7 24.5 Q 13 31, 24 43' : 'M9 5 Q 20 18, 25 24.5 Q 19 31, 8 43'} />
        <path d={dir === 'left' ? 'M26 9 Q 16 19, 11 24.5' : 'M6 9 Q 16 19, 21 24.5'} className="chevron-echo" />
      </svg>
    </button>
  )
}

/** Imperfect circular sticker badge, slightly tilted, for the room code. */
export function CodeBadge({ code }: { code: string }) {
  return (
    <div className="badge" role="group" aria-label={`room code ${code}`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <path d={wobblyCircle(60, 60, 55, 5)} strokeWidth="2.2" />
        <path d={wobblyCircle(60, 60, 50, 9)} strokeWidth="1" />
      </svg>
      <span className="badge-label">room</span>
      <span className="badge-code">{code}</span>
    </div>
  )
}
