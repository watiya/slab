import { expect, it } from 'vitest'
import { cars, place, routes, type Way } from './cars'

const way = (l: Way['l'], o: Partial<Way> = {}): Way => ({ w: 3, bridge: false, kind: 'primary', l, ...o })

it('끊어진 길을 곧은 쪽으로 이어 한 줄로 만든다', () => {
  const r = routes([way([[0, 0], [20, 0]]), way([[40, 0], [20, 0]]), way([[20, 0], [20, 30]])], () => 0)
  expect(r.map((x) => Math.round(x.len)).sort()).toEqual([30, 40])
})

it('좁은 길과 걷는 길에는 다니지 않는다', () => {
  expect(routes([way([[0, 0], [50, 0]], { w: 0.5 }), way([[0, 0], [50, 0]], { kind: 'footway' })], () => 0)).toEqual([])
})

it('자동차는 길 위에 머물고 오른쪽으로 다니며, 수를 넘기지 않는다', () => {
  const r = routes([way([[0, 0], [300, 0]])], () => 1)
  const l = cars(r, 6)
  expect(l).toHaveLength(6)
  for (const c of l) for (const t of [0, 7, 500]) {
    const p = place(c, t)
    expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(300)
    expect(Math.sign(p.z)).toBe(Math.abs(p.turn) < 1 ? -1 : 1); expect(p.y).toBe(1)
    expect(p.size).toBeGreaterThanOrEqual(0); expect(p.size).toBeLessThanOrEqual(1)
  }
})
