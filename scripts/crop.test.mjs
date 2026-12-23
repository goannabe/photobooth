// Unit tests for the crop shared by every photo. Usage: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coverCrop, PHOTO_ASPECT } from '../src/booth/capture.ts'

test('a 4:3 camera is used whole', () => {
  assert.deepEqual(coverCrop(960, 720, PHOTO_ASPECT), { x: 0, y: 0, w: 960, h: 720 })
})

test('a wide laptop camera loses its sides, a tall phone camera its top and bottom', () => {
  assert.deepEqual(coverCrop(1280, 720, 4 / 3), { x: 160, y: 0, w: 960, h: 720 })
  assert.deepEqual(coverCrop(720, 1280, 4 / 3), { x: 0, y: 370, w: 720, h: 540 })
})

test('it matches how CSS object-fit: cover places a point, at any shape', () => {
  for (const [srcW, srcH] of [[1280, 720], [720, 1280], [640, 480], [480, 480]]) {
    for (const [boxW, boxH] of [[400, 300], [300, 400], [500, 200]]) {
      const crop = coverCrop(srcW, srcH, boxW / boxH)
      const scale = Math.max(boxW / srcW, boxH / srcH) // the CSS definition
      const eye = { x: srcW * 0.42, y: srcH * 0.46 }
      const css = { x: boxW / 2 + (eye.x - srcW / 2) * scale, y: boxH / 2 + (eye.y - srcH / 2) * scale }
      assert.ok(Math.abs(((eye.x - crop.x) / crop.w) * boxW - css.x) < 1e-6)
      assert.ok(Math.abs(((eye.y - crop.y) / crop.h) * boxH - css.y) < 1e-6)
    }
  }
})
