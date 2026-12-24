import { expect, test } from 'vitest'
import { outAt, wingAt } from './flutter'

test('나비는 낮에만 나오고 날개가 완전히 사라지지 않는다', () => {
  expect([5, 7.5, 18, 21].map(outAt)).toEqual([0, 0, 0, 0])
  expect(outAt(13)).toBe(1)
  for (let h = 8; h < 18; h += 0.13) expect(wingAt(h, 3)).toBeGreaterThan(0.14)
})
