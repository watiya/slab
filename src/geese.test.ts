import { expect, test } from 'vitest'
import { DUSK, FLOCK, gooseAt, moonAt } from './geese'

test('기러기와 달은 저녁부터 새벽 전까지만 뜬다', () => {
  for (const h of [12, DUSK[0]]) { expect(gooseAt(0, h, 200, 20)).toBeNull(); expect(moonAt(h, 200, 20)).toBeNull() }
  expect(gooseAt(0, 21, 200, 20)).not.toBeNull()
  expect(moonAt(26, 200, 20)).not.toBeNull()
  expect(moonAt(27.5, 200, 20)).toBeNull()
})

test('기러기는 지붕 위를 겹치지 않고 난다', () => {
  const all = Array.from({ length: FLOCK }, (_, i) => gooseAt(i, 21.5, 63, 30)!)
  for (const [i, a] of all.entries()) {
    expect(a.y).toBeGreaterThan(38)
    expect(a.flap).not.toBe(0)
    for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3)
  }
})
