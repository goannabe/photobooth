import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { canvasToBlob, composeStrip, downloadStrip, layoutFor, STICKER_BASE_SIZE, type StripInput } from '../booth/compose'
import { DOODLES } from '../booth/doodles'
import { MAX_CAPTION, MAX_STICKERS, type Sticker } from '../booth/messages'
import type { BoothSession } from '../hooks/useBoothSession'
import { DoodleSvg } from './Doodle'
import { PartnerGoneBanner } from './PartnerGoneBanner'
import { StripCanvas } from './StripCanvas'
import { TopLine } from './TopLine'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function StickerLayer({
  stickers,
  stickerWidth,
  selected,
  onSelect,
  onChange,
}: {
  stickers: Sticker[]
  stickerWidth: string
  selected: string | null
  onSelect: (id: string | null) => void
  onChange: (stickers: Sticker[], final: boolean) => void
}) {
  const layerRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const lastSend = useRef(0)

  function pos(e: ReactPointerEvent) {
    const r = layerRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }

  function down(e: ReactPointerEvent, s: Sticker) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = pos(e)
    drag.current = { id: s.id, dx: s.x - p.x, dy: s.y - p.y }
    onSelect(s.id)
  }

  function move(e: ReactPointerEvent) {
    if (!drag.current) return
    const p = pos(e)
    const { id, dx, dy } = drag.current
    const next = stickers.map((s) => (s.id === id ? { ...s, x: clamp(p.x + dx, 0, 1), y: clamp(p.y + dy, 0, 1) } : s))
    // Stream positions to the partner a few times a second; final position on release.
    const t = performance.now()
    const send = t - lastSend.current > 90
    if (send) lastSend.current = t
    onChange(next, send)
  }

  function up() {
    if (!drag.current) return
    drag.current = null
    onChange(stickers, true)
  }

  return (
    <div ref={layerRef} className="sticker-layer" onPointerDown={() => onSelect(null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {stickers.map((s) => (
        <div
          key={s.id}
          className={`sticker${selected === s.id ? ' selected' : ''}${drag.current?.id === s.id ? ' dragging' : ''}`}
          style={{
            width: stickerWidth,
            left: `${s.x * 100}%`,
            top: `${s.y * 100}%`,
            transform: `translate(-50%, -50%) rotate(${s.rotation}deg) scale(${s.scale})`,
          }}
          onPointerDown={(e) => down(e, s)}
          role="button"
          tabIndex={0}
          aria-label={`${s.kind} sticker`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onSelect(s.id)
          }}
        >
          <DoodleSvg id={s.kind} />
        </div>
      ))}
    </div>
  )
}

