// Placeholder stills for previews (frame picker), so you see a frame with
// "photos" in it rather than empty boxes. Built once, from the doodle partner.

import { captureStill, PHOTO_ASPECT } from './capture'
import { DOODLE_POSES, drawDoodlePerson } from './drawnStream'
import type { FrameShots, ShootMode } from './messages'

const cache = new Map<string, FrameShots[]>()

export function sampleShots(mode: ShootMode, count: number): FrameShots[] {
  const key = `${mode}-${count}`
  let shots = cache.get(key)
  if (!shots) {
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 480
    const ctx = c.getContext('2d')!
    const aspect = PHOTO_ASPECT
    shots = Array.from({ length: count }, (_, i) => {
      drawDoodlePerson(ctx, 0, c.width, c.height, DOODLE_POSES[i % DOODLE_POSES.length])
      const a = captureStill(c, c.width, c.height, aspect, false)
      if (mode === 'turns') return { host: a }
      drawDoodlePerson(ctx, 0, c.width, c.height, DOODLE_POSES[(i + 2) % DOODLE_POSES.length])
      return { host: a, guest: captureStill(c, c.width, c.height, aspect, true) }
    })
    cache.set(key, shots)
  }
  return shots
}
