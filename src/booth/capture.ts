// video / image → still (SPEC §7 step 3): centre-crop to the slot aspect,
// apply the mirror choice, JPEG-encode small enough for the data channel.
// Colour vs B&W is applied later, at compose time, so it can still change.

// Every photo slot is 4:3, in both modes (together mode widens the strip instead).
export const PHOTO_ASPECT = 780 / 585
const MAX_DIMENSION = 900
const JPEG_QUALITY = 0.85

export function captureStill(source: CanvasImageSource, srcW: number, srcH: number, aspect: number, mirror: boolean): string {
  if (!srcW || !srcH) throw new Error('Camera is not ready yet')
  let cw = srcW
  let ch = srcW / aspect
  if (ch > srcH) {
    ch = srcH
    cw = srcH * aspect
  }
  const cx = (srcW - cw) / 2
  const cy = (srcH - ch) / 2

  const outW = Math.round(aspect >= 1 ? Math.min(MAX_DIMENSION, cw) : Math.min(MAX_DIMENSION, ch) * aspect)
  const outH = Math.round(outW / aspect)

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')!
  if (mirror) {
    ctx.translate(outW, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(source, cx, cy, cw, ch, 0, 0, outW, outH)
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}

export function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("That file doesn't look like a photo"))
    }
    img.src = url
  })
}
