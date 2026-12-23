import type { ReactNode } from 'react'
import { InkFrame } from './ink/InkFrame'
import { LiveVideo } from './LiveVideo'

interface Props {
  seedKey: string
  stream: MediaStream | null
  mirrored?: boolean
  bw?: boolean
  videoLabel: string
  caption: string
  className?: string
  /** Shown instead of video (e.g. waiting state), or layered over it. */
  children?: ReactNode
  overlay?: boolean
  /** Dress-up items can be dropped here. */
  dressTarget?: boolean
}

/** A drawn window in the booth wall with live video inside. Not a video-call tile. */
export function BoothWindow({ seedKey, stream, mirrored, bw, videoLabel, caption, className, children, overlay, dressTarget }: Props) {
  const showVideo = !!stream && (!children || overlay)
  return (
    <figure className={`booth-window${className ? ` ${className}` : ''}`} data-dress-target={dressTarget || undefined}>
      <InkFrame seedKey={seedKey} className="booth-window-frame">
        <div className="booth-window-glass">
          {showVideo && <LiveVideo stream={stream} mirrored={mirrored} bw={bw} label={videoLabel} />}
          {children && <div className={overlay ? 'booth-window-over' : 'booth-window-empty'}>{children}</div>}
        </div>
      </InkFrame>
      <figcaption className="hand booth-window-caption">{caption}</figcaption>
    </figure>
  )
}
