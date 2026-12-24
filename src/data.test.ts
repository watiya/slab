import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it.each(['bukchon', 'yeouido', 'marine'])('%s 자료가 판 안에 있고 건물 높이가 말이 된다', (id) => {
  const d = JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8'))
  expect(d.buildings.length).toBeGreaterThan(50)
  for (const b of d.buildings) {
    expect(b[0]).toBeGreaterThan(b[1])
    expect(b[0]).toBeLessThan(4000)
    expect(Math.max(...b[4].flat().map(Math.abs))).toBeLessThanOrEqual(d.half)
  }
  for (const p of d.water) expect(Math.max(...p.flat().map(Math.abs))).toBeLessThanOrEqual(d.half)
})
