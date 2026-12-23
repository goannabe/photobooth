import { useRef, useState } from 'react'
import { FRAMES, frameById } from '../booth/frames'
import { formatRoomCode, roomLink } from '../booth/roomCode'
import { sampleShots } from '../booth/samples'
import type { BoothSession } from '../hooks/useBoothSession'
import type { Camera } from '../hooks/useCamera'
import { BoothWindow } from './BoothWindow'
import { ChevronButton, CodeBadge, Hint, Lever, MachineButton, type MachineState, SketchButton } from './ink/parts'
import { DressUpRail } from './DressUpRail'
import { StripCanvas } from './StripCanvas'
import { TopLine } from './TopLine'

interface Props {
  session: BoothSession
  camera: Camera
}

function CopyLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const link = roomLink(code)
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('copy this link for your person:', link)
    }
  }
  return (
    <SketchButton onClick={copy} ariaLabel={`copy invite link for room ${formatRoomCode(code)}`}>
      {copied ? 'copied' : 'copy link'}
    </SketchButton>
  )
}

function FramePicker({ session }: { session: BoothSession }) {
  const { settings, stamp } = session.state
  const idx = Math.max(0, FRAMES.findIndex((f) => f.id === settings.frameId))
  const dir = useRef(0)
  const frame = frameById(settings.frameId)
  const step = (d: number) => {
    dir.current = d
    session.actions.updateSettings({ frameId: FRAMES[(idx + d + FRAMES.length) % FRAMES.length].id })
  }
  return (
    <div className="picker" role="group" aria-label="frame design">
      <ChevronButton dir="left" label="previous frame" onClick={() => step(-1)} />
      <div className="picker-strip" key={frame.id} style={{ ['--from' as string]: `${dir.current * 24}px` }}>
        <StripCanvas
          label={`${frame.name} frame preview`}
          input={{
            frameId: frame.id,
            colourMode: settings.colourMode,
            mode: settings.mode,
            shots: sampleShots(settings.mode, settings.frameCount),
            caption: '',
            stamp,
            stickers: [],
            showText: settings.showText,
          }}
        />
      </div>
      <ChevronButton dir="right" label="next frame" onClick={() => step(1)} />
      <p className="hand picker-name" aria-live="polite">
        {frame.name.toLowerCase()} <span className="soft">{idx + 1}/{FRAMES.length}</span>
      </p>
    </div>
  )
}

