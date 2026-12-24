import { expect, it } from 'vitest'
import { area, contour, distance, inset, wings, type Ring } from './geo'

const L: Ring = [[0, 0], [10, 0], [10, 3], [3, 3], [3, 10], [0, 10]]

it('ㄱ자 집은 두 채로, 네모 집은 한 채로 나눈다', () => {
  expect(wings(L)).toHaveLength(2)
  const [one] = wings([[0, 0], [8, 0], [8, 3], [0, 3]])
  expect([one.l, one.w].map((n) => Math.round(n * 100) / 100)).toEqual([8, 3])
  expect(Math.abs(one.u[0])).toBeCloseTo(1)
})

it('안으로 들인 고리는 안쪽에 남고, 너무 들이면 버린다', () => {
  expect(area(inset(L, 0.5)!)).toBeLessThan(area(L))
  expect(inset(L, 4)).toBeNull()
})

it('섬이 있는 물을 구멍 뚫린 다각형으로 그린다', () => {
  const n = 65
  const land = new Uint8Array(n * n)
  for (let j = 28; j < 37; j++) for (let i = 28; i < 37; i++) land[j * n + i] = 1
  const p = contour(distance(land, n).map((d) => d - 4), n, 100)
  expect(p).toHaveLength(1)
  expect(p[0]).toHaveLength(2)
  expect(area(p[0][0])).toBeCloseTo(40000, -1)
  expect(area(p[0][1])).toBeLessThan(0)
})
