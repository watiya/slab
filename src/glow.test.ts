import { expect, test } from 'vitest'
import { glowAt, haunts } from './glow'

test('반딧불은 밤에만 뜬다', () => {
  for (const h of [5, 12, 19, 27.5, 29]) expect(glowAt(h)).toBe(0)
  expect(glowAt(22)).toBe(1)
})

test('나무 곁 풀밭에만 모이고, 나무나 풀밭이 없으면 없다', () => {
  const trees = [{ x: 0, z: 0 }, { x: 50, z: 10 }]
  const spots = haunts(trees, (x) => x > 0)
  expect(spots.length).toBeGreaterThan(50)
  for (const [x, z] of spots) {
    expect(x).toBeGreaterThan(0)
    expect(Math.min(...trees.map((t) => Math.hypot(t.x - x, t.z - z)))).toBeLessThan(4.5)
  }
  expect(haunts([], () => true)).toEqual([])
  expect(haunts(trees, () => false)).toEqual([])
})
