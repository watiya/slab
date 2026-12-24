import { existsSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { REGIONS, TOWNS } from './towns'

it.each(TOWNS.map((t) => t.id))('%s 자료가 판 안에 있고 건물 높이가 말이 된다', (id) => {
  const d = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
  expect(d.buildings.length).toBeGreaterThan(20)
  for (const b of d.buildings) {
    expect(b[0]).toBeGreaterThan(b[1])
    expect(b[0]).toBeLessThan(8300)
    expect(Math.max(...b[4].flat().map(Math.abs))).toBeLessThanOrEqual(d.half)
  }
  for (const p of d.water) expect(Math.max(...p.flat().map(Math.abs))).toBeLessThanOrEqual(d.half)
})

it('동네는 묶음 차례로 늘어서고 고르는 칸에 쓸 그림이 있다', () => {
  const at = TOWNS.map((t) => REGIONS.indexOf(t.region))
  expect(at).toEqual([...at].sort((a, b) => a - b))
  for (const t of TOWNS) expect(existsSync(`public/thumbs/${t.id}.webp`), t.id).toBe(true)
})
