import { expect, it } from 'vitest'
import { countIn, GROUPS, groupOf, nationOf, ORDER, SCOPES, townsIn } from './groups'
import { TOWNS } from './towns'

it('모든 동네가 묶음 하나에 들어가고 빠지거나 겹치지 않는다. 새 나라를 더하면 GROUPS 에도 적는다', () => {
  for (const t of TOWNS) expect(groupOf(t), `${t.name} ${t.nation ?? ''}`).toBeDefined()
  expect(ORDER).toHaveLength(TOWNS.length)
  expect(new Set(ORDER).size).toBe(TOWNS.length)
  for (const g of GROUPS) expect(townsIn(g).length, g.name).toBeGreaterThan(0)
  const loose = GROUPS.filter((g) => !g.scope).reduce((n, g) => n + townsIn(g).length, 0)
  expect(SCOPES.reduce((n, s) => n + countIn(s), loose)).toBe(TOWNS.length)
})

it('처음 여는 동네와 우리나라 차례는 그대로이고, 같은 나라는 붙어 있다', () => {
  expect(ORDER[0]).toBe(TOWNS[0])
  const home = (list: typeof TOWNS) => list.filter((t) => !t.nation)
  expect(home(ORDER)).toEqual(home(TOWNS))
  const run = ORDER.filter((t) => t.nation).map(nationOf).filter((n, i, a) => n !== a[i - 1])
  expect(new Set(run).size).toBe(run.length)
})
