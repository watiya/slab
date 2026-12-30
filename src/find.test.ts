import { expect, it } from 'vitest'
import { find } from './find'
import { TOWNS } from './towns'

const names = (q: string) => find(TOWNS, q).map((t) => t.name)

it('빈 글이면 모두 원래 차례로', () => {
  expect(find(TOWNS, '  ')).toEqual(TOWNS)
})

it('이름이 앞에서 맞는 동네가 먼저, 소개 글에서 맞는 동네가 뒤에 온다', () => {
  expect(names('강')[0]).toBe('강남역')
  expect(names('강')).toContain('여의도')
  expect(names('수원행궁')).toEqual(['수원 행궁동'])
  expect(names('석촌호수')).toEqual(['잠실'])
})

it('묶음 이름으로 찾고, 띄어 쓴 낱말은 모두 맞아야 한다', () => {
  const busan = TOWNS.filter((t) => t.region === '부산')
  expect(find(TOWNS, '부산')).toEqual(expect.arrayContaining(busan))
  expect(names('부산 바다')).toContain('광안리')
  expect(names('부산 바다')).not.toContain('제주')
})

it('초성으로 찾는다. 붙은 초성도 풀어서 본다', () => {
  expect(names('ㅈㅅ')[0]).toBe('잠실')
  expect(names('ㅎㅇㅁㅇ')).toEqual(['전주 한옥마을'])
  expect(names('ㅄ')).toEqual(names('ㅂㅅ'))
  expect(names('ㅄ')[0]).toBe('부산 북항')
})

it('치는 도중의 글자에도 동네가 사라지지 않는다', () => {
  for (const q of ['ㅈ', '자', '잠', '잠ㅅ', '잠시', '잠실']) expect(names(q), q).toContain('잠실')
  for (const q of ['영', '여의', '여읟', '여의도']) expect(names(q)[0], q).toBe('여의도')
})

it('어느 소개에나 있는 말로는 걸리지 않고, 없는 말은 빈 목록', () => {
  expect(names('동').length).toBeLessThan(TOWNS.length / 2)
  expect(names('어림')).toEqual([])
  expect(names('없는동네')).toEqual([])
  expect(names('.*(')).toEqual([])
})

it('나라 이름으로 찾는다. 달리 부르는 이름, 초성, 치는 도중도 된다', () => {
  for (const t of TOWNS) expect(!!t.nation, t.name).toBe(t.region === '다른 나라')
  const japan = TOWNS.filter((t) => t.nation === '일본').map((t) => t.name)
  expect(names('일본').slice(0, japan.length).sort()).toEqual([...japan].sort())
  expect(names('일보')).toEqual(expect.arrayContaining(japan))
  expect(names('ㅇㅂ')).toEqual(expect.arrayContaining(japan))
  expect(names('일본 성')).toContain('오사카성')
  expect(names('터키')).toEqual(names('튀르키예'))
  expect(names('프랑스')).toContain('파리')
})
