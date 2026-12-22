import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { seedOf, wobblyRect } from './wobble'

interface Props {
  children?: ReactNode
  /** Stable key for the wobble, so the same box always looks the same. */
  seedKey: string
  className?: string
  style?: CSSProperties
  /** Draw the box twice, like a border gone over by hand. Default true. */
  double?: boolean
  as?: 'div' | 'section' | 'figure'
  label?: string
}

/**
 * A box with a wobbly, double-ruled ink outline. The outline is an SVG drawn
 * at the element's real pixel size, so stroke weights stay true at any size.
 */
export function InkFrame({ children, seedKey, className, style, double = true, as = 'div', label }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const w = Math.round(el.offsetWidth)
      const h = Math.round(el.offsetHeight)
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const seed = seedOf(seedKey)
  const Tag = as
  return (
    <Tag
      ref={ref as never}
      className={`ink-frame${className ? ` ${className}` : ''}`}
      style={style}
      aria-label={label}
    >
      {size && size.w > 0 && (
        <svg className="ink-frame-line" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
          <path d={wobblyRect(size.w, size.h, seed, 1.5)} strokeWidth="2.2" />
          {double && <path d={wobblyRect(size.w, size.h, seed + 7, 5.5, 1.2)} strokeWidth="1.1" />}
        </svg>
      )}
      {children}
    </Tag>
  )
}