/** Camera-off note inside your own window: say why, and offer a photo instead. */
function CameraOff({ camera }: { camera: Camera }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const why =
    camera.status === 'blocked'
      ? 'camera blocked'
      : window.isSecureContext
        ? 'no camera found'
        : 'camera needs https'
  return (
    <div className="camera-off">
      <span className="hand">{why}</span>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) {
            setError(null)
            camera.setUpload(f).catch((err: Error) => setError(err.message))
          }
          e.target.value = ''
        }}
      />
      <SketchButton onClick={() => fileRef.current?.click()}>{camera.hasUpload ? 'change photo' : 'use a photo'}</SketchButton>
      {error && (
        <span className="hand error-text" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

export function SetupPanel({ session, camera }: Props) {
  const { state, actions, partnerStream } = session
  const { settings, role, link, ready } = state
  const connected = link === 'connected'
  const solo = role === 'solo'
  const bw = settings.colourMode === 'bw'
  const cameraOff = camera.status === 'blocked' || camera.status === 'unavailable'

  let status: string
  if (solo) status = 'just you in the booth — every photo is yours'
  else if (link === 'registering') status = 'opening the booth…'
  else if (link === 'joining') status = 'knocking on the booth…'
  else if (link === 'waiting') status = 'waiting for your person…'
  else if (connected) status = 'you’re both in the booth'
  else status = 'not connected'

  let machine: MachineState
  let machineLabel: string
  if (!connected) {
    machine = 'idle'
    machineLabel = 'ready unlocks when your person arrives'
  } else if (ready.me) {
    machine = 'pressed'
    machineLabel = solo || ready.partner ? 'here we go…' : 'waiting for them to press theirs (tap to undo)'
  } else {
    machine = 'go'
    machineLabel = ready.partner && !solo ? 'they’re ready — your turn to press' : 'press when you’re ready'
  }

  const turnsHint = solo
    ? `you pose all ${settings.frameCount}`
    : settings.frameCount === 6
      ? 'host poses 1, 3 & 5 (left) · partner 2, 4 & 6 (right)'
      : 'host poses 1 & 3 · partner 2 & 4'

  return (
    <main className="screen setup">
      <TopLine onLeave={actions.leave} />
      <p className="hand status" role="status">
        {status}
      </p>

      <div className="setup-grid">
        <div className="setup-main">
        <div className={`setup-windows${solo ? ' is-solo' : ''}`}>
          <BoothWindow
            seedKey="win-you"
            stream={camera.stream}
            mirrored={state.mirror && camera.status === 'live'}
            bw={bw}
            videoLabel="your camera"
            caption="you"
            overlay
            dressTarget
          >
            {cameraOff && !camera.hasUpload ? <CameraOff camera={camera} /> : undefined}
          </BoothWindow>
          {!solo && (
          <BoothWindow
            seedKey="win-them"
            stream={partnerStream}
            mirrored={state.partnerMirror}
            bw={bw}
            videoLabel="your person’s camera"
            caption="them"
          >
            {!partnerStream ? (
              role === 'host' && state.code && !connected ? (
                <div className="invite">
                  <CodeBadge code={formatRoomCode(state.code)} />
                  <CopyLink code={state.code} />
                </div>
              ) : (
                <span className="hand soft">{connected ? 'connecting video…' : 'waiting for your person…'}</span>
              )
            ) : undefined}
          </BoothWindow>
          )}
        </div>

        <DressUpRail camera={camera} />

        <div className="levers" role="group" aria-label="booth settings">
          <Lever
            title="film"
            value={settings.colourMode}
            options={[
              ['colour', 'colour'],
              ['bw', 'b&w'],
            ]}
            onChange={(colourMode) => actions.updateSettings({ colourMode })}
          />
{!solo && (
          <Lever
            title="mode"
            value={settings.mode}
            options={[
              ['turns', 'turns'],
              ['together', 'together'],
            ]}
            onChange={(mode) => actions.updateSettings({ mode })}
          />
          )}
          <Lever
            title="photos"
            value={String(settings.frameCount) as '4' | '6'}
            options={[
              ['4', '4'],
              ['6', '6'],
            ]}
            onChange={(v) => actions.updateSettings({ frameCount: v === '6' ? 6 : 4 })}
          />
          <Lever
            title="text"
            value={settings.showText ? 'show' : 'hide'}
            options={[
              ['show', 'show'],
              ['hide', 'hide'],
            ]}
            onChange={(v) => actions.updateSettings({ showText: v === 'show' })}
          />
          <Lever
            title="mirror"
            value={state.mirror ? 'on' : 'off'}
            options={[
              ['on', 'on'],
              ['off', 'off'],
            ]}
            onChange={(v) => actions.setMirror(v === 'on')}
          />
        </div>
        <p className="hand soft lever-note">
          {settings.mode === 'turns' ? turnsHint : 'both of you in every row, side by side'}
          {solo ? '' : ' · either of you can change anything'}
        </p>

        <MachineButton
          state={machine}
          label={machineLabel}
          ariaLabel={ready.me ? 'ready — tap to undo' : connected ? 'ready' : 'ready (waiting for your person)'}
          onPress={() => actions.setReady(!ready.me)}
        />
        </div>
        <FramePicker session={session} />
      </div>
      <Hint className="setup-foot">{camera.status === 'asking' ? 'allow the camera when your browser asks' : ''}</Hint>
    </main>
  )
}
