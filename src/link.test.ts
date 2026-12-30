import { expect, it } from 'vitest'
import { clean, fromUrl, loadFlags, merge, saveFlags, toPath } from './link'

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }

const old = (search: string) => fromUrl({ pathname: '/', search })

it('주소로 바꿨다가 되돌리면 같다', () => {
  const v = { town: 'jamsil', hour: 18.5, season: 'winter', tone: 'kraft', flags: [{ x: -120, y: 340, name: '집.앞 & 길' }] } as const
  expect(fromUrl(new URL(toPath({ ...v, flags: [...v.flags] }), 'http://x'))).toEqual({ ...v, flags: [{ ...v.flags[0], got: true }] })
})

it('동네는 경로로 정하고, 예전 링크의 t 도 읽는다', () => {
  expect(fromUrl({ pathname: '/marine', search: '' }).town).toBe('marine')
  expect(fromUrl({ pathname: '/marine/', search: '?t=jamsil' }).town).toBe('marine')
  expect(fromUrl({ pathname: '/', search: '?t=jamsil&h=9' })).toEqual({ town: 'jamsil', hour: 9, flags: [] })
  expect(fromUrl({ pathname: '/', search: '' })).toEqual({})
})

it('모르는 동네와 엉뚱한 값은 버린다', () => {
  expect(old('t=nowhere&h=10')).toEqual({})
  expect(old('t=jamsil&h=99&s=x&p=gold&f=1.2&f=99999.0.a&f=1.2.%0A')).toEqual({ town: 'jamsil', flags: [] })
  expect(old('t=jamsil&' + 'f=1.2.a&'.repeat(9)).flags).toHaveLength(5)
})

it('이름에서 보이지 않는 글자를 빼고 열 자로 자른다', () => {
  expect(clean('  가\u202e나\n다  ')).toBe('가나다')
  expect(clean('😀'.repeat(12))).toBe('😀'.repeat(10))
})

it('받은 깃발은 남기지 않고, 망가진 저장값은 빈 것으로 본다', () => {
  const s = box()
  expect(saveFlags(s, { jamsil: [{ x: 1, y: 2, name: '집' }, { x: 3, y: 4, name: '남', got: true }] })).toBe(true)
  expect(loadFlags(s).jamsil).toEqual([{ x: 1, y: 2, name: '집' }])
  s.setItem('slab-flags', '{'); expect(loadFlags(s)).toEqual({})
  s.setItem('slab-flags', '{"jamsil":[null,{"x":"a"}]}'); expect(loadFlags(s).jamsil).toEqual([])
})

it('내가 보낸 깃발을 내가 열어도 겹치지 않는다', () => {
  expect(merge([{ x: 1, y: 2, name: '집' }], [{ x: 1, y: 2, name: '집', got: true }, { x: 5, y: 5, name: '밥', got: true }])).toHaveLength(2)
})
