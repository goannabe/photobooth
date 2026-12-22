import { useEffect, useRef } from 'react'

interface Props {
  stream: MediaStream | null
  mirrored?: boolean
  bw?: boolean
  label: string
}

export function LiveVideo({ stream, mirrored, bw, label }: Props) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (v.srcObject !== stream) v.srcObject = stream
    if (stream) v.play().catch(() => undefined)
  }, [stream])

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      className={[mirrored ? 'mirrored' : '', bw ? 'bw' : ''].join(' ').trim() || undefined}
    />
  )
}
