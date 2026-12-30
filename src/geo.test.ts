import { expect, it } from 'vitest'
import { area, contour, distance, inset, inside, toEdge, wings, type Ring, hull } from './geo'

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

it('볼록 껍질은 안쪽 점을 버리고 반시계로 돈다', () => {
  const r = hull([[0, 0], [2, 1], [4, 0], [4, 4], [0, 4], [1, 2]])
  expect(r).toEqual([[0, 0], [4, 0], [4, 4], [0, 4]])
})

it('안마당이 있는 집은 마당을 비우고 네 채로 나눈다', () => {
  const out: Ring = [[0, 0], [10, 0], [10, 8], [0, 8]]
  const yard: Ring = [[3, 3], [7, 3], [7, 5], [3, 5]]
  const parts = wings(out, [yard])
  expect(parts).toHaveLength(4)
  for (const g of parts) expect(inside(g.c[0], g.c[1], yard)).toBe(false)
  expect(wings(out, [[[1, 1], [1.5, 1], [1.5, 1.5], [1, 1.5]]])).toHaveLength(1)
})

it('둘레까지의 거리는 안팎을 가리지 않고 가장 가까운 변까지 잰다', () => {
  const r: Ring = [[0, 0], [10, 0], [10, 4], [0, 4]]
  expect(toEdge(5, 4.5, r)).toBeCloseTo(0.5)
  expect(toEdge(5, 3, r)).toBeCloseTo(1)
  expect(toEdge(13, 8, r)).toBeCloseTo(5)
})
