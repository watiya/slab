import { expect, test } from 'vitest'
import { KEY, loadSeen, nextUnseen, saveSeen, seenText, stamp } from './seen'

const box = (value: string | null = null) => {
  const m = new Map(value === null ? [] : [[KEY, value]])
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const ids = ['a', 'b', 'c'] as const

test('처음 본 날만 남는다', () => {
  const seen = {}
  expect(stamp(seen, 'a', new Date(2026, 11, 5))).toBe(true)
  expect(stamp(seen, 'a', new Date(2026, 11, 9))).toBe(false)
  expect(seen).toEqual({ a: '2026-12-05' })
})
test('저장한 것을 그대로 읽는다', () => {
  const s = box()
  expect(saveSeen(s, { a: '2026-12-05' })).toBe(true)
  expect(loadSeen(s, ids)).toEqual({ a: '2026-12-05' })
})
test('깨진 값과 없어진 동네는 버린다', () => {
  for (const v of ['{', 'null', '3', '[]']) expect(loadSeen(box(v), ids)).toEqual({})
  expect(loadSeen(box('{"a":1,"b":"2026-12-05","z":"2026-12-05"}'), ids)).toEqual({ b: '2026-12-05' })
})
test('못 본 동네를 먼저 고른다', () => {
  for (const r of [0, 0.5, 0.99]) expect(nextUnseen(ids, { a: 'x', b: 'x' }, 'a', () => r)).toBe('c')
  expect(nextUnseen(ids, { a: 'x', b: 'x', c: 'x' }, 'a', () => 0.99)).toBe('c')
  expect(nextUnseen(['a'], {}, 'a')).toBe('a')
})
test('센 글', () => {
  expect(seenText(12, 76)).toBe('76곳 가운데 12곳 봤어요')
  expect(seenText(76, 76)).toBe('76곳을 모두 봤어요')
})

test('고양이 기록은 본 동네와 다른 칸에 남는다', () => {
  const m = new Map<string, string>()
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
  saveSeen(store, { bukchon: '2026-12-25' }, 'slab-cats')
  expect(loadSeen(store, ['bukchon'])).toEqual({})
  expect(loadSeen(store, ['bukchon'], 'slab-cats')).toEqual({ bukchon: '2026-12-25' })
})
