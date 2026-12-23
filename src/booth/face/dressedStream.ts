// Camera in, dressed-up MediaStream out. The same canvas feeds your window,
// your partner's window and the printed photo, so all three always match.

import { createCat } from './cat'
import { drawAccessory, drawLashes, eyeLenses, type Face, type FloatingHeart, HEART_LIFE } from './draw'
import { createEyeWarp, type EyeWarp } from './eyeWarp'
import { createGooglyEyes } from './googly'
import type { Eyes, Look } from './looks'
import { createFaceTracker, type FaceReading } from './tracker'

export interface DressedStream {
  stream: MediaStream
  canvas: HTMLCanvasElement
  setLook: (look: Look) => void
  /** Whether the windows and photos flip this picture, so writing can be flipped to match. */
  setMirrored: (mirrored: boolean) => void
  /** Redraw from the camera right now, so a photo isn't a frame behind. */
  refresh: () => void
  stop: () => void
}

const FPS = 30
const MAX_WIDTH = 960 // photos are saved at most 900 wide
const LOST_AFTER = 400 // ms of looking and finding no face before the outfit fades...
const LOST_READS = 3 // ...or this many looks in a row, so it doesn't hang in mid-air
const TOO_SLOW = 180 // average ms of work per tracked frame
const QUICK = 22 // ms of work that still fits in every frame
const WARM_UP = 8 // the first reads compile shaders and say nothing about speed

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