export function PrintMoment({ session }: { session: BoothSession }) {
  const { state, actions } = session
  const { settings, role } = state
  const [printing, setPrinting] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [selected, setSelected] = useState<string | null>(null)
  const [localStickers, setLocalStickers] = useState<Sticker[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [printUrl, setPrintUrl] = useState<string | null>(null)
  const canRetake = role === 'solo' || !state.partnerGone

  const stickers = localStickers ?? state.stickers
  const selectedSticker = stickers.find((s) => s.id === selected)

  // Partner's edits win once we're not mid-drag.
  useEffect(() => setLocalStickers(null), [state.stickers])

  const input: StripInput = {
    frameId: settings.frameId,
    colourMode: settings.colourMode,
    mode: settings.mode,
    shots: state.shots,
    caption: state.caption,
    stamp: state.stamp,
    stickers,
    showText: settings.showText,
  }
  const layout = layoutFor(input)
  const wide = layout.columns === 2

  function commitStickers(next: Sticker[], send = true) {
    if (send) {
      setLocalStickers(null)
      actions.setStickers(next)
    } else setLocalStickers(next)
  }

  function addSticker(kind: string) {
    if (stickers.length >= MAX_STICKERS) return
    const s: Sticker = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: 0.2 + Math.random() * 0.6,
      y: 0.15 + Math.random() * 0.7,
      scale: 1,
      rotation: Math.round((Math.random() - 0.5) * 30),
    }
    commitStickers([...stickers, s])
    setSelected(s.id)
  }

  function editSelected(patch: Partial<Sticker> | null) {
    if (!selected) return
    const next = patch === null ? stickers.filter((s) => s.id !== selected) : stickers.map((s) => (s.id === selected ? { ...s, ...patch } : s))
    commitStickers(next)
    if (patch === null) setSelected(null)
  }

  async function download() {
    setBusy(true)
    try {
      await downloadStrip(await composeStrip(input))
    } finally {
      setBusy(false)
    }
  }

  async function print() {
    setBusy(true)
    try {
      const blob = await canvasToBlob(await composeStrip(input))
      const url = URL.createObjectURL(blob)
      setPrintUrl(url)
      // Wait for the print-only image to load before opening the dialog.
      const img = new Image()
      img.onload = () => {
        window.print()
        window.setTimeout(() => {
          URL.revokeObjectURL(url)
          setPrintUrl(null)
        }, 1000)
      }
      img.src = url
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen print">
      <TopLine onLeave={actions.leave} leaveLabel="Start over" />
      {state.partnerGone && <PartnerGoneBanner session={session} />}

      <h1 className="marker" style={{ textAlign: 'center' }}>
        {printing ? 'Printing…' : 'Here’s your strip!'}
      </h1>

      <div className="print-grid">
        <div className="printer">
          <div className="printer-slot" aria-hidden="true" />
          <div className="printer-mouth" style={wide ? { width: 'min(88vw, 560px)' } : undefined} onClick={() => setPrinting(false)}>
            <div
              className={`strip-stage${printing ? ' printing' : ''}`}
              style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
              onAnimationEnd={() => setPrinting(false)}
            >
              <StripCanvas label="Your finished photo strip" input={{ ...input, includeStickers: false }} />
              {!printing && (
                <StickerLayer
                  stickers={stickers}
                  stickerWidth={`${(STICKER_BASE_SIZE / layout.width) * 100}%`}
                  selected={selected}
                  onSelect={setSelected}
                  onChange={(next, final) => commitStickers(next, final)}
                />
              )}
            </div>
          </div>
          {printing && (
            <button className="link-btn" onClick={() => setPrinting(false)}>
              skip
            </button>
          )}
        </div>

        <div className="print-tools">
          <section className="panel white">
            <div className="field" style={{ marginBottom: 8 }}>
              <h2 style={{ marginBottom: 0 }}>Text under photos</h2>
              <div className="toggle" role="group" aria-label="Text under photos">
                <button type="button" aria-pressed={settings.showText} onClick={() => actions.updateSettings({ showText: true })}>
                  Show
                </button>
                <button type="button" aria-pressed={!settings.showText} onClick={() => actions.updateSettings({ showText: false })}>
                  Hide
                </button>
              </div>
            </div>
            {settings.showText ? (
              <>
                <label htmlFor="caption" className="soft small">
                  Caption (optional). The date is printed underneath.
                </label>
                <input
                  id="caption"
                  className="sketch-input"
                  style={{ fontFamily: 'var(--font-type)', fontSize: '1.15rem', marginTop: 6 }}
                  value={state.caption}
                  maxLength={MAX_CAPTION}
                  placeholder="e.g. us, 4,000 miles apart"
                  onChange={(e) => actions.setCaption(e.target.value)}
                />
              </>
            ) : (
              <p className="soft small">Hidden: just the photos, no caption or date.</p>
            )}
          </section>

          <section className="panel">
            <h2>Stickers</h2>
            <div className="sticker-palette">
              {DOODLES.map((d) => (
                <button key={d.id} onClick={() => addSticker(d.id)} aria-label={`Add ${d.label} sticker`} title={d.label}>
                  <DoodleSvg doodle={d} />
                </button>
              ))}
            </div>
            <p className="soft small" style={{ marginTop: 8 }}>
              Optional. Tap a doodle to stick it on your strip, then drag it into place. Tap a sticker on the strip to
              resize, rotate or remove it. {role === 'solo' ? '' : 'Your person sees the same stickers.'}
            </p>
            {selectedSticker && (
              <div className="sticker-controls" style={{ marginTop: 10 }}>
                <button className="sketch-btn small" onClick={() => editSelected({ scale: clamp(selectedSticker.scale - 0.2, 0.4, 2.6) })}>
                  smaller
                </button>
                <button className="sketch-btn small" onClick={() => editSelected({ scale: clamp(selectedSticker.scale + 0.2, 0.4, 2.6) })}>
                  bigger
                </button>
                <button className="sketch-btn small" onClick={() => editSelected({ rotation: selectedSticker.rotation + 20 })}>
                  rotate
                </button>
                <button className="sketch-btn small stop" onClick={() => editSelected(null)}>
                  remove
                </button>
              </div>
            )}
          </section>

          <section className="button-row">
            <button className="sketch-btn go big" onClick={download} disabled={busy || printing}>
              Download PNG
            </button>
            <button className="sketch-btn" onClick={print} disabled={busy || printing}>
              Print
            </button>
          </section>

          <section className="panel">
            <h2>Not quite right?</h2>
            {canRetake ? (
              <>
                <div className="retake-row">
                  <span>Retake photo:</span>
                  {state.shots.map((_, i) => (
                    <button key={i} className="sketch-btn small" onClick={() => actions.retakeFrame(i)} aria-label={`Retake photo ${i + 1}`}>
                      {i + 1}
                    </button>
                  ))}
                </div>
                <div className="button-row" style={{ marginTop: 12 }}>
                  <button className="sketch-btn small" onClick={actions.retakeAll}>
                    Retake the whole strip
                  </button>
                </div>
              </>
            ) : (
              <p className="soft">Retakes need both of you in the booth.</p>
            )}
          </section>
        </div>
      </div>

      {printUrl &&
        createPortal(
          <div className="print-sheet">
            <img src={printUrl} alt="" />
          </div>,
          document.body,
        )}
    </main>
  )
}
