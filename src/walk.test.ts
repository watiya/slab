import { expect, it } from 'vitest'
import type { P } from './geo'
import { enter, ground, look, step } from './walk'

const box = (x0: number, z0: number, x1: number, z1: number): P[][] => [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]]
const road: P[] = [[-50, 0], [90, 0]]
const g = ground([box(20, -30, 40, 30)], [[[60, -30], [60, 30]]], [{ w: 2, l: road }], [box(-30, 3, 10, 20)], [])

it('지붕을 눌러도 가까운 길에 내려서서 길을 따라 본다', () => {
  const e = enter(g, -10, 8)!
  expect(Math.abs(e.z)).toBeLessThan(0.01)
  expect(e.x).toBeCloseTo(-10, 0)
  expect(Math.cos(e.yaw)).toBeCloseTo(1)
})
it('건물에는 막히고, 다리와 성문은 지나간다', () => {
  const up = step(g, { x: 0, z: 0, yaw: Math.PI / 2, pitch: 0 }, 30)
  expect(up.z).toBeLessThan(3)
  expect(step(g, { x: 0, z: 0, yaw: 0, pitch: 0 }, 80).x).toBeCloseTo(80)
  expect(step(g, { x: 15, z: 10, yaw: 0, pitch: 0 }, 30).x).toBeLessThan(20)
})
it('판 밖으로 나가지 않고 고개는 끝까지만 돈다', () => {
  expect(step(g, { x: 80, z: 0, yaw: 0, pitch: 0 }, 50).x).toBeLessThan(97)
  expect(look({ x: 0, z: 0, yaw: 0, pitch: 0 }, 0, 9).pitch).toBe(1.1)
})
it('길이 없으면 내려서지 않는다', () => { expect(enter(ground([], [], [], [], []), 0, 0)).toBeNull() })
