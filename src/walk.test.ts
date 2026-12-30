import { expect, it } from 'vitest'
import type { P } from './geo'
import { amble, drift, enter, ground, look, step, type Eye } from './walk'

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
it('저절로 걸으면 막힌 데서 돌아서고 벽에 붙어 서지 않는다', () => {
  let e: Eye = { x: 0, z: 0, yaw: Math.PI / 2, pitch: 0 }
  const m = drift()
  let still = 0
  let worst = 0
  let far = 0
  for (let i = 0; i < 60 * 90; i++) {
    const n = amble(g, e, m, 1 / 60, 3.2)
    still = Math.hypot(n.x - e.x, n.z - e.z) < 1e-4 ? still + 1 / 60 : 0
    worst = Math.max(worst, still); far += Math.hypot(n.x - e.x, n.z - e.z)
    expect(g.solid(n.x, n.z)).toBe(false)
    e = n
  }
  expect(worst).toBeLessThan(3.5)
  expect(far).toBeGreaterThan(100)
})
it('끌고 있는 동안에는 보는 쪽으로만 간다', () => {
  const e = amble(g, { x: 0, z: 0, yaw: 0, pitch: 0 }, drift(), 1, 3, false)
  expect([e.x, e.yaw]).toEqual([expect.closeTo(3), 0])
})
it('사방이 막힌 마당 대신 트인 길에 내려선다', () => {
  const yard: P[] = [[-4, 46], [4, 46], [4, 54], [-4, 54], [-4, 46]]
  const h = ground([], [yard], [{ w: 1, l: [[-2, 50], [2, 50]] }, { w: 2, l: road }], [], [])
  expect(enter(h, 0, 50)!.z).toBeCloseTo(0)
  const only = ground([box(-100, 56, 100, 100), box(-100, -100, 100, 44), box(-100, 40, -6, 60), box(6, 40, 100, 60)], [yard], [{ w: 1, l: [[-2, 50], [2, 50]] }], [], [])
  expect(enter(only, 0, 50)!.z).toBeCloseTo(50)
})