export async function createDressedStream(
  video: HTMLVideoElement,
  firstLook: Look,
  onGiveUp: (why: 'slow' | 'broken') => void,
): Promise<DressedStream> {
  const tracker = await createFaceTracker()
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  // The camera frame being worked on. The video moves on while we look for the
  // face, so tracking and drawing share this copy or the outfit slides about.
  const picture = document.createElement('canvas')
  const pictureCtx = picture.getContext('2d')!

  let look = firstLook
  let mirrored = false
  let warp: EyeWarp | null = null
  let eyes: Eyes = 'big' // the last kind worn, so they can shrink away after being taken off
  const googly = createGooglyEyes()
  const cat = createCat()
  let target: FaceReading | null = null
  let shown: FaceReading | null = null
  let seenAt = 0
  let misses = 0
  let fade = 0
  let pop = 0
  let popSpeed = 0
  let floating: FloatingHeart[] = []
  let nextHeart = 0
  let last = performance.now()
  let nextRead = 0
  let reads = 0
  let cost = 0
  let stopped = false

  const grab = () => {
    if (!video.videoWidth) return false
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth)
    const w = Math.round(video.videoWidth * scale)
    const h = Math.round(video.videoHeight * scale)
    for (const c of [picture, canvas]) {
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
    }
    pictureCtx.drawImage(video, 0, 0, w, h)
    return true
  }

  const track = (now: number) => {
    const reading = tracker.read(picture, now)
    if (!reading) {
      misses++
      return
    }
    // Coming back after a gap: jump to the face rather than sliding across.
    if (misses && now - seenAt > LOST_AFTER) {
      shown = null
      googly.jumped()
      cat.jumped()
    }
    misses = 0
    target = reading
    seenAt = now
  }

  const follow = (dt: number) => {
    if (!target) return
    if (!shown) {
      shown = structuredClone(target)
      return
    }
    // Hold steady when the face is still, keep up when it moves. The eye lens
    // magnifies any lag, so this leans towards keeping up.
    const span = Math.abs(target.points[3].x - target.points[2].x) || 0.1
    const move = Math.hypot(target.points[4].x - shown.points[4].x, target.points[4].y - shown.points[4].y) / span
    const k = 1 - Math.exp(-dt * (25 + Math.min(1, move * 25) * 65))
    shown.points.forEach((p, i) => {
      p.x += (target!.points[i].x - p.x) * k
      p.y += (target!.points[i].y - p.y) * k
    })
    shown.smile += (target.smile - shown.smile) * k
    shown.brows += (target.brows - shown.brows) * k
    shown.jaw += (target.jaw - shown.jaw) * k
    shown.pucker += (target.pucker - shown.pucker) * k
    shown.scrunch += (target.scrunch - shown.scrunch) * k
    shown.blink = target.blink // has its own thresholds and easing
  }

  const render = (now: number) => {
    const { width: w, height: h } = canvas
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    const t = now / 1000
    const still = reducedMotion.matches

    follow(dt)
    // Only looking and finding nobody counts: a slow device looks less often.
    const here = !!target && (!misses || (misses < LOST_READS && now - seenAt < LOST_AFTER))
    fade = Math.max(0, Math.min(1, fade + (here ? dt : -dt) * 5))

    const face: Face | null =
      shown && fade > 0 ? { ...shown, points: shown.points.map((p) => ({ x: p.x * w, y: p.y * h })) } : null

    // The eyes sit on a spring, so they bounce on, and big ones pop when the brows go up.
    if (look.eyes) eyes = look.eyes
    const lift = face && eyes === 'big' ? Math.min(0.25, face.brows * 0.35) : 0
    const wanted = look.eyes && face && fade > 0.5 ? 1 + lift : 0
    if (still) pop = wanted
    else {
      for (let i = 0; i < 4; i++) {
        popSpeed += ((wanted - pop) * 260 - popSpeed * 15) * (dt / 4)
        pop = Math.max(0, pop + popSpeed * (dt / 4))
      }
    }

    googly.update(here ? face : null, dt, still)
    if (here && face && look.accessory === 'cat') cat.update(face, dt, still)
    else cat.jumped()

    const lenses = face && eyes === 'big' && pop > 0.02 ? eyeLenses(face, pop) : []
    if (lenses.length) warp ??= createEyeWarp()
    const warped = lenses.length ? warp!.draw(picture, w, h, lenses) : null
    if (lenses.length && !warped) throw new Error('The graphics chip stopped responding')
    ctx.globalAlpha = 1
    ctx.drawImage(warped ?? picture, 0, 0, w, h)
    if (!face) return

    ctx.save()
    if (lenses.length) {
      ctx.globalAlpha = Math.min(1, pop)
      drawLashes(ctx, face, lenses)
    }
    ctx.globalAlpha = fade
    if (eyes === 'googly' && pop > 0.02) googly.draw(ctx, face, pop) // under the glasses
    if (look.accessory === 'hearts' && face.smile > 0.35 && t >= nextHeart) {
      floating = floating.filter((f) => t - f.born < HEART_LIFE)
      floating.push({ born: t, side: Math.random() < 0.5 ? -1 : 1, drift: Math.random() * 2 - 1 })
      nextHeart = t + 0.28
    }
    if (look.accessory === 'cat') cat.draw(ctx, face, mirrored)
    else if (look.accessory) drawAccessory(ctx, look.accessory, face, { t, still, hearts: floating })
    ctx.restore()
  }

  const tick = () => {
    if (stopped || video.readyState < 2) return
    try {
      const started = performance.now()
      const reading = started >= nextRead
      // The cat has to hide the face in the picture, so on a slow device it waits
      // with the last picture that was looked at instead of trailing a newer one.
      if ((reading || look.accessory !== 'cat') && !grab()) return
      if (reading) track(started)
      render(performance.now())
      if (!reading) return
      const spent = performance.now() - started
      if (++reads > WARM_UP) {
        cost = cost ? cost * 0.9 + spent * 0.1 : spent
        if (reads > WARM_UP * 3 && cost > TOO_SLOW) return onGiveUp('slow')
      }
      // Track less often on slower devices; the drawing glides in between.
      // Fast ones read every frame, or the outfit trails behind a quick head shake.
      nextRead = spent < QUICK ? 0 : performance.now() + Math.min(250, spent * 1.5)
    } catch (err) {
      console.error('[face]', err)
      onGiveUp('broken')
    }
  }

  try {
    if (grab()) {
      track(performance.now())
      render(performance.now())
    }
  } catch (err) {
    tracker.close()
    throw err
  }
  // setInterval rather than rAF so your partner still sees you when the tab is hidden.
  const timer = window.setInterval(tick, 1000 / FPS)
  const stream = canvas.captureStream(FPS)

  return {
    stream,
    canvas,
    setLook: (next) => (look = next),
    setMirrored: (next) => (mirrored = next),
    refresh: () => {
      try {
        if (!grab()) return
        track(performance.now())
        render(performance.now())
      } catch (err) {
        console.error('[face]', err) // keep the last good picture
      }
    },
    stop: () => {
      if (stopped) return
      stopped = true
      window.clearInterval(timer)
      stream.getTracks().forEach((t) => t.stop())
      tracker.close()
      warp?.close()
    },
  }
}
