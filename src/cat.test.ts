import { expect, test } from 'vitest'
import { cat, leap, perch } from './cat'
import type { Poly } from './geo'

const box = (x: number, z: number, s: number): Poly => [[[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]]]
const roof = (x: number, z: number, h: number, s = 4) => ({ h, p: box(x, z, s), a: s * s * 4, gable: false, kind: '' })

test('낮고 트인 지붕에 앉고, 같은 동네에서는 늘 같은 자리다', () => {
  const roofs = [roof(30, 0, 3), roof(-40, 10, 40), roof(0, 0, 3)]
  expect(perch('seongsu', roofs, [])).toEqual({ x: 30, z: 0, y: 3.32 })
  expect(perch('seongsu', roofs, [])).toEqual(perch('seongsu', roofs, []))
})

test('높은 건물에 둘러싸인 지붕은 거른다', () => {
  const wall = [[39, 0], [21, 0], [30, 9], [30, -9], [39, 9], [21, 9], [39, -9], [21, -9]].map(([x, z]) => roof(x, z, 60))
  expect(perch('a', [roof(30, 0, 3), ...wall], [{ x: -40, z: -40, y: 0.2 }])).toEqual({ x: -40, z: -40, y: 0.2 })
  expect(perch('a', [], [])).toBeNull()
})

test('뛰고 나면 제자리로 온다', () => {
  expect(leap(0)).toEqual({ y: 0, turn: 0 })
  expect(leap(1)).toEqual({ y: 0, turn: 0 })
  expect(leap(0.25).y).toBeGreaterThan(2)
})

test('고양이는 바닥 위에 앉는다', () => {
  const g = cat('seongsu')
  g.computeBoundingBox()
  expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0)
  expect(g.boundingBox!.max.y).toBeLessThan(3.2)
})
