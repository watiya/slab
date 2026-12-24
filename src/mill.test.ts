import { expect, test } from 'vitest'
import { blow, vanes } from './mill'

test('날개는 반지름 1 안에 든다', () => {
  const p = vanes().getAttribute('position')
  let far = 0
  for (let i = 0; i < p.count; i++) { expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true); far = Math.max(far, Math.hypot(p.getX(i), p.getY(i))) }
  expect(far).toBeGreaterThan(0.95)
  expect(far).toBeLessThan(1.05)
})

test('풍차마다 다른 각도에서 한 방향으로 돈다', () => {
  expect(blow(0, 0)).not.toBe(blow(0, 1))
  expect(blow(2, 0)).toBeLessThan(blow(1, 0))
})
