import { useEffect, useRef } from 'react'
import { composeStrip, type StripInput } from '../booth/compose'

interface Props {
  input: StripInput
  label: string
  /** Receives the full-size composed canvas each time it's redrawn. */
  onComposed?: (canvas: HTMLCanvasElement) => void
}

// Cheap identity for an image data URL (avoids stringifying ~200 KB per render).
const imgKey = (src?: string) => (src ? `${src.length}.${src.slice(-32)}` : '-')

function inputKey(input: StripInput): string {
  const { shots, ...rest } = input
  return JSON.stringify(rest) + shots.map((s) => imgKey(s.host) + '|' + imgKey(s.guest)).join(',')
}

/** Renders the real export composition, so every preview is exactly what downloads. */
export function StripCanvas({ input, label, onComposed }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const seq = useRef(0)
  const onComposedRef = useRef(onComposed)
  onComposedRef.current = onComposed

  const key = inputKey(input)

  useEffect(() => {
    const mine = ++seq.current
    composeStrip(input)
      .then((full) => {
        const target = ref.current
        if (!target || mine !== seq.current) return
        target.width = full.width
        target.height = full.height
        target.getContext('2d')!.drawImage(full, 0, 0)
        onComposedRef.current?.(full)
      })
      .catch((err) => console.error('[strip]', err))
    // `key` captures every field of input, including the image data URLs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <canvas ref={ref} width={900} height={2820} role="img" aria-label={label} />
}
