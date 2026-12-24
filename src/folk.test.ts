import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { place, type Way } from './cars'
import { FOLK, folk } from './folk'

it('사람은 사람이 다니는 길에만, 정한 수까지만 선다', () => {
  for (const id of ['bukchon', 'jamsil', 'venice', 'porto']) {
    const raw = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
    const S = 100 / raw.half
    const ways: Way[] = raw.roads.map(([w, bridge, kind, l]: [number, number, string, number[]]) => ({ w: w * S, bridge: !!bridge, kind, l: Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2] * S, l[i * 2 + 1] * S]) }))
    const all = folk(ways, () => 0.5)
    expect(all.length, id).toBeGreaterThan(20)
    expect(all.length).toBeLessThanOrEqual(FOLK)
    for (const f of all) for (const t of [0, 7, 90]) {
      const p = place(f, t)
      expect(Number.isFinite(p.x + p.z + p.turn)).toBe(true)
      expect(Math.max(Math.abs(p.x), Math.abs(p.z)), id).toBeLessThan(103)
    }
  }
  expect(folk([{ w: 3, bridge: false, kind: 'primary', l: [[0, 0], [50, 0]] }], () => 0.5)).toHaveLength(0)
})
