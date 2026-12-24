import { expect, it } from 'vitest'
import { clock, nowIn, partOfDay } from './light'

it('지금은 한국 시각과 계절로 잡는다', () => {
  expect(nowIn(new Date('2026-12-24T16:10:00Z'))).toEqual({ hour: 25, season: 'winter' })
  expect(nowIn(new Date('2026-04-01T05:20:00Z'))).toEqual({ hour: 14.25, season: 'spring' })
  expect(nowIn(new Date('2026-08-31T15:00:00Z')).season).toBe('autumn')
  expect(nowIn(new Date('2026-07-01T12:00:00Z'), 'Europe/Paris')).toEqual({ hour: 14, season: 'summer' })
  expect(nowIn(new Date('2026-12-25T03:00:00Z'), 'Australia/Sydney').season).toBe('summer')
  expect([partOfDay(25), clock(25)]).toEqual(['새벽', '오전 1시'])
})
