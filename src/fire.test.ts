import { expect, it } from 'vitest'
import type { P } from './geo'
import { fireworks, piers } from './fire'

const sea: P[][] = [[[-100, -100], [100, -100], [100, 0], [-100, 0]]]
const ditch: P[][] = [[[-100, 0], [100, 0], [100, 6], [-100, 6]]]

it('넓은 물 위에서만 오르고 물가에서 떨어져 있다', () => {
  expect(piers([ditch])).toEqual([])
  const at = piers([sea])
  expect(at.length).toBeGreaterThan(1)
  for (const [, z] of at) expect(z).toBeLessThanOrEqual(-13)
})
it('밤에만 보이고 낮과 멈춘 화면에는 없다', () => {
  const f = fireworks([sea])
  f.at(14); expect(f.mesh.visible).toBe(false)
  f.at(21.9); expect(f.mesh.visible).toBe(true); expect(f.mesh.count).toBeGreaterThan(50)
  f.at(null); expect(f.mesh.visible).toBe(false)
})
