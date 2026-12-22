import { CLAP_DOODLE, type Doodle, doodleById } from '../booth/doodles'

export function DoodleSvg({ doodle, id, title, ink }: { doodle?: Doodle; id?: string; title?: string; ink?: boolean }) {
  const d = doodle ?? (id === 'clap' ? CLAP_DOODLE : id ? doodleById(id) : undefined)
  if (!d) return null
  return (
    <svg viewBox="0 0 100 100" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {d.layers.map((layer, i) => (
        <path
          key={i}
          d={layer.d}
          fill={ink ? 'none' : (layer.fill ?? 'none')}
          stroke={layer.stroke === false ? 'none' : 'var(--ink)'}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}
