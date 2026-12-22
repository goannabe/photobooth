import { useEffect, useState } from 'react'
import type { CheerKind } from '../booth/messages'
import { isFrameComplete, poserOf } from '../booth/messages'
import { type BoothSession, COUNTDOWN_MS, frameNeedsMe } from '../hooks/useBoothSession'
import type { Camera } from '../hooks/useCamera'
import { BoothWindow } from './BoothWindow'
import { DoodleSvg } from './Doodle'
import { Hint, MachineButton } from './ink/parts'
import { wobblyCircle } from './ink/wobble'
import { PartnerGoneBanner } from './PartnerGoneBanner'
import { StripCanvas } from './StripCanvas'
import { TopLine } from './TopLine'

const FLASH_MS = 450

/** Re-render on every animation frame while `active`. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    let raf = 0
    const tick = () => {
      setNow(Date.now())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return now
}

export function CheerButtons({ onCheer }: { onCheer: (k: CheerKind) => void }) {
  const kinds: [CheerKind, string][] = [
    ['heart', 'send a heart'],
    ['clap', 'send a clap'],
    ['star', 'send a star'],
  ]
  return (
    <div className="cheers" role="group" aria-label="cheer them on">
      <Hint arrow="right">cheer</Hint>
      {kinds.map(([k, label]) => (
        <button key={k} type="button" className="cheer-btn" onClick={() => onCheer(k)} aria-label={label}>
          <DoodleSvg id={k} ink />
        </button>
      ))}
    </div>
  )
}

/** The shoot: watcher window, shared countdown, strip filling in, red machine button. */
export function Stage({ session, camera }: { session: BoothSession; camera: Camera }) {
  const { state, actions, partnerStream } = session
  const { countdown, settings, role, shots } = state
  const now = useNow(!!countdown)
  const bw = settings.colourMode === 'bw'
  const together = settings.mode === 'together'
  const solo = role === 'solo'
  const mySide = role === 'guest' ? 'guest' : 'host'

  const frame = countdown?.frame ?? 0
  const captureAt = countdown ? countdown.startsAt + COUNTDOWN_MS : 0
  const complete = countdown ? isFrameComplete(shots[frame], settings.mode) : false
  const msToCapture = captureAt - now
  const counting = !!countdown && !complete && now >= countdown.startsAt && msToCapture > 0
  const number = counting ? Math.ceil(msToCapture / 1000) : null
  const flashing = !!countdown && now >= captureAt && now < captureAt + FLASH_MS
  const developing = !!countdown && !complete && msToCapture <= 0 && !flashing

  const iPose = countdown ? frameNeedsMe(frame, settings.mode, role) : false
  const partnerPoses = countdown && !solo ? together || poserOf(frame) !== mySide : false

  let title: string
  if (!countdown) title = 'get ready…'
  else if (together) title = 'both of you — squeeze in'
  else if (iPose) title = 'your turn — pose!'
  else title = 'their turn — cheer them on'

  const myWindow = (cls: string) => (
    <BoothWindow
      seedKey={`stage-you-${cls}`}
      className={cls}
      stream={camera.stream}
      mirrored={state.mirror && camera.status === 'live'}
      bw={bw}
      videoLabel="your camera"
      caption="you"
    />
  )
  const theirWindow = (cls: string) => (
    <BoothWindow
      seedKey={`stage-them-${cls}`}
      className={cls}
      stream={partnerStream}
      mirrored={state.partnerMirror}
      bw={bw}
      videoLabel="your person’s camera"
      caption="them"
    />
  )

  const admireSrc = complete ? (shots[frame][mySide] ?? shots[frame].host ?? shots[frame].guest) : undefined

  return (
    <main className="screen stage-screen">
      <TopLine onLeave={actions.leave} middle={`photo ${frame + 1} of ${shots.length}`} />
      {state.partnerGone && <PartnerGoneBanner session={session} />}
      <h1 className="hand stage-title" aria-live="polite">
        {title}
      </h1>

      <div className="stage-grid">
        <div className={`stage-view${together ? ' is-together' : ''}`}>
          {together ? (
            <div className="stage-pair">
              {mySide === 'host' ? myWindow('main') : theirWindow('main')}
              {mySide === 'host' ? theirWindow('main') : myWindow('main')}
            </div>
          ) : (
            <>
              {partnerPoses ? theirWindow('main') : myWindow('main')}
              {!solo && (partnerPoses ? myWindow('pip') : theirWindow('pip'))}
            </>
          )}

          {number !== null && (
            <div className="countdown" aria-live="assertive">
              <span key={number} className="countdown-num">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <path d={wobblyCircle(50, 50, 44, number * 13)} />
                </svg>
                <span>{number}</span>
              </span>
            </div>
          )}
          {flashing && <div className="shutter" aria-hidden="true" />}
          {developing && (
            <div className="countdown">
              <span className="hand developing">developing…</span>
            </div>
          )}
          {admireSrc && (
            <div className="admire" key={`${frame}-${admireSrc.length}`}>
              <img src={admireSrc} alt={`photo ${frame + 1}`} style={bw ? { filter: 'grayscale(1) contrast(1.1)' } : undefined} />
            </div>
          )}
        </div>

        <div className="stage-side">
          <div className="mini-strip">
            <StripCanvas
              label="your strip so far"
              input={{
                frameId: settings.frameId,
                colourMode: settings.colourMode,
                mode: settings.mode,
                shots,
                caption: state.caption,
                stamp: state.stamp,
                stickers: [],
                showText: settings.showText,
              }}
            />
          </div>
          <div className="stage-controls">
            <MachineButton state="shooting" label="shooting…" ariaLabel="shoot in progress" />
            {!solo && <CheerButtons onCheer={actions.cheer} />}
          </div>
        </div>
      </div>

      {flashing && <div className="flash" aria-hidden="true" />}
    </main>
  )
}
