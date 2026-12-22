import { useCallback, useEffect, useRef, useState } from 'react'
import { captureStill as cropStill, loadFileAsImage } from '../booth/capture'
import { createDrawnStream, drawCameraOff, type DrawnStream } from '../booth/drawnStream'

export type CameraStatus = 'off' | 'asking' | 'live' | 'blocked' | 'unavailable'

export interface Camera {
  status: CameraStatus
  /** Your outgoing picture: the real camera, or a drawn stand-in when it's off. */
  stream: MediaStream | null
  hasUpload: boolean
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

  const liveRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const drawnRef = useRef<DrawnStream | null>(null)
  const uploadRef = useRef<HTMLImageElement | null>(null)
  const readyRef = useRef(deferred<MediaStream>())
  const settledRef = useRef(false)
  const startedRef = useRef(false)

  const settle = useCallback((s: MediaStream) => {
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

  const stop = useCallback(() => {
    startedRef.current = false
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
    setStream(null)
    setStatus('off')
  }, [])

  useEffect(() => stop, [stop])

  const setUpload = useCallback(async (file: File) => {
    uploadRef.current = await loadFileAsImage(file)
    setHasUpload(true)
  }, [])

  const captureStill = useCallback((aspect: number, mirror: boolean) => {
    const v = videoRef.current
    if (v && v.videoWidth) return cropStill(v, v.videoWidth, v.videoHeight, aspect, mirror)
    const img = uploadRef.current
    if (img) return cropStill(img, img.naturalWidth, img.naturalHeight, aspect, false)
    const c = drawnRef.current?.canvas
    if (c) return cropStill(c, c.width, c.height, aspect, false)
    throw new Error('No camera or photo to capture from')
  }, [])

  const whenStream = useCallback(() => readyRef.current.promise, [])

  return { status, stream, hasUpload, start, stop, setUpload, captureStill, whenStream }
}
