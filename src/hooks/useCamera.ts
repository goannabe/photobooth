import { useCallback, useEffect, useRef, useState } from 'react'
import { captureStill as cropStill, loadFileAsImage } from '../booth/capture'
import { createDrawnStream, drawCameraOff, type DrawnStream } from '../booth/drawnStream'
import type { DressedStream } from '../booth/face/dressedStream'
import { isBare, type Look, NO_LOOK } from '../booth/face/looks'

export type CameraStatus = 'off' | 'asking' | 'live' | 'blocked' | 'unavailable'

/** Dress-up: loading the first time, then on. 'slow' and 'broken' mean we went back to the plain camera. */
export type DressStatus = 'off' | 'loading' | 'on' | 'slow' | 'broken'

export interface Camera {
  status: CameraStatus
  /** Your outgoing picture: the real camera, or a drawn stand-in when it's off. */
  stream: MediaStream | null
  hasUpload: boolean
  look: Look
  dressStatus: DressStatus
  setLook: (look: Look) => void
  setMirrored: (mirrored: boolean) => void
  start: () => void
  stop: () => void
  setUpload: (file: File) => Promise<void>
  captureStill: (aspect: number, mirror: boolean) => string
  whenStream: () => Promise<MediaStream>
}

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

export function useCamera(): Camera {
  const [status, setStatus] = useState<CameraStatus>('off')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [hasUpload, setHasUpload] = useState(false)
  const [look, setLookState] = useState<Look>(NO_LOOK)
  const [dressStatus, setDressStatus] = useState<DressStatus>('off')

  const liveRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const drawnRef = useRef<DrawnStream | null>(null)
  const uploadRef = useRef<HTMLImageElement | null>(null)
  const readyRef = useRef(deferred<MediaStream>())
  const settledRef = useRef(false)
  const startedRef = useRef(false)
  const streamRef = useRef<MediaStream | null>(null)
  const lookRef = useRef<Look>(NO_LOOK)
  const dressedRef = useRef<DressedStream | null>(null)
  const dressingRef = useRef(0) // bumped to abandon a dress-up that's still loading
  const loadingRef = useRef(false)
  const mirroredRef = useRef(false)

  const settle = useCallback((s: MediaStream) => {
    streamRef.current = s
    setStream(s)
    if (!settledRef.current) {
      settledRef.current = true
      readyRef.current.resolve(s)
    }
  }, [])

  const fallBackToStandIn = useCallback(() => {
    if (!drawnRef.current) {
      drawnRef.current = createDrawnStream((ctx, _t, w, h) => drawCameraOff(ctx, w, h, uploadRef.current, false), 640, 480, 10)
    }
    settle(drawnRef.current.stream)
  }, [settle])

  const start = useCallback(() => {
    if (startedRef.current) return
    startedRef.current = true
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      setStatus('unavailable')
      fallBackToStandIn()
      return
    }
    setStatus('asking')
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      .then((s) => {
        if (!startedRef.current) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        liveRef.current = s
        // A hidden, in-DOM <video> is the capture source (iOS is happier when it's attached).
        const v = document.createElement('video')
        v.muted = true
        v.playsInline = true
        v.autoplay = true
        v.srcObject = s
        v.className = 'capture-source'
        document.body.appendChild(v)
        v.play().catch(() => undefined)
        videoRef.current = v
        setStatus('live')
        settle(s)
      })
      .catch((err: DOMException) => {
        console.warn('[camera]', err.name, err.message)
        setStatus(err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'blocked' : 'unavailable')
        fallBackToStandIn()
      })
  }, [settle, fallBackToStandIn])

  /** Back to the plain camera (or nothing, if it's off too). */
  const undress = useCallback((next: DressStatus) => {
    dressingRef.current++
    loadingRef.current = false
    lookRef.current = NO_LOOK
    setLookState(NO_LOOK)
    setDressStatus(next)
    const dressed = dressedRef.current
    dressedRef.current = null
    if (dressed && liveRef.current) settle(liveRef.current)
    dressed?.stop()
  }, [settle])

  const setLook = useCallback((next: Look) => {
    const video = videoRef.current
    if (!video) return
    if (isBare(next)) return undress('off')
    lookRef.current = next
    setLookState(next)
    if (dressedRef.current) return dressedRef.current.setLook(next)
    if (loadingRef.current) return // it picks up lookRef when it's ready
    loadingRef.current = true
    setDressStatus('loading')
    const turn = ++dressingRef.current
    const current = () => turn === dressingRef.current
    import('../booth/face/dressedStream')
      .then((m) => m.createDressedStream(video, next, (why) => current() && undress(why)))
      .then((dressed) => {
        if (!current()) return dressed.stop()
        dressed.setLook(lookRef.current)
        dressed.setMirrored(mirroredRef.current)
        loadingRef.current = false
        dressedRef.current = dressed
        setDressStatus('on')
        settle(dressed.stream)
      })
      .catch((err) => {
        console.error('[face]', err)
        if (current()) undress('broken')
      })
  }, [settle, undress])

  const setMirrored = useCallback((mirrored: boolean) => {
    mirroredRef.current = mirrored
    dressedRef.current?.setMirrored(mirrored)
  }, [])

  const stop = useCallback(() => {
    startedRef.current = false
    undress('off')
    liveRef.current?.getTracks().forEach((t) => t.stop())
    liveRef.current = null
    videoRef.current?.remove()
    videoRef.current = null
    drawnRef.current?.stop()
    drawnRef.current = null
    uploadRef.current = null
    settledRef.current = false
    readyRef.current = deferred()
    setHasUpload(false)
    streamRef.current = null
    setStream(null)
    setStatus('off')
  }, [undress])

  useEffect(() => stop, [stop])

  const setUpload = useCallback(async (file: File) => {
    uploadRef.current = await loadFileAsImage(file)
    setHasUpload(true)
  }, [])

  const captureStill = useCallback((aspect: number, mirror: boolean) => {
    const dressed = dressedRef.current
    if (dressed) {
      dressed.refresh()
      return cropStill(dressed.canvas, dressed.canvas.width, dressed.canvas.height, aspect, mirror)
    }
    const v = videoRef.current
    if (v && v.videoWidth) return cropStill(v, v.videoWidth, v.videoHeight, aspect, mirror)
    const img = uploadRef.current
    if (img) return cropStill(img, img.naturalWidth, img.naturalHeight, aspect, false)
    const c = drawnRef.current?.canvas
    if (c) return cropStill(c, c.width, c.height, aspect, false)
    throw new Error('No camera or photo to capture from')
  }, [])

  const whenStream = useCallback(() => readyRef.current.promise.then((first) => streamRef.current ?? first), [])

  return { status, stream, hasUpload, look, dressStatus, setLook, setMirrored, start, stop, setUpload, captureStill, whenStream }
}
