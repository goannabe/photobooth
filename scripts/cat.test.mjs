// Unit tests for the talking cat's mouth. Usage: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lipAt, MOUTH, mouthShape } from '../src/booth/face/catMouth.ts'

const rest = mouthShape(0.02, 0.05, 0.1)

test('a resting face gives a closed ω', () => {
  assert.equal(rest.open, 0)
  assert.equal(rest.width, MOUTH.WIDTH)
  assert.equal(lipAt(rest, 0), 0)
  assert.ok(lipAt(rest, rest.width / 2) > 0.04) // two curves hanging from the middle...
  assert.ok(Math.abs(lipAt(rest, rest.width)) < 1e-9) // ...with the ends back up level
})

test('the mouth opens with the jaw, and quiet talking shows', () => {
  let last = 0
  for (let jaw = 0.05; jaw <= 0.6; jaw += 0.05) {
    const { open } = mouthShape(jaw, 0, 0)
    assert.ok(open > last)
    last = open
  }
  assert.ok(mouthShape(0.15, 0, 0).open > 0.04)
})

test('a smile widens it and lifts the corners; a pucker makes a small round o', () => {
  const grin = mouthShape(0, 0.9, 0)
  assert.ok(grin.width > rest.width * 1.4 && lipAt(grin, grin.width) < 0)
  const o = mouthShape(0, 0, 0.95)
  assert.ok(o.width < rest.width * 0.6 && o.open > 0.03 && o.open < 0.08)
  assert.ok(o.gape <= o.width)
})

test('expressions blend: a tiny change in the face is a tiny change in the mouth', () => {
  for (let i = 0; i < 4000; i++) {
    const v = [Math.random(), Math.random(), Math.random()]
    const a = mouthShape(...v)
    const b = mouthShape(...v.map((x) => x + 0.002))
    for (const k of Object.keys(a)) {
      assert.ok(Number.isFinite(a[k]) && a[k] >= 0)
      assert.ok(Math.abs(a[k] - b[k]) < 0.006, `${k} jumps at ${v}`)
    }
    assert.ok(a.gape <= a.width + 1e-9)
  }
})
